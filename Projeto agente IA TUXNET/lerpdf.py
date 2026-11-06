import pymupdf 

def extract_text_from_pdf(pdf_path):
    pymupdf_document = pymupdf.open(pdf_path)
    