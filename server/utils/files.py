from pathlib import Path


def safe_stem(filename: str | None, fallback: str) -> str:
    if not filename:
        return fallback

    stem = Path(filename).stem.strip()
    return stem if stem else fallback
