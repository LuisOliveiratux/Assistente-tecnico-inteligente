from __future__ import annotations

import math
import re
from dataclasses import dataclass, field
from typing import Any

from psycopg.types.json import Jsonb

try:
    import pymupdf
except ImportError:  # pragma: no cover
    pymupdf = None  # type: ignore[assignment]


# O hífen só faz parte do código quando vem seguido de letras+dígitos (R33, CT13).
# Assim CTO-FSA-R33-CT13 é lido inteiro, mas o sufixo do nome do arquivo
# (CTO-ABC_R01_CT02-123456-01-01-2026) fica de fora.
IDENTIFIER_RE = re.compile(
    r"(?<![A-Z0-9])((?:CTO|CEO|CEA|CES|CAIXA|CX|POP)[-_][A-Z0-9_]+(?:-[A-Z]+\d+[A-Z0-9_]*)*)",
    re.IGNORECASE,
)
IDENTIFICATION_LINE_RE = re.compile(r"Identifica[cç][aã]o\s*:\s*([^\n]+)", re.IGNORECASE)
PREFIX_RE = re.compile(r"^(?:CTO|CEO|CEA|CAIXA|CX|POP)[-_]", re.IGNORECASE)
CITY_CODE_RE = re.compile(r"^(?:(?:CTO|CEO|CEA|CES|CAIXA|CX|POP)[-_])?([A-Z]{2,6})[_-]", re.IGNORECASE)
HYPHENATED_CTO_RE = re.compile(r"^([A-Z0-9]+)[-_](R\d+(?:[-_]?[A-Z])?)[-_](CT\d+)$", re.IGNORECASE)
ADDRESS_RE = re.compile(r"Endere[cç]o\s*:\s*([^\n]+)", re.IGNORECASE)
COORDS_RE = re.compile(
    r"Lat\.?\s*([-+]?\d+(?:[.,]\d+)?)\s*,?\s*(?:Lon|Long)\.?\s*([-+]?\d+(?:[.,]\d+)?)",
    re.IGNORECASE,
)
GENERATED_RE = re.compile(r"Gerado\s+em\s*:\s*([^\n]+)", re.IGNORECASE)
SPLITTER_LABEL_RE = re.compile(r"^(.*?)\s*\(\s*1\s*[:xX/]\s*(\d+)\s*\)$")
CLIENT_RE = re.compile(r"^(\d{3,})\s*-\s*(.+)$")

FIBERS_PER_TUBE = 12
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

# Largura, em pontos, da faixa cinza do cabo na escala de referência do Geosite.
# O desenho é redimensionado para caber na página, então toda tolerância é relativa a ela.
_REFERENCE_CABLE_WIDTH = 14.9


@dataclass
class SplitterInfo:
    name: str
    ratio: str
    input_cable: str | None = None
    input_fiber: int | None = None


@dataclass
class ParsedSchematic:
    identifier: str
    kind: str  # "cto" | "box" | "pop"
    asset_key: str
    city_code: str | None
    address: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    generated_at: str | None = None
    cables: dict[str, list[int]] = field(default_factory=dict)
    splitters: list[SplitterInfo] = field(default_factory=list)
    fiber_links: list[dict[str, Any]] = field(default_factory=list)
    ports: list[dict[str, Any]] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)


def _identify(full_text: str, filename: str) -> str:
    line = IDENTIFICATION_LINE_RE.search(full_text)
    if line:
        return line.group(1).strip()
    match = IDENTIFIER_RE.search(full_text) or IDENTIFIER_RE.search(filename)
    if not match:
        raise ValueError("Não foi possível identificar o código da CTO, caixa ou POP no PDF.")
    return match.group(1)


def _detect_kind(identifier: str) -> str:
    upper = identifier.upper()
    if upper.startswith(("POP-", "POP_")):
        return "pop"
    if upper.startswith(("CEO", "CEA", "CES", "CAIXA", "CX")):
        return "box"
    if upper.startswith("CTO") or re.search(r"[-_]CT\d+", upper):
        return "cto"
    return "box"


def _asset_key(identifier: str, kind: str) -> str:
    """Mesma chave usada na importação do KML, para atualizar o mesmo elemento."""
    key = PREFIX_RE.sub("", identifier.strip())
    if kind != "cto":
        return key
    match = HYPHENATED_CTO_RE.match(key)
    return ("_".join(match.groups()) if match else key).upper()


