"""Command-line client for the local API (Docling and pgvector run in the backend)."""

import argparse
from pathlib import Path

import httpx


def main():
    parser = argparse.ArgumentParser(description="Cliente local da API TUXNET")
    parser.add_argument("--api", default="http://127.0.0.1:8000")
    subparsers = parser.add_subparsers(dest="command", required=True)
    ask = subparsers.add_parser("perguntar", help="Pergunta ao RAG de PostgreSQL/pgvector")
    ask.add_argument("texto")
    upload = subparsers.add_parser("indexar", help="Envia um documento ao backend")
    upload.add_argument("arquivo", type=Path)
    args = parser.parse_args()

    with httpx.Client(base_url=args.api.rstrip("/"), timeout=180.0) as client:
        if args.command == "perguntar":
            response = client.post("/api/assistant/ask", json={"question": args.texto})
            response.raise_for_status()
            data = response.json()
            print(data["answer"])
            for source in data.get("sources", []):
                print(f"- {source['filename']} · trecho {source['chunk']}")
        else:
            if not args.arquivo.is_file():
                parser.error(f"Arquivo não encontrado: {args.arquivo}")
            with args.arquivo.open("rb") as stream:
                response = client.post("/api/documents", files={"file": (args.arquivo.name, stream)})
            response.raise_for_status()
            print(response.json())


if __name__ == "__main__":
    main()
