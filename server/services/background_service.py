import io

from fastapi import HTTPException
from PIL import Image
from rembg import remove as rembg_remove


def remove_background_png(file_bytes: bytes) -> bytes:
    if not file_bytes:
        raise HTTPException(status_code=400, detail='Le fichier image est vide.')

    try:
        _ = Image.open(io.BytesIO(file_bytes)).convert('RGB')
    except OSError as exc:
        raise HTTPException(status_code=400, detail='Impossible de lire l\'image.') from exc

    try:
        removed_bytes = rembg_remove(file_bytes)
        result_image = Image.open(io.BytesIO(removed_bytes)).convert('RGBA')
    except Exception as exc:
        raise HTTPException(status_code=500, detail='Echec de suppression d\'arriere-plan.') from exc

    output = io.BytesIO()
    result_image.save(output, format='PNG')
    return output.getvalue()
