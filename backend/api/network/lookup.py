"""Busca de elementos da rede por nome e contexto da rede para o assistente."""
from __future__ import annotations

import re
import unicodedata

from api.db import connection

MAX_ELEMENTS_IN_DETAIL = 4
MAX_ELEMENTS_LISTED = 20
MAX_CONTEXT_CHARS = 3500

_ACCENTS_FROM = "ÁÀÂÃÄÉÈÊËÍÌÎÓÒÔÕÖÚÙÛÜÇáàâãäéèêëíìîóòôõöúùûüç"
_ACCENTS_TO = "AAAAAEEEEIIIOOOOOUUUUCAAAAAEEEEIIIOOOOOUUUUC"
_ELEMENT_PREFIX = r"(?:CTO|CEO|CEA|CES|CAIXA)"


def _plain(text: str) -> str:
    decomposed = unicodedata.normalize("NFKD", text)
    return "".join(char for char in decomposed if not unicodedata.combining(char)).upper()


def search_key(text: str) -> str:
    """'CTO-FSA_R574_CT01', 'fsa r574 ct01' e 'FSA-R574-CT01' viram 'FSAR574CT01'."""
    plain = _plain(text).strip()
    without_prefix = re.sub(rf"^{_ELEMENT_PREFIX}(?:[\s_-]+|$)", "", plain)
    return re.sub(r"[^A-Z0-9]", "", without_prefix)


def name_filter(column: str, text: str) -> tuple[str, list[str]]:
    """Condição SQL que ignora caixa, acento, separador e o prefixo CTO-/CEO-."""
    key = search_key(text)
    if not key:
        return "TRUE", []
    normalized = (
        f"regexp_replace(upper(translate({column}, '{_ACCENTS_FROM}', '{_ACCENTS_TO}')), '[^A-Z0-9]', '', 'g')"
    )
    return f"position(%s in {normalized}) > 0", [key]


# --- Interpretação da pergunta -------------------------------------------------

_CODE_RE = re.compile(r"(?<![A-Z0-9])[A-Z][A-Z0-9]*(?:[_-][A-Z0-9.]+)+")
_RAMAL_CTO_RE = re.compile(r"\b(?:RAMAL\s*|R)0*(\d+)(?:_?([A-Z]))?[\s,_-]+(?:CTO|CT)[\s_-]*0*(\d+)\b")
_CTO_RAMAL_RE = re.compile(r"\b(?:CTO|CT)[\s_-]*0*(\d+)[\s,]+(?:(?:DO|DE|NO)\s+)?(?:RAMAL\s*|R)0*(\d+)(?:_?([A-Z]))?\b")
_RAMAL_RE = re.compile(r"\b(?:RAMAL\s*|R)0*(\d+)(?:_?([A-Z]))?\b")
# "EM 54" só vale depois de "caixa": sozinho, "em 28" é português comum.
_BOX_RE = re.compile(r"\b(?:(?:CAIXA|CEO|CEA|CES)[\s_-]+(?:EM|CD)[\s_-]?|(?:EM|CD)[_-]?)(\d+)\b")
_NETWORK_CODE_RE = re.compile(r"(?:^|[_-])(?:R|EM|CT|CD|DT|AL)\d")


def _part_pattern(part: str) -> str:
    """Trecho do nome com zeros à esquerda opcionais: CT1 encontra CT01."""
    match = re.fullmatch(r"([A-Z]*)0*(\d+)([A-Z]?)", part)
    if not match:
        return re.escape(part)
    letters, number, suffix = match.groups()
    return f"{letters}0*{number}" + (f"_?{suffix}" if suffix else "")


def _name_pattern(parts: list[str]) -> str:
    return r"(^|[^A-Z0-9])" + "[^A-Z0-9]+".join(_part_pattern(part) for part in parts) + r"($|[^A-Z0-9])"


