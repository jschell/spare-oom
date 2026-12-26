import { describe, it, expect } from 'vitest';
import {
  analyzeSamples,
  samplePatch,
  lab,
  palettes,
  paletteAffinity,
  type PhotoSample,
} from '../src/shared/color-analysis';
import {
  preferencesSchema,
  defaults,
  approvedPaletteSchema,
} from '../src/shared/schemas';
import {
  scoreCandidate,
  suggest,
  ENGINE_VERSION,
} from '../src/recommendations/engine';
import { engine, item, id } from './helpers';
const sample = (
  rgb: PhotoSample['rgb'],
  kind: PhotoSample['kind'] = 'skin',
): PhotoSample => ({ kind, rgb, clipped: 0, x: 0.5, y: 0.5 });
const approved = () =>
  approvedPaletteSchema.parse({
    version: 1,
    source: 'photo-assisted',
    name: 'My blue palette',
    colors: [{ label: 'blue', hex: '#4d77b6' }],
    approvedAt: '2026-12-25T12:00:00.000Z',
  });
describe('photo sampling and uncertainty', () => {
  it('uses patch medians and reports clipping without letting one bright pixel dominate', () => {
    const pixels = new Uint8ClampedArray(10 * 10 * 4);
    for (let i = 0; i < pixels.length; i += 4)
      pixels.set([180, 130, 100, 255], i);
    pixels.set([255, 255, 255, 255], (5 * 10 + 5) * 4);
    const result = samplePatch(pixels, 10, 10, 0.5, 0.5, 'skin');
    expect(result.rgb).toEqual([180, 130, 100]);
    expect(result.clipped).toBeGreaterThan(0);
    expect(samplePatch(pixels, 10, 10, 0, 0, 'skin').rgb).toEqual([
      180, 130, 100,
    ]);
  });
  it('pins D65 Lab black/white and requires three samples', () => {
    expect(
      analyzeSamples([
        sample([128, 128, 128]),
        sample([128, 128, 128]),
        sample([128, 128, 128]),
      ]).hue,
    ).toBeNull();
    expect(lab([0, 0, 0])[0]).toBeCloseTo(0, 5);
    expect(lab([255, 255, 255])[0]).toBeCloseTo(100, 3);
    expect(() => analyzeSamples([sample([180, 130, 100])])).toThrow('three');
  });
  it('reports missing calibration, inconsistent patches and clipped skin without undertone claims', () => {
    const result = analyzeSamples([
      sample([180, 130, 100]),
      sample([70, 45, 30]),
      { ...sample([250, 240, 220]), clipped: 0.6 },
    ]);
    expect(result.warnings).toHaveLength(3);
    expect(result).not.toHaveProperty('undertone');
    expect(result).not.toHaveProperty('confidence');
    expect(result.corrected).toBe(false);
  });
  it('uses only modest reference correction and rejects clipped or strongly colored references', () => {
    const skin = [
      sample([180, 130, 100]),
      sample([180, 130, 100]),
      sample([180, 130, 100]),
    ];
    expect(
      analyzeSamples([...skin, sample([130, 125, 120], 'reference')]).corrected,
    ).toBe(true);
    const bad = analyzeSamples([...skin, sample([200, 70, 50], 'reference')]);
    expect(bad.corrected).toBe(false);
    expect(bad.warnings.join(' ')).toContain('strong color cast');
    expect(
      analyzeSamples([
        ...skin,
        sample([255, 255, 255], 'reference'),
      ]).warnings.join(' '),
    ).toContain('too dark or bright');
  });
  it('returns photo contrast only when a hair sample exists and handles dark and pale sampled colors', () => {
    for (const rgb of [
      [60, 42, 30],
      [220, 180, 160],
    ] as PhotoSample['rgb'][]) {
      const samples = [sample(rgb), sample(rgb), sample(rgb)];
      expect(analyzeSamples(samples).contrast).toBeNull();
      expect(analyzeSamples([...samples, sample(rgb, 'hair')]).contrast).toBe(
        'low',
      );
    }
  });
});
describe('approved palette contract and optional scoring', () => {
  it('accepts old profiles and rejects executable or unexpected palette content', () => {
    const old = structuredClone(defaults);
    delete (old.coloring as { approvedPalette?: unknown }).approvedPalette;
    expect(preferencesSchema.parse(old).coloring.approvedPalette).toBeNull();
    expect(() =>
      approvedPaletteSchema.parse({
        ...approved(),
        colors: [{ label: 'x', hex: 'url(javascript:x)' }],
      }),
    ).toThrow();
    expect(() =>
      approvedPaletteSchema.parse({
        ...approved(),
        selfie: 'data:image/jpeg;base64,AA==',
      }),
    ).toThrow();
  });
  it('matches named and hex colors while leaving unknown colors unscored', () => {
    expect(paletteAffinity(['blue'], approved().colors)).toBe(1);
    expect(paletteAffinity(['#4d77b6'], approved().colors)).toBe(1);
    expect(paletteAffinity(['unlisted color'], palettes[0].colors)).toBeNull();
  });
  it('requires approval and explicit opt-in, favors close colors and skips distant roles', () => {
    const e = engine({
      items: [item(1, { colors: ['blue'] }), item(2, { colors: ['orange'] })],
    });
    expect(scoreCandidate([id(1)], e).features.style).toBeUndefined();
    e.preferences = {
      ...defaults,
      coloring: { ...defaults.coloring, approvedPalette: approved() },
    };
    expect(scoreCandidate([id(1)], e).features.style).toBeUndefined();
    e.preferences.coloring.mode = 'coordinate';
    expect(scoreCandidate([id(1)], e).features.style).toBeGreaterThan(
      scoreCandidate([id(2)], e).features.style!,
    );
    e.items[0].data.role = 'rings';
    expect(scoreCandidate([id(1)], e).features.style).toBeUndefined();
    expect(ENGINE_VERSION).toBe(2);
  });
  it('keeps explicit stated colors and exclusions ahead of the palette', () => {
    const e = engine({
      items: [item(1, { colors: ['blue'] }), item(2, { colors: ['orange'] })],
      preferences: {
        ...defaults,
        avoidedColors: ['blue'],
        excludedColors: ['orange'],
        coloring: {
          ...defaults.coloring,
          mode: 'coordinate',
          approvedPalette: approved(),
        },
      },
    });
    expect(scoreCandidate([id(1)], e).features.style).toBe(0);
    expect(suggest(e).results.every((r) => !r.itemIds.includes(id(2)))).toBe(
      true,
    );
  });
});
