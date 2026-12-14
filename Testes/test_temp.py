from telethon import TelegramClient

api_id = 31151610
api_hash = 'c8766a96dbb6c0fcf318c99fb56b2835'

with TelegramClient('sessao_filtro', api_id, api_hash) as client:
    for dialog in client.iter_dialogs():
        if dialog.is_group or dialog.is_channel:
            print(f"{dialog.name}  --->  {dialog.id}")