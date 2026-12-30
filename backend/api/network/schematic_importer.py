from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any

from psycopg.types.json import Jsonb

try:
    import fitz  # PyMuPDF
except ImportError:  # pragma: no cover
    fitz = None  # type: ignore[assignment]


IDENTIFIER_RE = re.compile(
    r"\b((?:CTO|CEO|CEA|CAIXA|CX|POP)[-_][A-Z0-9_]+)\b",
    re.IGNORECASE,
)
CITY_CODE_RE = re.compile(
    r"(?:CTO|CEO|CEA|CAIXA|CX|POP)[-_]([A-Z]{2,6})(?:[_-]|$)",
    re.IGNORECASE,
)
ADDRESS_RE = re.compile(r"Endere[cç]o\s*:\s*([^\n]+)", re.IGNORECASE)
COORDS_RE = re.compile(
    r"Lat\.?\s*([-+]?\d+(?:[.,]\d+)?)\s*,?\s*(?:Lon|Long)\.?\s*([-+]?\d+(?:[.,]\d+)?)",
    re.IGNORECASE,
)
GENERATED_RE = re.compile(r"Gerado\s+em\s*:\s*([^\n]+)", re.IGNORECASE)
SPLITTER_RE = re.compile(
    r"(?:PLC\s*)?\(?\b(1\s*[:xX]\s*(?:2|4|8|16|32|64))\b\)?",
    re.IGNORECASE,
)
CABLE_RE = re.compile(
    r"\b((?:CTO|CEO|CEA|POP|CX)[-_][A-Z0-9_]+\s*/\s*(?:CTO|CEO|CEA|POP|CX)[-_][A-Z0-9_]+)\b",
    re.IGNORECASE,
)
CLIENT_LINE_RE = re.compile(r"\b([A-ZÀ-Ú]{2,}(?:\s+[A-ZÀ-Ú0-9.-]{2,}){1,5})\b")

ABNT_COLORS = {
    1: "Verde",
    2: "Amarelo",
    3: "Branco",
    4: "Azul",
    5: "Vermelho",
    6: "Violeta",
    7: "Marrom",
    8: "Rosa",
    9: "Preto",
    10: "Cinza",
    11: "Laranja",
    12: "Aqua",
}


@dataclass
class ParsedSchematic:
    identifier: str
    kind: str  # "cto" | "box" | "pop"
    city_code: str | None
    address: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    generated_at: str | None = None
    splitters: list[str] = field(default_factory=list)
    cables: list[str] = field(default_factory=list)
    clients: list[str] = field(default_factory=list)
    fiber_links: list[dict[str, Any]] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)


def _detect_kind(identifier: str, filename: str) -> str:
    probe = f"{identifier} {filename}".upper()
    if re.search(r"\bPOP[-_]", probe):
        return "pop"
    if re.search(r"\b(?:CEO|CEA|CAIXA|CX)[-_]", probe):
        return "box"
    return "cto"


def _normalize_splitter(raw: str) -> str:
    return re.sub(r"\s*[:xX]\s*", "x", raw.strip())


def _normalize_cable(raw: str) -> str:
    return re.sub(r"\s*/\s*", "/", raw.strip().upper())


def _extract_city_code(identifier: str, default_city_code: str | None) -> str | None:
    match = CITY_CODE_RE.search(identifier)
    if match:
        return match.group(1).upper()
    return default_city_code.upper() if default_city_code else None


def _rects_overlap(
    a: tuple[float, float, float, float],
    b: tuple[float, float, float, float],
) -> bool:
    ax0, ay0, ax1, ay1 = a
    bx0, by0, bx1, by1 = b
    ix = min(ax1, bx1) - max(ax0, bx0)
    iy = min(ay1, by1) - max(ay0, by0)
    if ix <= 1.5 or iy <= 1.5:
        return False
    area_a = max((ax1 - ax0) * (ay1 - ay0), 1.0)
    area_b = max((bx1 - bx0) * (by1 - by0), 1.0)
    return (ix * iy) / min(area_a, area_b) > 0.25


