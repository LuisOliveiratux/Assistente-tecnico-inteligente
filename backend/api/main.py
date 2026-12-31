from __future__ import annotations

import hashlib
import hmac
import json
import logging
import os
import re
import tempfile
import xml.etree.ElementTree as ET
from contextlib import asynccontextmanager
from pathlib import Path
from threading import Lock
from uuid import UUID, uuid4
import shutil
import zipfile

from fastapi import BackgroundTasks, Depends, FastAPI, File, Form, Header, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.concurrency import run_in_threadpool
from openpyxl import Workbook, load_workbook
from pydantic import BaseModel, Field
from psycopg.types.json import Jsonb

from api.network.schematic_importer import import_schematic_pdf
from api.db import close_pool, connection, open_pool
from api.auth import User, admin_user, current_user, hash_password, issue_token, seed_initial_admin, verify_password
from api.documents import answer_question, index_document
from api.network.kml_importer import parse_kml, to_copy_row
from api.network.lookup import cto_ports, element_connections, name_filter

logger = logging.getLogger("tuxnet.api")

_whisper_lock = Lock()
_whisper_instance = None


MAX_UPLOAD_MB = int(os.environ.get("MAX_UPLOAD_MB", "200"))
DOCUMENTS_DIR = Path(os.environ.get("DOCUMENTS_DIR", "./data/documents"))
ALLOWED_DOCUMENT_EXTENSIONS = {
    ".pdf", ".png", ".jpg", ".jpeg", ".tif", ".tiff", ".bmp", ".webp",
    ".docx", ".xlsx", ".pptx", ".txt", ".md", ".html", ".htm", ".csv",
}
SCHEMATIC_MAX_FILES = int(os.environ.get("SCHEMATIC_MAX_FILES", "500"))
SCHEMATIC_MAX_TOTAL_BYTES = int(os.environ.get("SCHEMATIC_MAX_TOTAL_MB", "300")) * 1024 * 1024
SCHEMATIC_MAX_SINGLE_BYTES = int(os.environ.get("SCHEMATIC_MAX_SINGLE_MB", "30")) * 1024 * 1024

@asynccontextmanager
async def lifespan(_: FastAPI):
    open_pool()
    seed_initial_admin()
    yield
    close_pool()


app = FastAPI(
    title="Assistente Técnico Inteligente TUXNET",
    version="0.2.0",
    description="API local para RAG documental e consulta geográfica da rede FTTH.",
    lifespan=lifespan,
)

origins = [item.strip() for item in os.environ.get(
    "FRONTEND_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173"
).split(",") if item.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


class AssistantQuestion(BaseModel):
    question: str = Field(min_length=2, max_length=4000)
    conversation_id: UUID | None = None


class LegacyAssistantQuestion(BaseModel):
    pergunta: str = Field(min_length=2, max_length=4000)
    conversation_id: UUID | None = None


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=240)
    password: str = Field(min_length=1, max_length=256)


class ChangePassword(BaseModel):
    current_password: str
    new_password: str = Field(min_length=12, max_length=256)


class UserCreate(BaseModel):
    email: str = Field(min_length=3, max_length=240)
    name: str = Field(min_length=2, max_length=160)
    password: str = Field(min_length=12, max_length=256)
    role: str = Field(pattern="^(admin|technician)$")


class NetworkItemInput(BaseModel):
    city_code: str = Field(min_length=2, max_length=16)
    name: str = Field(min_length=2, max_length=180)
    longitude: float = Field(ge=-180, le=180)
    latitude: float = Field(ge=-90, le=90)


class CtoUpdate(BaseModel):
    feeder_cable: str | None = None
    feeder_fiber_number: int | None = Field(default=None, ge=1)
    splitter_type: str | None = Field(default=None, max_length=40)
    customer_count: int | None = Field(default=None, ge=0)
    zabbix_item_id: str | None = Field(default=None, max_length=120)


class BoxUpdate(BaseModel):
    fusion_description: str | None = Field(default=None, max_length=12000)


class FusionInput(BaseModel):
    incoming_cable: str = Field(min_length=1, max_length=180)
    incoming_fiber_number: int = Field(ge=1)
    outgoing_cable: str = Field(min_length=1, max_length=180)
    outgoing_fiber_number: int = Field(ge=1)
    loss_db: float | None = Field(default=None, ge=0)
    description: str | None = Field(default=None, max_length=2000)


class TelegramWebhook(BaseModel):
    update_id: int | None = None
    message: dict | None = None
    channel_post: dict | None = None
class ConversationCreate(BaseModel):
    title: str | None = Field(default=None, max_length=160)


@app.get("/api/conversations")
def list_conversations(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(current_user),
):
    with connection() as conn:
        rows = conn.execute(
            """SELECT c.id, c.title, c.created_at, c.updated_at,
                      COUNT(m.id) AS message_count,
                      (SELECT left(m2.content, 160) FROM messages m2
                       WHERE m2.conversation_id = c.id
                       ORDER BY m2.created_at DESC, m2.id DESC LIMIT 1) AS last_message_preview
               FROM conversations c
               LEFT JOIN messages m ON m.conversation_id = c.id
               WHERE c.user_id = %s
               GROUP BY c.id
               ORDER BY c.updated_at DESC
               LIMIT %s OFFSET %s""",
            (user.id, limit, offset),
        ).fetchall()
    return {"items": rows, "limit": limit, "offset": offset}


@app.post("/api/conversations", status_code=201)
def create_conversation(
    payload: ConversationCreate | None = None,
    user: User = Depends(current_user),
):
    title = (payload.title.strip() if payload and payload.title else "") or "Nova conversa"
    conv_id = uuid4()
    with connection() as conn:
        row = conn.execute(
            """INSERT INTO conversations (id, user_id, title)
               VALUES (%s, %s, %s)
               RETURNING id, title, created_at, updated_at""",
            (conv_id, user.id, title),
        ).fetchone()
    return row


@app.get("/api/conversations/{conversation_id}")
def get_conversation(conversation_id: UUID, user: User = Depends(current_user)):
    with connection() as conn:
        conv = conn.execute(
            """SELECT id, user_id, title, created_at, updated_at
               FROM conversations WHERE id = %s""",
            (conversation_id,),
        ).fetchone()
        if conv is None or (conv["user_id"] != user.id and user.role != "admin"):
            raise HTTPException(status_code=404, detail="Conversa não encontrada.")
        messages = conn.execute(
            """SELECT id, role, content, sources, origin, created_at
               FROM messages
               WHERE conversation_id = %s
               ORDER BY created_at ASC, id ASC""",
            (conversation_id,),
        ).fetchall()
    return {**conv, "messages": messages}


@app.delete("/api/conversations/{conversation_id}")
def delete_conversation(conversation_id: UUID, user: User = Depends(current_user)):
    with connection() as conn:
        deleted = conn.execute(
            "DELETE FROM conversations WHERE id = %s AND user_id = %s RETURNING id",
            (conversation_id, user.id),
        ).fetchone()
    if deleted is None:
        raise HTTPException(status_code=404, detail="Conversa não encontrada.")
    return {"deleted": True}

def _safe_filename(name: str) -> str:
    return Path(name.replace("\\", "/")).name[:240] or "arquivo"

def _device_label(request: Request) -> str:
    ua = (request.headers.get("user-agent") or "").lower()
    if "android" in ua:
        return "Android · Mobile"
    if "iphone" in ua or "ipad" in ua or "ios" in ua:
        return "iOS · Mobile"
    if "edg/" in ua or "edge/" in ua:
        return "Edge · Desktop"
    if "chrome" in ua and "chromium" not in ua:
        return "Chrome · Desktop"
    if "firefox" in ua:
        return "Firefox · Desktop"
    if "safari" in ua:
        return "Safari · Desktop"
    return "Navegador"


def _log_audit(
    conn,
    user_id: int | None,
    category: str,
    action: str,
    target: str | None = None,
    device: str | None = None,
    metadata: dict | None = None,
) -> None:
    try:
        conn.execute(
            """INSERT INTO audit_logs (user_id, category, action, target, device, metadata)
               VALUES (%s, %s, %s, %s, %s, %s)""",
            (user_id, category, action, target, device, Jsonb(metadata or {})),
        )
    except Exception:
        logger.warning("Falha ao registrar audit_log (%s/%s)", category, action)



