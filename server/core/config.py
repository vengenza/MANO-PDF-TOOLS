import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    app_name: str = os.getenv('APP_NAME', 'EasyPDF API')
    app_env: str = os.getenv('APP_ENV', 'development')
    log_level: str = os.getenv('LOG_LEVEL', 'INFO').upper()
    max_upload_mb: int = int(os.getenv('MAX_UPLOAD_MB', '25'))
    ocr_langs: str = os.getenv('OCR_LANGS', 'fr,en')
    database_url: str = os.getenv('DATABASE_URL', 'sqlite:///./server/data/app.db')
    firebase_project_id: str = os.getenv('FIREBASE_PROJECT_ID', '')
    firebase_required: bool = os.getenv('FIREBASE_REQUIRED', 'false').lower() == 'true'


settings = Settings()