def parse_references(question: str) -> list[tuple[str, str]]:
    """Elementos citados na pergunta, como (texto para exibir, regex sobre o nome)."""
    text = _plain(question)
    found: dict[str, str] = {}

    def take(match: re.Match, label: str, parts: list[str]) -> None:
        nonlocal text
        found.setdefault(label, _name_pattern(parts))
        text = text[: match.start()] + " " * (match.end() - match.start()) + text[match.end():]

    for match in list(_CODE_RE.finditer(text)):
        code = match.group(0).rstrip(".")
        parts = [part for part in re.split(r"[_-]", re.sub(rf"^{_ELEMENT_PREFIX}[_-]", "", code)) if part]
        if parts and _NETWORK_CODE_RE.search("_" + "_".join(parts)):
            take(match, "_".join(parts), parts)
    for match in list(_RAMAL_CTO_RE.finditer(text)):
        ramal, suffix, cto = match.groups()
        take(match, f"CTO {cto} do ramal {ramal}{suffix or ''}", [f"R{ramal}{suffix or ''}", f"CT{cto}"])
    for match in list(_CTO_RAMAL_RE.finditer(text)):
        cto, ramal, suffix = match.groups()
        take(match, f"CTO {cto} do ramal {ramal}{suffix or ''}", [f"R{ramal}{suffix or ''}", f"CT{cto}"])
    for match in list(_RAMAL_RE.finditer(text)):
        ramal, suffix = match.groups()
        take(match, f"ramal {ramal}{suffix or ''}", [f"R{ramal}{suffix or ''}"])
    for match in list(_BOX_RE.finditer(text)):
        code = ("CD" if "CD" in match.group(0) else "EM") + match.group(1)
        take(match, code, [code])
    return list(found.items())


def _cities_in(question: str, known: set[str]) -> list[str]:
    # Só siglas em maiúsculas: "SA" ou "RET" em minúsculas podem ser palavras comuns.
    return sorted({word for word in re.findall(r"\b[A-Z]{2,6}\b", question) if word in known})


# --- Consulta ------------------------------------------------------------------

def element_connections(conn, *, cto_name: str | None = None, box_id: int | None = None) -> list[dict]:
    """Fusões registradas em uma CTO ou em uma caixa."""
    column, value = ("cto_name", cto_name) if cto_name is not None else ("box_id", box_id)
    return conn.execute(
        f"""SELECT fc.id, incoming_cable.name AS incoming_cable, incoming.fiber_number AS incoming_fiber_number,
                  incoming.color AS incoming_color, outgoing_cable.name AS outgoing_cable,
                  outgoing.fiber_number AS outgoing_fiber_number, outgoing.color AS outgoing_color,
                  fc.loss_db, fc.via_splitter, fc.description, fc.source
           FROM fiber_connections fc
           JOIN cable_fibers incoming ON incoming.id=fc.incoming_fiber_id
           JOIN network_cables incoming_cable ON incoming_cable.id=incoming.cable_id
           JOIN cable_fibers outgoing ON outgoing.id=fc.outgoing_fiber_id
           JOIN network_cables outgoing_cable ON outgoing_cable.id=outgoing.cable_id
           WHERE fc.{column}=%s
           ORDER BY incoming_cable.name, incoming.fiber_number, outgoing_cable.name, outgoing.fiber_number""",
        (value,),
    ).fetchall()


def cto_ports(conn, name: str) -> list[dict]:
    return conn.execute(
        "SELECT splitter, port, customer_code, customer_label FROM cto_ports WHERE cto_name=%s ORDER BY splitter, port",
        (name,),
    ).fetchall()


_ELEMENTS_SQL = """
    SELECT a.kind, a.city_code, a.asset_key AS name, a.properties->>'address' AS address,
           round(ST_Y(ST_PointOnSurface(a.geom))::numeric, 6) AS lat,
           round(ST_X(ST_PointOnSurface(a.geom))::numeric, 6) AS lon,
           CASE WHEN ST_Dimension(a.geom)=1 THEN round(ST_Length(a.geom::geography)) END AS length_m,
           c.splitter_type, c.customer_count, c.feeder_fiber_number, c.signal_dbm, c.signal_updated_at,
           cable.name AS feeder_cable, fiber.color AS feeder_color,
           b.id AS box_id, b.fusion_description,
           count(*) OVER () AS total
    FROM network_assets a
    LEFT JOIN ctos c ON c.asset_id=a.id
    LEFT JOIN network_cables cable ON cable.id=c.feeder_cable_id
    LEFT JOIN cable_fibers fiber ON fiber.cable_id=c.feeder_cable_id AND fiber.fiber_number=c.feeder_fiber_number
    LEFT JOIN boxes b ON b.asset_id=a.id
    WHERE a.kind = ANY(%s) AND upper(a.asset_key) ~ %s AND (%s::text[] IS NULL OR a.city_code = ANY(%s))
    ORDER BY array_position(ARRAY['cto','box','pop','cable','route'], a.kind), a.city_code, a.asset_key
    LIMIT %s"""

_KIND_LABEL = {"cto": "CTO", "box": "Caixa", "pop": "POP", "cable": "Cabo", "route": "Cabo"}


