from typing import List

import numpy as np
from fastapi import HTTPException

try:
    import fitz  # type: ignore
except Exception:
    fitz = None

try:
    import easyocr  # type: ignore
except Exception:
    easyocr = None

_OCR_READER = None


def get_ocr_reader(langs_csv: str):
    global _OCR_READER

    if easyocr is None:
        raise HTTPException(status_code=503, detail='OCR indisponible: package easyocr manquant sur le serveur.')

    if _OCR_READER is None:
        lang_list = [item.strip() for item in langs_csv.split(',') if item.strip()]
        _OCR_READER = easyocr.Reader(
            lang_list,
            gpu=False,
        )

    return _OCR_READER


def extract_ocr_text_per_page(pdf_bytes: bytes, langs_csv: str) -> List[str]:
    if fitz is None:
        raise HTTPException(status_code=503, detail='OCR indisponible: package PyMuPDF manquant sur le serveur.')

    ocr_reader = get_ocr_reader(langs_csv)
    text_by_page: List[str] = []
    doc = fitz.open(stream=pdf_bytes, filetype='pdf')

    for page in doc:
        pix = page.get_pixmap(matrix=fitz.Matrix(2, 2), alpha=False)
        img = np.frombuffer(pix.samples, dtype=np.uint8).reshape((pix.height, pix.width, pix.n))
        if pix.n == 4:
            img = img[:, :, :3]

        raw_lines = ocr_reader.readtext(img, detail=0, paragraph=True)
        lines = [str(line).strip() for line in raw_lines if str(line).strip()]
        text_by_page.append('\n'.join(lines))

    doc.close()
    return text_by_page