@app.get("/api/health")
def health():
    with connection() as conn:
        status = conn.execute(
            """SELECT current_database() AS database,
                      (SELECT extversion FROM pg_extension WHERE extname='postgis') AS postgis,
                      (SELECT extversion FROM pg_extension WHERE extname='vector') AS pgvector"""
        ).fetchone()
    return {"status": "ok", **status}


@app.post("/api/auth/login")
def login(payload: LoginRequest, request: Request):
    with connection() as conn:
        row = conn.execute(
            "SELECT id,email,name,role,password_hash,active FROM users WHERE email=%s",
            (payload.email.strip().lower(),),
        ).fetchone()
    if row is None or not row["active"] or not verify_password(payload.password, row["password_hash"]):
        raise HTTPException(status_code=401, detail="E-mail ou senha inválidos.")
    _log_audit(conn, row["id"], "session", "login", "Login autenticado", _device_label(request))
    user = User(row["id"], row["email"], row["name"], row["role"])
    return {"access_token": issue_token(user), "token_type": "bearer", "user": user.__dict__}


@app.get("/api/auth/me")
def who_am_i(user: User = Depends(current_user)):
    return user.__dict__


@app.post("/api/auth/change-password")
def change_password(payload: ChangePassword, user: User = Depends(current_user)):
    with connection() as conn:
        row = conn.execute("SELECT password_hash FROM users WHERE id=%s", (user.id,)).fetchone()
        if row is None or not verify_password(payload.current_password, row["password_hash"]):
            raise HTTPException(status_code=400, detail="A senha atual não confere.")
        conn.execute("UPDATE users SET password_hash=%s WHERE id=%s", (hash_password(payload.new_password), user.id))
    return {"changed": True}


@app.get("/api/admin/users")
def list_users(_: User = Depends(admin_user)):
    with connection() as conn:
        return {"items": conn.execute(
            "SELECT id,email,name,role,active,created_at FROM users ORDER BY created_at DESC"
        ).fetchall()}


@app.post("/api/admin/users", status_code=201)
def create_user(payload: UserCreate, _: User = Depends(admin_user)):
    try:
        with connection() as conn:
            row = conn.execute(
                "INSERT INTO users(email,name,password_hash,role) VALUES (%s,%s,%s,%s) "
                "RETURNING id,email,name,role,active,created_at",
                (payload.email.strip().lower(), payload.name.strip(), hash_password(payload.password), payload.role),
            ).fetchone()
    except Exception as exc:
        if "users_email_key" in str(exc):
            raise HTTPException(status_code=409, detail="Já existe uma conta com esse e-mail.") from exc
        raise
    return row


