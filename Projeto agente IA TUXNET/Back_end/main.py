import asyncio
from contextlib import asynccontextmanager
import logging
import os
from pathlib import Path
import tempfile

from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from langchain_chroma import Chroma
from langchain_ollama import OllamaEmbeddings
from pydantic import BaseModel, Field
import whisper

from app import LLM, cadeia_qa, retriever

logger = logging.getLogger(__name__)
MAX_AUDIO_BYTES = 12 * 1024 * 1024
AUDIO_SUFFIXES = {".webm", ".ogg", ".mp4", ".m4a", ".wav", ".mp3"}


@asynccontextmanager
async def lifespan(app: FastAPI):
    vectorstore = Chroma(
        persist_directory=os.getenv("CHROMA_PATH", "./chroma_finalizacao"),
        embedding_function=OllamaEmbeddings(model="bge-m3"),
    )
    app.state.qa_chain = await cadeia_qa(await LLM(), await retriever(vectorstore))
    app.state.audio_lock = asyncio.Lock()
    app.state.modelo_whisper = None
    yield


app = FastAPI(title="Assistente Técnico TUXNET", lifespan=lifespan)

origens_padrao = ",".join(
    f"http://{host}:{porta}"
    for host in ("localhost", "127.0.0.1")
    for porta in (5173, 3000)
)
origens = os.getenv("TUXNET_CORS_ORIGINS", origens_padrao)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origem.strip() for origem in origens.split(",") if origem.strip()],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


class PerguntaRequest(BaseModel):
    pergunta: str = Field(max_length=4000)


@app.get("/")
async def read_root():
    return {"status": "API funcionando"}


@app.get("/api/assistente/status")
async def status(request: Request):
    return {
        "status": "online",
        "agente": "TUXNET",
        "pronto": getattr(request.app.state, "qa_chain", None) is not None,
    }


async def consultar(request: Request, pergunta: str):
    cadeia = getattr(request.app.state, "qa_chain", None)
    if cadeia is None:
        raise HTTPException(503, "Agente ainda não inicializado.")

    try:
        resultado = await cadeia.ainvoke({"query": pergunta})
        return {
            "resposta": resultado["result"],
            "fontes": [
                {"conteudo": doc.page_content, "metadados": doc.metadata}
                for doc in resultado.get("source_documents", [])
            ],
        }
    except Exception as erro:
        logger.exception("Erro ao consultar o agente")
        raise HTTPException(500, "Erro interno ao consultar o assistente.") from erro


@app.post("/api/assistente/perguntar")
async def perguntar(dados: PerguntaRequest, request: Request):
    pergunta = dados.pergunta.strip()
    if not pergunta:
        raise HTTPException(422, "Digite uma pergunta.")
    return {"pergunta": pergunta, **await consultar(request, pergunta)}


@app.post("/api/assistente/audio")
async def perguntar_audio(request: Request, audio: UploadFile = File(...)):
    state = request.app.state
    if getattr(state, "qa_chain", None) is None:
        raise HTTPException(503, "Agente ainda não inicializado.")

    sufixo = Path(audio.filename or "gravacao.webm").suffix.lower()
    if sufixo not in AUDIO_SUFFIXES:
        raise HTTPException(415, "Formato de áudio incompatível.")

    try:
        with tempfile.TemporaryDirectory() as pasta:
            caminho = Path(pasta) / f"gravacao{sufixo}"
            total = 0
            with caminho.open("wb") as arquivo:
                while parte := await audio.read(1024 * 1024):
                    total += len(parte)
                    if total > MAX_AUDIO_BYTES:
                        raise HTTPException(413, "O áudio deve ter até 12 MB.")
                    arquivo.write(parte)
            if total == 0:
                raise HTTPException(422, "A gravação está vazia.")

            async with state.audio_lock:
                if state.modelo_whisper is None:
                    state.modelo_whisper = await run_in_threadpool(
                        whisper.load_model, "base"
                    )
                resultado = await run_in_threadpool(
                    state.modelo_whisper.transcribe,
                    str(caminho),
                    language="pt",
                    fp16=False,
                )
    except HTTPException:
        raise
    except Exception as erro:
        logger.exception("Erro ao transcrever áudio")
        raise HTTPException(
            500, "Não foi possível transcrever o áudio. Tente novamente ou use texto."
        ) from erro
    finally:
        await audio.close()

    pergunta = resultado["text"].strip()
    if not pergunta:
        raise HTTPException(422, "Nenhuma fala foi identificada no áudio.")

    return {
        "transcricao": pergunta,
        "mensagem": "Áudio transcrito com sucesso",
        **await consultar(request, pergunta),
    }

