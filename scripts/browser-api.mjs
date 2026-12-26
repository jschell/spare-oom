// Ephemeral real Worker/D1 runtime for browser tests; never a deployment target.
import { build } from 'esbuild';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { readFileSync, readdirSync } from 'node:fs';
const { outputFiles } = await build({
  entryPoints: ['src/server/local.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
});
const mf = new Miniflare(
  convertV4MiniflareOptions({
    host: '127.0.0.1',
    port: 8787,
    modules: true,
    script: outputFiles[0].text,
    compatibilityDate: '2026-12-25',
    d1Databases: ['DB'],
    bindings: { APP_ORIGIN: 'http://127.0.0.1:5173' },
  }),
);
const db = await mf.getD1Database('DB');
const triggers = [];
const sql = readdirSync('migrations')
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync('migrations/' + f, 'utf8'))
  .join('\n')
  .replace(/^--.*$/gm, '');
const rest = sql.replace(/CREATE TRIGGER[\s\S]*?\nEND;/g, (t) => {
  triggers.push(t);
  return '';
});
await db.batch(
  [
    ...rest
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean),
    ...triggers,
  ].map((s) => db.prepare(s)),
);
console.log('Browser-test API ready at ' + (await mf.ready));
for (const signal of ['SIGTERM', 'SIGINT'])
  process.on(signal, async () => {
    await mf.dispose();
    process.exit(0);
  });
