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

## Documentos e perguntas

Envie PDF, imagem/digitalização, DOCX, XLSX, PPTX, TXT, Markdown, HTML ou CSV em `POST /api/documents`. A API devolve um ID; acompanhe a extração em `GET /api/documents/{id}`. Docling extrai o documento e o texto é dividido, convertido em embeddings locais e indexado no pgvector. O modelo de embeddings atual é `BAAI/bge-m3` (1024 dimensões). Perguntas usam `POST /api/assistant/ask`; os clientes antigos do front são atendidos por `/api/assistente/perguntar`, `/status` e `/audio`.

O OCR e a vetorização de arquivos longos podem levar tempo em CPU; a requisição de upload não espera essa etapa terminar. A primeira indexação também baixa o modelo de embeddings e os modelos auxiliares do Docling. O desempenho depende do computador e da complexidade dos arquivos.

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
