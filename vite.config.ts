import { defineConfig, type Plugin } from 'vite';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = fileURLToPath(new URL('.', import.meta.url));

/**
 * Clean URLs for local dev/preview parity with Cloudflare Workers Static Assets:
 * `/zh` -> `zh.html`, `/play` -> `play.html`. Production relies on
 * `assets.html_handling: "auto-trailing-slash"` in wrangler.jsonc.
 */
function cleanUrls(): Plugin {
  const rewrite = (req: { url?: string }) => {
    if (!req.url) return;
    const q = req.url.indexOf('?');
    const path = q === -1 ? req.url : req.url.slice(0, q);
    const query = q === -1 ? '' : req.url.slice(q);
    if (path === '/zh' || path === '/zh/') req.url = '/zh.html' + query;
    else if (path === '/play' || path === '/play/') req.url = '/play.html' + query;
  };
  return {
    name: 'sts2text-clean-urls',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        rewrite(req);
        next();
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, _res, next) => {
        rewrite(req);
        next();
      });
    },
  };
}

export default defineConfig({
  // The site is served from the root of its custom domain, so assets use
  // root-relative URLs shared by all static pages (/ , /zh , /play).
  base: '/',
  appType: 'mpa',
  plugins: [cleanUrls()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 8000,
    rollupOptions: {
      input: {
        home: resolve(rootDir, 'index.html'),
        zh: resolve(rootDir, 'zh.html'),
        play: resolve(rootDir, 'play.html'),
      },
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
});
