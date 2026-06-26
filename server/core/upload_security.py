from fastapi import HTTPException, UploadFile


async def read_upload_bytes(upload: UploadFile, empty_message: str, max_upload_bytes: int, max_upload_mb: int) -> bytes:
    file_bytes = await upload.read()
    if not file_bytes:
        raise HTTPException(status_code=400, detail=empty_message)

    if len(file_bytes) > max_upload_bytes:
        raise HTTPException(
            status_code=413,
            detail=f'Fichier trop volumineux. Taille maximale: {max_upload_mb}MB.',
        )

    return file_bytes
