from telethon import TelegramClient
import os

api_id = os.getenv('API_ID')
api_hash = os.getenv('API_HASH')

with TelegramClient('sessao_filtro', api_id, api_hash) as client:
    for dialog in client.iter_dialogs():
        if dialog.is_group or dialog.is_channel:
            print(f"{dialog.name}  --->  {dialog.id}")