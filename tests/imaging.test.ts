import sharp from 'sharp';
import { describe, it, expect } from 'vitest';
import { normalizePhoto, photoLimits } from '../src/imaging/node-normalizer';
describe('local trusted-normalization feasibility adapter', () => {
  it('corrects orientation, strips embedded metadata and derives bounded thumbnails', async () => {
    const input = await sharp({
      create: { width: 1200, height: 800, channels: 3, background: '#598c76' },
    })
      .withMetadata({
        orientation: 6,
        exif: {
          IFD0: {
            Artist: 'Test-only identity',
            ImageDescription: 'Synthetic source',
          },
        },
      })
      .jpeg()
      .toBuffer();
    const out = await normalizePhoto(input);
    expect([out.source.width, out.source.height]).toEqual([800, 1200]);
    const meta = await sharp(out.source.bytes).metadata();
    expect(meta.exif).toBeUndefined();
    expect(meta.xmp).toBeUndefined();
    expect(meta.icc).toBeUndefined();
    expect(out.thumbnails.map((t) => Math.max(t.width, t.height))).toEqual([
      256, 640,
    ]);
    expect(out.source.bytes.length).toBeLessThan(photoLimits.sourceBytes);
  });
  it('does not enlarge small sources and preserves alpha', async () => {
    const input = await sharp({
      create: { width: 80, height: 100, channels: 4, background: '#84ac7277' },
    })
      .png()
      .toBuffer();
    const out = await normalizePhoto(input);
    expect([out.source.width, out.source.height]).toEqual([80, 100]);
    expect((await sharp(out.source.bytes).metadata()).hasAlpha).toBe(true);
  });
  it('rejects unsupported, oversized, corrupt and canceled inputs', async () => {
    for (const bytes of [
      new TextEncoder().encode('<svg/>'),
      new Uint8Array(photoLimits.inputBytes + 1),
      new Uint8Array([0xff, 0xd8, 0xff, 0]),
    ])
      await expect(normalizePhoto(bytes)).rejects.toBeTruthy();
    const signal = AbortSignal.abort();
    await expect(
      normalizePhoto(new Uint8Array([1]), signal),
    ).rejects.toMatchObject({ code: 'CANCELED' });
  });
  it('rejects PNG animation control chunks before decoding', async () => {
    const valid = await sharp({
      create: { width: 10, height: 10, channels: 3, background: '#aaa' },
    })
      .png()
      .toBuffer();
    const control = Buffer.alloc(20);
    control.writeUInt32BE(8, 0);
    control.write('acTL', 4);
    const animated = Buffer.concat([
      valid.subarray(0, 33),
      control,
      valid.subarray(33),
    ]);
    await expect(normalizePhoto(animated)).rejects.toMatchObject({
      code: 'ANIMATION_UNSUPPORTED',
    });
  });
});
