// Google MediaPipe's public demo portrait; test-only, not deployed or committed.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
await mkdir('.cache/vision', { recursive: true });
try {
  await readFile('.cache/vision/portrait.jpg');
} catch {
  await writeFile(
    '.cache/vision/portrait.jpg',
    execFileSync(
      'curl',
      [
        '--fail',
        '--location',
        '--silent',
        '--show-error',
        '--max-time',
        '60',
        'https://storage.googleapis.com/mediapipe-assets/portrait.jpg',
      ],
      { maxBuffer: 8 * 1024 * 1024 },
    ),
  );
}

const bytes = await readFile('.cache/vision/portrait.jpg');
if (
  createHash('sha256').update(bytes).digest('hex') !==
  'a6f11efaa834706db23f275b6115058fa87fc7f14362681e6abe14e82749de3e'
)
  throw new Error(
    'Demo portrait fixture changed. Review provenance before updating.',
  );