def _center(rect) -> tuple[float, float]:
    return (rect[0] + rect[2]) / 2, (rect[1] + rect[3]) / 2


def _contains(rect, point, margin: float = 0.0) -> bool:
    return (
        rect[0] - margin <= point[0] <= rect[2] + margin
        and rect[1] - margin <= point[1] <= rect[3] + margin
    )


def _close_to(color, target, tolerance: float = 0.04) -> bool:
    return color is not None and all(abs(a - b) <= tolerance for a, b in zip(color, target, strict=True))


def _is_rect(drawing) -> bool:
    return len(drawing["items"]) == 1 and drawing["items"][0][0] == "re"


def _path_points(drawing) -> list[tuple[float, float]]:
    """Pontos de uma linha contínua; vazio quando o desenho tem partes separadas."""
    points: list[tuple[float, float]] = []
    for item in drawing["items"]:
        if item[0] not in ("l", "c"):
            return []
        start, end = item[1], item[-1]
        if points and math.dist(points[-1], (start.x, start.y)) > 0.5:
            return []
        if not points:
            points.append((start.x, start.y))
        points.append((end.x, end.y))
    return points


def _distance_to_path(point, points) -> float:
    best = math.inf
    for (x1, y1), (x2, y2) in zip(points, points[1:]):
        length = (x2 - x1) ** 2 + (y2 - y1) ** 2
        t = 0.0 if length == 0 else max(0.0, min(1.0, ((point[0] - x1) * (x2 - x1) + (point[1] - y1) * (y2 - y1)) / length))
        best = min(best, math.dist(point, (x1 + t * (x2 - x1), y1 + t * (y2 - y1))))
    return best


def _normalize_cable(raw: str) -> str:
    return re.sub(r"\s*/\s*", "/", raw.strip())


