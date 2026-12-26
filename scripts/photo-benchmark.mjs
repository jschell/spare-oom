// Local-only benchmark. Real input files are read, never transmitted or copied.
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { normalizePhoto } from '../src/imaging/node-normalizer.ts';
sharp.cache(false);
sharp.concurrency(1);
const names = process.argv.slice(2);
const fixtures = [];
if (names.length) {
  for (const [index, name] of names.entries())
    fixtures.push({
      name: 'provided-file-' + (index + 1),
      bytes: await readFile(name),
    });
} else {
  for (const [name, width, height, color, format, orientation] of [
    ['portrait-orientation', 1200, 800, '#426b56', 'jpeg', 6],
    ['landscape', 1800, 1200, '#ccb384', 'jpeg', 1],
    ['white-fabric-proxy', 1600, 1200, '#f8f7ee', 'png', 1],
    ['dark-fabric-proxy', 1400, 1100, '#151d2b', 'webp', 1],
    ['transparent-detail-proxy', 700, 500, '#aac9b888', 'png', 1],
    ['small-no-upscale', 100, 80, '#bf985c', 'jpeg', 1],
    ['large-source', 3000, 2200, '#98a88e', 'jpeg', 1],
    ['square', 1400, 1400, '#e0d5ba', 'webp', 1],
    ['narrow-chain-proxy', 180, 1400, '#d6d1bf', 'png', 1],
    ['wide-accessory-proxy', 1600, 300, '#4a625d', 'jpeg', 1],
  ]) {
    let image = sharp({
      create: { width, height, channels: 4, background: color },
    }).withMetadata({
      orientation,
      exif: {
        IFD0: {
          Artist: 'Synthetic fixture',
          ImageDescription: 'No real person or item',
        },
      },
    });
    fixtures.push({ name, bytes: await image.toFormat(format).toBuffer() });
  }
}
const results = [];
for (const fixture of fixtures) {
  const rssBefore = process.memoryUsage().rss;
  const start = performance.now();
  try {
    const result = await normalizePhoto(fixture.bytes);
    const m = await sharp(result.source.bytes).metadata();
    results.push({
      fixture: fixture.name,
      inputBytes: fixture.bytes.length,
      sourceBytes: result.source.bytes.length,
      width: result.source.width,
      height: result.source.height,
      thumbnailBytes: result.thumbnails.map((t) => t.bytes.length),
      elapsedMs: Number((performance.now() - start).toFixed(2)),
      rssBefore,
      rssAfter: process.memoryUsage().rss,
      metadataAbsent: !m.exif && !m.xmp && !m.iptc && !m.icc,
    });
  } catch (e) {
    results.push({
      fixture: fixture.name,
      error: e.code ?? 'UNKNOWN',
      elapsedMs: Number((performance.now() - start).toFixed(2)),
    });
  }
}
console.log(
  JSON.stringify(
    {
      kind: names.length
        ? 'provided-files-local-only'
        : 'synthetic-only-not-phone-validation',
      node: process.version,
      sharp: sharp.versions.sharp,
      vips: sharp.versions.vips,
      maxRssKiB: process.resourceUsage().maxRSS,
      memoryCaveat:
        'RSS includes native libraries and allocator state; this is not a per-photo peak. Solid-color fixtures do not validate fidelity or worst-case size.',
      results,
    },
    null,
    2,
  ),
);
