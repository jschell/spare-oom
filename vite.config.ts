import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Script } from 'node:vm';
import { prepareVision, visionPath } from './scripts/prepare-vision.mjs';
import { defineConfig, type Plugin } from 'vite';
import { createHash } from 'node:crypto';
export default defineConfig(async () => {
  const local = process.env.VITE_LOCAL_ONLY === 'true';
  const vision = local ? await prepareVision() : new Map();
  const base = local ? process.env.VITE_BASE_PATH || '/' : '/';
  if (!/^\/(?:[a-zA-Z0-9_-]+\/)*$/.test(base))
    throw new Error('Use an absolute base path ending in a slash.');
  return {
    base,
    server: { host: '127.0.0.1', proxy: { '/api': 'http://127.0.0.1:8787' } },
    build: { target: 'es2022', outDir: local ? 'dist-local' : 'dist' },
    plugins: local
      ? ([
          {
            name: 'local-vision-dev',
            configureServer(server) {
              server.middlewares.use((req, res, next) => {
                const prefix = base + visionPath;
                const pathname = new URL(req.url ?? '/', 'http://localhost')
                  .pathname;
                if (!pathname.startsWith(prefix)) return next();
                const name = pathname.slice(prefix.length);
                const data = vision.get(name);
                if (!data) {
                  res.statusCode = 404;
                  res.end();
                  return;
                }
                res.setHeader(
                  'Content-Type',
                  name.endsWith('.js')
                    ? 'text/javascript'
                    : 'application/octet-stream',
                );
                res.end(data);
              });
            },
          },
          {
            name: 'local-offline-shell',
            apply: 'build',
            writeBundle(options) {
              new Script(
                readFileSync(
                  resolve(options.dir ?? 'dist-local', 'sw.js'),
                  'utf8',
                ),
                { filename: 'sw.js' },
              );
            },
            transformIndexHtml() {
              return [
                {
                  tag: 'meta',
                  attrs: {
                    'http-equiv': 'Content-Security-Policy',
                    content:
                      "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'",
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
              for (const [name, source] of vision)
                this.emitFile({
                  type: 'asset',
                  fileName: visionPath + name,
                  source,
                });
              const optionalAssets = [...vision.keys()].map(
                (name) => base + visionPath + name,
              );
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
                .update('shell-v2-html-revalidation')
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
const ENTRY = ${JSON.stringify(assets.find((path) => /\/assets\/index-[^/]+\.js$/.test(path)))};
const OPTIONAL = ${JSON.stringify(optionalAssets)};
const VISION_CACHE = 'spare-oom-vision-' + encodeURIComponent(BASE) + '-1.5.0-64184e22';
self.addEventListener('install', event => { event.waitUntil(caches.open(CACHE).then(async cache => {
  await cache.addAll(ASSETS.filter(path => path !== BASE && path !== BASE + 'index.html'));
  const response = await fetch(BASE + 'index.html?release=' + encodeURIComponent(CACHE), {cache:'no-store'});
  if (!response.ok || !(await response.clone().text()).includes(ENTRY)) throw new Error('Fresh app HTML does not match this release.');
  await cache.put(BASE + 'index.html', response.clone());
  await cache.put(BASE, response);
})); });
self.addEventListener('activate', event => { event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key))))); });
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(BASE) || url.pathname.startsWith(BASE + 'api/')) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(caches.open(CACHE).then(cache => cache.match(BASE + 'index.html')).then(response => response || fetch(event.request)));
  } else if (OPTIONAL.includes(url.pathname)) {
    event.respondWith(caches.open(VISION_CACHE).then(async cache => { const stored = await cache.match(url.pathname); if (stored) return stored; const response = await fetch(event.request); if (response.ok) await cache.put(url.pathname,response.clone()); return response; }));
  } else if (ASSETS.includes(url.pathname)) {
    event.respondWith(caches.open(CACHE).then(cache => cache.match(url.pathname)).then(response => response || fetch(event.request)));
  }
});`,
              });
              this.emitFile({
                type: 'asset',
                fileName: '_headers',
                source: `/*\n  Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n/sw.js\n  Cache-Control: no-cache\n/index.html\n  Cache-Control: no-cache\n`,
              });
            },
          },
        ] satisfies Plugin[])
      : [],
  };
});
