/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_ENABLE_SERVER_TOOLS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
