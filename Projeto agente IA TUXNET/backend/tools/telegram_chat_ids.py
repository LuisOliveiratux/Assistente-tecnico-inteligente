import asyncio
import os
from telethon import TelegramClient

async def main() -> None:
    api_id = int(os.environ["TELEGRAM_API_ID"])
    api_hash = os.environ["TELEGRAM_API_HASH"]
    session = os.environ.get("TELEGRAM_SESSION_NAME", "sessao_filtro")

    async with TelegramClient(session, api_id, api_hash) as client:
        async for dialog in client.iter_dialogs():
            if dialog.is_group or dialog.is_channel:
                print(f"chat_id={dialog.id} · {dialog.name}")

if __name__ == "__main__":
    asyncio.run(main())