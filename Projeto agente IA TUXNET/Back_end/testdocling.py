from pathlib import Path
from docling.document_converter import DocumentConverter

# Caminho do PDF local (ou uma URL de PDF)
caminho_pdf = "/mnt/c/Users/Guilherme/Documents/Assistente-tecnico-inteligente/Projeto agente IA TUXNET/SENTIDO P.ALEGRE F31.sor.pdf"

# Inicializa o conversor e processa o documento
converter = DocumentConverter()
i = 0
for arquivo in Path(caminho_pdf).iterdir():
    resultado = converter.convert(str(arquivo))

    # Exporta o conteúdo estruturado para Markdown
    markdown_extraido = resultado.document.export_to_markdown()

    # Exibe no terminal
    print(f"Conteúdo extraído de {arquivo.name}:\n")
    print(markdown_extraido)
    print("\n" + "="*80 + "\n")
    if i == 2:
        break
    # Salva em um arquivo .md com o mesmo nome do PDF
    Path(f"{arquivo.stem}.md").write_text(markdown_extraido, encoding="utf-8")

# resultado = converter.convert(caminho_pdf)

# # Exporta o conteúdo estruturado para Markdown
# markdown_extraido = resultado.document.export_to_markdown()

# # Exibe no terminal
# print(markdown_extraido)

# Salva em um arquivo .md
# Path("saida.md").write_text(markdown_extraido, encoding="utf-8")