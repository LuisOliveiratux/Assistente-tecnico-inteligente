from pathlib import Path
from docling.document_converter import DocumentConverter
from langchain_chroma import Chroma
from langchain_core.messages import AIMessage, HumanMessage
from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_ollama import ChatOllama
from langchain_text_splitters import RecursiveCharacterTextSplitter

PASTA_PDFS = Path("/mnt/c/Users/Guilherme/Documents/Assistente-tecnico-inteligente/Projeto agente IA TUXNET/Docs")
PASTA_MD = Path("./markdown_exportados")
PASTA_CHROMA = Path("./chroma_db")

MODELO_OLLAMA = "qwen2.5:7b"
MODELO_EMBEDDINGS = "BAAI/bge-m3"


def converter_pdfs_para_markdown(pasta_pdfs: Path, pasta_md: Path) -> list[dict]:
    """Lê os PDFs com Docling, converte para Markdown e retorna itens com texto e metadados."""
    pasta_pdfs.mkdir(parents=True, exist_ok=True)
    pasta_md.mkdir(parents=True, exist_ok=True)

    arquivos_pdf = sorted(pasta_pdfs.glob("*.pdf"))
    if not arquivos_pdf:
        return []

    converter = DocumentConverter()
    documentos_md = []

    for pdf_path in arquivos_pdf:
        resultado = converter.convert(str(pdf_path))
        texto_md = resultado.document.export_to_markdown()

        md_saida = pasta_md / f"{pdf_path.stem}.md"
        md_saida.write_text(texto_md, encoding="utf-8")

        documentos_md.append({
            "texto": texto_md,
            "metadata": {
                "fonte_pdf": pdf_path.name,
                "arquivo_md": md_saida.name,
            },
        })

    return documentos_md


def obter_vectorstore(embeddings: HuggingFaceEmbeddings) -> Chroma:
    """Cria ou carrega o banco ChromaDB e indexa os PDFs convertidos em Markdown."""
    vectorstore = Chroma(
        collection_name="documentacao_pdfs",
        embedding_function=embeddings,
        persist_directory=str(PASTA_CHROMA),
    )

    # Verifica se já há itens salvos no ChromaDB para evitar reprocessar tudo à toa
    existentes = vectorstore._collection.count()
    if existentes == 0:
        itens_md = converter_pdfs_para_markdown(PASTA_PDFS, PASTA_MD)
        if not itens_md:
            raise FileNotFoundError(
                f"Nenhum PDF encontrado em '{PASTA_PDFS.resolve()}'. "
                "Coloque seus arquivos .pdf nessa pasta e execute novamente."
            )

        splitter = RecursiveCharacterTextSplitter(
            chunk_size=900,
            chunk_overlap=150,
            separators=["\n## ", "\n### ", "\n\n", "\n", " ", ""],
        )

        textos = []
        metadados = []
        for item in itens_md:
            pedacos = splitter.split_text(item["texto"])
            for idx, pedaco in enumerate(pedacos):
                textos.append(pedaco)
                metadados.append({**item["metadata"], "chunk": idx})

        vectorstore.add_texts(texts=textos, metadatas=metadados)
        print(f"Indexados {len(textos)} trechos no ChromaDB a partir de {len(itens_md)} PDF(s).")
    else:
        print(f"ChromaDB carregado com {existentes} trecho(s) já indexado(s).")

    return vectorstore


def formatar_contexto(docs) -> str:
    """Formata os trechos recuperados do ChromaDB com indicação da fonte."""
    blocos = []
    for i, doc in enumerate(docs, start=1):
        fonte = doc.metadata.get("fonte_pdf", "desconhecida")
        blocos.append(f"[Trecho {i} | Fonte: {fonte}]\n{doc.page_content}")
    return "\n\n---\n\n".join(blocos)


def main():
    print("Carregando embeddings BAAI/bge-m3...")
    embeddings = HuggingFaceEmbeddings(
        model_name=MODELO_EMBEDDINGS,
        model_kwargs={"device": "cpu"},
        encode_kwargs={"normalize_embeddings": True},
    )

    vectorstore = obter_vectorstore(embeddings)
    retriever = vectorstore.as_retriever(search_kwargs={"k": 4})

    # num_ctx=4096 ajuda a manter contexto da conversa + trechos recuperados sem estourar RAM
    llm = ChatOllama(
        model=MODELO_OLLAMA,
        temperature=0.2,
        num_ctx=4096,
        # num_threads=4,
    )

    prompt = ChatPromptTemplate.from_messages([
        (
            "system",
            "Você é um assistente técnico que responde em português com base na "
            "documentação fornecida no contexto e no histórico da conversa.\n"
            "Regras:\n"
            "1. Priorize as informações do CONTEXTO DA DOCUMENTAÇÃO.\n"
            "2. Se a resposta não estiver no contexto nem no histórico, diga claramente "
            "que não encontrou essa informação na documentação.\n"
            "3. Mantenha consistência com o que já foi discutido antes.\n\n"
            "CONTEXTO DA DOCUMENTAÇÃO:\n{contexto}",
        ),
        MessagesPlaceholder(variable_name="historico"),
        ("human", "{pergunta}"),
    ])

    cadeia = prompt | llm
    historico = []

    print("\nChat iniciado! Digite 'sair' para encerrar.\n")
    while True:
        pergunta = input("Você: ").strip()
        if not pergunta:
            continue
        if pergunta.lower() in {"sair", "exit", "quit"}:
            print("Encerrando o chat.")
            break

        docs_relevantes = retriever.invoke(pergunta)
        contexto_formatado = formatar_contexto(docs_relevantes)

        resposta = cadeia.invoke({
            "contexto": contexto_formatado,
            "historico": historico,
            "pergunta": pergunta,
        })

        print(f"\nAssistente: {resposta.content}\n")

        # Atualiza o histórico para preservar o contexto nas próximas perguntas
        historico.append(HumanMessage(content=pergunta))
        historico.append(AIMessage(content=resposta.content))


