import { readFileSync } from 'node:fs';
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const webPackage = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

export default defineConfig(({ command }) => ({
  define: {
    __APP_VERSION__: JSON.stringify(webPackage.version),
  },
  plugins: [
    // File-based routing: sinh src/routeTree.gen.ts từ src/routes.
    tanstackRouter({ target: 'react', autoCodeSplitting: false }),
    react(),
    tailwindcss(),
  ],
  // Dev đọc .env chung ở root repo (chỉ biến VITE_* được nhúng vào bundle web).
  // Build production chỉ nhận biến từ môi trường/CI, tránh vô tình bật debug từ .env local.
  envDir: command === 'serve' ? path.resolve(import.meta.dirname, '../..') : import.meta.dirname,
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
    },
  },
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
      },
      '/health': {
        target: 'http://127.0.0.1:3001',
      },
    },
  },
}));
