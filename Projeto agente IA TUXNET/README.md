# TUXNET · Assistente Técnico FTTH

Aplicação open source para consulta técnica, gestão da rede FTTH e busca em documentos. A API, o PostGIS, o pgvector, a extração Docling e o modelo Ollama podem rodar localmente, sem depender de serviços pagos.

## Organização

```text
backend/        FastAPI, autenticação, ingestão de documentos e integrações
  api/          API, RAG, importador KML e polling do Telegram
  database/     esquema PostgreSQL + PostGIS + pgvector
  docker/       imagem PostgreSQL com extensões
frontend/       React + TypeScript + Vite, telas responsivas e PWA
docs/           documentação de arquitetura e protótipos
data/network/   reservado para KMLs e planilhas privados da rede
docker-compose.yml
```

Os dados reais da operadora (KML, inventário, alertas e documentos internos) não devem ser publicados no repositório aberto. Mantenha esses arquivos em `data/network/` ou envie-os pela área administrativa; os arquivos dessa pasta ficam fora do Git.

## Executar localmente

1. Instale Docker Compose e Ollama. Copie `.env.example` para `.env`.
2. Gere um segredo JWT e uma senha inicial forte para o administrador. Coloque-os no `.env` (`JWT_SECRET` com 32 ou mais caracteres e senha do administrador com pelo menos 12).
3. Baixe no Ollama o modelo configurado (`qwen2.5:7b`) e inicie o serviço local.
4. Suba o banco, a API e o site:

```bash
docker compose up --build -d db api web
```

5. Acesse `http://localhost:4173` e entre com o `ADMIN_INITIAL_EMAIL` e `ADMIN_INITIAL_PASSWORD` configurados. A primeira inicialização cria o usuário administrador se esse e-mail ainda não existir.

Para desenvolvimento do frontend fora do Docker, use `cd frontend && npm ci && npm run dev`. O Vite encaminha `/api` para `http://127.0.0.1:8000`. O endpoint de saúde é `/api/health`; a documentação local da API fica em `/docs`.

## Perfis e permissões

- **Administrador:** cria e desativa contas; importa KML e planilhas; inclui e edita CTOs e caixas; descreve fusões; envia e remove documentos da base.
- **Técnico:** consulta o assistente, manuais, histórico e favoritos; navega pela rede e rastreia a fibra a partir de uma CTO.

Não existe cadastro público. O acesso é criado pelo administrador. As consultas e favoritos do assistente ficam no navegador, separados por conta e dispositivo. Documentos e inventário ficam no PostgreSQL/volume local do backend.

## Rede e rastreabilidade

O importador guarda geometrias KML no PostGIS em EPSG:4326 e preserva itens sem padrão conhecido. Identificações como `FSA_R01_CT01`, `FSA_EM01`, `FSA_R01_CD`, `EM_EX` e `CEO_` são classificadas sem assumir que um traço no KML representa uma fusão.

As CTOs guardam nome, cabo e fibra alimentadora, cor da fibra (pela planilha), splitter, quantidade de clientes, item de monitoramento e último sinal. Caixas guardam posição, descrição operacional e emendas estruturadas. A rota da fibra é reconstruída somente a partir das emendas informadas; sem cadastro de fibra/fusão a API sinaliza que o caminho está incompleto, sem inventar conexões.

O modelo de planilha fica disponível em `GET /api/network/fiber-template`. Para atualizar duas caixas após um rompimento, importe as localizações pelo KML ou cadastre os pontos em **Administração → Rede e localizações** e registre as fusões pelo formulário ou pela planilha.

## Alertas Zabbix pelo Telegram

O worker usa long polling do Bot API, então a API não precisa receber conexões públicas. Crie um bot, adicione-o ao grupo e defina no `.env` `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ALLOWED_CHAT_ID` e `TELEGRAM_WEBHOOK_SECRET` (segredo aleatório com 32 ou mais caracteres). Para descobrir o ID, exporte a variável `TELEGRAM_BOT_TOKEN`, faça uma nova mensagem no grupo e execute `python backend/tools/telegram_chat_ids.py`; o script mostra IDs e títulos, sem imprimir o conteúdo das mensagens. Ajuste `TELEGRAM_FILTER_KEYWORDS` para as expressões usadas pela equipe; mensagens do próprio bot de monitoramento são mantidas para revisão e as demais entram quando contêm uma dessas palavras.

```bash
docker compose --profile telegram up -d telegram-worker
```

O Telegram entrega mensagens comuns de grupo a bots administradores ou a bots com o modo de privacidade desligado; uma mudança de privacidade pode exigir remover e adicionar o bot novamente. Se o Zabbix publica os alertas como outro bot, habilite também o modo de comunicação entre bots nas configurações do BotFather, além da permissão para receber mensagens do grupo. O polling recebe atualizações futuras, não importa o histórico anterior à entrada do bot. O worker filtra o ID do grupo configurado; a API tenta associar o nome de uma CTO ou o identificador do item Zabbix, extrai valores negativos com unidade `dBm`, registra o texto original e mostra eventos sem correspondência na área administrativa. O formato real dos alertas precisa ser validado com exemplos da equipe para aperfeiçoar as regras de leitura.

Não publique o token do bot, o segredo do webhook, mensagens internas ou o `chat_id` no Git.

## Documentos e operação offline

Docling extrai texto de documentos enviados e os divide em trechos indexados com embeddings locais no pgvector (índice HNSW). Os arquivos originais permanecem no volume local do backend. O site instala um service worker e permite baixar documentos no IndexedDB do dispositivo; o assistente por voz/texto precisa que a API e o Ollama configurados estejam acessíveis. PDFs/imagens digitalizados e o modelo local consomem CPU e memória; a latência depende do hardware disponível.

## Segurança e dados locais

- Troque os segredos e senhas de exemplo antes de usar fora da máquina local.
- Não exponha PostgreSQL ou a API publicamente sem TLS, backup e política de acesso.
- O `docker-compose.yml` publica as portas do site e da API apenas em `127.0.0.1` por padrão.
- O banco mantém usuários, inventário, sinais, fusões, documentos e chunks vetoriais. O volume `postgres_data` é o backup primário do esquema/dados; configure cópias externas antes de uso produtivo.

## Licença

O código deste projeto é distribuído sob licença MIT. Modelos, bibliotecas, imagens, manuais e outros arquivos de terceiros mantêm as respectivas licenças.
