import { defineConfig } from 'vite';

// Relative base so the built static site works from any path (e.g. GitHub Pages project sites)
// or when opened directly from disk via a static server.
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 8000,
    rollupOptions: {
      input: {
        main: 'index.html',
        engine: 'engine.html',
      },
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
});