def _read_diagram(page: Any, parsed: ParsedSchematic) -> None:
    """Lê cabos, fibras, splitters, clientes e as linhas que os ligam.

    Só registra uma ligação quando as duas pontas da linha encostam em um
    terminal conhecido; o resto vira aviso, nunca uma conexão suposta.
    """
    warnings = parsed.warnings
    texts = [
        ("".join(span["text"] for span in line["spans"]).strip(), line["bbox"])
        for block in page.get_text("dict")["blocks"]
        for line in block.get("lines", [])
    ]
    texts = [(text, bbox) for text, bbox in texts if text]
    drawings = page.get_drawings()

    sheaths = [
        d["rect"] for d in drawings
        if _is_rect(d) and _close_to(d.get("fill"), (0.67, 0.67, 0.67)) and d["rect"].height > d["rect"].width * 1.5
    ]
    if not sheaths:
        warnings.append("Nenhum cabo reconhecido no desenho; fusões não foram extraídas.")
        return
    unit = min(r.width for r in sheaths) / _REFERENCE_CABLE_WIDTH
    snap = 2.5 * unit

    # terminal -> posição na página
    terminals: dict[tuple, tuple[float, float]] = {}

    fiber_rects = [
        d["rect"] for d in drawings
        if _is_rect(d) and d.get("fill") is not None
        and 6 * unit < d["rect"].width < 13 * unit and 1.2 * unit < d["rect"].height < 4 * unit
    ]
    tube_rects = [
        d["rect"] for d in drawings
        if _is_rect(d) and _close_to(d.get("fill"), (1, 1, 1)) and d["rect"].width > 6 * unit and d["rect"].height > 6 * unit
    ]
    digits = [(int(text), _center(bbox)) for text, bbox in texts if text.isdigit()]

    for sheath in sheaths:
        labels = [_normalize_cable(text) for text, bbox in texts if _contains(sheath, _center(bbox), unit)]
        name = next((label for label in labels if "/" in label), None)
        if name is None or name.endswith(("...", "…")):
            warnings.append("Um cabo do desenho está sem nome completo e foi ignorado.")
            continue
        middle = _center(sheath)
        fibers: dict[int, tuple[float, float]] = {}
        repeated = False
        for rect in fiber_rects:
            cx, cy = _center(rect)
            if not (sheath.y0 <= cy <= sheath.y1 and abs(cx - middle[0]) < 45 * unit):
                continue
            near = [
                (abs(dy - cy), number) for number, (dx, dy) in digits
                if abs(dx - cx) < 14 * unit and abs(dy - cy) < 5 * unit
            ]
            if not near:
                continue
            number = min(near)[1]
            tube = next(
                (
                    value for value, point in digits for box in tube_rects
                    if _contains(box, point) and box.y0 <= cy <= box.y1
                    and (abs(box.x0 - sheath.x1) < unit or abs(box.x1 - sheath.x0) < unit)
                ),
                1,
            )
            if tube > 1 and number <= FIBERS_PER_TUBE:
                number += (tube - 1) * FIBERS_PER_TUBE
            repeated = repeated or number in fibers
            fibers[number] = (rect.x1 if cx > middle[0] else rect.x0, cy)
        if repeated or not fibers or name in parsed.cables:
            warnings.append(f"Não foi possível ler a numeração das fibras do cabo {name}.")
            continue
        if max(fibers) > FIBERS_PER_TUBE:
            warnings.append(f"Cabo {name} tem mais de um tubo; confira a numeração das fibras.")
        parsed.cables[name] = sorted(fibers)
        for number, point in fibers.items():
            terminals[("fiber", name, number)] = point

    circles = [
        (d, _center(d["rect"])) for d in drawings
        if d["type"] == "fs" and all(item[0] == "c" for item in d["items"])
        and d["rect"].width < 8 * unit and abs(d["rect"].width - d["rect"].height) < unit
    ]
    markers = [
        (point, "ponto preto" if _close_to(d["fill"], (0, 0, 0)) else "ponto branco")
        for d, point in circles
        if _close_to(d["fill"], (0, 0, 0)) or _close_to(d["fill"], (1, 1, 1))
    ]

    # Splitters: polígono colorido logo acima do rótulo "NOME (1:N)".
    for text, bbox in texts:
        label = SPLITTER_LABEL_RE.match(text)
        if not label:
            continue
        lx = _center(bbox)[0]
        shapes = [
            d["rect"] for d in drawings
            if d["type"] == "fs" and not _is_rect(d) and not _close_to(d.get("fill"), (1, 1, 1))
            and d["rect"].width > 12 * unit
            and abs(_center(d["rect"])[0] - lx) < 15 * unit and -2 * unit < bbox[1] - d["rect"].y1 < 20 * unit
        ]
        ratio = f"1x{label.group(2)}"
        name = label.group(1).strip() or f"Splitter {len(parsed.splitters) + 1}"
        if any(item.name == name for item in parsed.splitters):
            name = f"{name} #{len(parsed.splitters) + 1}"
        parsed.splitters.append(SplitterInfo(name, ratio))
        if not shapes:
            warnings.append(f"Splitter {name} ({ratio}) sem desenho reconhecido.")
            continue
        shape = shapes[0]
        sides = [
            sorted(
                (p for _, p in circles if abs(p[0] - x) < snap and shape.y0 - snap <= p[1] <= shape.y1 + snap),
                key=lambda p: p[1],
            )
            for x in (shape.x0, shape.x1)
        ]
        inputs, outputs = sorted(sides, key=len)
        if len(inputs) != 1 or len(outputs) != int(label.group(2)):
            warnings.append(f"Splitter {name} ({ratio}): terminais do desenho não conferem com a razão.")
            continue
        terminals[("in", name)] = inputs[0]
        for port, point in enumerate(outputs, 1):
            terminals[("out", name, port)] = point

    client_boxes = [
        d["rect"] for d in drawings
        if d["type"] == "fs" and not _is_rect(d) and _close_to(d.get("fill"), (1, 1, 1)) and d["rect"].width > 40 * unit
    ]
    for text, bbox in texts:
        if not CLIENT_RE.match(text):
            continue
        # As caixas se sobrepõem no desenho; o texto é sempre centralizado na sua.
        box = min(client_boxes, key=lambda r: math.dist(_center(r), _center(bbox)), default=None)
        if box is None or math.dist(_center(box), _center(bbox)) > 6 * unit:
            warnings.append("Um cliente do desenho não pôde ser associado a uma porta.")
            continue
        terminals[("client", text)] = (box.x0, _center(box)[1])

    def snap_to(point) -> tuple | None:
        terminal = min(terminals, key=lambda key: math.dist(terminals[key], point), default=None)
        return terminal if terminal and math.dist(terminals[terminal], point) <= snap else None

    edges: dict[tuple[tuple, tuple], str] = {}
    loose = 0
    for drawing in drawings:
        if drawing["type"] != "s":
            continue
        points = _path_points(drawing)
        if len(points) < 2:
            continue
        a, b = snap_to(points[0]), snap_to(points[-1])
        if a is None and b is None:
            continue
        if a is None or b is None or a == b:
            loose += 1
            continue
        # Entrada de splitter e cliente sempre recebem; saída de splitter sempre envia.
        if a[0] in ("in", "client") or b[0] == "out":
            a, b = b, a
        if a[0] not in ("fiber", "out") or b[0] not in ("fiber", "in", "client"):
            loose += 1
            continue
        marker = next((kind for point, kind in markers if _distance_to_path(point, points) < unit), "sem marcador")
        edges[(a, b)] = marker
    if loose:
        warnings.append(f"{loose} linha(s) do desenho sem as duas pontas identificadas foram ignoradas.")

    feeding = {b[1]: a for a, b in edges if b[0] == "in"}

    def upstream(terminal) -> tuple[tuple | None, list[str]]:
        """Fibra de origem do terminal e os splitters atravessados até ele."""
        crossed: list[str] = []
        while terminal is not None and terminal[0] == "out":
            info = next(item for item in parsed.splitters if item.name == terminal[1])
            step = f"splitter {info.ratio} porta {terminal[2]}"
            if len(crossed) > len(parsed.splitters):
                return None, crossed
            crossed.insert(0, step)
            terminal = feeding.get(terminal[1])
        return terminal, crossed

    for info in parsed.splitters:
        origin, _ = upstream(feeding.get(info.name))
        if origin:
            _, info.input_cable, info.input_fiber = origin
        elif ("in", info.name) in terminals:
            warnings.append(f"Splitter {info.name}: fibra de entrada não identificada.")

    for (a, b), marker in edges.items():
        if b[0] == "client":
            if a[0] != "out":
                warnings.append("Cliente ligado direto em uma fibra; a porta não foi registrada.")
                continue
            code, label = CLIENT_RE.match(b[1]).groups()
            parsed.ports.append({"splitter": a[1], "port": a[2], "customer_code": code, "customer_label": label.strip()})
        elif b[0] == "fiber":
            origin, crossed = upstream(a)
            if origin is None:
                warnings.append(f"Fibra {b[2]} de {b[1]}: origem não identificada.")
                continue
            parsed.fiber_links.append({
                "incoming_cable": origin[1],
                "incoming_fiber": origin[2],
                "outgoing_cable": b[1],
                "outgoing_fiber": b[2],
                "via_splitter": " > ".join(crossed) or None,
                "description": f"Esquemático PDF, linha com {marker}" if marker != "sem marcador" else "Esquemático PDF, linha sem marcador",
            })
    parsed.fiber_links.sort(key=lambda x: (x["incoming_cable"], x["incoming_fiber"], x["outgoing_cable"], x["outgoing_fiber"]))
    parsed.ports.sort(key=lambda x: (x["splitter"], x["port"]))


