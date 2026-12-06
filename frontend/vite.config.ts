/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the backend runs on its own port; Vite forwards /api to it, so the browser sees one origin and
// the session cookie and the CSRF token work as in Docker (nginx does the same there).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': process.env.FIG_BACKEND_URL ?? 'http://localhost:8080' },
  },
  preview: {
    port: 4173,
    proxy: { '/api': process.env.FIG_BACKEND_URL ?? 'http://localhost:8080' },
  },
  test: { include: ['src/**/*.test.ts'], setupFiles: ['src/test-setup.ts'] },
});
