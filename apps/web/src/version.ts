/** Versão do produto injetada no build via VITE_APP_VERSION. */
export const APP_VERSION =
  (import.meta.env.VITE_APP_VERSION as string | undefined)?.trim() || '0.0.0-dev';
