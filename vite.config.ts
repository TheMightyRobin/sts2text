import { defineConfig } from 'vite';

// The site is served from the root of its custom domain, so assets use
// root-relative URLs. This also keeps future static subpages (e.g. /about/)
// able to reference the same /assets/ bundle.
export default defineConfig({
  base: '/',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 8000,
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
});
