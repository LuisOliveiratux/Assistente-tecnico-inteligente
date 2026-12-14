from langchain_community.document_loaders import PyPDFLoader
from langchain_chroma import Chroma
from langchain_community.vectorstores import InMemoryVectorStore
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_huggingface import HuggingFaceEmbeddings
from pathlib import Path


def listar_pdfs(caminho_pasta):
    pasta = Path(caminho_pasta)

    if not pasta.is_dir():
        raise FileNotFoundError(
            f"Pasta não encontrada: {caminho_pasta}"
        )

    caminhos = sorted(
        str(arquivo)
        for arquivo in pasta.iterdir()
        if arquivo.is_file()
        and arquivo.suffix.lower() == ".pdf"
    )

    return caminhos

def load_pdf(caminhos):
    documentos = []
    
    for caminho in caminhos:
        loader = PyPDFLoader(
            caminho,
            extraction_mode="layout"
        )

        docs = loader.load()

        for doc in docs:
            doc.metadata["nome_arquivo"] = Path(caminho).stem
            doc.metadata["arquivo_origem"] = Path(caminho).name

        documentos.extend(docs)

    print(f"Total de páginas carregadas: {len(documentos)}")

    return documentos

def chunk(documentos):
    
    # Cria o objeto responsável pelo chunking
    semantic_hug = RecursiveCharacterTextSplitter(chunk_size=1000, chunk_overlap=200)
    chunks = semantic_hug.split_documents(documentos)

    # Quantidade total de chunks gerados
    return chunks

def Embeddings():
    #modelo de embeddings
    embeddings = HuggingFaceEmbeddings(
        model_name="BAAI/bge-m3",
        model_kwargs={"device": "cpu"},
        encode_kwargs={
            "normalize_embeddings": True
        }
    )
    # embeddings = BedrockEmbeddings(model_id="amazon.titan-embed-text-v2:0")
    return embeddings

def Vectorstore (chunks, embeddings):
    # Cria o banco vetorial Chroma e persiste os embeddings
    vectorstore = InMemoryVectorStore(embedding=embeddings)
    vectorstore.add_documents(chunks)

    
    return vectorstore