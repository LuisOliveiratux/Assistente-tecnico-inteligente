# # Instalação das bibliotecas
# !pip install -q -U \
#     langchain \
#     langchain-community \
#     langchain-classic \
#     langchain-text-splitters \
#     langchain-huggingface \
#     langchain-chroma \
#     sentence-transformers \
#     transformers \
#     accelerate \
#     chromadb \
#     pypdf

import os
import torch
import random
# Leitura de PDFs
from langchain_community.document_loaders import PyPDFLoader
# Divisão de documentos
from langchain_text_splitters import RecursiveCharacterTextSplitter
# Embeddings e LLMs Hugging Face
from langchain_huggingface import (
    HuggingFaceEmbeddings,
    HuggingFacePipeline
)
# Banco vetorial
from langchain_chroma import Chroma
# Modelos de linguagem
from transformers import AutoTokenizer, AutoModelForCausalLM, pipeline
# Cadeia de perguntas e respostas
from langchain_classic.chains import RetrievalQA

from langchain_ollama import ChatOllama

# Funções auxiliares
def chunk(documentos):
    # Cria o objeto responsável pelo chunking
    text_splitter = RecursiveCharacterTextSplitter(
        chunk_size=600,       # Tamanho máximo de cada chunk
        chunk_overlap=150     # Sobreposição entre chunks
    )

    # Divide os documentos em chunks
    chunks = text_splitter.split_documents(documentos)

    # Quantidade total de chunks gerados
    return chunks

def load_pdf(file_path):
    # Lista com os caminhos dos arquivos PDF das bulas
    

    # Lista que armazenará todos os documentos carregados
    documentos = []
    # Cria o loader de PDF
    loader = PyPDFLoader(
        file_path,
        extraction_mode="layout"
    )

    # Carrega o conteúdo do PDF
    docs = loader.load()

    # Adiciona o nome do medicamento como metadado
    for doc in docs:
        doc.metadata["OS"] = file_path.split('/')[0].replace(".pdf", "")
        
    # Adiciona os documentos à lista principal
    documentos.extend(docs)
        
    # Exibe a quantidade total de páginas carregadas
    len(documentos)
    return documentos

def metadados(chunks):
    for chunk in chunks:
        # Normaliza o texto para facilitar as verificações
        texto = chunk.page_content.lower()

        #Rompimento
        if "mensagem por rompimento" in texto or "rompimento" in texto or "incêndio" in texto or "caminhão" in texto or "caixa de emenda" in texto :
            chunk.metadata["categoria"] = "rompimento"
        if "mensagem por atenuação" in texto or "atenuação" in texto or "roldana estourada" in texto or "alça" in texto:
            chunk.metadata["categoria"] = "atenuação"
        if "mensagem por remoção de rede" in texto or "remoção de rede" in texto or "parcialmente removida" in texto or "totalmente removida" in texto:
            chunk.metadata["categoria"] = "remoção de rede"
        if "mensagem por construção" in texto or "parcialmente construída" in texto or "totalmente construída" in texto :
            chunk.metadata["categoria"] = "construção de rede"
        if "mensagem cto em loss/quebrada:" in texto or "loss" in texto or "splitter" in texto or "cto quebrada" in texto or "tampa quebrada" in texto:
            chunk.metadata["categoria"] = "problema em cto"
        if "mensagem por acompanhamento de troca de poste" in texto or "coelba" in texto or "poste antigo" in texto or "poste novo" in texto:
            chunk.metadata["categoria"] = "troca de poste"
        if "ampliação de rede:" in texto or "ampliadas" in texto or "fotos dos sinais" in texto:
            chunk.metadata["categoria"] = "ampliação de rede"
        if "ppi / viabilidade" in texto or "atender" in texto or "gastar" in texto:
            chunk.metadata["categoria"] = "viabilidade e ppi"
        if "manutenção em pop" in texto or "otdr" in texto or "montagem" in texto or "instalado" in texto or "bateria" in texto:
            chunk.metadata["categoria"] = "manutenção em pop"
        if "manutenção em torre" in texto or "painel" in texto or "substituir" in texto:
            chunk.metadata["categoria"] = "manutenção em torre"
        if "instalação de link dedicado" in texto or "parcialmente" in texto or "totalmente" in texto:
            chunk.metadata["categoria"] = "link dedicado"
    return chunks

