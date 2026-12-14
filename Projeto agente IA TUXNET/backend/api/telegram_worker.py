from __future__ import annotations

import asyncio
import logging
import os

import httpx
from telethon import TelegramClient, events

logging.basicConfig(level=os.environ.get("LOG_LEVEL", "INFO"))
logger = logging.getLogger("tuxnet.telegram")

DEFAULT_KEYWORDS = [
    "OLT CAMPO LIMPO",
    "Interface UP",
    "Equipamento UP",
    "Equipamento Fora",
    "Atualização",
    "Interface Down",
]


def load_keywords() -> list[str]:
    raw = os.environ.get("TELEGRAM_KEYWORDS", "").strip()
    if not raw:
        return [k.strip().lower() for k in DEFAULT_KEYWORDS if k.strip()]
    return [k.strip().lower() for k in raw.split(",") if k.strip()]


def build_webhook_payload(event: events.NewMessage.Event, chat_id: int, chat_title: str) -> dict[str, object]:
    """Monta o JSON no formato padrão de Update da Bot API esperado pelo backend."""
    msg = event.message
    sender_id = event.sender_id or 0
    return {
        "update_id": msg.id,
        "message": {
            "message_id": msg.id,
            "date": int(msg.date.timestamp()) if msg.date else 0,
            "chat": {
                "id": chat_id,
                "type": "supergroup" if str(chat_id).startswith("-100") else "group",
                "title": chat_title,
            },
            "from": {
                "id": sender_id,
                "is_bot": False,
            },
            "text": event.raw_text or "",
        },
    }


async def run() -> None:
    api_id_raw = os.environ.get("TELEGRAM_API_ID", "").strip()
    api_hash = os.environ.get("TELEGRAM_API_HASH", "").strip()
    allowed_chat_raw = os.environ.get("TELEGRAM_ALLOWED_CHAT_ID", "").strip()
    secret = os.environ.get("TELEGRAM_WEBHOOK_SECRET", "").strip()
    api_url = os.environ.get("INTERNAL_API_URL", "http://api:8000").rstrip("/")
    session_name = os.environ.get("TELEGRAM_SESSION_NAME", "sessao_filtro").strip()
    forward_to_saved = os.environ.get("TELEGRAM_FORWARD_SAVED", "false").lower() == "true"

    if not api_id_raw.isdigit() or not api_hash or not allowed_chat_raw or len(secret) < 32:
        raise SystemExit(
            "Configure TELEGRAM_API_ID (número), TELEGRAM_API_HASH, "
            "TELEGRAM_ALLOWED_CHAT_ID e TELEGRAM_WEBHOOK_SECRET (32+ caracteres)."
        )

    api_id = int(api_id_raw)
    allowed_chat: int | str = int(allowed_chat_raw) if allowed_chat_raw.lstrip("-").isdigit() else allowed_chat_raw
    keywords = load_keywords()

    client = TelegramClient(session_name, api_id, api_hash)
    http_client = httpx.AsyncClient(timeout=httpx.Timeout(15.0, connect=10.0))

    @client.on(events.NewMessage(chats=allowed_chat))
    async def on_new_message(event: events.NewMessage.Event) -> None:
        raw_text = event.raw_text or ""
        texto = raw_text.lower()

        if keywords and not any(palavra in texto for palavra in keywords):
            return

        chat = await event.get_chat()
        chat_title = getattr(chat, "title", None) or getattr(chat, "username", None) or "grupo"
        chat_id = event.chat_id or (allowed_chat if isinstance(allowed_chat, int) else 0)
        payload = build_webhook_payload(event, chat_id, chat_title)

        try:
            received = await http_client.post(
                f"{api_url}/api/integrations/telegram/webhook",
                headers={"X-Telegram-Bot-Api-Secret-Token": secret},
                json=payload,
            )
            if received.status_code >= 400:
                logger.error("Backend recusou alerta do Telegram: HTTP %s", received.status_code)
                return

            summary = received.json()
            if summary.get("stored"):
                logger.info(
                    "Alerta salvo: tipo=%s CTO=%s",
                    summary.get("event_type"),
                    summary.get("asset_name") or "sem correspondência",
                )
            else:
                logger.info("Mensagem encaminhada ao backend (id=%s), sem armazenamento.", event.message.id)

            if forward_to_saved:
                await client.forward_messages("me", event.message)

        except (httpx.HTTPError, ValueError, KeyError) as exc:
            logger.warning("Falha ao enviar alerta para o backend: %s", type(exc).__name__)

    try:
        await client.start()
        logger.info("Telethon ativo; monitorando chat %s com %d palavras-chave.", allowed_chat, len(keywords))
        await client.run_until_disconnected()
    finally:
        await http_client.aclose()


if __name__ == "__main__":
    asyncio.run(run())