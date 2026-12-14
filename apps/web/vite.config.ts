import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

function readVersion(): string {
  if (process.env.VITE_APP_VERSION?.trim()) return process.env.VITE_APP_VERSION.trim();
  try {
    return readFileSync(resolve(__dirname, '../../VERSION'), 'utf-8').trim();
  } catch {
    return '0.0.0-dev';
  }
}

export default defineConfig({
  plugins: [react()],
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(readVersion()),
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
});

