import io
import re
from typing import Any, Dict, List

from fastapi import HTTPException
from PIL import Image
from pypdf import PdfReader

from server.services.ocr_service import get_ocr_reader

try:
    from deep_translator import GoogleTranslator
except Exception:
    GoogleTranslator = None


def extract_text_from_pdf_bytes(pdf_bytes: bytes) -> str:
    try:
        reader = PdfReader(io.BytesIO(pdf_bytes))
    except Exception as exc:
        raise HTTPException(status_code=400, detail='Impossible de lire le PDF.') from exc

    all_text: List[str] = []
    for page in reader.pages:
        page_text = (page.extract_text() or '').strip()
        if page_text:
            all_text.append(page_text)

    text = '\n\n'.join(all_text).strip()
    if not text:
        raise HTTPException(status_code=400, detail='Aucun texte exploitable trouve dans ce PDF.')
    return text


def summarize_text(text: str, max_sentences: int = 5) -> str:
    cleaned = re.sub(r'\s+', ' ', text).strip()
    if not cleaned:
        raise HTTPException(status_code=400, detail='Texte vide pour le resume.')

    sentences = re.split(r'(?<=[.!?])\s+', cleaned)
    sentences = [s.strip() for s in sentences if s.strip()]
    if not sentences:
        return cleaned[:600]

    max_sentences = max(1, min(max_sentences, 10))
    return ' '.join(sentences[:max_sentences])


def translate_text(text: str, target_lang: str) -> str:
    if not text.strip():
        raise HTTPException(status_code=400, detail='Texte vide a traduire.')

    if GoogleTranslator is None:
        raise HTTPException(status_code=503, detail='Traduction indisponible: package deep-translator manquant.')

    try:
        translated = GoogleTranslator(source='auto', target=target_lang).translate(text)
    except Exception as exc:
        raise HTTPException(status_code=500, detail='Echec de traduction automatique.') from exc

    return translated


def answer_question_from_pdf_text(text: str, question: str) -> str:
    if not question.strip():
        raise HTTPException(status_code=400, detail='Question vide.')

    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    if not lines:
        raise HTTPException(status_code=400, detail='Aucun contenu pour repondre.')

    q_terms = {tok.lower() for tok in re.findall(r'\w+', question) if len(tok) > 2}
    if not q_terms:
        return lines[0][:500]

    scored: List[tuple[int, str]] = []
    for line in lines:
        l_terms = {tok.lower() for tok in re.findall(r'\w+', line) if len(tok) > 2}
        score = len(q_terms.intersection(l_terms))
        if score > 0:
            scored.append((score, line))

    if not scored:
        return 'Aucune reponse pertinente trouvee dans le document.'

    scored.sort(key=lambda x: x[0], reverse=True)
    top_lines = [item[1] for item in scored[:3]]
    return ' '.join(top_lines)


def extract_tables_from_text(text: str) -> List[List[str]]:
    rows: List[List[str]] = []
    for line in text.splitlines():
        raw = line.strip()
        if not raw:
            continue

        if '|' in raw:
            parts = [p.strip() for p in raw.split('|') if p.strip()]
        elif '\t' in raw:
            parts = [p.strip() for p in raw.split('\t') if p.strip()]
        elif raw.count(',') >= 2:
            parts = [p.strip() for p in raw.split(',') if p.strip()]
        else:
            continue

        if len(parts) >= 2:
            rows.append(parts)

    return rows


def extract_forms_from_text(text: str) -> List[Dict[str, Any]]:
    patterns = [
        r'(nom|name)\s*[:\-]\s*(.+)',
        r'(email|e-mail)\s*[:\-]\s*(.+)',
        r'(telephone|phone|mobile)\s*[:\-]\s*(.+)',
        r'(adresse|address)\s*[:\-]\s*(.+)',
        r'(date)\s*[:\-]\s*(.+)',
    ]

    fields: List[Dict[str, Any]] = []
    for line in text.splitlines():
        raw = line.strip()
        if not raw:
            continue

        for pattern in patterns:
            match = re.search(pattern, raw, flags=re.IGNORECASE)
            if match:
                fields.append({'field': match.group(1), 'value': match.group(2).strip(), 'line': raw})
                break

    return fields


def ocr_image_text(image_bytes: bytes, langs_csv: str) -> str:
    if not image_bytes:
        raise HTTPException(status_code=400, detail='Le fichier image est vide.')

    try:
        image = Image.open(io.BytesIO(image_bytes)).convert('RGB')
    except Exception as exc:
        raise HTTPException(status_code=400, detail='Image invalide.') from exc

    ocr_reader = get_ocr_reader(langs_csv)
    lines = ocr_reader.readtext(image, detail=0, paragraph=True)
    joined = '\n'.join([str(line).strip() for line in lines if str(line).strip()]).strip()
    if not joined:
        raise HTTPException(status_code=400, detail='Aucun texte detecte dans l\'image.')

    return joined


def upscale_image_to_png(image_bytes: bytes, scale: int) -> bytes:
    if scale < 2 or scale > 4:
        raise HTTPException(status_code=400, detail='Le facteur d\'agrandissement doit etre entre 2 et 4.')

    try:
        image = Image.open(io.BytesIO(image_bytes)).convert('RGB')
    except Exception as exc:
        raise HTTPException(status_code=400, detail='Image invalide.') from exc

    new_size = (image.width * scale, image.height * scale)
    upscaled = image.resize(new_size, Image.Resampling.LANCZOS)

    output = io.BytesIO()
    upscaled.save(output, format='PNG', optimize=True)
    return output.getvalue()
