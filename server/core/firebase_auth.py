from typing import Optional

from fastapi import Header, HTTPException

from server.core.config import settings


async def verify_optional_firebase_token(authorization: Optional[str] = Header(default=None)) -> str:
    if not settings.firebase_required:
        return 'anonymous'

    if not authorization or not authorization.lower().startswith('bearer '):
        raise HTTPException(status_code=401, detail='Token Firebase manquant.')

    token = authorization.split(' ', 1)[1].strip()
    if not token:
        raise HTTPException(status_code=401, detail='Token Firebase invalide.')

    # Placeholder: verification JWT Firebase reelle a brancher ensuite.
    return 'firebase-user'
