import io
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
from typing import List

import numpy as np
import requests
import torch
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from PIL import Image
from pypdf import PdfReader
from docx import Document

try:
    import fitz  # type: ignore
except Exception:
    fitz = None

try:
    import easyocr  # type: ignore
except Exception:
    easyocr = None

from server.u2net import U2NET

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / 'u2net.pth'
MODEL_URL = 'https://github.com/xuebinqin/U-2-Net/releases/download/v1.0/u2net.pth'

app = FastAPI(title='EasyPDF Remove Background')

allowed_origins = [origin.strip() for origin in os.getenv('ALLOWED_ORIGINS', '*').split(',') if origin.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=['*'],
    allow_headers=['*'],
)


def download_model():
    if MODEL_PATH.exists():
        return

    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    with requests.get(MODEL_URL, stream=True, timeout=30) as response:
        response.raise_for_status()
        with open(MODEL_PATH, 'wb') as f:
            for chunk in response.iter_content(chunk_size=8192):
                if chunk:
                    f.write(chunk)


def norm_pred(d):
    ma = torch.max(d)
    mi = torch.min(d)
    return (d - mi) / (ma - mi + 1e-8)


def load_model():
    download_model()
    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    model = U2NET(3, 1)
    model.load_state_dict(torch.load(MODEL_PATH, map_location=device))
    model.to(device)
    model.eval()
    return model


NET = load_model()
DEVICE = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
OCR_READER = None


def preprocess_image(image: Image.Image) -> torch.Tensor:
    image = image.resize((320, 320), Image.BILINEAR)
    img_np = np.array(image).astype(np.float32) / 255.0
    img_np = img_np.transpose((2, 0, 1))
    img_tensor = torch.from_numpy(img_np).unsqueeze(0).to(DEVICE)
    mean = torch.tensor([0.485, 0.456, 0.406], device=DEVICE).view(1, 3, 1, 1)
    std = torch.tensor([0.229, 0.224, 0.225], device=DEVICE).view(1, 3, 1, 1)
    return (img_tensor - mean) / std


def postprocess_mask(mask: torch.Tensor, size):
    mask = mask.squeeze().cpu().numpy()
    mask = (mask - mask.min()) / (mask.max() - mask.min() + 1e-8)
    mask_image = Image.fromarray((mask * 255).astype('uint8'))
    mask_image = mask_image.resize(size, Image.BILINEAR)
    return mask_image


def apply_alpha(image: Image.Image, mask_image: Image.Image) -> Image.Image:
    image = image.convert('RGBA')
    mask = np.array(mask_image)
    rgba = np.array(image)
    rgba[..., 3] = mask
    return Image.fromarray(rgba)


def safe_stem(filename: str | None, fallback: str) -> str:
    if not filename:
        return fallback
    stem = Path(filename).stem.strip()
    return stem if stem else fallback


def get_ocr_reader():
    global OCR_READER
    if easyocr is None:
        raise HTTPException(status_code=503, detail='OCR indisponible: package easyocr manquant sur le serveur.')

    if OCR_READER is None:
        langs_env = os.getenv('OCR_LANGS', 'fr,en')
        lang_list = [item.strip() for item in langs_env.split(',') if item.strip()]
        OCR_READER = easyocr.Reader(lang_list, gpu=torch.cuda.is_available())

    return OCR_READER


def extract_ocr_text_per_page(pdf_bytes: bytes) -> List[str]:
    if fitz is None:
        raise HTTPException(status_code=503, detail='OCR indisponible: package PyMuPDF manquant sur le serveur.')

    ocr_reader = get_ocr_reader()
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


def convert_office_file_to_pdf(file_bytes: bytes, suffix: str) -> bytes:
    libreoffice_bin = shutil.which('libreoffice') or shutil.which('soffice')
    if not libreoffice_bin:
        raise HTTPException(
            status_code=503,
            detail='Conversion Office indisponible: LibreOffice n\'est pas installe sur le serveur.',
        )

    with tempfile.TemporaryDirectory() as temp_dir:
        temp_path = Path(temp_dir)
        input_path = temp_path / f'input{suffix}'
        output_path = temp_path / 'input.pdf'
        input_path.write_bytes(file_bytes)

        command = [
            libreoffice_bin,
            '--headless',
            '--convert-to',
            'pdf',
            '--outdir',
            str(temp_path),
            str(input_path),
        ]

        try:
            completed = subprocess.run(command, capture_output=True, text=True, timeout=120, check=False)
        except subprocess.TimeoutExpired as exc:
            raise HTTPException(status_code=504, detail='La conversion Office a expire.') from exc

        if completed.returncode != 0:
            detail = (completed.stderr or completed.stdout or 'Erreur de conversion Office.').strip()
            raise HTTPException(status_code=500, detail=detail)

        if not output_path.exists():
            generated_pdfs = list(temp_path.glob('*.pdf'))
            if generated_pdfs:
                output_path = generated_pdfs[0]

        if not output_path.exists():
            raise HTTPException(status_code=500, detail='Le PDF converti n\'a pas ete genere.')

        return output_path.read_bytes()