def teste_metadados(chunks):
    # Seleciona dois chunks aleatórios
    chunks_aleatorios = random.sample(chunks, 2)

    # Imprime os metadados e um trecho do conteúdo
    for i, chunk in enumerate(chunks_aleatorios, start=1):
        print(f"\n--- Chunk Aleatório {i} ---")
        print(f"Metadados: {chunk.metadata}")
        print("\nConteúdo (início):")
        print(chunk.page_content[:300])

def Embeddings(chunks):
    #modelo de embeddings
    embeddings = HuggingFaceEmbeddings(
    model_name="sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",
    model_kwargs={"device": "cpu"},
    encode_kwargs={"normalize_embeddings": True}
    )
    # Cria o banco vetorial Chroma e persiste os embeddings
    vectorstore = Chroma.from_documents(
        documents=chunks,
        embedding=embeddings,
        persist_directory="./chroma_finalizacao"
    )
    
    return vectorstore

def retriever(vectorstore):
    # Cria o retriever para busca semântica
    retriever = vectorstore.as_retriever(
        search_kwargs={"k": 4} # Número de chunks retornados
    )
    return retriever

def LLM():
    # Identificação do modelo
    model_id = "Qwen/Qwen2.5-3B-Instruct"

    # Carrega o tokenizer
    tokenizer = AutoTokenizer.from_pretrained(model_id)

    # Carrega o modelo
    model = AutoModelForCausalLM.from_pretrained(
        model_id,
        torch_dtype=torch.float32,
        device_map="cpu"
    )

    # Configura o pipeline
    pipe = pipeline(
        "text-generation",
        model=model,
        tokenizer=tokenizer,
        max_new_tokens=256,
        do_sample=False,
        return_full_text=False
    )

    # Inicializa o LLM no LangChain
    return ChatOllama(
        model="qwen2.5:3b",
        temperature=0.1
    )
    

def cadeia_qa(llm, retriever):
    # Cria a cadeia RAG
    qa_chain = RetrievalQA.from_chain_type(
        llm=llm,
        chain_type="stuff",
        retriever=retriever,
        return_source_documents=True
    )
    return qa_chain

def iteracao_perguntas(qa_chain):
    while True:
        pergunta = input("\nDigite sua pergunta (ou 'sair' para encerrar): ")
        if pergunta.lower() == "sair":
            break

        resposta = qa_chain.invoke({
            "query": pergunta
        })
        print(f"\nResposta do Agente: \n{resposta['result']}")
        for doc in resposta["source_documents"]:
            print("Fonte:", doc.metadata)
            print(doc.page_content[:300])
            print("-" * 50)

def main():
    # Carrega os documentos do PDF
    documentos = load_pdf(r"C:\Users\Guilherme\Documents\Assistente-tecnico-inteligente\Projeto agente IA TUXNET\descricao.pdf")

    # Divide os documentos em chunks
    chunks = chunk(documentos)

    # Adiciona metadados aos chunks
    chunks = metadados(chunks)
    teste_metadados(chunks)
    
    # Cria embeddings e armazena no banco vetorial
    vectorstore = Embeddings(chunks)

    # Cria o retriever para busca semântica
    response_retriever = retriever(vectorstore)

    # Inicializa o LLM
    llm = LLM()

    # Cria a cadeia de perguntas e respostas
    qa_chain = cadeia_qa(llm, response_retriever)

    iteracao_perguntas(qa_chain)

if __name__ == "__main__":
    main()