import { describe, it, expect } from 'vitest';
import { estimateSeasons, seasons } from '../src/shared/seasonal';
import {
  samplesFromFace,
  frameForFace,
  type Landmark,
} from '../src/shared/face-samples';
import {
  correctedBytes,
  type PhotoSample,
  type RGB,
} from '../src/shared/color-analysis';
import { approvedPaletteSchema } from '../src/shared/schemas';
const sample = (rgb: RGB, kind: PhotoSample['kind'] = 'skin'): PhotoSample => ({
  rgb,
  kind,
  x: 0.5,
  y: 0.5,
  clipped: 0,
});
const samples = (skin: RGB = [180, 130, 105]) => [
  sample(skin),
  sample(skin),
  sample(skin),
  sample([35, 25, 20], 'hair'),
  sample([85, 55, 40], 'eyes'),
];
describe('experimental seasons without confidence claims', () => {
  it('is deterministic and returns alternatives only with usable inputs', () => {
    const a = estimateSeasons(samples());
    expect(a).toEqual(estimateSeasons(samples()));
    expect(a.candidates).toHaveLength(3);
    expect(a).not.toHaveProperty('confidence');
    expect(a.axes).not.toBeNull();
    expect(
      estimateSeasons(samples().filter((s) => s.kind !== 'eyes')).candidates,
    ).toEqual([]);
    expect(estimateSeasons(samples(), { omitHair: true }).candidates).toEqual(
      [],
    );
    expect(estimateSeasons(samples([128, 128, 128])).candidates).toEqual([]);
  });
  it('does not reject naturally darker skin by a lightness threshold', () => {
    expect(estimateSeasons(samples([58, 38, 28])).candidates).toHaveLength(3);
    const clipped = samples().map((s) => ({
      ...s,
      clipped: s.kind === 'skin' ? 0.8 : 0,
    }));
    expect(estimateSeasons(clipped).candidates).toEqual([]);
  });
  it('keeps temperature preference separate from skin depth and supports neutral direction', () => {
    expect(
      estimateSeasons(samples(), { temperature: 'neutral' }).axes?.temperature,
    ).toBe(0);
    expect(
      estimateSeasons(samples([58, 38, 28]), { temperature: 'cool' }).axes
        ?.temperature,
    ).toBe(-0.6);
  });
  it('has twelve original 24-color palettes and preserves approved season labels', () => {
    expect(seasons).toHaveLength(12);
    expect(new Set(seasons.map((s) => s.id)).size).toBe(12);
    for (const season of seasons) {
      expect(season.colors).toHaveLength(24);
      const approved = approvedPaletteSchema.parse({
        version: 1,
        source: 'photo-assisted',
        season: season.id,
        name: season.name,
        colors: season.colors,
        approvedAt: '2026-12-25T12:00:00.000Z',
      });
      expect(approved.season).toBe(season.id);
    }
  });
  it('uses correction lookups without changing the original image or alpha', () => {
    const input = new Uint8ClampedArray([100, 120, 140, 255]);
    const before = [...input];
    expect([...correctedBytes(input, [1, 1, 1])]).toEqual(before);
    expect([...input]).toEqual(before);
    expect(correctedBytes(input, [1.1, 1, 1])[0]).toBeGreaterThan(100);
  });
});
describe('automatic sample geometry with manual fallback', () => {
  function landmarks(): Landmark[] {
    const points = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
    points[0] = { x: 0.2, y: 0.2 };
    points[1] = { x: 0.8, y: 0.8 };
    points[151] = { x: 0.5, y: 0.3 };
    points[205] = { x: 0.35, y: 0.5 };
    points[425] = { x: 0.65, y: 0.5 };
    return points;
  }
  it('rejects invalid/small/clipped meshes rather than guessing samples', () => {
    expect(() => frameForFace([])).toThrow();
    const tiny = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
    expect(() => frameForFace(tiny)).toThrow('too small');
    const clipped = landmarks();
    clipped[2].x = -0.1;
    expect(() => frameForFace(clipped)).toThrow('clipped');
  });
  it('samples three skin patches and omits unresolved iris/hair instead of inventing evidence', () => {
    const pixels = new Uint8ClampedArray(100 * 100 * 4);
    for (let i = 0; i < pixels.length; i += 4)
      pixels.set([180, 130, 105, 255], i);
    const result = samplesFromFace(pixels, 100, 100, landmarks());
    expect(result.samples.map((s) => s.kind)).toEqual(['skin', 'skin', 'skin']);
    expect(result.samples[0].rgb).toEqual([180, 130, 105]);
    expect(result.frame.width).toBeGreaterThan(0.6);
  });
});
