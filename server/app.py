import io
import logging
import os
from pathlib import Path
from typing import List

from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pypdf import PdfReader
from docx import Document

from server.core.config import settings
from server.core.exceptions import register_exception_handlers
from server.core.firebase_auth import verify_optional_firebase_token
from server.core.logging_config import configure_logging
from server.core.monitoring import router as monitoring_router
from server.core.upload_security import read_upload_bytes
from server.db.database import init_db
from server.services.background_service import remove_background_png
from server.services.ai_tools_service import (
    answer_question_from_pdf_text,
    extract_forms_from_text,
    extract_tables_from_text,
    extract_text_from_pdf_bytes,
    ocr_image_text,
    summarize_text,
    translate_text,
    upscale_image_to_png,
)
from server.services.ocr_service import extract_ocr_text_per_page
from server.services.office_service import convert_office_file_to_pdf
from server.utils.files import safe_stem

app = FastAPI(title=settings.app_name)

configure_logging(settings.log_level)

logger = logging.getLogger('easypdf.api')
MAX_UPLOAD_MB = settings.max_upload_mb
MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024

allowed_origins = [origin.strip() for origin in os.getenv('ALLOWED_ORIGINS', '*').split(',') if origin.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=['*'],
    allow_headers=['*'],
)
register_exception_handlers(app)
app.include_router(monitoring_router)


@app.on_event('startup')
def on_startup():
    init_db()
    logger.info('API startup complete. env=%s max_upload_mb=%s', settings.app_env, settings.max_upload_mb)


@app.post('/api/remove-background')
async def remove_background(
    image: UploadFile = File(...),
    _: str = Depends(verify_optional_firebase_token),
):
    if image.content_type not in {'image/png', 'image/jpeg', 'image/jpg'}:
        raise HTTPException(status_code=400, detail='Format non pris en charge. Utilisez JPG ou PNG.')

    logger.info('remove-background request: filename=%s', image.filename)
    file_bytes = await read_upload_bytes(image, 'Le fichier image est vide.', MAX_UPLOAD_BYTES, MAX_UPLOAD_MB)
    png_bytes = remove_background_png(file_bytes)
    return StreamingResponse(io.BytesIO(png_bytes), media_type='image/png')


@app.post('/api/pdf-to-word')
async def pdf_to_word(
    pdf: UploadFile = File(...),
    force_ocr: bool = Form(False),
    _: str = Depends(verify_optional_firebase_token),
):
    allowed_types = {'application/pdf'}
    if pdf.content_type not in allowed_types and not (pdf.filename or '').lower().endswith('.pdf'):
        raise HTTPException(status_code=400, detail='Format non pris en charge. Utilisez un fichier PDF.')

    logger.info('pdf-to-word request: filename=%s force_ocr=%s', pdf.filename, force_ocr)
    file_bytes = await read_upload_bytes(pdf, 'Le fichier PDF est vide.', MAX_UPLOAD_BYTES, MAX_UPLOAD_MB)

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
        ocr_text_by_page = extract_ocr_text_per_page(file_bytes, settings.ocr_langs)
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
async def ocr_pdf(
    pdf: UploadFile = File(...),
    _: str = Depends(verify_optional_firebase_token),
):
    allowed_types = {'application/pdf'}
    if pdf.content_type not in allowed_types and not (pdf.filename or '').lower().endswith('.pdf'):
        raise HTTPException(status_code=400, detail='Format non pris en charge. Utilisez un fichier PDF.')

    logger.info('ocr-pdf request: filename=%s', pdf.filename)
    file_bytes = await read_upload_bytes(pdf, 'Le fichier PDF est vide.', MAX_UPLOAD_BYTES, MAX_UPLOAD_MB)

    text_by_page = extract_ocr_text_per_page(file_bytes, settings.ocr_langs)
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
async def office_to_pdf(
    file: UploadFile = File(...),
    target: str = Form(...),
    _: str = Depends(verify_optional_firebase_token),
):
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

    logger.info('office-to-pdf request: filename=%s target=%s', file.filename, target)
    file_bytes = await read_upload_bytes(file, 'Le fichier source est vide.', MAX_UPLOAD_BYTES, MAX_UPLOAD_MB)

    pdf_bytes = convert_office_file_to_pdf(file_bytes, suffix)
    output_name = f"{safe_stem(filename, 'converted')}.pdf"
    headers = {'Content-Disposition': f'attachment; filename="{output_name}"'}
    return StreamingResponse(io.BytesIO(pdf_bytes), media_type='application/pdf', headers=headers)


@app.get('/api/health')
async def health_check():
    return {'status': 'ok'}


