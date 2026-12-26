import { build } from 'esbuild';
import { performance } from 'node:perf_hooks';
const result = await build({
  stdin: {
    contents:
      "export {suggest} from './src/recommendations/engine.ts';export {itemSchema,defaults,addDays} from './src/shared/schemas.ts';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
});
const { suggest, itemSchema, defaults, addDays } = await import(
  'data:text/javascript;base64,' +
    Buffer.from(result.outputFiles[0].text).toString('base64')
);
const id = (n) => '00000000-0000-4000-a000-' + String(n).padStart(12, '0');
const roles = ['necklace', 'earrings', 'rings', 'bracelet', 'watch'];
const items = Array.from({ length: 1000 }, (_, n) => ({
  id: id(n),
  revision: 1,
  sequence: n + 1,
  deleted: false,
  data: itemSchema.parse({
    name: 'Synthetic ' + n,
    category: 'jewelry',
    role: roles[n % roles.length],
    trackedSince: '1990-01-01',
    colors: [n % 2 ? 'blue' : 'green'],
  }),
}));
const logs = Array.from({ length: 10000 }, (_, n) => ({
  id: addDays('2026-12-25', -n),
  revision: 1,
  sequence: n + 1001,
  deleted: false,
  data: {
    itemIds: [id(n % 1000), id((n + 1) % 1000), id((n + 2) % 1000)],
    coverage: n % 3 ? 'complete' : 'partial',
    note: '',
    occasion: '',
  },
}));
const input = {
  items,
  logs,
  combinations: [],
  feedback: [],
  preferences: { ...defaults, favoredColors: ['blue'] },
  request: {
    date: '2026-12-25',
    seed: 42,
    mode: 'accessories',
    anchors: [],
    slots: roles,
    occasion: '',
    season: '',
    exploration: 'balanced',
    excludeCombinations: [],
  },
};
const times = [];
let output;
for (let i = 0; i < 3; i++) {
  const start = performance.now();
  output = suggest(input);
  times.push(Number((performance.now() - start).toFixed(2)));
}
console.log(
  JSON.stringify(
    {
      kind: 'synthetic-node-runtime-not-phone',
      node: process.version,
      items: items.length,
      dailyLogs: logs.length,
      elapsedMs: times,
      expanded: output.expanded,
      outcome: output.outcome,
      resultCount: output.results.length,
    },
    null,
    2,
  ),
);
