from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from dataclasses import dataclass

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from api.db import connection

_bearer = HTTPBearer(auto_error=False)
_TOKEN_TTL = 60 * 60 * 12


@dataclass(frozen=True)
class User:
    id: int
    email: str
    name: str
    role: str


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def hash_password(password: str, salt: bytes | None = None) -> str:
    salt = salt or secrets.token_bytes(16)
    derived = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1)
    return f"scrypt${_b64(salt)}${_b64(derived)}"


def verify_password(password: str, stored: str) -> bool:
    try:
        algorithm, salt_text, expected = stored.split("$", 2)
        if algorithm != "scrypt":
            return False
        actual = hash_password(password, base64.urlsafe_b64decode(salt_text + "==")).split("$", 2)[2]
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def issue_token(user: User) -> str:
    secret = os.environ.get("JWT_SECRET", "")
    if len(secret) < 32:
        raise HTTPException(status_code=503, detail="JWT_SECRET precisa ter pelo menos 32 caracteres.")
    header = _b64(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())
    payload = _b64(json.dumps({"sub": user.id, "email": user.email, "name": user.name,
                              "role": user.role, "exp": int(time.time()) + _TOKEN_TTL},
                             separators=(",", ":")).encode())
    signature = _b64(hmac.new(secret.encode(), f"{header}.{payload}".encode(), hashlib.sha256).digest())
    return f"{header}.{payload}.{signature}"


def _decode_token(token: str) -> dict:
    secret = os.environ.get("JWT_SECRET", "")
    try:
        header, payload, signature = token.split(".")
        expected = _b64(hmac.new(secret.encode(), f"{header}.{payload}".encode(), hashlib.sha256).digest())
        if len(secret) < 32 or not hmac.compare_digest(expected, signature):
            raise ValueError("signature")
        data = json.loads(base64.urlsafe_b64decode(payload + "=="))
        if int(data["exp"]) <= int(time.time()):
            raise ValueError("expired")
        return data
    except (ValueError, KeyError, TypeError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=401, detail="Sessão inválida ou expirada.") from exc


def current_user(credentials: HTTPAuthorizationCredentials | None = Depends(_bearer)) -> User:
    if credentials is None:
        raise HTTPException(status_code=401, detail="Entre para continuar.")
    claims = _decode_token(credentials.credentials)
    with connection() as conn:
        row = conn.execute(
            "SELECT id,email,name,role,active FROM users WHERE id=%s", (claims.get("sub"),)
        ).fetchone()
    if row is None or not row["active"]:
        raise HTTPException(status_code=401, detail="Conta indisponível.")
    return User(row["id"], row["email"], row["name"], row["role"])


def admin_user(user: User = Depends(current_user)) -> User:
    if user.role != "admin":
        raise HTTPException(status_code=403, detail="Apenas administradores podem alterar a rede ou os documentos.")
    return user


def seed_initial_admin() -> None:
    email = os.environ.get("ADMIN_INITIAL_EMAIL", "").strip().lower()
    password = os.environ.get("ADMIN_INITIAL_PASSWORD", "")
    name = os.environ.get("ADMIN_INITIAL_NAME", "Administrador")
    if not email or not password:
        return
    if len(password) < 12:
        raise RuntimeError("ADMIN_INITIAL_PASSWORD deve ter ao menos 12 caracteres.")
    with connection() as conn:
        exists = conn.execute("SELECT 1 FROM users WHERE email=%s", (email,)).fetchone()
        if not exists:
            conn.execute(
                "INSERT INTO users (email,name,password_hash,role) VALUES (%s,%s,%s,'admin')",
                (email, name, hash_password(password)),
            )