@app.post('/api/ocr-image')
async def ocr_image(
    image: UploadFile = File(...),
    _: str = Depends(verify_optional_firebase_token),
):
    if image.content_type not in {'image/png', 'image/jpeg', 'image/jpg'}:
        raise HTTPException(status_code=400, detail='Format non pris en charge. Utilisez JPG ou PNG.')

    logger.info('ocr-image request: filename=%s', image.filename)
    file_bytes = await read_upload_bytes(image, 'Le fichier image est vide.', MAX_UPLOAD_BYTES, MAX_UPLOAD_MB)
    text = ocr_image_text(file_bytes, settings.ocr_langs)
    return {'text': text}


@app.post('/api/image-upscale')
async def image_upscale(
    image: UploadFile = File(...),
    scale: int = Form(2),
    _: str = Depends(verify_optional_firebase_token),
):
    if image.content_type not in {'image/png', 'image/jpeg', 'image/jpg'}:
        raise HTTPException(status_code=400, detail='Format non pris en charge. Utilisez JPG ou PNG.')

    logger.info('image-upscale request: filename=%s scale=%s', image.filename, scale)
    file_bytes = await read_upload_bytes(image, 'Le fichier image est vide.', MAX_UPLOAD_BYTES, MAX_UPLOAD_MB)
    png_bytes = upscale_image_to_png(file_bytes, scale)
    return StreamingResponse(io.BytesIO(png_bytes), media_type='image/png')


@app.post('/api/ai/pdf-summary')
async def ai_pdf_summary(
    pdf: UploadFile = File(...),
    max_sentences: int = Form(5),
    _: str = Depends(verify_optional_firebase_token),
):
    if pdf.content_type != 'application/pdf' and not (pdf.filename or '').lower().endswith('.pdf'):
        raise HTTPException(status_code=400, detail='Format non pris en charge. Utilisez un fichier PDF.')

    logger.info('ai/pdf-summary request: filename=%s max_sentences=%s', pdf.filename, max_sentences)
    file_bytes = await read_upload_bytes(pdf, 'Le fichier PDF est vide.', MAX_UPLOAD_BYTES, MAX_UPLOAD_MB)
    text = extract_text_from_pdf_bytes(file_bytes)
    summary = summarize_text(text, max_sentences=max_sentences)
    return {'summary': summary}


@app.post('/api/ai/translation')
async def ai_translation(
    text: str = Form(...),
    target_lang: str = Form('en'),
    _: str = Depends(verify_optional_firebase_token),
):
    logger.info('ai/translation request: target_lang=%s', target_lang)
    translated = translate_text(text, target_lang)
    return {'translated_text': translated, 'target_lang': target_lang}


@app.post('/api/ai/chat-with-pdf')
async def ai_chat_with_pdf(
    pdf: UploadFile = File(...),
    question: str = Form(...),
    _: str = Depends(verify_optional_firebase_token),
):
    if pdf.content_type != 'application/pdf' and not (pdf.filename or '').lower().endswith('.pdf'):
        raise HTTPException(status_code=400, detail='Format non pris en charge. Utilisez un fichier PDF.')

    logger.info('ai/chat-with-pdf request: filename=%s', pdf.filename)
    file_bytes = await read_upload_bytes(pdf, 'Le fichier PDF est vide.', MAX_UPLOAD_BYTES, MAX_UPLOAD_MB)
    text = extract_text_from_pdf_bytes(file_bytes)
    answer = answer_question_from_pdf_text(text, question)
    return {'answer': answer}


@app.post('/api/ai/extract-tables')
async def ai_extract_tables(
    pdf: UploadFile = File(...),
    _: str = Depends(verify_optional_firebase_token),
):
    if pdf.content_type != 'application/pdf' and not (pdf.filename or '').lower().endswith('.pdf'):
        raise HTTPException(status_code=400, detail='Format non pris en charge. Utilisez un fichier PDF.')

    logger.info('ai/extract-tables request: filename=%s', pdf.filename)
    file_bytes = await read_upload_bytes(pdf, 'Le fichier PDF est vide.', MAX_UPLOAD_BYTES, MAX_UPLOAD_MB)
    text = extract_text_from_pdf_bytes(file_bytes)
    tables = extract_tables_from_text(text)
    return {'tables': tables, 'count': len(tables)}


@app.post('/api/ai/extract-forms')
async def ai_extract_forms(
    pdf: UploadFile = File(...),
    _: str = Depends(verify_optional_firebase_token),
):
    if pdf.content_type != 'application/pdf' and not (pdf.filename or '').lower().endswith('.pdf'):
        raise HTTPException(status_code=400, detail='Format non pris en charge. Utilisez un fichier PDF.')

    logger.info('ai/extract-forms request: filename=%s', pdf.filename)
    file_bytes = await read_upload_bytes(pdf, 'Le fichier PDF est vide.', MAX_UPLOAD_BYTES, MAX_UPLOAD_MB)
    text = extract_text_from_pdf_bytes(file_bytes)
    fields = extract_forms_from_text(text)
    return {'fields': fields, 'count': len(fields)}
