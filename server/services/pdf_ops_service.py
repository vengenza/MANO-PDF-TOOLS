import io
import zipfile
from typing import Iterable, List, Tuple

from fastapi import HTTPException
from PIL import Image
from pypdf import PdfReader, PdfWriter

try:
    import fitz  # type: ignore
except Exception:
    fitz = None


def _load_reader(pdf_bytes: bytes, password: str | None = None) -> PdfReader:
    try:
        reader = PdfReader(io.BytesIO(pdf_bytes))
    except Exception as exc:
        raise HTTPException(status_code=400, detail='Impossible de lire le fichier PDF.') from exc

    if reader.is_encrypted:
        if password is None:
            raise HTTPException(status_code=400, detail='Le PDF est protege. Mot de passe requis.')
        ok = reader.decrypt(password)
        if ok == 0:
            raise HTTPException(status_code=400, detail='Mot de passe PDF invalide.')

    return reader


def merge_pdfs(files: Iterable[bytes]) -> bytes:
    writer = PdfWriter()
    at_least_one = False

    for file_bytes in files:
        reader = _load_reader(file_bytes)
        for page in reader.pages:
            writer.add_page(page)
            at_least_one = True

    if not at_least_one:
        raise HTTPException(status_code=400, detail='Aucune page PDF a fusionner.')

    output = io.BytesIO()
    writer.write(output)
    return output.getvalue()


def _parse_ranges(range_spec: str, total_pages: int) -> List[Tuple[int, int]]:
    ranges: List[Tuple[int, int]] = []
    parts = [p.strip() for p in range_spec.split(',') if p.strip()]

    for part in parts:
        if '-' in part:
            start_str, end_str = [v.strip() for v in part.split('-', 1)]
            start = int(start_str)
            end = int(end_str)
        else:
            start = int(part)
            end = int(part)

        if start < 1 or end < 1 or start > end or end > total_pages:
            raise HTTPException(status_code=400, detail='Plage de pages invalide.')

        ranges.append((start - 1, end - 1))

    if not ranges:
        raise HTTPException(status_code=400, detail='Aucune plage valide fournie.')

    return ranges


def split_pdf_to_zip(pdf_bytes: bytes, mode: str, ranges: str | None = None) -> bytes:
    reader = _load_reader(pdf_bytes)
    total = len(reader.pages)
    if total == 0:
        raise HTTPException(status_code=400, detail='Le PDF ne contient aucune page.')

    zip_buffer = io.BytesIO()
    with zipfile.ZipFile(zip_buffer, mode='w', compression=zipfile.ZIP_DEFLATED) as zip_file:
        if mode == 'all':
            for i in range(total):
                writer = PdfWriter()
                writer.add_page(reader.pages[i])
                part = io.BytesIO()
                writer.write(part)
                zip_file.writestr(f'page_{i + 1}.pdf', part.getvalue())
        elif mode == 'range':
            if not ranges:
                raise HTTPException(status_code=400, detail='Renseignez les plages de pages.')
            parsed = _parse_ranges(ranges, total)
            for idx, (start, end) in enumerate(parsed, start=1):
                writer = PdfWriter()
                for p in range(start, end + 1):
                    writer.add_page(reader.pages[p])
                part = io.BytesIO()
                writer.write(part)
                zip_file.writestr(f'part_{idx}.pdf', part.getvalue())
        else:
            raise HTTPException(status_code=400, detail='Mode de decoupage invalide.')

    return zip_buffer.getvalue()


def compress_pdf(pdf_bytes: bytes) -> bytes:
    reader = _load_reader(pdf_bytes)
    writer = PdfWriter()
    for page in reader.pages:
        writer.add_page(page)

    output = io.BytesIO()
    writer.write(output)
    return output.getvalue()


def rotate_pdf(pdf_bytes: bytes, angle: int) -> bytes:
    if angle not in {90, 180, 270}:
        raise HTTPException(status_code=400, detail='Angle invalide. Utilisez 90, 180 ou 270.')

    reader = _load_reader(pdf_bytes)
    writer = PdfWriter()
    for page in reader.pages:
        page.rotate(angle)
        writer.add_page(page)

    output = io.BytesIO()
    writer.write(output)
    return output.getvalue()


def protect_pdf(pdf_bytes: bytes, password: str) -> bytes:
    if not password.strip():
        raise HTTPException(status_code=400, detail='Mot de passe requis.')

    reader = _load_reader(pdf_bytes)
    writer = PdfWriter()
    for page in reader.pages:
        writer.add_page(page)

    writer.encrypt(password)
    output = io.BytesIO()
    writer.write(output)
    return output.getvalue()


def unlock_pdf(pdf_bytes: bytes, password: str | None) -> bytes:
    reader = _load_reader(pdf_bytes, password=password)
    writer = PdfWriter()
    for page in reader.pages:
        writer.add_page(page)

    output = io.BytesIO()
    writer.write(output)
    return output.getvalue()


def watermark_pdf(pdf_bytes: bytes, text: str) -> bytes:
    if fitz is None:
        raise HTTPException(status_code=503, detail='Watermark indisponible: PyMuPDF manquant.')
    if not text.strip():
        raise HTTPException(status_code=400, detail='Texte de filigrane requis.')

    doc = fitz.open(stream=pdf_bytes, filetype='pdf')
    for page in doc:
        rect = page.rect
        page.insert_text(
            (rect.width * 0.2, rect.height * 0.55),
            text,
            fontsize=36,
            color=(0.8, 0.1, 0.1),
            overlay=True,
        )

    out = doc.tobytes(garbage=3, deflate=True)
    doc.close()
    return out


def add_page_numbers(pdf_bytes: bytes, prefix: str = '') -> bytes:
    if fitz is None:
        raise HTTPException(status_code=503, detail='Numerotation indisponible: PyMuPDF manquant.')

    doc = fitz.open(stream=pdf_bytes, filetype='pdf')
    for i, page in enumerate(doc, start=1):
        rect = page.rect
        text = f'{prefix}{i}'
        page.insert_text(
            (rect.width / 2 - 20, rect.height - 20),
            text,
            fontsize=12,
            color=(0, 0, 0),
            overlay=True,
        )

    out = doc.tobytes(garbage=3, deflate=True)
    doc.close()
    return out


def pdf_to_images_zip(pdf_bytes: bytes) -> bytes:
    if fitz is None:
        raise HTTPException(status_code=503, detail='PDF vers images indisponible: PyMuPDF manquant.')

    doc = fitz.open(stream=pdf_bytes, filetype='pdf')
    zip_buffer = io.BytesIO()

    with zipfile.ZipFile(zip_buffer, mode='w', compression=zipfile.ZIP_DEFLATED) as zip_file:
        for i, page in enumerate(doc, start=1):
            pix = page.get_pixmap(matrix=fitz.Matrix(2, 2), alpha=False)
            zip_file.writestr(f'page_{i}.jpg', pix.tobytes('jpg'))

    doc.close()
    return zip_buffer.getvalue()


def images_to_pdf(images: Iterable[bytes]) -> bytes:
    pil_images: List[Image.Image] = []
    for img_bytes in images:
        try:
            img = Image.open(io.BytesIO(img_bytes)).convert('RGB')
            pil_images.append(img)
        except Exception as exc:
            raise HTTPException(status_code=400, detail='Image invalide fournie.') from exc

    if not pil_images:
        raise HTTPException(status_code=400, detail='Aucune image a convertir.')

    output = io.BytesIO()
    first = pil_images[0]
    rest = pil_images[1:]
    first.save(output, format='PDF', save_all=True, append_images=rest)
    return output.getvalue()