def _infer_vector_fiber_links(
    page: Any,
    cables: list[str],
    splitters: list[str],
    warnings: list[str],
) -> list[dict[str, Any]]:
    """Best-effort mapping using positioned fiber numbers and vector lines.

    Never invents connections: ambiguous or disconnected lines emit warnings.
    """
    if not cables:
        return []

    spans: list[dict[str, Any]] = []
    text_dict = page.get_text("dict")
    for block in text_dict.get("blocks", []):
        for line in block.get("lines", []):
            for span in line.get("spans", []):
                txt = (span.get("text") or "").strip()
                if txt.isdigit() and 1 <= int(txt) <= 144:
                    x0, y0, x1, y1 = span["bbox"]
                    spans.append(
                        {
                            "fiber": int(txt),
                            "x": (x0 + x1) / 2.0,
                            "y": (y0 + y1) / 2.0,
                        }
                    )

    if len(spans) < 2:
        warnings.append("Poucos rótulos numéricos de fibra encontrados para mapear fusões vetoriais.")
        return []

    drawings = page.get_drawings() or []
    segments: list[tuple[tuple[float, float], tuple[float, float]]] = []
    for drw in drawings:
        for item in drw.get("items", []):
            if item[0] == "l":
                p1, p2 = item[1], item[2]
                segments.append(((float(p1.x), float(p1.y)), (float(p2.x), float(p2.y))))

    if not segments:
        warnings.append("Nenhuma linha vetorial encontrada para confirmar ligações fibra a fibra.")
        return []

    left_cable = cables[0]
    right_cables = cables[1:]
    tol_pt = 10.0

    def _endpoint_near(pt: tuple[float, float], target: dict[str, Any]) -> bool:
        return abs(pt[0] - target["x"]) <= tol_pt and abs(pt[1] - target["y"]) <= tol_pt

    links: list[dict[str, Any]] = []
    seen: set[tuple[str, int, str, int]] = set()
    ambiguous = 0

    for p1, p2 in segments:
        if abs(p1[0] - p2[0]) < 15 and abs(p1[1] - p2[1]) < 15:
            continue
        m1 = [s for s in spans if _endpoint_near(p1, s)]
        m2 = [s for s in spans if _endpoint_near(p2, s)]
        if len(m1) == 1 and len(m2) == 1 and m1[0]["x"] != m2[0]["x"]:
            a, b = (m1[0], m2[0]) if m1[0]["x"] < m2[0]["x"] else (m2[0], m1[0])
            if right_cables:
                out_cable = right_cables[0]
                key = (left_cable, a["fiber"], out_cable, b["fiber"])
                if key not in seen:
                    seen.add(key)
                    links.append(
                        {
                            "incoming_cable": left_cable,
                            "incoming_fiber": a["fiber"],
                            "outgoing_cable": out_cable,
                            "outgoing_fiber": b["fiber"],
                            "description": "Inferido de linha vetorial direta no esquemático PDF",
                        }
                    )
        elif len(m1) > 1 or len(m2) > 1:
            ambiguous += 1

    if ambiguous:
        warnings.append(
            f"{ambiguous} segmento(s) vetorial(is) com múltiplos rótulos próximos foram ignorados por ambiguidade."
        )
    if not links:
        if splitters:
            warnings.append(
                "Ligações internas ao splitter não puderam ser confirmadas automaticamente apenas pelas linhas vetoriais."
            )
        else:
            warnings.append(
                "Nenhuma fusão fibra a fibra pôde ser confirmada com segurança a partir das posições vetoriais."
            )
    return links


