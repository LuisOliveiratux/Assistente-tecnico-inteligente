from __future__ import annotations

import json
import re
import xml.etree.ElementTree as ET
try:
    from defusedxml import ElementTree as SafeET
except ImportError:
    SafeET = ET
from collections import Counter
from dataclasses import dataclass
from pathlib import PurePosixPath

from shapely.geometry import GeometryCollection, LineString, MultiLineString, MultiPoint, MultiPolygon, Point, Polygon


KML_NS = "http://www.opengis.net/kml/2.2"
NS = {"k": KML_NS}
CTO_ID = re.compile(r"^(?:CTO-)?([A-Z0-9]+_R\d+_CT\d+)(?:$|[./\s-])", re.IGNORECASE)
BOX_MARKER = re.compile(r"(?:^|[-_])(?:EM(?:_EX)?[A-Z0-9.]*|CD[A-Z0-9.]*|CEO(?:_[A-Z0-9.]+)?)(?:$|[-_/ .])", re.IGNORECASE)
CABLE_MARKER = re.compile(r"(?:^|_)(?:DT\d*|AL\d*)(?:_|$)", re.IGNORECASE)
SPLITTER_MARKER = re.compile(r"\b(PLC\s*1\s*[xX/]\s*\d+)\b", re.IGNORECASE)

@dataclass(frozen=True)
class KmlAsset:
    city_code: str
    name: str
    asset_key: str
    kind: str
    wkt: str
    source_filename: str
    folder_path: str | None
    properties: dict


@dataclass(frozen=True)
class ImportResult:
    total_placemarks: int
    imported: int
    skipped_without_geometry: int
    duplicate_keys_in_file: int
    kinds: dict[str, int]


def city_code_from_filename(filename: str) -> str:
    """Use the KML city filename token (Rede_fsa_... -> FSA)."""
    stem = PurePosixPath(filename.replace("\\", "/")).stem
    match = re.match(r"rede[_-]([a-z0-9]+)", stem, re.IGNORECASE)
    if not match:
        return "UNKNOWN"
    token = match.group(1).upper()
    filename_codes = {
        "SANTALUZ": "STL",
        "SERRA PRETA": "SRP",
        "SERRAPRETA": "SRP",
        "TANQUINHO": "TQN",
        "RETIRO": "RET",
        "VALENTE": "VTE",
        "ICHU": "ICH",
        "RIACHAO": "RJP",
    }
    return filename_codes.get(token, token)


def _feature_city_code(fallback: str, asset_key: str) -> str:
    # Some KML files cover multiple nearby towns; prefer the route prefix on the
    # feature when it is explicit, and fall back to the file's city code.
    match = re.match(r"^(?:CTO-)?([A-Z0-9]{2,6})_(?:R\d+_|EM|CD|DT|AL|CT)", asset_key, re.IGNORECASE)
    if match:
        return match.group(1).upper()
    return fallback


def _coordinates(text: str | None) -> list[tuple[float, float]]:
    points: list[tuple[float, float]] = []
    for token in (text or "").split():
        parts = token.split(",")
        if len(parts) < 2:
            continue
        # KML order is longitude, latitude, optional altitude.
        points.append((float(parts[0]), float(parts[1])))
    return points


def _geometry(element: ET.Element):
    geometries = []
    for point in element.findall(".//k:Point", NS):
        coords = _coordinates(point.findtext("k:coordinates", namespaces=NS))
        if coords:
            geometries.append(Point(coords[0]))
    for line in element.findall(".//k:LineString", NS):
        coords = _coordinates(line.findtext("k:coordinates", namespaces=NS))
        if len(coords) >= 2:
            geometries.append(LineString(coords))
    for polygon in element.findall(".//k:Polygon", NS):
        rings = polygon.findall(".//k:LinearRing", NS)
        if not rings:
            continue
        outer = _coordinates(rings[0].findtext("k:coordinates", namespaces=NS))
        holes = [
            ring for item in rings[1:]
            if len(ring := _coordinates(item.findtext("k:coordinates", namespaces=NS))) >= 4
        ]
        if len(outer) >= 3:
            if outer[0] != outer[-1]:
                outer.append(outer[0])
            geometries.append(Polygon(outer, holes))
    if not geometries:
        return None
    if len(geometries) == 1:
        return geometries[0]
    types = {item.geom_type for item in geometries}
    if types == {"Point"}:
        return MultiPoint(geometries)
    if types == {"LineString"}:
        return MultiLineString(geometries)
    if types == {"Polygon"}:
        return MultiPolygon(geometries)
    return GeometryCollection(geometries)