def parse_schematic_pdf(pdf_bytes: bytes, filename: str, default_city_code: str | None = None) -> ParsedSchematic:
    if pymupdf is None:
        raise RuntimeError("PyMuPDF (pymupdf) não está instalado no ambiente.")

    with pymupdf.open(stream=pdf_bytes, filetype="pdf") as doc:
        if doc.page_count == 0:
            raise ValueError("PDF sem páginas.")
        full_text = "\n".join(page.get_text("text") for page in doc)
        identifier = _identify(full_text, filename)
        kind = _detect_kind(identifier)
        city = CITY_CODE_RE.match(identifier)
        parsed = ParsedSchematic(
            identifier=identifier,
            kind=kind,
            asset_key=_asset_key(identifier, kind),
            city_code=city.group(1).upper() if city else (default_city_code or "").upper() or None,
        )
        if match := ADDRESS_RE.search(full_text):
            parsed.address = match.group(1).strip()
        if match := GENERATED_RE.search(full_text):
            parsed.generated_at = match.group(1).strip()
        if match := COORDS_RE.search(full_text):
            parsed.latitude, parsed.longitude = (float(value.replace(",", ".")) for value in match.groups())
        if doc.page_count > 1:
            parsed.warnings.append("O PDF tem mais de uma página; só o desenho da primeira foi lido.")
        _read_diagram(doc[0], parsed)
        return parsed


