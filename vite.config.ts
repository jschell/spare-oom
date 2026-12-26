import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
export default defineConfig(() => {
  const local = process.env.VITE_LOCAL_ONLY === 'true';
  const base = local ? process.env.VITE_BASE_PATH || '/' : '/';
  if (!/^\/(?:[a-zA-Z0-9_-]+\/)*$/.test(base))
    throw new Error('Use an absolute base path ending in a slash.');
  return {
    base,
    server: { host: '127.0.0.1', proxy: { '/api': 'http://127.0.0.1:8787' } },
    build: { target: 'es2022', outDir: local ? 'dist-local' : 'dist' },
    plugins: local
      ? [
          {
            name: 'local-offline-shell',
            apply: 'build',
            transformIndexHtml() {
              return [
                {
                  tag: 'meta',
                  attrs: {
                    'http-equiv': 'Content-Security-Policy',
                    content:
                      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'",
                  },
                  injectTo: 'head-prepend',
                },
                {
                  tag: 'meta',
                  attrs: { name: 'referrer', content: 'no-referrer' },
                  injectTo: 'head-prepend',
                },
              ];
            },
            generateBundle(_options, bundle) {
              const assets = [
                base,
                base + 'index.html',
                base + 'icon.svg',
                base + 'manifest.webmanifest',
                ...Object.keys(bundle)
                  .filter((name) => name.startsWith('assets/'))
                  .map((name) => base + name),
              ];
              const version = createHash('sha256')
                .update(JSON.stringify(bundle))
                .digest('hex')
                .slice(0, 16);
              this.emitFile({
                type: 'asset',
                fileName: 'sw.js',
                source: `
const BASE = ${JSON.stringify(base)};
const PREFIX = 'spare-oom-local-' + encodeURIComponent(BASE) + '-';
const CACHE = PREFIX + '${version}';
const ASSETS = ${JSON.stringify(assets)};
self.addEventListener('install', event => { event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS))); });
self.addEventListener('activate', event => { event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key))))); });
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(BASE) || url.pathname.startsWith(BASE + 'api/')) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(caches.open(CACHE).then(cache => cache.match(BASE + 'index.html')).then(response => response || fetch(event.request)));
  } else if (ASSETS.includes(url.pathname)) {
    event.respondWith(caches.open(CACHE).then(cache => cache.match(url.pathname)).then(response => response || fetch(event.request)));
  }
});`,
              });
              this.emitFile({
                type: 'asset',
                fileName: '_headers',
                source: `/*\n  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n/sw.js\n  Cache-Control: no-cache\n/index.html\n  Cache-Control: no-cache\n`,
              });
            },
          },
        ]
      : [],
  };
});