# from contextlib import asynccontextmanager
# import tempfile
# import whisper
# import os
# from fastapi import FastAPI, HTTPException, UploadFile, File
# from pydantic import BaseModel
# from fastapi.concurrency import run_in_threadpool
# from app import retriever, LLM, cadeia_qa

# from langchain_chroma import Chroma
# from langchain_ollama import OllamaEmbeddings

# from langchain_classic.chains import RetrievalQA
# from langchain_core.prompts import PromptTemplate
# from langchain_ollama import ChatOllama
# from fastapi.middleware.cors import CORSMiddleware

# # Inicialização do VectorStore
# vectorstore = Chroma(
#     persist_directory="./chroma_finalizacao",
#     embedding_function=OllamaEmbeddings(model="bge-m3")
# )

# modelo_whisper = whisper.load_model("base")
# # Inicialização do agente
# @asynccontextmanager
# async def lifespan(app: FastAPI):

#     print("Inicializando agente TUXNET...")

#     retri = await retriever(vectorstore)
#     llm = await LLM()

#     cadeia = await cadeia_qa(llm, retri)

#     app.state.qa_chain = cadeia
#     app.state.agente_pronto = True

#     print("Agente TUXNET pronto!")

#     yield

#     print("Encerrando agente TUXNET...")


# app = FastAPI(
#     title="Assistente Técnico TUXNET",
#     lifespan=lifespan
# )

# # Configuração CORS para comunicação com React/Vite
# app.add_middleware(
#     CORSMiddleware,
#     allow_origins=[
#         "http://localhost:5173",
#         "http://127.0.0.1:5173",
#         "http://localhost:3000",
#         "http://127.0.0.1:3000",
#     ],
#     allow_credentials=True,
#     allow_methods=["*"],
#     allow_headers=["*"],
# )

# # Modelo de entrada
# class PerguntaRequest(BaseModel):
#     pergunta: str


# # Rota inicial
# @app.get("/")
# async def read_root():
#     return {"status": "API funcionando"}


# # Status do agente
# @app.get("/api/assistente/status")
# async def status():

#     return {
#         "status": "online",
#         "agente": "TUXNET",
#         "pronto": getattr(app.state, "agente_pronto", False)
#     }


# # Endpoint para perguntas
# @app.post("/api/assistente/perguntar")
# async def perguntar(dados: PerguntaRequest):
#     cadeia = getattr(app.state, "qa_chain", None)

#     if cadeia is None:
#         raise HTTPException(
#             status_code=503,
#             detail="Agente ainda não inicializado."
#         )
#     try:
#         resposta = await cadeia.ainvoke({
#             "query": dados.pergunta
#         })

#         return {
#             "pergunta": dados.pergunta,
#             "resposta": resposta["result"],
#             "fontes": [
#                 {
#                     "conteudo": doc.page_content,
#                     "metadados": doc.metadata
#                 }
#                 for doc in resposta.get("source_documents", [])
#             ]
#         }

#     except Exception as erro:
#         print(f"Erro ao consultar agente: {erro}")

#         raise HTTPException(
#             status_code=500,
#             detail="Erro interno ao consultar o assistente."
#         )

# @app.post("/api/assistente/audio")
# async def perguntar_audio(
#     audio: UploadFile = File(...)
# ):
#     caminho = None

#     try:
#         # Salva temporariamente o áudio
#         with tempfile.NamedTemporaryFile(
#             delete=False,
#             suffix=".webm"
#         ) as arquivo:

#             caminho = arquivo.name
#             arquivo.write(await audio.read())

#         # Transcreve o áudio
#         resultado = await run_in_threadpool(
#             modelo_whisper.transcribe,
#             caminho,
#             language="pt",
#             fp16=False
#         )

#         pergunta = resultado["text"].strip()

#         # Aqui você conecta sua cadeia RAG
#         resposta = await app.state.qa_chain.ainvoke(
#             {"query": pergunta}
#         )

#         return {
#             "transcricao": pergunta,
#             "resposta": resposta["result"],
#             "mensagem": "Áudio transcrito com sucesso"
#         }

#     finally:
#         if caminho and os.path.exists(caminho):
#             os.remove(caminho)