def _upsert_cable(conn, city_code: str, name: str, fiber_count: int | None = None) -> int:
    """Reaproveita o cabo já cadastrado ou a rota do KML com o mesmo nome."""
    row = conn.execute(
        "SELECT id FROM network_cables WHERE city_code=%s AND upper(name)=upper(%s) ORDER BY id LIMIT 1",
        (city_code, name),
    ).fetchone()
    route = conn.execute(
        """SELECT id, asset_key FROM network_assets
           WHERE city_code=%s AND upper(asset_key)=upper(%s) AND kind IN ('cable','route') ORDER BY id LIMIT 1""",
        (city_code, name),
    ).fetchone()
    if row is None:
        row = conn.execute(
            """INSERT INTO network_cables (city_code, name) VALUES (%s, %s)
               ON CONFLICT (city_code, name) DO UPDATE SET name=EXCLUDED.name RETURNING id""",
            (city_code, route["asset_key"] if route else name),
        ).fetchone()
    conn.execute(
        """UPDATE network_cables SET
             asset_id=COALESCE(asset_id, CASE WHEN NOT EXISTS
               (SELECT 1 FROM network_cables other WHERE other.asset_id=%s) THEN %s::bigint END),
             fiber_count=COALESCE(fiber_count, %s)
           WHERE id=%s""",
        (route["id"] if route else None, route["id"] if route else None, fiber_count, row["id"]),
    )
    return row["id"]


def _upsert_fiber(conn, cable_id: int, number: int) -> int:
    return conn.execute(
        """INSERT INTO cable_fibers (cable_id, fiber_number, color) VALUES (%s, %s, %s)
           ON CONFLICT (cable_id, fiber_number) DO UPDATE SET color=COALESCE(cable_fibers.color, EXCLUDED.color)
           RETURNING id""",
        (cable_id, number, ABNT_COLORS[(number - 1) % FIBERS_PER_TUBE + 1]),
    ).fetchone()["id"]


