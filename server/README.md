# Backend API

Ce backend expose:

- `POST /api/remove-background` pour supprimer le fond d'une image JPG/PNG et renvoyer un PNG transparent.
- `POST /api/pdf-to-word` pour convertir un PDF en DOCX, avec OCR automatique pour les PDF scannes.
- `POST /api/ocr-pdf` pour extraire le texte OCR d'un PDF et telecharger un fichier TXT.
- `POST /api/office-to-pdf` pour convertir Excel/PowerPoint vers PDF (via LibreOffice).

## Installation

1. Créez un environnement Python 3.11+.
2. Installez les dépendances:

```bash
pip install -r server/requirements.txt
```

3. Lancez le serveur:

```bash
uvicorn server.app:app --reload --host 127.0.0.1 --port 8000
```

## Notes

- La suppression d'arrière-plan utilise `rembg` et ne dépend plus d'un téléchargement manuel de modèle U²-Net.
- Le frontend Vite est configuré pour proxyfier `/api` vers `http://127.0.0.1:8000`.
- Pour la production, définissez `VITE_API_URL` vers l'URL publique de votre backend (Cloud Run, Render, etc.).
- L'OCR serveur utilise `easyocr` + `PyMuPDF`.
- La conversion Excel/PowerPoint vers PDF necessite LibreOffice installe sur le serveur.
- Vous pouvez changer les langues OCR via la variable `OCR_LANGS` (par defaut: `fr,en`).

## Déploiement Cloud Run (recommandé)

Exemple de commande:

```bash
gcloud run deploy mano-pdf-api \
  --source . \
  --region europe-west1 \
  --allow-unauthenticated \
  --set-env-vars ALLOWED_ORIGINS=https://VOTRE_SITE.web.app
```

Ensuite configurez le frontend avec:

```bash
VITE_API_URL=https://URL-DU-SERVICE-RUN/api
```

## Déploiement Render (alternative sans Cloud Run)

Le repo contient un fichier `render.yaml` à la racine avec la configuration du service backend.

### Étapes

1. Poussez ce repo sur GitHub.
2. Sur Render: New + > Blueprint, puis sélectionnez le repo.
3. Render créera le service `mano-pdf-api` depuis `render.yaml`.
4. Récupérez l'URL publique du service, par exemple:
  `https://mano-pdf-api.onrender.com`

### Reconnecter le frontend Firebase

1. Créez un fichier `.env.production` à la racine du frontend en partant de `.env.production.example`.
2. Renseignez:
  - `VITE_API_URL=https://VOTRE-SERVICE-RENDER.onrender.com/api`
  - `VITE_ENABLE_SERVER_TOOLS=true`
3. Rebuild et déployez:

```bash
npm run build
firebase deploy --only hosting
```