@app.post('/api/remove-background')
async def remove_background(image: UploadFile = File(...)):
    if image.content_type not in {'image/png', 'image/jpeg', 'image/jpg'}:
        raise HTTPException(status_code=400, detail='Format non pris en charge. Utilisez JPG ou PNG.')

    file_bytes = await image.read()
    try:
        original_image = Image.open(io.BytesIO(file_bytes)).convert('RGB')
    except OSError:
        raise HTTPException(status_code=400, detail='Impossible de lire l\'image.')

    input_tensor = preprocess_image(original_image)
    with torch.no_grad():
        preds = NET(input_tensor)
        mask = preds[0][0]

    mask_image = postprocess_mask(mask, original_image.size)
    result_image = apply_alpha(original_image, mask_image)

    output = io.BytesIO()
    result_image.save(output, format='PNG')
    output.seek(0)

    return StreamingResponse(output, media_type='image/png')


@app.post('/api/pdf-to-word')
async def pdf_to_word(pdf: UploadFile = File(...), force_ocr: bool = Form(False)):
    allowed_types = {'application/pdf'}
    if pdf.content_type not in allowed_types and not (pdf.filename or '').lower().endswith('.pdf'):
        raise HTTPException(status_code=400, detail='Format non pris en charge. Utilisez un fichier PDF.')

    file_bytes = await pdf.read()
    if not file_bytes:
        raise HTTPException(status_code=400, detail='Le fichier PDF est vide.')

    try:
        reader = PdfReader(io.BytesIO(file_bytes))
    except Exception as exc:
        raise HTTPException(status_code=400, detail='Impossible de lire ce fichier PDF.') from exc

    doc = Document()
    doc.add_heading('Converted from PDF', level=1)

    extracted_any_text = False
    native_text_by_page: List[str] = []
    for page_index, page in enumerate(reader.pages, start=1):
        page_text = page.extract_text() or ''
        page_text = page_text.strip()
        native_text_by_page.append(page_text)
        if page_text:
            extracted_any_text = True

    if not reader.pages:
        raise HTTPException(status_code=400, detail='Ce PDF ne contient aucune page exploitable.')

    should_use_ocr = force_ocr or not extracted_any_text
    ocr_text_by_page: List[str] = []
    if should_use_ocr:
        ocr_text_by_page = extract_ocr_text_per_page(file_bytes)
        doc.add_paragraph('OCR mode enabled for scanned or image-based pages.')

    for page_index in range(len(reader.pages)):
        doc.add_heading(f'Page {page_index + 1}', level=2)
        page_text = native_text_by_page[page_index]

        if should_use_ocr:
            page_text = ocr_text_by_page[page_index] if page_index < len(ocr_text_by_page) else ''

        if page_text:
            for line in page_text.splitlines():
                if line.strip():
                    doc.add_paragraph(line)
        else:
            doc.add_paragraph('[No extractable text found on this page]')

    output = io.BytesIO()
    doc.save(output)
    output.seek(0)

    output_name = f"{safe_stem(pdf.filename, 'converted')}.docx"
    headers = {'Content-Disposition': f'attachment; filename="{output_name}"'}
    return StreamingResponse(
        output,
        media_type='application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        headers=headers,
    )


@app.post('/api/ocr-pdf')
async def ocr_pdf(pdf: UploadFile = File(...)):
    allowed_types = {'application/pdf'}
    if pdf.content_type not in allowed_types and not (pdf.filename or '').lower().endswith('.pdf'):
        raise HTTPException(status_code=400, detail='Format non pris en charge. Utilisez un fichier PDF.')

    file_bytes = await pdf.read()
    if not file_bytes:
        raise HTTPException(status_code=400, detail='Le fichier PDF est vide.')

    text_by_page = extract_ocr_text_per_page(file_bytes)
    if not text_by_page:
        raise HTTPException(status_code=400, detail='Aucun texte OCR n\'a pu etre detecte.')

    chunks = []
    for idx, text in enumerate(text_by_page, start=1):
        chunks.append(f'--- Page {idx} ---')
        chunks.append(text if text else '[No OCR text detected]')
        chunks.append('')

    output = io.BytesIO('\n'.join(chunks).encode('utf-8'))
    output_name = f"{safe_stem(pdf.filename, 'ocr')}_ocr.txt"
    headers = {'Content-Disposition': f'attachment; filename="{output_name}"'}
    return StreamingResponse(output, media_type='text/plain; charset=utf-8', headers=headers)


@app.post('/api/office-to-pdf')
async def office_to_pdf(file: UploadFile = File(...), target: str = Form(...)):
    allowed_targets = {
        'excel-to-pdf': {'.xls', '.xlsx'},
        'powerpoint-to-pdf': {'.ppt', '.pptx'},
    }

    if target not in allowed_targets:
        raise HTTPException(status_code=400, detail='Cible de conversion invalide.')

    filename = file.filename or ''
    suffix = Path(filename).suffix.lower()
    if suffix not in allowed_targets[target]:
        raise HTTPException(status_code=400, detail='Extension de fichier non prise en charge pour cette conversion.')

    file_bytes = await file.read()
    if not file_bytes:
        raise HTTPException(status_code=400, detail='Le fichier source est vide.')

    pdf_bytes = convert_office_file_to_pdf(file_bytes, suffix)
    output_name = f"{safe_stem(filename, 'converted')}.pdf"
    headers = {'Content-Disposition': f'attachment; filename="{output_name}"'}
    return StreamingResponse(io.BytesIO(pdf_bytes), media_type='application/pdf', headers=headers)