def _compact_connections(rows: list[dict]) -> list[str]:
    grouped: dict[tuple, list[str]] = {}
    for row in rows:
        key = (row["incoming_cable"], row["outgoing_cable"])
        entry = f"{row['incoming_fiber_number']} ({row['incoming_color'] or 'cor não informada'})"
        if row["outgoing_fiber_number"] != row["incoming_fiber_number"] or row["incoming_color"] != row["outgoing_color"]:
            entry += f" com {row['outgoing_fiber_number']} ({row['outgoing_color'] or 'cor não informada'})"
        if row["via_splitter"]:
            entry += f" via {row['via_splitter']}"
        if row["loss_db"] is not None:
            entry += f" {row['loss_db']} dB"
        grouped.setdefault(key, []).append(entry)
    return [f"  do cabo {a} para o cabo {b}: fibras {', '.join(items)}" for (a, b), items in grouped.items()]


def _describe(conn, item: dict) -> str:
    title = f"{_KIND_LABEL[item['kind']]} {item['name']} (cidade {item['city_code']})"
    if item["kind"] in ("cable", "route"):
        return f"{title}: {item['length_m']} m de traçado no mapa"
    lines = [title, f"- Localização: {item['lat']}, {item['lon']}"]
    if item["address"]:
        lines.append(f"- Endereço: {item['address']}")
    if item["kind"] == "cto":
        feeder = "não cadastrada"
        if item["feeder_cable"]:
            feeder = f"fibra {item['feeder_fiber_number']} ({item['feeder_color'] or 'cor não informada'}) do cabo {item['feeder_cable']}"
        lines.append(f"- Fibra alimentadora: {feeder}")
        lines.append(f"- Splitter: {item['splitter_type'] or 'não cadastrado'}")
        ports = cto_ports(conn, item["name"])
        if ports:
            lines.append("- Portas ocupadas (porta: código do cliente): " + ", ".join(
                f"{port['port']}: {port['customer_code']}" for port in ports))
        elif item["customer_count"] is not None:
            lines.append(f"- Clientes: {item['customer_count']}")
        if item["signal_dbm"] is not None:
            lines.append(f"- Último sinal: {item['signal_dbm']} dBm em {item['signal_updated_at']:%d/%m/%Y %H:%M}")
        fusions = element_connections(conn, cto_name=item["name"])
    elif item["box_id"] is not None:
        fusions = element_connections(conn, box_id=item["box_id"])
        if item["fusion_description"]:
            lines.append(f"- Descrição: {item['fusion_description'][:600]}")
    else:
        return "\n".join(lines)
    if fusions:
        lines.append(f"- Fusões cadastradas ({len(fusions)}):")
        lines.extend(_compact_connections(fusions))
    else:
        lines.append("- Fusões: nenhuma cadastrada no banco")
    return "\n".join(lines)


def network_context(question: str) -> dict:
    """Dados do banco sobre os elementos citados: {'text': str, 'elements': [nomes]}."""
    references = parse_references(question)
    if not references:
        return {"text": "", "elements": []}
    sections: list[str] = []
    elements: list[str] = []
    with connection() as conn:
        known = {row["city_code"] for row in conn.execute("SELECT DISTINCT city_code FROM network_assets").fetchall()}
        cities = _cities_in(question, known) or None
        for label, pattern in references:
            rows: list[dict] = []
            for kinds in (["cto", "box", "pop"], ["cable", "route"]):
                rows = conn.execute(_ELEMENTS_SQL, (kinds, pattern, cities, cities, MAX_ELEMENTS_LISTED)).fetchall()
                if rows:
                    break
            if not rows:
                sections.append(f"{label}: não existe no banco da rede. Confira o nome.")
                continue
            elements.extend(row["name"] for row in rows)
            if len(rows) <= MAX_ELEMENTS_IN_DETAIL:
                sections.extend(_describe(conn, row) for row in rows)
                continue
            total = rows[0]["total"]
            listed = f"{total} elementos" + (f", mostrando {len(rows)}" if total > len(rows) else "")
            sections.append(f"{label}: {listed}\n" + "\n".join(
                f"- {_KIND_LABEL[row['kind']]} {row['name']} (cidade {row['city_code']}): {row['lat']}, {row['lon']}" for row in rows))
    text = "\n\n".join(sections)
    if len(text) > MAX_CONTEXT_CHARS:
        text = text[:MAX_CONTEXT_CHARS].rsplit("\n", 1)[0] + "\n(lista cortada; peça um elemento por vez para ver tudo)"
    return {"text": text, "elements": list(dict.fromkeys(elements))}