def parse_schematic_pdf(
    pdf_bytes: bytes,
    filename: str,
    default_city_code: str | None = None,
) -> ParsedSchematic:
    if fitz is None:
        raise RuntimeError("PyMuPDF (pymupdf) não está instalado no ambiente.")

    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    try:
        if doc.page_count == 0:
            raise ValueError("PDF sem páginas.")
        full_text = "\n".join(page.get_text("text") or "" for page in doc)
        warnings: list[str] = []

        id_match = IDENTIFIER_RE.search(full_text) or IDENTIFIER_RE.search(filename)
        if not id_match:
            raise ValueError("Não foi possível identificar o código da CTO, caixa ou POP no PDF.")
        identifier = id_match.group(1).upper()
        kind = _detect_kind(identifier, filename)
        city_code = _extract_city_code(identifier, default_city_code)

        address_match = ADDRESS_RE.search(full_text)
        address = address_match.group(1).strip() if address_match else None

        lat = lon = None
        coords_match = COORDS_RE.search(full_text)
        if coords_match:
            lat = float(coords_match.group(1).replace(",", "."))
            lon = float(coords_match.group(2).replace(",", "."))
        else:
            warnings.append("Coordenadas (Lat./Long.) não encontradas no texto selecionável.")

        gen_match = GENERATED_RE.search(full_text)
        generated_at = gen_match.group(1).strip() if gen_match else None

        splitters = sorted({_normalize_splitter(m) for m in SPLITTER_RE.findall(full_text)})
        cables = sorted({_normalize_cable(m) for m in CABLE_RE.findall(full_text)})

        overlap_count = 0
        raw_clients: list[str] = []
        skip_words = (
            "ENDERE", "GERADO", "LAT.", "LONG.", "SPLITTER", "GEOSITE", "TELECOM",
            "CTO-", "CEO-", "CEA-", "POP-", "BRAZIL", "BRASIL",
        )
        for page in doc:
            blocks = page.get_text("blocks") or []
            bboxes = [
                (float(b[0]), float(b[1]), float(b[2]), float(b[3]))
                for b in blocks
                if len(b) >= 5 and str(b[4]).strip()
            ]
            for i in range(len(bboxes)):
                for j in range(i + 1, len(bboxes)):
                    if _rects_overlap(bboxes[i], bboxes[j]):
                        overlap_count += 1
            for b in blocks:
                if len(b) < 5:
                    continue
                txt = str(b[4]).strip()
                upper = txt.upper()
                if any(w in upper for w in skip_words):
                    continue
                for line in txt.splitlines():
                    cleaned = line.strip()
                    if 4 <= len(cleaned) <= 60 and CLIENT_LINE_RE.fullmatch(cleaned):
                        if cleaned.endswith(("...", "…")):
                            warnings.append(f"Possível nome truncado no PDF: {cleaned}")
                        raw_clients.append(cleaned)

        clients = list(dict.fromkeys(raw_clients))
        if overlap_count > 0:
            warnings.append(
                f"Detectadas {overlap_count} sobreposição(ões) de blocos de texto (clientes/portas podem exigir revisão manual)."
            )

        fiber_links = _infer_vector_fiber_links(doc[0], cables, splitters, warnings)
        return ParsedSchematic(
            identifier=identifier,
            kind=kind,
            city_code=city_code,
            address=address,
            latitude=lat,
            longitude=lon,
            generated_at=generated_at,
            splitters=splitters,
            cables=cables,
            clients=clients,
            fiber_links=fiber_links,
            warnings=warnings,
        )
    finally:
        doc.close()


def _upsert_cable_and_fiber(
    conn,
    city_code: str,
    cable_name: str,
    fiber_number: int,
) -> int:
    cable_row = conn.execute(
        """INSERT INTO network_cables (city_code, name)
           VALUES (%s, %s)
           ON CONFLICT (city_code, name) DO UPDATE SET name = EXCLUDED.name
           RETURNING id""",
        (city_code, cable_name),
    ).fetchone()
    cable_id = cable_row["id"]
    color = ABNT_COLORS.get(((fiber_number - 1) % 12) + 1)
    fiber_row = conn.execute(
        """INSERT INTO cable_fibers (cable_id, fiber_number, color)
           VALUES (%s, %s, %s)
           ON CONFLICT (cable_id, fiber_number) DO UPDATE SET
             color = COALESCE(cable_fibers.color, EXCLUDED.color)
           RETURNING id""",
        (cable_id, fiber_number, color),
    ).fetchone()
    return fiber_row["id"]


