import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
export const visionPath = 'vision/1.5.0-64184e22/';
export const modelHash =
  '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff';
const target = new URL(
  '../.cache/vision/face_landmarker.task',
  import.meta.url,
);
export async function prepareVision() {
  await mkdir(new URL('../.cache/vision/', import.meta.url), {
    recursive: true,
  });
  let data;
  try {
    data = await readFile(target);
  } catch {
    /* First build downloads a public, pinned model. */
  }
  if (!data || createHash('sha256').update(data).digest('hex') !== modelHash) {
    data = execFileSync(
      'curl',
      [
        '--fail',
        '--location',
        '--silent',
        '--show-error',
        '--max-time',
        '60',
        '--retry',
        '2',
        'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
      ],
      { maxBuffer: 8 * 1024 * 1024 },
    );
    if (createHash('sha256').update(data).digest('hex') !== modelHash)
      throw new Error('Face model integrity check failed.');
    await writeFile(target, data);
  }
  const assets = new Map([['face_landmarker.task', data]]);
  for (const name of [
    'vision_wasm_module_internal.js',
    'vision_wasm_module_internal.wasm',
  ])
    assets.set(
      name,
      await readFile(
        new URL(
          '../node_modules/@mediapipe/tasks-vision/wasm/' + name,
          import.meta.url,
        ),
      ),
    );
  for (const name of ['LICENSE', 'NOTICE'])
    assets.set(
      name,
      await readFile(
        new URL(
          '../node_modules/@mediapipe/tasks-vision/' + name,
          import.meta.url,
        ),
      ),
    );
  return assets;
}
