import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
export default defineConfig(() => {
  const local = process.env.VITE_LOCAL_ONLY === 'true';
  return {
    server: { host: '127.0.0.1', proxy: { '/api': 'http://127.0.0.1:8787' } },
    build: { target: 'es2022', outDir: local ? 'dist-local' : 'dist' },
    plugins: local
      ? [
          {
            name: 'local-offline-shell',
            generateBundle(_options, bundle) {
              const assets = [
                '/',
                '/index.html',
                '/icon.svg',
                '/manifest.webmanifest',
                ...Object.keys(bundle)
                  .filter((name) => name.startsWith('assets/'))
                  .map((name) => '/' + name),
              ];
              const version = createHash('sha256')
                .update(JSON.stringify(bundle))
                .digest('hex')
                .slice(0, 16);
              this.emitFile({
                type: 'asset',
                fileName: 'sw.js',
                source: `
const CACHE = 'spare-oom-local-${version}';
const ASSETS = ${JSON.stringify(assets)};
self.addEventListener('install', event => { event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS))); });
self.addEventListener('activate', event => { event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('spare-oom-local-') && key !== CACHE).map(key => caches.delete(key))))); });
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(caches.open(CACHE).then(cache => cache.match('/index.html')).then(response => response || fetch(event.request)));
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