def import_schematic_pdf(
    conn,
    pdf_bytes: bytes,
    filename: str,
    default_city_code: str | None = None,
) -> dict[str, Any]:
    """Parse and persist a single Geosite vector schematic PDF in an isolated transaction."""
    counts = {"assets": 0, "ctos": 0, "boxes": 0, "cables": 0, "fiber_connections": 0}
    try:
        parsed = parse_schematic_pdf(pdf_bytes, filename, default_city_code=default_city_code)
    except Exception as exc:
        return {
            "filename": filename,
            "status": "error",
            "kind": None,
            "identifier": None,
            "city_code": default_city_code,
            "counts": counts,
            "warnings": [],
            "error": str(exc),
        }

    warnings = list(parsed.warnings)
    if not parsed.city_code:
        return {
            "filename": filename,
            "status": "error",
            "kind": parsed.kind,
            "identifier": parsed.identifier,
            "city_code": None,
            "counts": counts,
            "warnings": warnings,
            "error": "city_code não identificado no PDF nem informado como padrão.",
        }

    if parsed.latitude is None or parsed.longitude is None:
        return {
            "filename": filename,
            "status": "warning",
            "kind": parsed.kind,
            "identifier": parsed.identifier,
            "city_code": parsed.city_code,
            "counts": counts,
            "warnings": [*warnings, "Sem coordenadas válidas para persistir geometria SRID 4326."],
            "error": None,
        }

    asset_key = re.sub(
        r"^(?:CTO|CEO|CEA|CAIXA|CX|POP)[-_]",
        "",
        parsed.identifier,
        flags=re.IGNORECASE,
    )
    properties = {
        "source_type": "geosite_schematic_pdf",
        "address": parsed.address,
        "generated_at": parsed.generated_at,
        "splitters": parsed.splitters,
        "cables": parsed.cables,
        "clients_approx_count": len(parsed.clients),
        "clients_readable": parsed.clients[:50],
        "warnings": warnings,
    }

    try:
        with conn.transaction():
            asset = conn.execute(
                """INSERT INTO network_assets
                       (city_code, name, asset_key, kind, geom, source_filename, properties)
                   VALUES (%s, %s, %s, %s, ST_SetSRID(ST_MakePoint(%s, %s), 4326), %s, %s)
                   ON CONFLICT (city_code, asset_key) DO UPDATE SET
                       name = EXCLUDED.name,
                       kind = EXCLUDED.kind,
                       geom = EXCLUDED.geom,
                       source_filename = EXCLUDED.source_filename,
                       properties = COALESCE(network_assets.properties, '{}'::jsonb) || EXCLUDED.properties,
                       imported_at = now()
                   RETURNING id""",
                (
                    parsed.city_code,
                    parsed.identifier,
                    asset_key,
                    parsed.kind,
                    parsed.longitude,
                    parsed.latitude,
                    filename,
                    Jsonb(properties),
                ),
            ).fetchone()
            counts["assets"] += 1

            box_id: int | None = None
            if parsed.kind == "cto":
                splitter_value = parsed.splitters[0] if parsed.splitters else None
                conn.execute(
                    """INSERT INTO ctos (name, asset_id, splitter_type, customer_count)
                       VALUES (%s, %s, %s, %s)
                       ON CONFLICT (name) DO UPDATE SET
                           asset_id = EXCLUDED.asset_id,
                           splitter_type = COALESCE(EXCLUDED.splitter_type, ctos.splitter_type),
                           customer_count = COALESCE(EXCLUDED.customer_count, ctos.customer_count)""",
                    (
                        asset_key,
                        asset["id"],
                        splitter_value,
                        len(parsed.clients) if parsed.clients else None,
                    ),
                )
                counts["ctos"] += 1
            elif parsed.kind == "box":
                fusion_desc = f"Cabos: {', '.join(parsed.cables)}" if parsed.cables else None
                box_row = conn.execute(
                    """INSERT INTO boxes (city_code, name, asset_id, fusion_description)
                       VALUES (%s, %s, %s, %s)
                       ON CONFLICT (city_code, name) DO UPDATE SET
                           asset_id = EXCLUDED.asset_id,
                           fusion_description = COALESCE(boxes.fusion_description, EXCLUDED.fusion_description)
                       RETURNING id""",
                    (parsed.city_code, asset_key, asset["id"], fusion_desc),
                ).fetchone()
                box_id = box_row["id"]
                counts["boxes"] += 1

            for cable_name in parsed.cables:
                conn.execute(
                    """INSERT INTO network_cables (city_code, name)
                       VALUES (%s, %s)
                       ON CONFLICT (city_code, name) DO NOTHING""",
                    (parsed.city_code, cable_name),
                )
                counts["cables"] += 1

            if box_id is not None and parsed.fiber_links:
                for link in parsed.fiber_links:
                    in_fiber_id = _upsert_cable_and_fiber(
                        conn, parsed.city_code, link["incoming_cable"], link["incoming_fiber"]
                    )
                    out_fiber_id = _upsert_cable_and_fiber(
                        conn, parsed.city_code, link["outgoing_cable"], link["outgoing_fiber"]
                    )
                    conn.execute(
                        """INSERT INTO fiber_connections
                               (box_id, incoming_fiber_id, outgoing_fiber_id, description)
                           VALUES (%s, %s, %s, %s)
                           ON CONFLICT (box_id, incoming_fiber_id, outgoing_fiber_id) DO NOTHING""",
                        (box_id, in_fiber_id, out_fiber_id, link.get("description")),
                    )
                    counts["fiber_connections"] += 1
    except Exception as exc:
        return {
            "filename": filename,
            "status": "error",
            "kind": parsed.kind,
            "identifier": parsed.identifier,
            "city_code": parsed.city_code,
            "counts": counts,
            "warnings": warnings,
            "error": str(exc),
        }

    return {
        "filename": filename,
        "status": "warning" if warnings else "ok",
        "kind": parsed.kind,
        "identifier": parsed.identifier,
        "city_code": parsed.city_code,
        "counts": counts,
        "warnings": warnings,
        "error": None,
    }