def _persist(conn, parsed: ParsedSchematic, filename: str) -> dict[str, int]:
    counts = {"assets": 1, "ctos": 0, "boxes": 0, "cables": 0, "fiber_connections": 0, "customer_ports": 0}
    city, key = parsed.city_code, parsed.asset_key
    # No KML a caixa pode ter o splitter no nome ("ABC_R01_CD/PLC 1X8").
    existing = conn.execute(
        """SELECT asset_key FROM network_assets
           WHERE city_code=%s AND kind=%s AND split_part(upper(asset_key), '/PLC', 1)=upper(%s)
           ORDER BY (upper(asset_key)=upper(%s)) DESC, id LIMIT 1""",
        (city, parsed.kind, key, key),
    ).fetchone()
    if existing:
        key = existing["asset_key"]

    properties = {
        "source_type": "geosite_schematic_pdf",
        "address": parsed.address,
        "generated_at": parsed.generated_at,
        "splitters": [f"{item.name} ({item.ratio})" for item in parsed.splitters],
        "cables": list(parsed.cables),
        "warnings": parsed.warnings,
    }
    asset_id = conn.execute(
        """INSERT INTO network_assets (city_code, name, asset_key, kind, geom, source_filename, properties)
           VALUES (%s, %s, %s, %s, ST_SetSRID(ST_MakePoint(%s, %s), 4326), %s, %s)
           ON CONFLICT (city_code, asset_key) DO UPDATE SET
               name=EXCLUDED.name, kind=EXCLUDED.kind, geom=EXCLUDED.geom,
               source_filename=EXCLUDED.source_filename,
               properties=network_assets.properties || EXCLUDED.properties, imported_at=now()
           RETURNING id""",
        (city, parsed.identifier, key, parsed.kind, parsed.longitude, parsed.latitude, filename, Jsonb(properties)),
    ).fetchone()["id"]

    cable_ids = {
        name: _upsert_cable(conn, city, name, len(numbers)) for name, numbers in parsed.cables.items()
    }
    counts["cables"] = len(cable_ids)
    fiber_ids = {
        (name, number): _upsert_fiber(conn, cable_ids[name], number)
        for name, numbers in parsed.cables.items() for number in numbers
    }

    owner_column, owner = None, None
    if parsed.kind == "cto":
        owner_column, owner = "cto_name", key
        splitter = parsed.splitters[0] if parsed.splitters else None
        read_ports = splitter is not None and splitter.input_fiber is not None
        conn.execute(
            """INSERT INTO ctos (name, asset_id, splitter_type, customer_count, feeder_cable_id, feeder_fiber_number)
               VALUES (%s, %s, %s, %s, %s, %s)
               ON CONFLICT (name) DO UPDATE SET
                   asset_id=EXCLUDED.asset_id,
                   splitter_type=COALESCE(EXCLUDED.splitter_type, ctos.splitter_type),
                   customer_count=COALESCE(EXCLUDED.customer_count, ctos.customer_count),
                   feeder_cable_id=COALESCE(EXCLUDED.feeder_cable_id, ctos.feeder_cable_id),
                   feeder_fiber_number=CASE WHEN EXCLUDED.feeder_cable_id IS NULL
                       THEN ctos.feeder_fiber_number ELSE EXCLUDED.feeder_fiber_number END""",
            (
                key, asset_id, splitter.ratio if splitter else None,
                len(parsed.ports) if read_ports or parsed.ports else None,
                cable_ids[splitter.input_cable] if read_ports else None,
                splitter.input_fiber if read_ports else None,
            ),
        )
        counts["ctos"] = 1
        if read_ports or parsed.ports:
            conn.execute("DELETE FROM cto_ports WHERE cto_name=%s", (key,))
            for port in parsed.ports:
                conn.execute(
                    """INSERT INTO cto_ports (cto_name, splitter, port, customer_code, customer_label)
                       VALUES (%s, %s, %s, %s, %s)""",
                    (key, port["splitter"], port["port"], port["customer_code"], port["customer_label"]),
                )
            counts["customer_ports"] = len(parsed.ports)
    elif parsed.kind == "box":
        owner_column = "box_id"
        owner = conn.execute(
            """INSERT INTO boxes (city_code, name, asset_id) VALUES (%s, %s, %s)
               ON CONFLICT (city_code, name) DO UPDATE SET asset_id=EXCLUDED.asset_id RETURNING id""",
            (city, key, asset_id),
        ).fetchone()["id"]
        counts["boxes"] = 1

    if owner_column and parsed.fiber_links:
        # O PDF é o retrato completo do elemento: troca o que veio de um PDF
        # anterior e preserva o que foi cadastrado à mão ou por planilha.
        conn.execute(f"DELETE FROM fiber_connections WHERE {owner_column}=%s AND source='schematic_pdf'", (owner,))
        for link in parsed.fiber_links:
            cursor = conn.execute(
                f"""INSERT INTO fiber_connections
                        ({owner_column}, incoming_fiber_id, outgoing_fiber_id, via_splitter, description, source)
                    VALUES (%s, %s, %s, %s, %s, 'schematic_pdf') ON CONFLICT DO NOTHING""",
                (
                    owner,
                    fiber_ids[(link["incoming_cable"], link["incoming_fiber"])],
                    fiber_ids[(link["outgoing_cable"], link["outgoing_fiber"])],
                    link["via_splitter"], link["description"],
                ),
            )
            counts["fiber_connections"] += cursor.rowcount
    return counts


def import_schematic_pdf(
    conn,
    pdf_bytes: bytes,
    filename: str,
    default_city_code: str | None = None,
) -> dict[str, Any]:
    """Lê e grava um esquemático vetorial do Geosite em uma transação própria."""
    result: dict[str, Any] = {
        "filename": filename, "status": "error", "kind": None, "identifier": None,
        "city_code": default_city_code, "counts": {}, "warnings": [], "error": None,
    }
    try:
        parsed = parse_schematic_pdf(pdf_bytes, filename, default_city_code=default_city_code)
    except Exception as exc:
        return {**result, "error": str(exc)}

    result.update(
        kind=parsed.kind, identifier=parsed.identifier, city_code=parsed.city_code, warnings=parsed.warnings,
    )
    if not parsed.city_code:
        return {**result, "error": "city_code não identificado no PDF nem informado como padrão."}
    if parsed.latitude is None or parsed.longitude is None:
        parsed.warnings.append("Coordenadas não encontradas no PDF; nada foi gravado.")
        return {**result, "status": "warning"}
    try:
        with conn.transaction():
            counts = _persist(conn, parsed, filename)
    except Exception as exc:
        return {**result, "error": str(exc)}
    return {**result, "status": "warning" if parsed.warnings else "ok", "counts": counts}
