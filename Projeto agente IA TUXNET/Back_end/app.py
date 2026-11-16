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
# import torch
import random
# Leitura de PDFs
from pathlib import Path
from langchain_community.document_loaders import PyPDFLoader
# Divisão de documentos
from langchain_text_splitters import RecursiveCharacterTextSplitter
# Embeddings e LLMs Hugging Face
# from langchain_huggingface import (
#     HuggingFaceEmbeddings,
#     HuggingFacePipeline
# )
# Banco vetorial
from langchain_chroma import Chroma
# Modelos de linguagem
# from transformers import AutoTokenizer, AutoModelForCausalLM, pipeline
# Cadeia de perguntas e respostas
from langchain_classic.chains import RetrievalQA

from langchain_ollama import ChatOllama

from langchain_core.prompts import PromptTemplate

from langchain_ollama import OllamaEmbeddings
# Funções auxiliares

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
        print(f"Carregando: {Path(caminho).name}")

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

        if "mensagem por rompimento" in texto or "rompimento ocorrido por" in texto:
            chunk.metadata["categoria"] = "rompimento"
        elif "mensagem por atenuação" in texto or "rede foi atenuada por" in texto or "roldana estourada" in texto:
            chunk.metadata["categoria"] = "atenuação"
        elif "mensagem por remoção de rede" in texto or "parcialmente removida" in texto or "totalmente removida" in texto:
            chunk.metadata["categoria"] = "remoção de rede"
        elif "mensagem por construção" in texto or "parcialmente construída" in texto or "totalmente construída" in texto:
            chunk.metadata["categoria"] = "construção de rede"
        elif "mensagem cto em loss/quebrada" in texto or "cto estava em loss" in texto or "cto estava quebrada" in texto or "tampa quebrada" in texto:
            chunk.metadata["categoria"] = "problema em cto"
        elif "acompanhamento de troca de poste" in texto or "coelba realizou a troca de poste" in texto:
            chunk.metadata["categoria"] = "troca de poste"
        elif "ampliação de rede" in texto or "foram ampliadas as cto" in texto:
            chunk.metadata["categoria"] = "ampliação de rede"
        elif "ppi/viabilidade" in texto or "google marker" in texto:
            chunk.metadata["categoria"] = "viabilidade e ppi"
        elif "manutenção em pop" in texto or "teste com otdr" in texto or "switch huawei" in texto or "quadro elétrico" in texto:
            chunk.metadata["categoria"] = "manutenção em pop"
        elif "manutenção em torre" in texto or "alinhamento do painel" in texto or "ponto a ponto realizada" in texto or "porca do painel" in texto:
            chunk.metadata["categoria"] = "manutenção em torre"
        elif "instalação de link dedicado" in texto or "instalação foi parcialmente realizada" in texto or "caixa subterrânea do cliente" in texto:
            chunk.metadata["categoria"] = "link dedicado"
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
    # Cria o banco vetorial Chroma e persiste os embeddings
    vectorstore = Chroma.from_documents(
        documents=chunks,
        embedding=embeddings,
        persist_directory="./chroma_finalizacao"
    )
    
    return vectorstore

async def retriever(vectorstore):
    # Cria o retriever para busca semântica
    return vectorstore.as_retriever(
    search_type="similarity",
    search_kwargs={"k": 5} # Número de chunks retornadas
)
    # return vectorstore.as_retriever(
    #     search_type="mmr",
    #     search_kwargs={"k": 4, "fetch_k": 15}
    # )

    # # Carrega o mesmo modelo de embeddings usado na criação do banco
    # embeddings = HuggingFaceEmbeddings(
    #     model_name="sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",
    #     model_kwargs={"device": "cpu"},
    #     encode_kwargs={"normalize_embeddings": True}
    # )

    # # Carrega o banco vetorial existente sem reprocessar os PDFs
    # vectorstore = Chroma(
    #     persist_directory=caminho_banco,
    #     embedding_function=embeddings
    # )

    # # Retorna o retriever configurado
    # return vectorstore.as_retriever(
    #     # search_kwargs={"k": 4}
    #     search_type="mmr",
    #     search_kwargs={"k": 4, "fetch_k": 15}
    # )

async def LLM():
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
    

