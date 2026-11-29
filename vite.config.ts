import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base by default so `dist/` works from any subpath; set BASE_PATH
  // (e.g. /avatar-lipsync/) when deploying to a GitHub Pages project site.
  base: process.env.BASE_PATH ?? './',
  server: {
    host: true,
    port: 5173,
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1600,
  },
});