def classify(name: str, geometry_type: str) -> tuple[str, str]:
    """Return (kind, stable key), keeping ambiguous features as unknown/route."""
    cleaned = name.strip()
    upper = cleaned.upper()

    if geometry_type in {"Point", "MultiPoint"}:
        cto = CTO_ID.match(upper)
        if cto:
            return "cto", cto.group(1)
        without_network_prefix = re.sub(r"^(?:CEA-|CEO-)", "", cleaned, flags=re.IGNORECASE)
        if BOX_MARKER.search(without_network_prefix) or upper.startswith(("CEO_", "EM_EX")):
            return "box", without_network_prefix
        if "POP" in upper:
            return "pop", cleaned
        return "unknown", cleaned

    if geometry_type in {"LineString", "MultiLineString"}:
        if CABLE_MARKER.search(upper):
            return "cable", cleaned
        return "route", cleaned

    return "unknown", cleaned


def parse_kml(data: bytes, filename: str) -> tuple[list[KmlAsset], ImportResult]:
    root = SafeET.fromstring(data)
    parents = {child: parent for parent in root.iter() for child in parent}
    placemarks = root.findall(".//k:Placemark", NS)
    city_code = city_code_from_filename(filename)
    assets_by_key: dict[tuple[str, str], KmlAsset] = {}
    skipped = 0
    duplicates = 0

    for placemark in placemarks:
        original_name = (placemark.findtext("k:name", default="", namespaces=NS) or "").strip()
        if not original_name:
            original_name = f"sem_nome_{len(assets_by_key) + 1}"
        geom = _geometry(placemark)
        if geom is None or geom.is_empty:
            skipped += 1
            continue
        kind, asset_key = classify(original_name, geom.geom_type)
        folder_names: list[str] = []
        parent = parents.get(placemark)
        while parent is not None:
            if parent.tag == f"{{{KML_NS}}}Folder":
                folder_name = (parent.findtext("k:name", default="", namespaces=NS) or "").strip()
                if folder_name:
                    folder_names.append(folder_name)
            parent = parents.get(parent)
        folder_names.reverse()

        properties = {}
        description = placemark.findtext("k:description", namespaces=NS)
        if description:
            properties["description"] = description.strip()
        for data_item in placemark.findall(".//k:ExtendedData/k:Data", NS):
            key = data_item.attrib.get("name")
            value = data_item.findtext("k:value", namespaces=NS)
            if key:
                properties[key] = value
        properties.update({"original_name": original_name, "geometry_type": geom.geom_type})
        if kind == "cto":
            splitter_match = SPLITTER_MARKER.search(original_name)
            if splitter_match:
                properties["splitter_type"] = re.sub(r"\s+", " ", splitter_match.group(1).strip().upper()).replace(" ", " ").replace("/", "X")
        record = KmlAsset(
            city_code=_feature_city_code(city_code, asset_key),
            name=original_name,
            asset_key=asset_key,
            kind=kind,
            wkt=geom.wkt,
            source_filename=PurePosixPath(filename.replace("\\", "/")).name,
            folder_path=" / ".join(folder_names) or None,
            properties=properties,
        )
        key = (record.city_code, asset_key)
        if key in assets_by_key:
            duplicates += 1
        assets_by_key[key] = record

    assets = list(assets_by_key.values())
    counts = Counter(item.kind for item in assets)
    return assets, ImportResult(
        total_placemarks=len(placemarks),
        imported=len(assets),
        skipped_without_geometry=skipped,
        duplicate_keys_in_file=duplicates,
        kinds=dict(counts),
    )


def to_copy_row(asset: KmlAsset) -> tuple:
    return (
        asset.city_code,
        asset.name,
        asset.asset_key,
        asset.kind,
        asset.wkt,
        asset.source_filename,
        asset.folder_path,
        json.dumps(asset.properties, ensure_ascii=False),
    )
