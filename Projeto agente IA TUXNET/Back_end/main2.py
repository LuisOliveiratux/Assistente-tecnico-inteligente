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

"""
SUPABASE dar uma olhada depois
"""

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

from langchain_core.prompts import PromptTemplate

from langchain_ollama import OllamaEmbeddings

from langchain.evalaution.qa import QAEvalChain
# Funções auxiliares

def load_pdf(file_path):
    
    # Lista que armazenará todos os documentos carregados
    documentos = []

    for caminho in file_path:
        # Cria o loader do PDF
        loader = PyPDFLoader(caminho)

        # Carrega o conteúdo do PDF
        docs = loader.load()

        # Adiciona o nome do medicamento como metadado
        for doc in docs:
            doc.metadata["medicamento"] = caminho.split("/")[-1].replace(".pdf", "")

        # Adiciona os documentos à lista principal
        documentos.extend(docs)
        
    # Exibe a quantidade total de páginas carregadas
    len(documentos)
    return documentos

def chunk(documentos):
    # Cria o objeto responsável pelo chunking
    text_splitter = RecursiveCharacterTextSplitter(
        chunk_size=600,      # Tamanho máximo de cada chunk
        chunk_overlap=150   # Sobreposição entre chunks
    )

    # Divide os documentos em chunks
    chunks = text_splitter.split_documents(documentos)

    # Quantidade total de chunks gerados
    return chunks

def metadados(chunks):
    for chunk in chunks:
        # Normaliza o texto para facilitar as verificações
        texto = chunk.page_content.lower()

        # Identificação do medicamento
        if "identificação do medicamento" in texto or "composição" in texto:
            chunk.metadata["categoria"] = "identificacao"

        # Indicações terapêuticas
        elif "indicação" in texto or "para que este medicamento é indicado" in texto:
            chunk.metadata["categoria"] = "indicacao"

        # Funcionamento do medicamento
        elif "como este medicamento funciona" in texto or "ação" in texto:
            chunk.metadata["categoria"] = "como_funciona"

        # Contraindicações
        elif "contraindicação" in texto or "quando não devo usar" in texto:
            chunk.metadata["categoria"] = "contraindicacao"

        # Advertências e precauções
        elif "advertência" in texto or "precaução" in texto or "o que devo saber antes de usar" in texto:
            chunk.metadata["categoria"] = "advertencias_precaucoes"

        # Interações medicamentosas
        elif "interação" in texto or "interações medicamentosas" in texto:
            chunk.metadata["categoria"] = "interacoes"

        # Posologia e modo de uso
        elif "dose" in texto or "posologia" in texto or "como devo usar" in texto:
            chunk.metadata["categoria"] = "posologia_modo_uso"

        # Reações adversas
        elif "reações adversas" in texto or "quais os males" in texto:
            chunk.metadata["categoria"] = "reacoes_adversas"

        # Armazenamento
        elif "onde, como e por quanto tempo posso guardar" in texto or "armazenar" in texto:
            chunk.metadata["categoria"] = "armazenamento"

        # Superdosagem
        elif "quantidade maior do que a indicada" in texto or "superdosagem" in texto:
            chunk.metadata["categoria"] = "superdosagem"

        # Conteúdo geral / administrativo
        else:
            chunk.metadata["categoria"] = "geral"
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
    embeddings = OllamaEmbeddings(model="bge-m3")
    # embeddings = OllamaEmbeddings(model="llama3")
    # Cria o banco vetorial Chroma e persiste os embeddings
    vectorstore = Chroma.from_documents(
        documents=chunks,
        embedding=embeddings,
        persist_directory="./chroma_bulas"
    )
    
    return vectorstore

####################
# FUNÇÃO RERANKING #
####################
def rerank_documentos(pergunta, documentos, llm):
    # Cria o prompt para o reranking
    prompt_template = PromptTemplate(
        input_variables=["pergunta", "documentos"],
        template="""
    Você é um assistente técnico da Tuxnet. Sua função é classificar os documentos recuperados com base na relevância para a pergunta fornecida.

    Pergunta: {pergunta}

    Documentos:
    {documentos}

    Classifique os documentos em ordem de relevância, do mais relevante ao menos relevante, e forneça apenas os índices dos documentos classificados.
    """)

    # Prepara o prompt com a pergunta e os documentos
    # prompt = prompt_template.format(pergunta=pergunta, documentos=documentos)

    # Gera a classificação usando o LLM
    resposta =  []
    for doc in documentos:
        score = llm.invoke(
            prompt_template.format(
                pergunta=pergunta,
                texto=doc.page_content
            )
        ).content

        try:
            score = float(score)
        except:
            score = 0
        
        resposta.append((score, doc))

    resposta = sorted(
        resposta,
        key=lambda x: x[0],
        reverse=True
    )
    # Extrai os índices classificados da resposta
    return [doc for _, doc in resposta]

