# Backend local TUXNET

O backend mantém RAG e rede geográfica no mesmo PostgreSQL: PostGIS guarda as geometrias e pgvector guarda os embeddings. A extração de documentos e os modelos são executados localmente. Não há chamada paga de IA; a primeira execução baixa os pesos dos modelos para o volume `model_cache`.

## Iniciar

Na pasta `Back_end`:

```bash
cp .env.example .env
docker compose up --build -d
docker compose logs -f api
```

O PostgreSQL fica em `127.0.0.1:5433`; a API em `http://127.0.0.1:8000`. A documentação interativa fica em `/docs`. O serviço de geração usa Ollama já instalado no computador, por padrão em `http://host.docker.internal:11434`, com o modelo `qwen2.5:7b`. Baixe esse modelo no Ollama antes de fazer perguntas. Para a interface React, o endereço padrão já aponta para a API local.

O banco fica em volume Docker persistente. O schema é idempotente e habilita `postgis` e `vector`. Se já existir um banco de estudo separado em outro Compose, ele não recebe as tabelas deste serviço; use este Compose para operar a aplicação integrada.

## Importar a rede

Envie cada KML pela API:

```bash
curl -F "file=@Redes em kml/Rede_fsa_11_12_2026.kml" http://127.0.0.1:8000/api/network/import-kml
```

Os nomes `CTO-FSA_R08_CT09` e `FSA_R01_CT01` são normalizados para a chave `FSA_R...` nas CTOs. O nome original, a descrição, os dados estendidos, a pasta e a geometria do KML são preservados. Prefixos conhecidos (`CEA-`, `CTO-`) e padrões `EM`, `CD`, `CEO_`, `EM_EX`, `DT` e `AL` ajudam a classificar pontos e cabos. Itens ambíguos permanecem em `network_assets` como `unknown` ou `route`, para revisão e reclassificação; a importação é repetível e atualiza os mesmos elementos.

Consultar elementos: `GET /api/network/assets?city_code=FSA&kind=cto`. As CTOs também estão em `GET /api/network/ctos` e `GET /api/network/ctos/{name}`. A tabela `ctos` deixa fibra alimentadora, splitter, clientes, item Zabbix e potência do sinal nulos até esses dados serem fornecidos. Leituras do Zabbix poderão ser gravadas em `cto_signal_history`; ainda não há integração de credenciais/API do Zabbix.

## Fibras e fusões

Baixe `GET /api/network/fiber-template` e preencha as abas `Cabos`, `Fibras`, `Fusoes` e `CTOs`. Os campos de fusão registram, para cada caixa, cabo/fibra de entrada e saída. Importe em `POST /api/network/import-fibers`. A planilha só é aceita depois de importar os KMLs correspondentes e usa os nomes de CTO, caixa, cidade e cabo já presentes no projeto.

Uma linha desenhada no KML é guardada como geometria `route`; ela não é considerada uma fusão. Isso é necessário para que o rastreamento futuro de OTDR se baseie no mapa de fibras e nas conexões reais, sem deduzir a continuidade a partir da aparência do desenho.

### Esquemáticos em PDF (Geosite)

Em **Rede FTTH → Importar esquemáticos em massa**, o administrador envia PDFs ou um `.zip`. O importador lê o desenho vetorial e grava endereço, coordenadas, cabos, fibras, splitters, fibra alimentadora, fusões e portas ocupadas da CTO. Uma ligação só é gravada quando as duas pontas da linha encostam em uma fibra, splitter ou cliente; o que não puder ser confirmado aparece como aviso. Reimportar o PDF substitui apenas o que veio de um PDF anterior; fusões cadastradas à mão ou por planilha são preservadas. As portas do splitter são numeradas de cima para baixo no desenho.

A documentação de uma CTO fica em `GET /api/network/ctos/{name}/documentation`.

## Documentos e perguntas

Envie PDF, imagem/digitalização, DOCX, XLSX, PPTX, TXT, Markdown, HTML ou CSV em `POST /api/documents`. A API devolve um ID; acompanhe a extração em `GET /api/documents/{id}`. Docling extrai o documento e o texto é dividido, convertido em embeddings locais e indexado no pgvector. O modelo de embeddings atual é `BAAI/bge-m3` (1024 dimensões). Perguntas usam `POST /api/assistant/ask`; os clientes antigos do front são atendidos por `/api/assistente/perguntar`, `/status` e `/audio`.

O OCR e a vetorização de arquivos longos podem levar tempo em CPU; a requisição de upload não espera essa etapa terminar. A primeira indexação também baixa o modelo de embeddings e os modelos auxiliares do Docling. O desempenho depende do computador e da complexidade dos arquivos.

Quando a pergunta cita um elemento da rede (`FSA_R10_CT01`, "CTO 1 do ramal 10", "caixa EM54"), o assistente também consulta o banco da rede e responde com localização, fibra alimentadora, splitter, portas e fusões. Se o elemento não existir, essa informação vai para o modelo.

Testes do backend: `cd backend && python -m unittest`. Eles usam desenhos fictícios; não versione PDFs reais da rede.

## Modelo geográfico e integridade

- `network_assets`: todos os objetos e geometrias de origem do KML, inclusive elementos ainda não classificados.
- `ctos` e `boxes`: atributos operacionais das CTOs e caixas de emenda, com caixa identificada por cidade + nome para permitir exceções e nomes locais repetidos.
- `network_cables`, `cable_fibers` e `fiber_connections`: cabos, cores/números de fibra e fusões cadastrados pela planilha.
- `cto_signal_history`: histórico temporal de sinal, separado do valor atual da CTO.
- `documents` e `document_chunks`: arquivos indexados e chunks vetoriais.

Não suba dados reais de produção para serviços públicos. Este Compose publica portas somente em loopback e usa credenciais locais de desenvolvimento; troque a senha no `.env` antes de qualquer exposição fora do computador.

## Referências técnicas

- [Docling — formatos suportados](https://docling-project.github.io/docling/usage/supported_formats/)
- [pgvector](https://github.com/pgvector/pgvector)
- [pgvector-python](https://github.com/pgvector/pgvector-python)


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
