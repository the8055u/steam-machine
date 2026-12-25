import { defineConfig } from 'vite';

export default defineConfig({
  // относительные пути: сайт работает и в корне домена, и в папке, как на GitHub Pages
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 1000 },
});