@app.patch("/api/admin/users/{user_id}/active")
def set_user_active(user_id: int, active: bool, admin: User = Depends(admin_user)):
    if user_id == admin.id and not active:
        raise HTTPException(status_code=422, detail="Não é possível desativar a própria conta.")
    with connection() as conn:
        row = conn.execute(
            "UPDATE users SET active=%s WHERE id=%s RETURNING id,email,name,role,active,created_at",
            (active, user_id),
        ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Conta não encontrada.")
    return row


@app.get("/api/assistente/status")
def assistant_status():
    with connection() as conn:
        conn.execute("SELECT 1")
    return {"pronto": True}


@app.post("/api/network/import-kml")
async def import_kml(file: UploadFile = File(...), _: User = Depends(admin_user)):
    filename = _safe_filename(file.filename or "rede.kml")
    if Path(filename).suffix.lower() != ".kml":
        raise HTTPException(status_code=415, detail="Envie um arquivo .kml.")
    raw = await file.read(MAX_UPLOAD_MB * 1024 * 1024 + 1)
    if len(raw) > MAX_UPLOAD_MB * 1024 * 1024:
        raise HTTPException(status_code=413, detail=f"KML excede o limite de {MAX_UPLOAD_MB} MB.")
    try:
        assets, summary = await run_in_threadpool(parse_kml, raw, filename)
    except (ValueError, ET.ParseError) as exc:
        raise HTTPException(status_code=422, detail=f"KML inválido: {exc}") from exc
    if not assets:
        raise HTTPException(status_code=422, detail="Nenhum elemento com geometria válida foi encontrado.")

    persisted = await run_in_threadpool(_persist_kml_assets, assets)
    logger.info("KML importado (%s): %s", filename, persisted)
    return {
        "filename": filename,
        "city_codes": sorted({asset.city_code for asset in assets}),
        "summary": summary.__dict__,
        "persisted": persisted,
        "note": "Elementos sem padrão foram preservados como unknown/route; fibras e fusões não são inferidas do desenho.",
    }


def _persist_kml_assets(assets) -> dict[str, int]:
    with connection() as conn:
        with conn.transaction():
            conn.execute("CREATE TEMP TABLE import_assets (city_code text, name text, asset_key text, kind text, wkt text, source_filename text, folder_path text, properties jsonb) ON COMMIT DROP")
            with conn.cursor() as cur:
                with cur.copy("COPY import_assets (city_code, name, asset_key, kind, wkt, source_filename, folder_path, properties) FROM STDIN") as copy:
                    for asset in assets:
                        row = list(to_copy_row(asset))
                        row[-1] = Jsonb(asset.properties)
                        copy.write_row(row)
            assets_cur = conn.execute(
                """INSERT INTO network_assets (city_code, name, asset_key, kind, geom, source_filename, folder_path, properties)
                   SELECT city_code, name, asset_key, kind, ST_GeomFromText(wkt, 4326), source_filename, folder_path, properties
                   FROM import_assets
                   ON CONFLICT (city_code, asset_key) DO UPDATE SET
                     name=EXCLUDED.name, kind=EXCLUDED.kind, geom=EXCLUDED.geom,
                     source_filename=EXCLUDED.source_filename, folder_path=EXCLUDED.folder_path,
                     properties=network_assets.properties || EXCLUDED.properties, imported_at=now()"""
            )
            ctos_cur = conn.execute(
                """INSERT INTO ctos (name, asset_id)
                   SELECT DISTINCT a.asset_key, a.id FROM network_assets a
                   JOIN import_assets i USING (city_code, asset_key) WHERE i.kind='cto'
                   ON CONFLICT (name) DO UPDATE SET asset_id=EXCLUDED.asset_id"""
            )
            boxes_cur = conn.execute(
                """INSERT INTO boxes (city_code, name, asset_id)
                   SELECT DISTINCT a.city_code, a.asset_key, a.id FROM network_assets a
                   JOIN import_assets i USING (city_code, asset_key) WHERE i.kind='box'
                   ON CONFLICT (city_code, name) DO UPDATE SET asset_id=EXCLUDED.asset_id"""
            )
            cables_cur = conn.execute(
                """INSERT INTO network_cables (city_code, name, asset_id)
                   SELECT DISTINCT a.city_code, a.asset_key, a.id FROM network_assets a
                   JOIN import_assets i USING (city_code, asset_key) WHERE i.kind='cable'
                   ON CONFLICT (city_code, name) DO UPDATE SET asset_id=EXCLUDED.asset_id"""
            )
        conn.commit()
    return {
        "network_assets": assets_cur.rowcount,
        "ctos": ctos_cur.rowcount,
        "boxes": boxes_cur.rowcount,
        "network_cables": cables_cur.rowcount,
    }


@app.get("/api/network/assets")
def list_network_assets(
    city_code: str | None = None,
    kind: str | None = None,
    search: str | None = Query(default=None, max_length=120),
    limit: int = Query(default=200, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
    _: User = Depends(current_user),
):
    filters = []
    params: list = []
    if city_code:
        filters.append("city_code=%s")
        params.append(city_code.upper())
    if kind:
        if kind not in {"cto", "box", "pop", "cable", "route", "unknown"}:
            raise HTTPException(status_code=422, detail="kind inválido.")
        filters.append("kind=%s")
        params.append(kind)
    if search:
        filters.append("(name ILIKE %s OR asset_key ILIKE %s)")
        params.extend([f"%{search}%", f"%{search}%"])
    where = f"WHERE {' AND '.join(filters)}" if filters else ""
    with connection() as conn:
        rows = conn.execute(
            f"""SELECT id, city_code, name, asset_key, kind, source_filename,
                       ST_AsGeoJSON(geom)::jsonb AS geometry, properties
                FROM network_assets {where}
                ORDER BY city_code, asset_key LIMIT %s OFFSET %s""",
            [*params, limit, offset],
        ).fetchall()
    return {"items": rows, "limit": limit, "offset": offset}


@app.post("/api/network/assets/manual", status_code=201)
def create_network_point(payload: NetworkItemInput, kind: str = Query(..., pattern="^(cto|box)$"), _: User = Depends(admin_user)):
    name = payload.name.strip()
    city = payload.city_code.strip().upper()
    with connection() as conn:
        asset = conn.execute(
            """INSERT INTO network_assets(city_code,name,asset_key,kind,geom,source_filename,properties)
               VALUES (%s,%s,%s,%s,ST_SetSRID(ST_MakePoint(%s,%s),4326),'manual',%s)
               ON CONFLICT (city_code,asset_key) DO UPDATE SET name=EXCLUDED.name,kind=EXCLUDED.kind,
               geom=EXCLUDED.geom,source_filename='manual',imported_at=now() RETURNING id""",
            (city, name, name, kind, payload.longitude, payload.latitude, Jsonb({"created_by": "admin"})),
        ).fetchone()
        if kind == "cto":
            conn.execute("""INSERT INTO ctos(name,asset_id) VALUES (%s,%s)
                ON CONFLICT(name) DO UPDATE SET asset_id=EXCLUDED.asset_id""", (name, asset["id"]))
            result = conn.execute("SELECT name FROM ctos WHERE name=%s", (name,)).fetchone()
        else:
            conn.execute("""INSERT INTO boxes(city_code,name,asset_id) VALUES (%s,%s,%s)
                ON CONFLICT(city_code,name) DO UPDATE SET asset_id=EXCLUDED.asset_id""", (city, name, asset["id"]))
            result = conn.execute("SELECT id,city_code,name FROM boxes WHERE city_code=%s AND name=%s", (city, name)).fetchone()
    return {"asset_id": asset["id"], "item": result}


def _get_cto(conn, name: str):
    row = conn.execute(
        """SELECT c.name, a.city_code, nf.name AS feeder_cable, c.feeder_fiber_number,
                  ff.color AS feeder_fiber_color,
                  c.splitter_type, c.customer_count, c.signal_dbm, c.signal_updated_at,
                  c.zabbix_item_id, ST_AsGeoJSON(a.geom)::jsonb AS geometry
           FROM ctos c JOIN network_assets a ON a.id=c.asset_id
           LEFT JOIN network_cables nf ON nf.id=c.feeder_cable_id
           LEFT JOIN cable_fibers ff ON ff.cable_id=c.feeder_cable_id AND ff.fiber_number=c.feeder_fiber_number
           WHERE c.name=%s""",
        (name,),
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="CTO não encontrada.")
    return row

@app.put("/api/network/ctos/{name}")
def update_cto(name: str, payload: CtoUpdate, _: User = Depends(admin_user)):
    provided = payload.model_dump(exclude_unset=True)
    with connection() as conn:
        row = conn.execute("SELECT name FROM ctos WHERE name=%s", (name,)).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="CTO não encontrada.")
        updates: list[str] = []
        params: list = []
        if "feeder_cable" in provided and provided["feeder_cable"]:
            asset = conn.execute("SELECT city_code FROM network_assets WHERE asset_key=%s AND kind='cto' LIMIT 1", (name,)).fetchone()
            cable = conn.execute("SELECT id FROM network_cables WHERE city_code=%s AND name=%s", (asset["city_code"], provided["feeder_cable"].strip())).fetchone()
            if cable is None:
                raise HTTPException(status_code=422, detail="Cabo não encontrado nessa cidade.")
            cable_id = cable["id"]
            if provided.get("feeder_fiber_number") is not None and conn.execute(
                "SELECT 1 FROM cable_fibers WHERE cable_id=%s AND fiber_number=%s", (cable_id, provided["feeder_fiber_number"])
            ).fetchone() is None:
                raise HTTPException(status_code=422, detail="A fibra informada não está cadastrada nesse cabo.")
            updates.append("feeder_cable_id=%s")
            params.append(cable_id)
        for field in ("feeder_fiber_number", "splitter_type", "customer_count", "zabbix_item_id"):
            if field in provided:
                updates.append(f"{field}=%s")
                params.append(provided[field])
        if updates:
            params.append(name)
            conn.execute(f"UPDATE ctos SET {', '.join(updates)} WHERE name=%s", params)
        return _get_cto(conn, name)


@app.put("/api/network/boxes/{box_id}")
def update_box(box_id: int, payload: BoxUpdate, _: User = Depends(admin_user)):
    with connection() as conn:
        row = conn.execute("UPDATE boxes SET fusion_description=%s WHERE id=%s RETURNING id,name,city_code,fusion_description",
                           (payload.fusion_description, box_id)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Caixa não encontrada.")
    return row


@app.get("/api/network/ctos")
def list_ctos(
    city_code: str | None = None,
    search: str | None = Query(default=None, max_length=120),
    limit: int = Query(default=200, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
    _: User = Depends(current_user),
):
    filters = ["a.kind='cto'"]
    params: list = []
    if city_code:
        filters.append("a.city_code=%s")
        params.append(city_code.upper())
    if search and search.strip():
        by_name, name_params = name_filter("c.name", search)
        by_cable, cable_params = name_filter("nf.name", search)
        filters.append(f"({by_name} OR {by_cable})")
        params.extend([*name_params, *cable_params])
    with connection() as conn:
        total = conn.execute(
            f"""SELECT count(*) AS total FROM ctos c JOIN network_assets a ON a.id=c.asset_id
                LEFT JOIN network_cables nf ON nf.id=c.feeder_cable_id WHERE {' AND '.join(filters)}""",
            params,
        ).fetchone()["total"]
        rows = conn.execute(
            f"""SELECT c.name, a.city_code, nf.name AS feeder_cable,
                       c.feeder_fiber_number, ff.color AS feeder_fiber_color, c.splitter_type, c.customer_count,
                       c.signal_dbm, c.signal_updated_at, c.zabbix_item_id,
                       ST_AsGeoJSON(a.geom)::jsonb AS geometry
                FROM ctos c JOIN network_assets a ON a.id=c.asset_id
                LEFT JOIN network_cables nf ON nf.id=c.feeder_cable_id
                LEFT JOIN cable_fibers ff ON ff.cable_id=c.feeder_cable_id AND ff.fiber_number=c.feeder_fiber_number
                WHERE {' AND '.join(filters)}
                ORDER BY a.city_code, c.name LIMIT %s OFFSET %s""",
            [*params, limit, offset],
        ).fetchall()
    return {"items": rows, "total": total, "limit": limit, "offset": offset}


@app.get("/api/network/summary")
def network_summary(_: User = Depends(current_user)):
    with connection() as conn:
        rows = conn.execute(
            """SELECT city_code, count(*) FILTER (WHERE kind='cto') AS ctos, count(*) FILTER (WHERE kind='box') AS boxes
               FROM network_assets WHERE kind IN ('cto','box') GROUP BY city_code ORDER BY city_code"""
        ).fetchall()
    return {"items": rows}


@app.get("/api/network/ctos/{name}")
def get_cto(name: str, request: Request, user: User = Depends(current_user)):
    with connection() as conn:
        cto = _get_cto(conn, name)
        _log_audit(conn, user.id, "network", "view_element", cto["name"], _device_label(request))
        return cto


@app.get("/api/network/ctos/{name}/documentation")
def get_cto_documentation(name: str, request: Request, user: User = Depends(current_user)):
    with connection() as conn:
        cto = _get_cto(conn, name)
        _log_audit(conn, user.id, "network", "view_element", name, _device_label(request), {"view": "documentation"})
        return {"cto": cto, "fusions": element_connections(conn, cto_name=name), "ports": cto_ports(conn, name)}


@app.get("/api/network/ctos/{name}/fiber-path")
def trace_cto_fiber_path(name: str, request: Request, user: User = Depends(current_user)):
    """Walk backwards from the CTO feed fiber through recorded box splices."""
    with connection() as conn:
        root = conn.execute(
            """SELECT c.name, c.feeder_fiber_number, cable.name AS cable_name, fiber.id AS fiber_id
               FROM ctos c LEFT JOIN network_cables cable ON cable.id=c.feeder_cable_id
               LEFT JOIN cable_fibers fiber ON fiber.cable_id=c.feeder_cable_id
                    AND fiber.fiber_number=c.feeder_fiber_number WHERE c.name=%s""",
            (name,),
        ).fetchone()
        if root is None:
            raise HTTPException(status_code=404, detail="CTO não encontrada.")
        if root["fiber_id"] is None:
            return {"cto": name, "traceable": False, "reason": "Fibra alimentadora ainda não foi cadastrada.", "path": []}
        path = conn.execute(
            """WITH RECURSIVE trace(fiber_id,hop,visited,connection_id) AS (
                  SELECT %s::bigint,0,ARRAY[%s::bigint],NULL::bigint
                   UNION ALL
                   SELECT fc.incoming_fiber_id,t.hop+1,t.visited||fc.incoming_fiber_id,fc.id
                   FROM trace t JOIN fiber_connections fc ON fc.outgoing_fiber_id=t.fiber_id
                   WHERE t.hop<100 AND NOT fc.incoming_fiber_id=ANY(t.visited)
               )
               SELECT t.hop,cable.name AS cable_name,fiber.fiber_number,fiber.color,
                      COALESCE(box.name,fc.cto_name) AS via_box,fc.via_splitter,fc.loss_db,fc.description,
                      round(ST_Length(cable_asset.geom::geography)::numeric,1) AS cable_length_m
               FROM trace t JOIN cable_fibers fiber ON fiber.id=t.fiber_id
               JOIN network_cables cable ON cable.id=fiber.cable_id
               LEFT JOIN network_assets cable_asset ON cable_asset.id=cable.asset_id
               LEFT JOIN fiber_connections fc ON fc.id=t.connection_id
               LEFT JOIN boxes box ON box.id=fc.box_id
               ORDER BY t.hop""",
            (root["fiber_id"], root["fiber_id"]),
        ).fetchall()
        _log_audit(conn, user.id, "network", "view_element", name, _device_label(request), {"view": "fiber_path"})
    return {"cto": name, "traceable": len(path)>0, "path_from_cto": path,
            "note": "O caminho usa apenas fusões cadastradas. Comprimentos são do traçado KML completo de cada cabo, não uma calibração de distância OTDR."}

@app.get("/api/admin/conversations")
def admin_list_conversations(
    user_id: int | None = None,
    search: str | None = Query(default=None, max_length=120),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    _: User = Depends(admin_user),
):
    filters: list[str] = []
    params: list = []
    if user_id is not None:
        filters.append("c.user_id = %s")
        params.append(user_id)
    if search and search.strip():
        term = f"%{search.strip()}%"
        filters.append("(c.title ILIKE %s OR u.name ILIKE %s OR u.email ILIKE %s)")
        params.extend([term, term, term])
    where = f"WHERE {' AND '.join(filters)}" if filters else ""
    with connection() as conn:
        rows = conn.execute(
            f"""SELECT c.id, c.title, c.user_id, u.name AS user_name, u.email AS user_email,
                       COUNT(m.id) AS message_count, c.created_at, c.updated_at,
                       (SELECT left(m2.content, 160) FROM messages m2
                        WHERE m2.conversation_id = c.id AND m2.role = 'user'
                        ORDER BY m2.created_at ASC, m2.id ASC LIMIT 1) AS first_question_preview
                FROM conversations c
                JOIN users u ON u.id = c.user_id
                LEFT JOIN messages m ON m.conversation_id = c.id
                {where}
                GROUP BY c.id, u.name, u.email
                ORDER BY c.updated_at DESC
                LIMIT %s OFFSET %s""",
            [*params, limit, offset],
        ).fetchall()
    return {"items": rows, "limit": limit, "offset": offset}

@app.get("/api/network/boxes")
def list_boxes(
    city_code: str | None = None,
    search: str | None = Query(default=None, max_length=120),
    limit: int = Query(default=200, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
    _: User = Depends(current_user),
):
    filters = []
    params: list = []
    if city_code:
        filters.append("b.city_code=%s")
        params.append(city_code.upper())
    if search and search.strip():
        term = search.strip()
        by_name, name_params = name_filter("b.name", term)
        if term.isdigit():
            filters.append(f"({by_name} OR CAST(b.id AS TEXT) = %s)")
            params.extend([*name_params, term])
        else:
            filters.append(by_name)
            params.extend(name_params)
    where = f"WHERE {' AND '.join(filters)}" if filters else ""
    with connection() as conn:
        total = conn.execute(f"SELECT count(*) AS total FROM boxes b {where}", params).fetchone()["total"]
        rows = conn.execute(
            f"""SELECT b.id, b.city_code, b.name, b.fusion_description,
                       ST_AsGeoJSON(a.geom)::jsonb AS geometry
                FROM boxes b JOIN network_assets a ON a.id=b.asset_id {where}
                ORDER BY b.city_code, b.name LIMIT %s OFFSET %s""",
            [*params, limit, offset],
        ).fetchall()
    return {"items": rows, "total": total, "limit": limit, "offset": offset}


@app.get("/api/network/boxes/{box_id}/fusions")
def list_box_fusions(box_id: int, request: Request, user: User = Depends(current_user)):
    with connection() as conn:
        box = conn.execute("SELECT id, city_code, name FROM boxes WHERE id=%s", (box_id,)).fetchone()
        if box is None:
            raise HTTPException(status_code=404, detail="Caixa não encontrada.")
        _log_audit(conn, user.id, "network", "view_element", box["name"], _device_label(request), {"view": "fusions"})
        rows = element_connections(conn, box_id=box_id)
    return {"box": box, "fusions": rows}


@app.post("/api/network/boxes/{box_id}/fusions", status_code=201)
def create_box_fusion(box_id: int, payload: FusionInput, _: User = Depends(admin_user)):
    with connection() as conn:
        box = conn.execute("SELECT id,city_code FROM boxes WHERE id=%s", (box_id,)).fetchone()
        if box is None:
            raise HTTPException(status_code=404, detail="Caixa não encontrada.")
        try:
            in_cable = _find_cable(conn, box["city_code"], payload.incoming_cable.strip())
            out_cable = _find_cable(conn, box["city_code"], payload.outgoing_cable.strip())
            in_fiber = _find_fiber(conn, in_cable, payload.incoming_fiber_number)
            out_fiber = _find_fiber(conn, out_cable, payload.outgoing_fiber_number)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        row = conn.execute(
            """INSERT INTO fiber_connections(box_id,incoming_fiber_id,outgoing_fiber_id,loss_db,description)
               VALUES (%s,%s,%s,%s,%s) ON CONFLICT(box_id,incoming_fiber_id,outgoing_fiber_id)
               DO UPDATE SET loss_db=EXCLUDED.loss_db,description=EXCLUDED.description RETURNING id""",
            (box_id, in_fiber, out_fiber, payload.loss_db, payload.description),
        ).fetchone()
    return {"id": row["id"], "box_id": box_id, "saved": True}


@app.delete("/api/network/boxes/{box_id}/fusions/{fusion_id}", status_code=204)
def delete_box_fusion(box_id: int, fusion_id: int, _: User = Depends(admin_user)):
    with connection() as conn:
        deleted = conn.execute("DELETE FROM fiber_connections WHERE id=%s AND box_id=%s RETURNING id", (fusion_id, box_id)).fetchone()
    if deleted is None:
        raise HTTPException(status_code=404, detail="Fusão não encontrada nessa caixa.")


@app.get("/api/network/fiber-template")
def fiber_template(_: User = Depends(admin_user)):
    workbook = Workbook()
    sheets = {
        "Cabos": ["city_code", "cable_name", "fiber_count"],
        "Fibras": ["city_code", "cable_name", "fiber_number", "color"],
        "Fusoes": ["city_code", "box_name", "incoming_cable", "incoming_fiber_number", "outgoing_cable", "outgoing_fiber_number", "loss_db", "description"],
        "CTOs": ["city_code", "cto_name", "cable_name", "fiber_number", "splitter_type", "customer_count", "zabbix_item_id"],
    }
    first = workbook.active
    first.title = "Cabos"
    for index, (sheet_name, headers) in enumerate(sheets.items()):
        sheet = first if index == 0 else workbook.create_sheet(sheet_name)
        sheet.append(headers)
        sheet.freeze_panes = "A2"
        sheet.auto_filter.ref = sheet.dimensions
    info = workbook.create_sheet("Instrucoes")
    info.append(["Use os nomes exatamente como aparecem no KML importado."])
    info.append(["CTO/fibra/splitter/clientes/Zabbix permanecem vazios quando não conhecidos."])
    info.append(["Cada linha em Fusoes representa uma fusão física dentro de uma caixa."])
    from io import BytesIO

    output = BytesIO()
    workbook.save(output)
    output.seek(0)
    return StreamingResponse(
        output,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=template_rede_ftth.xlsx"},
    )


def _cell_text(value) -> str:
    return str(value).strip() if value is not None else ""


def _rows(workbook, sheet_name: str):
    if sheet_name not in workbook.sheetnames:
        return ()
    return workbook[sheet_name].iter_rows(min_row=2, values_only=True)


def _find_cable(conn, city_code: str, name: str):
    row = conn.execute(
        "SELECT id FROM network_cables WHERE city_code=%s AND name=%s",
        (city_code, name),
    ).fetchone()
    if row is None:
        raise ValueError(f"Cabo '{name}' não encontrado na cidade {city_code}; importe o KML antes da planilha.")
    return row["id"]


def _find_fiber(conn, cable_id: int, number: int):
    row = conn.execute(
        "SELECT id FROM cable_fibers WHERE cable_id=%s AND fiber_number=%s",
        (cable_id, number),
    ).fetchone()
    if row is None:
        raise ValueError(f"Fibra {number} não cadastrada para o cabo selecionado.")
    return row["id"]


@app.post("/api/network/import-fibers")
def import_fibers(file: UploadFile = File(...), _: User = Depends(admin_user)):
    filename = _safe_filename(file.filename or "")
    if Path(filename).suffix.lower() != ".xlsx":
        raise HTTPException(status_code=415, detail="Envie uma planilha .xlsx usando o modelo disponibilizado.")
    raw = file.file.read(MAX_UPLOAD_MB * 1024 * 1024 + 1)
    if len(raw) > MAX_UPLOAD_MB * 1024 * 1024:
        raise HTTPException(status_code=413, detail=f"Planilha excede o limite de {MAX_UPLOAD_MB} MB.")
    from io import BytesIO
    try:
        workbook = load_workbook(BytesIO(raw), read_only=True, data_only=True)
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Não foi possível abrir a planilha: {exc}") from exc

    counts = {"cables": 0, "fibers": 0, "fusions": 0, "ctos": 0}
    try:
        with connection() as conn:
            for row in _rows(workbook, "Cabos"):
                city, name, count = (_cell_text(x) for x in row[:3])
                if not city or not name:
                    continue
                city = city.upper()
                asset = conn.execute("SELECT id FROM network_assets WHERE city_code=%s AND asset_key=%s", (city, name)).fetchone()
                conn.execute(
                    """INSERT INTO network_cables (city_code, name, asset_id, fiber_count) VALUES (%s,%s,%s,%s)
                       ON CONFLICT (city_code,name) DO UPDATE SET
                         asset_id=COALESCE(EXCLUDED.asset_id,network_cables.asset_id),
                         fiber_count=COALESCE(EXCLUDED.fiber_count,network_cables.fiber_count)""",
                    (city, name, asset["id"] if asset else None, int(float(count)) if count else None),
                )
                counts["cables"] += 1

            for row in _rows(workbook, "Fibras"):
                city, cable_name, number, color = (_cell_text(x) for x in row[:4])
                if not city or not cable_name or not number:
                    continue
                cable_id = _find_cable(conn, city.upper(), cable_name)
                conn.execute(
                    """INSERT INTO cable_fibers (cable_id,fiber_number,color) VALUES (%s,%s,%s)
                       ON CONFLICT (cable_id,fiber_number) DO UPDATE SET color=EXCLUDED.color""",
                    (cable_id, int(float(number)), color or None),
                )
                counts["fibers"] += 1

            for row in _rows(workbook, "Fusoes"):
                values = list(row[:8]) + [None] * max(0, 8 - len(row[:8]))
                city, box, incoming, incoming_number, outgoing, outgoing_number, loss, description = values
                city, box, incoming, outgoing = map(_cell_text, (city, box, incoming, outgoing))
                if not all((city, box, incoming, incoming_number, outgoing, outgoing_number)):
                    continue
                box = re.sub(r"^(?:CEA-|CEO-)", "", box, flags=re.IGNORECASE)
                box_row = conn.execute("SELECT id FROM boxes WHERE city_code=%s AND name=%s", (city.upper(), box)).fetchone()
                if box_row is None:
                    raise ValueError(f"Caixa '{box}' não encontrada na cidade {city}; importe o KML antes da planilha.")
                incoming_id = _find_fiber(conn, _find_cable(conn, city.upper(), incoming), int(float(incoming_number)))
                outgoing_id = _find_fiber(conn, _find_cable(conn, city.upper(), outgoing), int(float(outgoing_number)))
                conn.execute(
                    """INSERT INTO fiber_connections (box_id,incoming_fiber_id,outgoing_fiber_id,loss_db,description)
                       VALUES (%s,%s,%s,%s,%s) ON CONFLICT (box_id,incoming_fiber_id,outgoing_fiber_id)
                       DO UPDATE SET loss_db=EXCLUDED.loss_db, description=EXCLUDED.description""",
                    (box_row["id"], incoming_id, outgoing_id, float(loss) if loss is not None else None, _cell_text(description) or None),
                )
                counts["fusions"] += 1

            for row in _rows(workbook, "CTOs"):
                values = list(row[:7]) + [None] * max(0, 7 - len(row[:7]))
                city, cto_name, cable_name, fiber_number, splitter, customers, zabbix_id = values
                city, cto_name, cable_name = map(_cell_text, (city, cto_name, cable_name))
                if not city or not cto_name:
                    continue
                asset = conn.execute(
                    "SELECT c.name FROM ctos c JOIN network_assets a ON a.id=c.asset_id WHERE a.city_code=%s AND c.name=%s",
                    (city.upper(), cto_name),
                ).fetchone()
                if asset is None:
                    raise ValueError(f"CTO '{cto_name}' não encontrada na cidade {city}; importe o KML antes da planilha.")
                cable_id = _find_cable(conn, city.upper(), cable_name) if cable_name else None
                if cable_id and fiber_number is not None:
                    _find_fiber(conn, cable_id, int(float(fiber_number)))
                conn.execute(
                    """UPDATE ctos SET feeder_cable_id=%s, feeder_fiber_number=%s, splitter_type=%s,
                         customer_count=%s, zabbix_item_id=%s WHERE name=%s""",
                    (cable_id, int(float(fiber_number)) if fiber_number is not None else None,
                     _cell_text(splitter) or None, int(float(customers)) if customers is not None else None,
                     _cell_text(zabbix_id) or None, cto_name),
                )
                counts["ctos"] += 1
    except (ValueError, TypeError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    finally:
        workbook.close()
    return {"filename": filename, "updated_rows": counts}


@app.post("/api/documents", status_code=202)
def upload_document(background_tasks: BackgroundTasks, file: UploadFile = File(...), _: User = Depends(admin_user)):
    original_name = _safe_filename(file.filename or "")
    suffix = Path(original_name).suffix.lower()
    if suffix not in ALLOWED_DOCUMENT_EXTENSIONS:
        raise HTTPException(status_code=415, detail=f"Formato não habilitado: {suffix or 'sem extensão'}.")

    DOCUMENTS_DIR.mkdir(parents=True, exist_ok=True)
    document_id = uuid4()
    stored_path = DOCUMENTS_DIR / f"{document_id}{suffix}"
    digest = hashlib.sha256()
    size = 0
    try:
        with stored_path.open("wb") as output:
            while block := file.file.read(1024 * 1024):
                size += len(block)
                if size > MAX_UPLOAD_MB * 1024 * 1024:
                    raise HTTPException(status_code=413, detail=f"Arquivo excede o limite de {MAX_UPLOAD_MB} MB.")
                digest.update(block)
                output.write(block)
        sha = digest.hexdigest()
        with connection() as conn:
            existing = conn.execute("SELECT id, status FROM documents WHERE sha256=%s", (sha,)).fetchone()
            if existing:
                stored_path.unlink(missing_ok=True)
                return {"id": str(existing["id"]), "status": existing["status"], "duplicate": True}
            conn.execute(
                """INSERT INTO documents (id,original_filename,stored_path,sha256,mime_type)
                   VALUES (%s,%s,%s,%s,%s)""",
                (document_id, original_name, str(stored_path), sha, file.content_type),
            )
    except HTTPException:
        stored_path.unlink(missing_ok=True)
        raise
    except Exception:
        stored_path.unlink(missing_ok=True)
        raise
    background_tasks.add_task(index_document, document_id, stored_path)
    return {"id": str(document_id), "filename": original_name, "status": "queued"}


@app.get("/api/documents/{document_id}")
def get_document(document_id: UUID, request: Request, user: User = Depends(current_user)):
    with connection() as conn:
        row = conn.execute(
            """SELECT id, original_filename, status, error_message, created_at, indexed_at
               FROM documents WHERE id=%s""",
            (document_id,),
        ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Documento não encontrado.")
    _log_audit(conn, user.id, "manual", "open_manual", row["original_filename"], _device_label(request))
    return row


@app.get("/api/documents/{document_id}/download")
def download_document(document_id: UUID, request: Request, user: User = Depends(current_user)):
    with connection() as conn:
        row = conn.execute("SELECT original_filename,stored_path FROM documents WHERE id=%s", (document_id,)).fetchone()
    if row is None or not Path(row["stored_path"]).is_file():
        raise HTTPException(status_code=404, detail="Arquivo não encontrado.")
    _log_audit(conn, user.id, "manual", "download_manual", row["original_filename"], _device_label(request))
    return FileResponse(row["stored_path"], filename=row["original_filename"])


@app.get("/api/documents")
def list_documents(limit: int = Query(default=100, ge=1, le=500), _: User = Depends(current_user)):
    with connection() as conn:
        rows = conn.execute(
            """SELECT id, original_filename, status, error_message, created_at, indexed_at
               FROM documents ORDER BY created_at DESC LIMIT %s""",
            (limit,),
        ).fetchall()
    return {"items": rows}


def _find_alert_cto(message: str) -> str | None:
    with connection() as conn:
        ctos = conn.execute("SELECT name,zabbix_item_id FROM ctos").fetchall()
    matches: list[tuple[int, str]] = []
    for cto in ctos:
        for identifier in (cto["name"], cto["zabbix_item_id"]):
            if identifier and re.search(rf"(?<![A-Z0-9_]){re.escape(identifier)}(?![A-Z0-9_])", message, re.IGNORECASE):
                matches.append((len(identifier), cto["name"]))
    return max(matches, default=(0, None))[1]


def _parse_telegram_alert(message: str) -> tuple[str, str | None, float | None]:
    folded = message.casefold()
    event_type = "signal" if re.search(r"\b(rx|sinal|pot[eê]ncia|dbm)\b", folded) else "network_alert"
    if re.search(r"\b(rompimento|rompeu|down|indispon[ií]vel|loss|los)\b", folded):
        event_type = "outage"
    signal_match = re.search(r"(?<!\d)(-\d{1,2}(?:[.,]\d+)?)\s*d\s*b\s*m\b", message, re.IGNORECASE)
    signal = float(signal_match.group(1).replace(",", ".")) if signal_match else None
    return event_type, _find_alert_cto(message), signal


def _is_network_alert(message: str, sender_is_bot: bool) -> bool:
    if sender_is_bot:
        return True
    defaults = "zabbix,cto,caixa,onu,ont,olt,pon,dbm,sinal,rompimento,fibra,optico,óptico,alarme,link,loss,los,down,ramal,atenuacao,atenuação,reflexao,reflexão"
    configured = os.environ.get("TELEGRAM_FILTER_KEYWORDS", "").strip() or defaults
    terms = [term.strip() for term in configured.split(",") if term.strip()]
    folded = message.casefold()
    return any(term.casefold() in folded for term in terms)


@app.post("/api/integrations/telegram/webhook")
def telegram_webhook(
    update: TelegramWebhook,
    secret_token: str | None = Header(default=None, alias="X-Telegram-Bot-Api-Secret-Token"),
):
    expected = os.environ.get("TELEGRAM_WEBHOOK_SECRET", "")
    if not expected or not secret_token or not hmac.compare_digest(expected, secret_token):
        raise HTTPException(status_code=403, detail="Webhook não autorizado.")
    message = update.message or update.channel_post
    if not message:
        return {"received": True, "stored": False, "reason": "update sem mensagem textual"}
    text = str(message.get("text") or message.get("caption") or "").strip()
    if not text:
        return {"received": True, "stored": False, "reason": "mensagem sem texto"}
    if not _is_network_alert(text, bool((message.get("from") or {}).get("is_bot"))):
        return {"received": True, "stored": False, "reason": "mensagem fora dos filtros de rede"}
    chat = message.get("chat") or {}
    allowed_chat = os.environ.get("TELEGRAM_ALLOWED_CHAT_ID", "").strip()
    if not allowed_chat:
        raise HTTPException(status_code=503, detail="Configure TELEGRAM_ALLOWED_CHAT_ID antes de receber mensagens.")
    if str(chat.get("id", "")) != allowed_chat:
        raise HTTPException(status_code=403, detail="Grupo Telegram não autorizado.")
    message_date = message.get("date")
    telegram_date = None
    if message_date:
        from datetime import datetime, timezone
        telegram_date = datetime.fromtimestamp(int(message_date), tz=timezone.utc)
    event_type, asset_name, signal = _parse_telegram_alert(text)
    with connection() as conn:
        row = conn.execute(
            """INSERT INTO telegram_events(update_id,chat_id,message_id,message_text,event_type,asset_name,
                   signal_dbm,telegram_date,parse_status,payload)
               VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
               ON CONFLICT(update_id) DO NOTHING RETURNING id""",
            (update.update_id, str(chat.get("id", "")), message.get("message_id"), text,
             event_type, asset_name, signal, telegram_date,
             "matched" if asset_name else "unmatched", Jsonb(update.model_dump(mode="json"))),
        ).fetchone()
        if row and asset_name and signal is not None:
            conn.execute("UPDATE ctos SET signal_dbm=%s,signal_updated_at=now() WHERE name=%s", (signal, asset_name))
            conn.execute("INSERT INTO cto_signal_history(cto_name,signal_dbm,source) VALUES (%s,%s,'telegram_zabbix')",
                         (asset_name, signal))
    return {"received": True, "stored": bool(row), "asset_name": asset_name, "event_type": event_type,
            "signal_dbm": signal}


@app.get("/api/integrations/telegram/events")
def telegram_events(limit: int = Query(default=100, ge=1, le=500), _: User = Depends(admin_user)):
    with connection() as conn:
        rows = conn.execute(
            """SELECT id,chat_id,message_id,message_text,event_type,asset_name,signal_dbm,received_at,
                      telegram_date,parse_status FROM telegram_events ORDER BY received_at DESC LIMIT %s""",
            (limit,),
        ).fetchall()
    return {"items": rows}

def _ensure_conversation(conn, user_id: int, conversation_id: UUID | None, first_question: str) -> UUID:
    if conversation_id is None:
        conv_id = uuid4()
        title = (first_question.strip()[:80] or "Nova conversa")
        conn.execute(
            "INSERT INTO conversations (id, user_id, title) VALUES (%s, %s, %s)",
            (conv_id, user_id, title),
        )
        return conv_id
    row = conn.execute(
        "UPDATE conversations SET updated_at=now() WHERE id=%s AND user_id=%s RETURNING id",
        (conversation_id, user_id),
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Conversa não encontrada.")
    return row["id"]


def _save_turn(user_id: int, conversation_id: UUID | None, question: str, answer: str, sources: list, origin: str = "text") -> UUID:
    with connection() as conn:
        with conn.transaction():
            conv_id = _ensure_conversation(conn, user_id, conversation_id, question)
            conn.execute(
                "INSERT INTO messages (conversation_id, role, content, origin) VALUES (%s, 'user', %s, %s)",
                (conv_id, question, origin),
            )
            conn.execute(
                "INSERT INTO messages (conversation_id, role, content, sources, origin) VALUES (%s, 'assistant', %s, %s, %s)",
                (conv_id, answer, Jsonb(sources), origin),
            )
            conn.execute("UPDATE conversations SET updated_at=now() WHERE id=%s", (conv_id,))
    return conv_id


def _validate_conversation_owner(user_id: int, conversation_id: UUID | None) -> None:
    if conversation_id is None:
        return
    with connection() as conn:
        row = conn.execute(
            "SELECT 1 FROM conversations WHERE id=%s AND user_id=%s",
            (conversation_id, user_id),
        ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Conversa não encontrada.")
    
@app.post("/api/assistant/ask")
def ask_assistant(payload: AssistantQuestion, request: Request, user: User = Depends(current_user)):
    question = payload.question.strip()
    _validate_conversation_owner(user.id, payload.conversation_id)
    try:
        result = answer_question(question)
    except Exception as exc:
        # Don't return connection details, credentials, or local paths to the UI.
        raise HTTPException(status_code=503, detail="Não foi possível consultar a base vetorial ou o Ollama local.") from exc

    conv_id = _save_turn(user.id, payload.conversation_id, question, result["answer"], result["sources"], origin="text")
    with connection() as conn:
        _log_audit(conn, user.id, "assistant", "ask_text", question[:80], _device_label(request), {"conversation_id": str(conv_id)})
    return {**result, "conversation_id": str(conv_id)}

def _legacy_response(question: str, user_id: int, conversation_id: UUID | None, origin: str = "text") -> dict:
    clean_question = question.strip()
    result = answer_question(clean_question)
    fontes = [
        {"conteudo": "", "metadados": {"source": item["filename"], "chunk": item["chunk"]}}
        for item in result["sources"]
    ]
    conv_id = _save_turn(user_id, conversation_id, clean_question, result["answer"], fontes, origin=origin)
    return {
        "resposta": result["answer"],
        "fontes": fontes,
        "conversation_id": str(conv_id),
    }


@app.post("/api/assistente/perguntar")
def ask_assistant_legacy(payload: LegacyAssistantQuestion, request: Request, user: User = Depends(current_user)):
    _validate_conversation_owner(user.id, payload.conversation_id)
    try:
        result = _legacy_response(payload.pergunta, user.id, payload.conversation_id, origin="text")
        with connection() as conn:
            _log_audit(conn, user.id, "assistant", "ask_text", payload.pergunta.strip()[:80], _device_label(request), {"conversation_id": result["conversation_id"]})
        return result
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Não foi possível consultar a base vetorial ou o Ollama local.") from exc


@app.post("/api/assistente/audio")
async def ask_assistant_audio(
    request: Request,
    audio: UploadFile = File(...),
    conversation_id: UUID | None = Form(default=None),
    user: User = Depends(current_user),
    ):
    """Transcribe with local faster-whisper, then run the same pgvector RAG flow."""
    _validate_conversation_owner(user.id, conversation_id)
    suffix = Path(_safe_filename(audio.filename or "audio.webm")).suffix or ".webm"
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as temporary:
        audio_path = Path(temporary.name)
        size = 0
        while block := await audio.read(1024 * 1024):
            size += len(block)
            if size > MAX_UPLOAD_MB * 1024 * 1024:
                audio_path.unlink(missing_ok=True)
                raise HTTPException(status_code=413, detail=f"Áudio excede o limite de {MAX_UPLOAD_MB} MB.")
            temporary.write(block)
    try:
        transcript = await run_in_threadpool(_transcribe_audio, audio_path)
        if not transcript:
            raise HTTPException(status_code=422, detail="Não foi possível reconhecer fala nesse áudio.")
        result = await run_in_threadpool(_legacy_response, transcript, user.id, conversation_id, "voice")
        with connection() as conn:
            _log_audit(conn, user.id, "assistant", "ask_voice", transcript[:80], _device_label(request), {"conversation_id": result["conversation_id"]})
        return {"transcricao": transcript, **result}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Falha na transcrição local ou na consulta ao assistente.") from exc
    finally:
        audio_path.unlink(missing_ok=True)


def _transcribe_audio(audio_path: Path) -> str:
    model = _whisper_model()
    segments, _ = model.transcribe(str(audio_path), language="pt", vad_filter=True)
    return " ".join(segment.text.strip() for segment in segments).strip()


def _whisper_model():
    global _whisper_instance
    if _whisper_instance is not None:
        return _whisper_instance
    with _whisper_lock:
        if _whisper_instance is None:
            from faster_whisper import WhisperModel

            device = os.environ.get("WHISPER_DEVICE", "cpu")
            _whisper_instance = WhisperModel(
                os.environ.get("WHISPER_MODEL", "base"),
                device=device,
                compute_type=os.environ.get("WHISPER_COMPUTE_TYPE", "int8" if device == "cpu" else "float16"),
                download_root=os.environ.get("HF_HOME", "/model-cache"),
            )
    return _whisper_instance

@app.delete("/api/documents/{document_id}")
def delete_document(document_id: UUID, request: Request, admin: User = Depends(admin_user)):
    with connection() as conn:
        row = conn.execute(
            "DELETE FROM documents WHERE id=%s RETURNING stored_path, original_filename",
            (document_id,),
        ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Documento não encontrado.")
    _log_audit(conn, admin.id, "manual", "delete_manual", row["original_filename"], _device_label(request))
    if row["stored_path"]:
        Path(row["stored_path"]).unlink(missing_ok=True)
    return {"deleted": True}

@app.get("/api/admin/users/{user_id}/activity")
def admin_user_activity(
    user_id: int,
    category: str | None = Query(default=None, pattern="^(assistant|network|manual|session)$"),
    days: int = Query(default=7, ge=1, le=90),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    _: User = Depends(admin_user),
):
    with connection() as conn:
        user_row = conn.execute(
            "SELECT id, name, email, role, active FROM users WHERE id=%s",
            (user_id,),
        ).fetchone()
        if user_row is None:
            raise HTTPException(status_code=404, detail="Conta não encontrada.")

        kpis = conn.execute(
            """SELECT
                   COUNT(*) FILTER (WHERE category = 'assistant') AS assistant_queries,
                   COUNT(*) FILTER (WHERE category = 'network') AS network_views,
                   COUNT(*) FILTER (WHERE category = 'manual') AS manual_views,
                   MAX(created_at) AS last_access
               FROM audit_logs
               WHERE user_id = %s
                 AND created_at >= now() - make_interval(days => %s)""",
            (user_id, days),
        ).fetchone()

        filters = ["user_id = %s", "created_at >= now() - make_interval(days => %s)"]
        params: list = [user_id, days]
        if category:
            filters.append("category = %s")
            params.append(category)
        items = conn.execute(
            f"""SELECT id, category, action, target, device, metadata, created_at
                FROM audit_logs
                WHERE {' AND '.join(filters)}
                ORDER BY created_at DESC
                LIMIT %s OFFSET %s""",
            [*params, limit, offset],
        ).fetchall()

    return {
        "user": user_row,
        "kpis": kpis,
        "items": items,
        "days": days,
        "limit": limit,
        "offset": offset,
    }

def _is_safe_zip_member(info: zipfile.ZipInfo, dest_dir: Path) -> bool:
    name = info.filename
    if not name or name.endswith("/"):
        return False
    # Block symlinks
    if ((info.external_attr >> 16) & 0o170000) == 0o120000:
        return False
    member_path = Path(name)
    if member_path.is_absolute() or ".." in member_path.parts:
        return False
    if "__MACOSX" in member_path.parts:
        return False
    resolved = (dest_dir / member_path).resolve()
    try:
        resolved.relative_to(dest_dir.resolve())
    except ValueError:
        return False
    return True


def _process_schematic_import_job(
    job_id: UUID,
    job_dir: Path,
    saved_files: list[tuple[str, Path]],
    city_code: str | None,
) -> None:
    try:
        with connection() as conn:
            conn.execute(
                "UPDATE schematic_import_jobs SET status = 'processing' WHERE id = %s",
                (job_id,),
            )

        for display_name, file_path in saved_files:
            try:
                pdf_bytes = file_path.read_bytes()
                with connection() as conn:
                    result = import_schematic_pdf(
                        conn,
                        pdf_bytes,
                        display_name,
                        default_city_code=city_code,
                    )
            except Exception as exc:
                result = {
                    "filename": display_name,
                    "status": "error",
                    "kind": None,
                    "identifier": None,
                    "city_code": city_code,
                    "counts": {},
                    "warnings": [],
                    "error": str(exc),
                }

            item_status = result.get("status")
            if item_status not in ("ok", "warning", "error"):
                item_status = "error"

            ok_inc = 1 if item_status == "ok" else 0
            warn_inc = 1 if item_status == "warning" else 0
            err_inc = 1 if item_status == "error" else 0

            details = {
                "counts": result.get("counts") or {},
                "warnings": result.get("warnings") or [],
                "error": result.get("error"),
                "city_code": result.get("city_code"),
            }

            with connection() as conn:
                conn.execute(
                    """INSERT INTO schematic_import_items
                           (job_id, filename, asset_type, asset_name, status, details)
                       VALUES (%s, %s, %s, %s, %s, %s)""",
                    (
                        job_id,
                        display_name,
                        result.get("kind"),
                        result.get("identifier"),
                        item_status,
                        Jsonb(details),
                    ),
                )
                conn.execute(
                    """UPDATE schematic_import_jobs
                       SET processed_files = processed_files + 1,
                           ok_count = ok_count + %s,
                           warning_count = warning_count + %s,
                           error_count = error_count + %s
                       WHERE id = %s""",
                    (ok_inc, warn_inc, err_inc, job_id),
                )

        with connection() as conn:
            conn.execute(
                """UPDATE schematic_import_jobs
                   SET status = 'completed', finished_at = now()
                   WHERE id = %s""",
                (job_id,),
            )
    except Exception:
        logger.exception("Falha ao processar importação em massa de esquemáticos (job=%s)", job_id)
        try:
            with connection() as conn:
                conn.execute(
                    """UPDATE schematic_import_jobs
                       SET status = 'failed', finished_at = now()
                       WHERE id = %s""",
                    (job_id,),
                )
        except Exception:
            logger.exception("Falha ao atualizar status failed do job=%s", job_id)
    finally:
        shutil.rmtree(job_dir, ignore_errors=True)


@app.post("/api/network/import/schematics")
async def import_schematics(
    background_tasks: BackgroundTasks,
    files: list[UploadFile] = File(...),
    city_code: str | None = Form(default=None),
    admin: User = Depends(admin_user),
):
    if not files:
        raise HTTPException(status_code=400, detail="Envie ao menos um arquivo .pdf ou um .zip.")

    normalized_city = city_code.strip().upper() if city_code and city_code.strip() else None
    job_id = uuid4()
    job_dir = Path(tempfile.mkdtemp(prefix=f"tuxnet_schem_{job_id.hex[:8]}_"))
    saved_files: list[tuple[str, Path]] = []
    total_bytes = 0

    try:
        for idx, upload in enumerate(files):
            raw_name = (upload.filename or f"arquivo_{idx}").strip()
            ext = Path(raw_name).suffix.lower()

            if ext == ".zip":
                zip_path = job_dir / f"upload_{idx}.zip"
                zip_size = 0
                with zip_path.open("wb") as out:
                    while True:
                        chunk = await upload.read(1024 * 1024)
                        if not chunk:
                            break
                        zip_size += len(chunk)
                        if zip_size > SCHEMATIC_MAX_TOTAL_BYTES:
                            raise HTTPException(
                                status_code=413,
                                detail="Arquivo .zip excede o limite máximo permitido.",
                            )
                        out.write(chunk)

                try:
                    zf = zipfile.ZipFile(zip_path, "r")
                except zipfile.BadZipFile as exc:
                    raise HTTPException(status_code=400, detail="Arquivo .zip inválido ou corrompido.") from exc

                with zf:
                    for info in zf.infolist():
                        if not _is_safe_zip_member(info, job_dir):
                            if info.filename and not info.filename.endswith("/") and "__MACOSX" not in Path(info.filename).parts:
                                member_path = Path(info.filename)
                                if member_path.is_absolute() or ".." in member_path.parts:
                                    raise HTTPException(
                                        status_code=400,
                                        detail=f"Caminho inseguro detectado no .zip: {info.filename}",
                                    )
                            continue
                        if Path(info.filename).suffix.lower() != ".pdf":
                            continue
                        if len(saved_files) >= SCHEMATIC_MAX_FILES:
                            raise HTTPException(
                                status_code=413,
                                detail=f"Limite máximo de {SCHEMATIC_MAX_FILES} PDFs por lote excedido.",
                            )
                        if info.file_size > SCHEMATIC_MAX_SINGLE_BYTES:
                            raise HTTPException(
                                status_code=413,
                                detail=f"PDF excede o limite individual: {info.filename}",
                            )
                        if total_bytes + info.file_size > SCHEMATIC_MAX_TOTAL_BYTES:
                            raise HTTPException(
                                status_code=413,
                                detail="Tamanho total descompactado excede o limite permitido (proteção zip-bomb).",
                            )

                        target_path = job_dir / f"pdf_{len(saved_files):05d}.pdf"
                        written = 0
                        with zf.open(info, "r") as src, target_path.open("wb") as dst:
                            while True:
                                chunk = src.read(65536)
                                if not chunk:
                                    break
                                written += len(chunk)
                                total_bytes += len(chunk)
                                if written > SCHEMATIC_MAX_SINGLE_BYTES:
                                    raise HTTPException(
                                        status_code=413,
                                        detail=f"PDF excede o limite individual: {info.filename}",
                                    )
                                if total_bytes > SCHEMATIC_MAX_TOTAL_BYTES:
                                    raise HTTPException(
                                        status_code=413,
                                        detail="Tamanho total descompactado excede o limite permitido (proteção zip-bomb).",
                                    )
                                dst.write(chunk)
                        saved_files.append((info.filename, target_path))
                zip_path.unlink(missing_ok=True)

            elif ext == ".pdf":
                if len(saved_files) >= SCHEMATIC_MAX_FILES:
                    raise HTTPException(
                        status_code=413,
                        detail=f"Limite máximo de {SCHEMATIC_MAX_FILES} PDFs por lote excedido.",
                    )
                safe_name = _safe_filename(raw_name)
                target_path = job_dir / f"pdf_{len(saved_files):05d}.pdf"
                written = 0
                with target_path.open("wb") as dst:
                    while True:
                        chunk = await upload.read(1024 * 1024)
                        if not chunk:
                            break
                        written += len(chunk)
                        total_bytes += len(chunk)
                        if written > SCHEMATIC_MAX_SINGLE_BYTES:
                            raise HTTPException(
                                status_code=413,
                                detail=f"PDF excede o limite individual: {safe_name}",
                            )
                        if total_bytes > SCHEMATIC_MAX_TOTAL_BYTES:
                            raise HTTPException(
                                status_code=413,
                                detail="Tamanho total do lote excede o limite permitido.",
                            )
                        dst.write(chunk)
                saved_files.append((safe_name, target_path))
            else:
                raise HTTPException(
                    status_code=400,
                    detail=f"Formato não suportado: {raw_name}. Envie apenas .pdf ou .zip.",
                )

        if not saved_files:
            raise HTTPException(status_code=400, detail="Nenhum arquivo .pdf válido encontrado no envio.")

        with connection() as conn:
            conn.execute(
                """INSERT INTO schematic_import_jobs
                       (id, user_id, city_code, status, total_files)
                   VALUES (%s, %s, %s, 'queued', %s)""",
                (job_id, admin.id, normalized_city, len(saved_files)),
            )
    except Exception:
        shutil.rmtree(job_dir, ignore_errors=True)
        raise

    background_tasks.add_task(
        _process_schematic_import_job,
        job_id,
        job_dir,
        saved_files,
        normalized_city,
    )
    return {
        "job_id": str(job_id),
        "total_files": len(saved_files),
        "status": "queued",
    }


@app.get("/api/network/import/schematics/{job_id}")
def get_schematic_import_job(
    job_id: UUID,
    status: str | None = Query(default=None, pattern="^(ok|warning|error)$"),
    _: User = Depends(admin_user),
):
    with connection() as conn:
        job = conn.execute(
            """SELECT id, user_id, city_code, status, total_files, processed_files,
                      ok_count, warning_count, error_count, created_at, finished_at
               FROM schematic_import_jobs
               WHERE id = %s""",
            (job_id,),
        ).fetchone()
        if not job:
            raise HTTPException(status_code=404, detail="Job de importação não encontrado.")

        if status:
            items = conn.execute(
                """SELECT id, filename, asset_type, asset_name, status, details, created_at
                   FROM schematic_import_items
                   WHERE job_id = %s AND status = %s
                   ORDER BY id ASC""",
                (job_id, status),
            ).fetchall()
        else:
            items = conn.execute(
                """SELECT id, filename, asset_type, asset_name, status, details, created_at
                   FROM schematic_import_items
                   WHERE job_id = %s
                   ORDER BY id ASC""",
                (job_id,),
            ).fetchall()

    return {
        **job,
        "id": str(job["id"]),
        "progress": {
            "processed_files": job["processed_files"],
            "total_files": job["total_files"],
        },
        "items": items,
    }


@app.get("/api/network/import/schematics")
def list_schematic_import_jobs(_: User = Depends(admin_user)):
    with connection() as conn:
        rows = conn.execute(
            """SELECT id, user_id, city_code, status, total_files, processed_files,
                      ok_count, warning_count, error_count, created_at, finished_at
               FROM schematic_import_jobs
               ORDER BY created_at DESC
               LIMIT 20"""
        ).fetchall()
    return [
        {**row, "id": str(row["id"])}
        for row in rows
    ]
@app.get("/")
def root():
    return {"name": "Assistente Técnico Inteligente TUXNET", "docs": "/docs", "health": "/api/health"}
