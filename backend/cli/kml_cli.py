"""Envia um KML ao importador oficial do backend, sem caminhos locais fixos."""

import argparse
from pathlib import Path

import httpx


def main():
    parser = argparse.ArgumentParser(description="Importa uma rede KML para o PostGIS local")
    parser.add_argument("arquivo", type=Path, help="Caminho do arquivo .kml")
    parser.add_argument("--api", default="http://127.0.0.1:8000")
    args = parser.parse_args()
    if not args.arquivo.is_file() or args.arquivo.suffix.lower() != ".kml":
        parser.error("Informe um arquivo .kml existente.")

    with args.arquivo.open("rb") as stream:
        response = httpx.post(
            f"{args.api.rstrip('/')}/api/network/import-kml",
            files={"file": (args.arquivo.name, stream, "application/vnd.google-earth.kml+xml")},
            timeout=300.0,
        )
    response.raise_for_status()
    print(response.json())


if __name__ == "__main__":
    main()
