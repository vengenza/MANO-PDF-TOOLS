import shutil
import subprocess
import tempfile
from pathlib import Path

from fastapi import HTTPException


def convert_office_file_to_pdf(file_bytes: bytes, suffix: str) -> bytes:
    libreoffice_bin = shutil.which('libreoffice') or shutil.which('soffice')
    if not libreoffice_bin:
        raise HTTPException(
            status_code=503,
            detail='Conversion Office indisponible: LibreOffice n\'est pas installe sur le serveur.',
        )

    with tempfile.TemporaryDirectory() as temp_dir:
        temp_path = Path(temp_dir)
        input_path = temp_path / f'input{suffix}'
        output_path = temp_path / 'input.pdf'
        input_path.write_bytes(file_bytes)

        command = [
            libreoffice_bin,
            '--headless',
            '--convert-to',
            'pdf',
            '--outdir',
            str(temp_path),
            str(input_path),
        ]

        try:
            completed = subprocess.run(command, capture_output=True, text=True, timeout=120, check=False)
        except subprocess.TimeoutExpired as exc:
            raise HTTPException(status_code=504, detail='La conversion Office a expire.') from exc

        if completed.returncode != 0:
            detail = (completed.stderr or completed.stdout or 'Erreur de conversion Office.').strip()
            raise HTTPException(status_code=500, detail=detail)

        if not output_path.exists():
            generated_pdfs = list(temp_path.glob('*.pdf'))
            if generated_pdfs:
                output_path = generated_pdfs[0]

        if not output_path.exists():
            raise HTTPException(status_code=500, detail='Le PDF converti n\'a pas ete genere.')

        return output_path.read_bytes()
