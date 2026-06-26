from sqlmodel import SQLModel, create_engine

from server.core.config import settings


def _normalize_db_url(url: str) -> str:
    if url.startswith('sqlite:///'):
        return url
    return url


engine = create_engine(_normalize_db_url(settings.database_url), echo=False)


def init_db() -> None:
    SQLModel.metadata.create_all(engine)