if __name__ == "__main__":
    main()

# from transformers import AutoModelForCausalLM, AutoTokenizer

# # Carrega o modelo e o tokenizer
# model_name = "Qwen/Qwen2.5-3B-Instruct"  # Você precisa substituir isso pelo nome do modelo Qwen em seu caso
# tokenizer = AutoTokenizer.from_pretrained(model_name)
# model = AutoModelForCausalLM.from_pretrained(model_name)

# def generate_response(prompt):
#     inputs = tokenizer.encode(prompt, return_tensors='pt')
#     outputs = model.generate(inputs)
#     response = tokenizer.decode(outputs[0], skip_special_tokens=True)
#     return response
# pergunta = """
# O que você pode me dizer sobre o conteúdo do arquivo PDF que foi processado?

# <!-- image -->

# VIAVI

# Ident. Cabo : 48

# Origem : BH

# ID da Fibra/Número : 0 11

# Extremidade : SETE LAGOAS

# ID da O.S : TUX

# ID do Técnico : RODOLFO

# <!-- image -->

# X

# SmartOTDR (S/N 85508)

# E138FB65 (S/N 85508)

# Data de Calibração : 01/06/2023

# Data : 28/10/2026 15:25 (UTC+0)

# Setup

# OTDR

# Laser Pw Alcance Tempo de Aquisição IOR

# Coef. de Dispersão

# EXPERT

# 1650nm 3us 160km

# 60.0s

# 1.46850(G652 G657)

# -81.0 dB

# Alarmes Limites USER

# Perda em Fusão (dB)

# &gt;0.50

# Resumo

# <!-- image -->

# ## A : 5347.97m -1.493 dB

# B : 5347.97m -1.493 dB

# <!-- image -->

# m

# &gt;-38.65

# |   Evento | Evento   | Distância   | Perda   | Reflect.   | Declive   | Secção   | P. Total   |
# |----------|----------|-------------|---------|------------|-----------|----------|------------|
# |          |          | m           | dB      | dB         | dB/km     | m        | dB         |
# |        1 |          | 0.00        |         | -42.94     |           | 0.00     | 0.000      |
# |        2 | 中        | 2123.15     | 0.438   |            | 0.175     | 2123.15  | 0.375      |
# |        3 |          | 5603.88     | 0.268   |            | 0.265     | 3480.74  | 1.736      |
# |        4 | -中       | 9523.54     | 0.126   |            | 0.235     | 3919.66  | 2.927      |
# |        5 |          | 13555.48    | 0.134   |            | 0.232     | 4031.94  | 3.986      |
# |        6 |          | 14780.37    | 0.141   |            | 0.268     | 1224.89  | 4.448      |
# |        7 |          | 15351.99    | 0.143   |            | 0.281     | 571.62   | 4.749      |
# |        8 |          | 17954.88    | 0.075   |            | 0.226     | 2602.90  | 5.481      |
# |        9 |          | 19251.23    | 0.907   |            | 0.244     | 1296.34  | 5.872      |
# |       10 |          | 23711.88    | 0.150   |            | 0.222     | 4460.65  | 7.770      |
# |       11 |          | 30622.31    | 0.190   |            | 0.219     | 6910.44  | 9.431      |
# |       12 |          | 33317.08    | 0.598   |            | 0.208     | 2694.76  | 10.182     |
# |       13 |          | 39676.31    | 0.257   |            | 0.235     | 6359.23  | 12.276     |
# |       14 |          | 45882.43    | 0.059   |            | 0.221     | 6206.12  | 13.908     |
# |       15 |          | 50006.24    | -0.096  |            | 0.226     | 4123.81  | 14.899     |
# |       16 |          | 55395.77    | 0.110   |            | 0.240     | 5389.53  | 16.097     |
# |       17 |          | 57447.46    | 0.088   |            | 0.266     | 2051.70  | 16.752     |
# |       18 |          | 58600.90    | 0.091   |            | 0.237     | 1153.44  | 17.114     |
# |       19 |          | 63224.87    | -0.109  |            | 0.250     | 4623.97  | 18.362     |

# 20

# 123009.84

# 0.252

# 59784.96
# """
# print(generate_response(pergunta))


# """python
# from transformers import AutoModelForCausalLM, AutoTokenizer

# # Carrega o modelo e o tokenizer
# model_name = MODELO_OLLAMA  # Você precisa substituir isso pelo nome do modelo Qwen em seu caso
# tokenizer = AutoTokenizer.from_pretrained(model_name)
# model = AutoModelForCausalLM.from_pretrained(model_name)

# def generate_response(prompt):
#     inputs = tokenizer.encode(prompt, return_tensors='pt')
#     outputs = model.generate(inputs, max_length=50)
#     response = tokenizer.decode(outputs[0], skip_special_tokens=True)
#     return response

# print(generate_response('Olá! Como posso ajudar você hoje?'))

# import requests

# def generate_response(prompt):
#     url = 'YOUR_QWEN_API_URL'  # Substitua por sua URL de API do Qwen
#     headers = {'Content-Type': 'application/json'}
#     response = requests.post(url, json=prompt, headers=headers)
#     response_text = response.json()
#     return response_text['response']

# print(generate_response('Olá! Como posso ajudar você hoje?'))
# """