def retriever(caminho_banco):
    # Cria o retriever para busca semântica
    # retriever = vectorstore.as_retriever(
    #     search_type="similarity",
    #     search_kwargs={"k": 4} # Número de chunks retornados
    # )
    # return retriever
    # return vectorstore.as_retriever(
    #     search_type="mmr",
    #     search_kwargs={"k": 4, "fetch_k": 15}
    # )

    # # Carrega o mesmo modelo de embeddings usado na criação do banco
    embeddings = OllamaEmbeddings(model="bge-m3")

    # Carrega o banco vetorial existente sem reprocessar os PDFs
    vectorstore = Chroma(
        persist_directory=caminho_banco,
        embedding_function=embeddings
    )

    # Retorna o retriever configurado
    return vectorstore.as_retriever(
        # search_kwargs={"k": 4}
        search_type="mmr",
        search_kwargs={"k": 2}
    )

def LLM():
    # # Identificação do modelo
    # model_id = "Qwen/Qwen2.5-3B-Instruct"

    # # Carrega o tokenizer
    # tokenizer = AutoTokenizer.from_pretrained(model_id)

    # # Carrega o modelo
    # model = AutoModelForCausalLM.from_pretrained(
    #     model_id,
    #     torch_dtype=torch.float32,
    #     device_map="cpu"
    # )

    # # Configura o pipeline
    # pipe = pipeline(
    #     "text-generation",
    #     model=model,
    #     tokenizer=tokenizer,
    #     max_new_tokens=256,
    #     do_sample=False,
    #     return_full_text=False
    # )

    # Inicializa o LLM no LangChain
    return ChatOllama(
        model="qwen2.5:7b",
        temperature=0.1,
        num_predict=256,
        num_ctx=4096
    )
    

def cadeia_qa(llm, retriever):
    # template = """Você é um assistente técnico da Tuxnet.

    #     Sua função é responder perguntas sobre procedimentos
    #     operacionais utilizando exclusivamente os documentos
    #     recuperados pelo sistema RAG.

    #     REGRAS:

    #     1. Identifique o assunto principal da pergunta.
    #     2. Priorize os trechos que correspondem diretamente
    #     ao assunto solicitado.
    #     3. Não misture procedimentos de categorias diferentes.
    #     4. Não invente informações.
    #     5. Preserve os modelos de mensagens existentes nos documentos.
    #     6. Caso não encontre a informação solicitada, informe
    #     que não foi localizada na documentação.

    #     Contexto:
    #     {context}

    #     Pergunta: {question}
    #     Resposta:"""
    # prompt = PromptTemplate(
    #     template=template,
    #     input_variables=["context", "question"]
    # )

    # Cria a cadeia RAG
    qa_chain = RetrievalQA.from_chain_type(
        llm=llm,
        chain_type="stuff",
        retriever=retriever,
        return_source_documents=True
    )
    # qa_chain = RetrievalQA.from_chain_type(
    #     llm=llm,
    #     chain_type="stuff",
    #     retriever=retriever,
    #     return_source_documents=True,
    #     chain_type_kwargs={"prompt": prompt}
    # )
    return qa_chain

def avaliar_respostas(llm):
    eval_chain = QAEvalChain.from_llm(llm)
    



def iteracao_perguntas(qa_chain):
    while True:
        pergunta = input("\nDigite sua pergunta (ou 'sair' para encerrar): ")
        if pergunta.lower() == "sair":
            break

        resposta = qa_chain.invoke({
            "query": pergunta
        })
        print(f"\nResposta do Agente: \n{resposta['result']}\n")

        # Percorre os documentos recuperados
        for i, doc in enumerate(resposta["source_documents"], start=1):
            print(f"--- Trecho {i} ---")
            # Metadados principais
            print(f"Medicamento: {doc.metadata.get('medicamento', 'N/A')}")
            print(f"Categoria: {doc.metadata.get('categoria', 'N/A')}")
            print(f"Documento: {doc.metadata.get('source', 'Documento desconhecido')}")
            print(f"Página: {doc.metadata.get('page', 'N/A')}")
            # Conteúdo recuperado
            print("\nConteúdo do chunk:")
            print(doc.page_content)
            print("\n")

def main():
    # caminhos = ["/mnt/c/Users/Guilherme/Documents/Assistente-tecnico-inteligente/Projeto agente IA TUXNET/dipirona.pdf","/mnt/c/Users/Guilherme/Documents/Assistente-tecnico-inteligente/Projeto agente IA TUXNET/paracetamol.pdf"]
    # # Carrega os documentos do PDF
    # documentos = load_pdf(caminhos)
    
    # # Divide os documentos em chunks
    # chunks = chunk(documentos)

    # # Adiciona metadados aos chunks
    # chunks = metadados(chunks)
    # teste_metadados(chunks)
    
    # # Cria embeddings e armazena no banco vetorial
    # vectorstore = Embeddings(chunks)

    # Cria o retriever para busca semântica
    response_retriever = retriever(r"/mnt/c/Users/Guilherme/Documents/Assistente-tecnico-inteligente/Projeto agente IA TUXNET/Back end/chroma_finalizacao")
    # response_retriever = retriever(vectorstore)
    
    # Inicializa o LLM
    llm = LLM()

    # Cria a cadeia de perguntas e respostas
    qa_chain = cadeia_qa(llm, response_retriever)

    iteracao_perguntas(qa_chain)

if __name__ == "__main__":
    main()