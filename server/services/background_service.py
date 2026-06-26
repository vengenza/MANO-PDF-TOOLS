import io
from typing import Any, Callable

from fastapi import HTTPException
from PIL import Image

_REMBG_REMOVE: Callable[..., bytes] | None = None
_REMBG_SESSION: Any | None = None


def _get_rembg_runtime() -> tuple[Callable[..., bytes], Any]:
    global _REMBG_REMOVE
    global _REMBG_SESSION

    if _REMBG_REMOVE is None:
        try:
            from rembg import new_session, remove  # type: ignore
        except Exception as exc:
            raise HTTPException(status_code=503, detail='Suppression d\'arriere-plan indisponible: package rembg manquant.') from exc

        _REMBG_REMOVE = remove
        _REMBG_SESSION = new_session()

    return _REMBG_REMOVE, _REMBG_SESSION


def remove_background_png(file_bytes: bytes) -> bytes:
    if not file_bytes:
        raise HTTPException(status_code=400, detail='Le fichier image est vide.')

    try:
        _ = Image.open(io.BytesIO(file_bytes)).convert('RGB')
    except OSError as exc:
        raise HTTPException(status_code=400, detail='Impossible de lire l\'image.') from exc

    try:
        rembg_remove, rembg_session = _get_rembg_runtime()
        removed_bytes = rembg_remove(file_bytes, session=rembg_session)
        result_image = Image.open(io.BytesIO(removed_bytes)).convert('RGBA')
    except Exception as exc:
        raise HTTPException(status_code=500, detail='Echec de suppression d\'arriere-plan.') from exc

    output = io.BytesIO()
    result_image.save(output, format='PNG')
    return output.getvalue()
