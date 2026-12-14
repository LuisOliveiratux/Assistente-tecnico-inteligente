"""
SUPABASE dar uma olhada depois
"""

from bancovetorial import listar_pdfs,load_pdf,chunk,Embeddings, Vectorstore
from agenteperguntas import LLM, retriever, cadeia_qa, iteracao_perguntas
import os

from langchain_chroma import Chroma # Banco vetorial


def main():
    pasta = r"/mnt/c/Users/Guilherme/Documents/Assistente-tecnico-inteligente/Projeto agente IA TUXNET/Arquivos teoricos"

    embeddings = Embeddings()

    if (not os.path.exists("./chroma_finalizacao_bge_m3")):
        # Carrega os documentos do PDF
        documentos = load_pdf(listar_pdfs(pasta))
        # Divide os documentos em chunks
        chunks = chunk(documentos)
        print(len(chunks))
        
        # Cria embeddings e armazena no banco vetorial
        vectorstore = Vectorstore(chunks,embeddings)
        print(vectorstore)
        
    else:
        # Carrega o banco vetorial existente
        vectorstore = Chroma(collection_name = "documentos_tuxnet",persist_directory="./chroma_finalizacao_bge_m3", embedding_function=embeddings)
    
    # Cria o retriever para busca semântica
    # response_retriever = retriever(vectorstore, query="")

    # Inicializa o LLM
    llm = LLM()

    # Cria a cadeia de perguntas e respostas
    qa_chain = cadeia_qa(llm, retriever(vectorstore,query=""))

    iteracao_perguntas(qa_chain, llm)
if __name__ == "__main__":
    main()