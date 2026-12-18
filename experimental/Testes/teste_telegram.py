from telethon import TelegramClient, events
import os
api_id = os.environ['API_ID'] = os.environ.get('API_ID')
api_hash = os.environ['API_HASH'] = os.environ.get('API_HASH')
GRUPO_ORIGEM = os.environ['GRUPO_ORIGEM'] = os.environ.get('GRUPO_ORIGEM')
PALAVRAS_CHAVE = ['olt campo limpo', 'interface up', 'equipamento up', 'equipamento fora', 'atualização ' ,'interface down']

client = TelegramClient('sessao_filtro', api_id, api_hash)

@client.on(events.NewMessage(chats=GRUPO_ORIGEM))
async def filtrar_mensagens(event):
    print("Mensagem recebida:", event.raw_text)
    texto = (event.raw_text or '').lower()
    if any(palavra in texto for palavra in PALAVRAS_CHAVE):
        # Encaminha a mensagem filtrada para suas "Mensagens Salvas"
        print(f"Mensagem filtrada: {texto}")
        await client.forward_messages('me', event.message)

client.start()
client.run_until_disconnected()