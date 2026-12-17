from telethon import TelegramClient, events

api_id = 31151610          # Obtido em my.telegram.org
api_hash = "c8766a96dbb6c0fcf318c99fb56b2835"  # Obtido em my.telegram.org
# TUX - Alarmes  --->  -839210989
# guilherme 37336899
# guilherme "fef433b79de5b5c0b775980bdc45edde"
# George = c8766a96dbb6c0fcf318c99fb56b2835
# george = 31151610
GRUPO_ORIGEM = -839210989  # ID do grupo ou @username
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