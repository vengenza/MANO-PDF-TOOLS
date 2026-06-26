from pathlib import Path

from sqlmodel import SQLModel, create_engine

from server.core.config import settings


def _normalize_db_url(url: str) -> str:
    if url.startswith('sqlite:///'):
        return url
    return url


def _ensure_sqlite_parent_dir(url: str) -> None:
    if not url.startswith('sqlite:///'):
        return

    sqlite_path = url.replace('sqlite:///', '', 1)
    parent = Path(sqlite_path).parent
    parent.mkdir(parents=True, exist_ok=True)


_normalized_db_url = _normalize_db_url(settings.database_url)
_ensure_sqlite_parent_dir(_normalized_db_url)
engine = create_engine(_normalized_db_url, echo=False)


def init_db() -> None:
    try:
        SQLModel.metadata.create_all(engine)
    except Exception:
        # Keep API startup alive on constrained environments; DB logging can be optional.
        return
