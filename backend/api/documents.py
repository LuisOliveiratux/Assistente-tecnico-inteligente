from __future__ import annotations

import os
import re
from pathlib import Path
from threading import Lock
from uuid import UUID

import httpx
from api.db import connection
from api.network.lookup import network_context


CHUNK_SIZE = 1100
CHUNK_OVERLAP = 180
_model_lock = Lock()
_embedding_model_instance = None


def embedding_model():
    global _embedding_model_instance
    if _embedding_model_instance is not None:
        return _embedding_model_instance
    with _model_lock:
        if _embedding_model_instance is None:
            from sentence_transformers import SentenceTransformer

            _embedding_model_instance = SentenceTransformer(
                os.environ.get("EMBEDDING_MODEL", "BAAI/bge-m3"),
                device=os.environ.get("EMBEDDING_DEVICE", "cpu"),
                cache_folder=os.environ.get("HF_HOME", "/model-cache"),
            )
    return _embedding_model_instance

def _to_pgvector_literal(vec) -> str:
    values = vec.tolist() if hasattr(vec, "tolist") else list(vec)
    return "[" + ",".join(f"{float(x):.8f}" for x in values) + "]"

def split_text(text: str) -> list[str]:
    paragraphs = [re.sub(r"\s+", " ", part).strip() for part in text.splitlines()]
    paragraphs = [part for part in paragraphs if part]
    chunks: list[str] = []
    current = ""
    for paragraph in paragraphs:
        while len(paragraph) > CHUNK_SIZE:
            if current:
                chunks.append(current)
                current = ""
            chunks.append(paragraph[:CHUNK_SIZE])
            paragraph = paragraph[CHUNK_SIZE - CHUNK_OVERLAP:]
        candidate = f"{current}\n{paragraph}".strip()
        if len(candidate) <= CHUNK_SIZE:
            current = candidate
        else:
            if current:
                chunks.append(current)
            current = (current[-CHUNK_OVERLAP:] + "\n" + paragraph).strip()
    if current:
        chunks.append(current)
    return chunks


def convert_document(path: Path) -> str:
    """Use Docling's local converter for PDF/OCR, office files, images and text."""
    from docling.document_converter import DocumentConverter

    result = DocumentConverter().convert(str(path))
    return result.document.export_to_markdown()


def index_document(document_id: UUID, path: Path) -> None:
    try:
        with connection() as conn:
            conn.execute("UPDATE documents SET status='processing', error_message=NULL WHERE id=%s", (document_id,))

        markdown = convert_document(path)
        chunks = split_text(markdown)
        if not chunks:
            raise ValueError("O conversor não encontrou texto para indexar neste arquivo.")

        model = embedding_model()
        vectors = model.encode(
            chunks,
            batch_size=8,
            normalize_embeddings=True,
            show_progress_bar=False,
            convert_to_numpy=True,
        )
        with connection() as conn:
            conn.execute("DELETE FROM document_chunks WHERE document_id=%s", (document_id,))
            rows = [
                (
                    document_id,
                    idx,
                    chunk,
                    '{"source": "docling"}',
                    _to_pgvector_literal(vector),
                )
                for idx, (chunk, vector) in enumerate(
                    zip(chunks, vectors, strict=True)
                )
            ]
            insert_sql = """INSERT INTO document_chunks
                (document_id, chunk_index, content, metadata, embedding)
                VALUES (%s, %s, %s, %s::jsonb, %s)"""
            with conn.cursor() as cur:
                cur.executemany(insert_sql, rows)
            conn.execute(
                "UPDATE documents SET status='ready', indexed_at=now(), error_message=NULL WHERE id=%s",
                (document_id,),
            )
    except Exception as exc:
        with connection() as conn:
            conn.execute(
                "UPDATE documents SET status='failed', error_message=%s WHERE id=%s",
                (str(exc)[:2000], document_id),
            )


def retrieve(question: str, limit: int = 5) -> list[dict]:
    vector = embedding_model().encode(
        [question], normalize_embeddings=True, show_progress_bar=False, convert_to_numpy=True
    )[0]
    with connection() as conn:
        rows = conn.execute(
            """SELECT c.content, c.chunk_index, d.original_filename,
                      c.embedding <=> %s AS distance
               FROM document_chunks AS c
               JOIN documents AS d ON d.id=c.document_id
               WHERE d.status='ready'
               ORDER BY c.embedding <=> %s
               LIMIT %s""",
            (_to_pgvector_literal(vector), _to_pgvector_literal(vector), limit),
        ).fetchall()
    return rows


def answer_question(question: str) -> dict:
    network = network_context(question)
    # Com dados da rede no contexto, menos trechos de manual para caber em num_ctx.
    results = retrieve(question, limit=3 if network["text"] else 5)
    if not results and not network["text"]:
        return {"answer": "Ainda não há documentos indexados para responder a essa pergunta.", "sources": []}

    sections = []
    if network["text"]:
        sections.append(f"DADOS DA REDE (banco de dados da TUXNET):\n{network['text']}")
    if results:
        sections.append("DOCUMENTOS:\n" + "\n\n".join(
            f"[Fonte {index}: {row['original_filename']}, trecho {row['chunk_index']}]\n{row['content']}"
            for index, row in enumerate(results, 1)
        ))
    joined_context = "\n\n".join(sections)
    prompt = (
        "Responda em português, com objetividade, usando apenas o contexto abaixo. "
        "Não invente dados técnicos. Se o contexto for insuficiente, diga o que falta. "
        "Separe hipótese de informação confirmada e cite os nomes das fontes. "
        "Para localização, fibras, fusões, splitter e clientes, use os DADOS DA REDE e copie "
        "nomes, números e coordenadas exatamente como estão; ignore documentos que não tratem da pergunta.\n\n"
        f"CONTEXTO:\n{joined_context}\n\nPERGUNTA:\n{question}"
    )
    base_url = os.environ.get("OLLAMA_BASE_URL", "http://host.docker.internal:11434").rstrip("/")
    response = httpx.post(
        f"{base_url}/api/chat",
        json={
            "model": os.environ.get("OLLAMA_MODEL", "qwen2.5:7b"),
            "stream": False,
            "messages": [{"role": "user", "content": prompt}],
            "options": {"temperature": 0.1, "num_ctx": 4096},
        },
        timeout=httpx.Timeout(180.0, connect=5.0),
    )
    response.raise_for_status()
    payload = response.json()
    return {
        "answer": payload.get("message", {}).get("content", ""),
        "sources": [
            {"filename": "Banco da rede: " + name.replace("/", " · "), "chunk": None, "distance": None}
            for name in network["elements"][:5]
        ] + [
            {"filename": item["original_filename"], "chunk": item["chunk_index"], "distance": item["distance"]}
            for item in results
        ],
    }