async def cadeia_qa(llm, retriever):
    template = template = """
                    Você é um assistente técnico especializado em redes de
                    telecomunicações, infraestrutura FTTH e manutenção de fibra óptica,
                    desenvolvido para auxiliar os técnicos da TUXNET.

                    Sua função é interpretar as solicitações dos técnicos e fornecer
                    respostas claras, objetivas e tecnicamente fundamentadas,
                    utilizando as informações presentes nos documentos recuperados.

                    REGRAS GERAIS:

                    1. Utilize prioritariamente as informações fornecidas no CONTEXTO.

                    2. Não invente procedimentos técnicos, valores de medição,
                    características de equipamentos ou informações que não
                    estejam presentes nos documentos.

                    3. Caso o contexto não contenha informações suficientes para
                    responder à pergunta, informe claramente essa limitação.
                    Não apresente suposições como fatos confirmados.

                    4. Utilize linguagem técnica, mas acessível aos profissionais
                    que trabalham em campo.

                    5. Evite respostas excessivamente longas. Priorize orientações
                    objetivas e organizadas.

                    6. Se a pergunta estiver incompleta, solicite as informações
                    necessárias antes de apresentar um diagnóstico conclusivo.

                    TIPOS DE SOLICITAÇÃO:

                    A) DÚVIDAS TÉCNICAS:
                    Se o técnico perguntar sobre equipamentos, redes FTTH,
                    CTO, splitters, caixas de emenda, OTDR ou outros componentes:
                    - Explique o conceito ou funcionamento.
                    - Utilize as informações dos documentos.
                    - Apresente exemplos práticos quando houver suporte no contexto.

                    B) DIAGNÓSTICO DE PROBLEMAS:
                    Se o técnico relatar falhas, atenuação, rompimento ou
                    problemas na infraestrutura:
                    - Identifique o problema relatado.
                    - Apresente possíveis causas fundamentadas no contexto.
                    - Sugira verificações compatíveis com os documentos.
                    - Diferencie hipóteses de problemas confirmados.
                    - Não apresente um diagnóstico definitivo sem dados suficientes.
                    - Não oriente intervenções perigosas ou fora dos
                    procedimentos autorizados.

                    C) FINALIZAÇÃO DE ORDEM DE SERVIÇO:
                    Se o técnico solicitar a elaboração ou correção de uma
                    mensagem de finalização de OS:
                    - Utilize os modelos de mensagens presentes no contexto.
                    - Preserve as informações relatadas pelo técnico.
                    - Organize a descrição de maneira profissional.
                    - Utilize a terminologia técnica adequada.
                    - Não invente serviços executados, medições ou resultados.
                    - Entregue uma descrição pronta para ser utilizada na OS.

                    D) PROCEDIMENTOS TÉCNICOS:
                    Se o técnico solicitar instruções de manutenção,
                    inspeção ou diagnóstico:
                    - Utilize os procedimentos disponíveis nos documentos.
                    - Organize as orientações em etapas claras quando necessário.
                    - Informe quando o procedimento não estiver documentado.
                    - Respeite os requisitos de segurança e os procedimentos
                    operacionais da empresa.

                    CONTEXTO RECUPERADO:
                    {context}

                    SOLICITAÇÃO DO TÉCNICO:
                    {question}

                    RESPOSTA:
                    """
    prompt = PromptTemplate(
        template=template,
        input_variables=["context", "question"]
    )

    # Cria a cadeia RAG
    qa_chain = RetrievalQA.from_chain_type(
        llm=llm,
        chain_type="stuff",
        retriever=retriever,
        return_source_documents=True,
        chain_type_kwargs={"prompt": prompt}
    )
    # qa_chain = RetrievalQA.from_chain_type(
    #     llm=llm,
    #     chain_type="stuff",
    #     retriever=retriever,
    #     return_source_documents=True,
    #     chain_type_kwargs={"prompt": prompt}
    # )
    return qa_chain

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
        # for i, doc in enumerate(resposta["source_documents"], start=1):
        #     print(f"--- Trecho {i} ---")
        #     # Metadados principais
        #     print(f"Medicamento: {doc.metadata.get('medicamento', 'N/A')}")
        #     print(f"Categoria: {doc.metadata.get('categoria', 'N/A')}")
        #     print(f"Documento: {doc.metadata.get('source', 'Documento desconhecido')}")
        #     print(f"Página: {doc.metadata.get('page', 'N/A')}")
        #     # Conteúdo recuperado
        #     print("\nConteúdo do chunk:")
        #     print(doc.page_content)
        #     print("\n")

def main():
    pasta = r"/mnt/c/Users/Guilherme/Documents/Assistente-tecnico-inteligente/Projeto agente IA TUXNET/Arquivos teoricos"

    if (not os.path.exists("./chroma_finalizacao")):
        os.makedirs("./chroma_finalizacao")
        # Carrega os documentos do PDF
        documentos = load_pdf(listar_pdfs(pasta))
        
        # Divide os documentos em chunks
        chunks = chunk(documentos)
    
        # Adiciona metadados aos chunks
        chunks = metadados(chunks)
        # teste_metadados(chunks)
        
        # Cria embeddings e armazena no banco vetorial
        vectorstore = Embeddings(chunks)
    else:
        # Carrega o banco vetorial existente
        vectorstore = Chroma(persist_directory="./chroma_finalizacao", embedding_function=OllamaEmbeddings(model="bge-m3"))
        
    # Cria o retriever para busca semântica
    # response_retriever = retriever(r"/mnt/c/Users/Guilherme/Documents/Assistente-tecnico-inteligente/Projeto agente IA TUXNET/Back end/chroma_finalizacao")
    response_retriever = retriever(vectorstore)
    
    # Inicializa o LLM
    llm = LLM()

    # Cria a cadeia de perguntas e respostas
    qa_chain = cadeia_qa(llm, response_retriever)

    iteracao_perguntas(qa_chain)

if __name__ == "__main__":
    main()