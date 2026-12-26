import { describe, it, expect } from 'vitest';
import { suggest, scoreCandidate, random } from '../src/recommendations/engine';
import {
  defaults,
  addDays,
  dateSchema,
  localDate,
} from '../src/shared/schemas';
import { item, log, engine, id } from './helpers';
describe('baseline v1 golden scenarios', () => {
  it('freezes PRNG and cold starter ordering', () => {
    const r = random(42);
    expect([r(), r(), r()]).toEqual([
      0.2523451747838408, 0.08812504541128874, 0.5772811982315034,
    ]);
    const a = suggest(engine());
    expect(a.results.map((s) => s.itemIds)).toEqual([[id(1)], [id(2)]]);
    expect(a.results.map((s) => [s.score, s.features, s.starter])).toEqual([
      [null, {}, true],
      [null, {}, true],
    ]);
    expect(suggest(engine())).toEqual(a);
  });
  it('ranks explicit pair approval and combination dislike exactly', () => {
    const e = engine({
      items: [item(1), item(2), item(3, { role: 'earrings' })],
      preferences: { ...defaults, likedPairs: [[id(2), id(3)]] },
    });
    expect(scoreCandidate([id(2), id(3)], e).features.approval).toBe(1);
    e.feedback = [
      {
        id: id(4),
        revision: 1,
        sequence: 1,
        deleted: false,
        data: { itemIds: [id(1), id(3)], action: 'dislike' },
      },
    ];
    expect(scoreCandidate([id(1), id(3)], e).features.approval).toBe(0);
    e.request.slots = ['necklace', 'earrings'];
    expect(suggest(e).results[0].itemIds).toEqual([id(2), id(3)]);
  });
  it('mix welcome has no mixed metal feature', () => {
    const e = engine({
      items: [item(1, { metalTone: 'silver' }), item(2, { metalTone: 'gold' })],
      preferences: { ...defaults, mixedMetals: 'mix_welcome' },
    });
    expect(scoreCandidate([id(1), id(2)], e).features).toEqual({});
    e.preferences.mixedMetals = 'usually_match';
    expect(scoreCandidate([id(1), id(2)], e).features.style).toBe(0.25);
  });
  it('omits rotation with low coverage', () => {
    expect(
      scoreCandidate([id(1)], engine({ logs: [log('2026-12-24', [])] }))
        .features.rotation,
    ).toBeUndefined();
  });
  it('favors fewer recorded wears with adequate coverage', () => {
    const logs = Array.from({ length: 30 }, (_, i) =>
      log(addDays('2026-12-25', -i), i < 5 ? [id(1)] : []),
    );
    const e = engine({ logs });
    expect(scoreCandidate([id(1)], e).features.rotation).toBe(0);
    expect(scoreCandidate([id(2)], e).features.rotation).toBe(1);
    expect(suggest(e).results[0].itemIds).toEqual([id(2)]);
  });
  it('pins anchors and excludes unavailable, archived and disabled categories', () => {
    const e = engine({
      items: [
        item(1),
        item(2, { status: 'repair' }),
        item(3, { status: 'laundry' }),
        item(4, { archived: true }),
        item(5, { category: 'clothing' }),
      ],
    });
    e.request.anchors = [id(1)];
    expect(suggest(e).results.map((s) => s.itemIds)).toEqual([[id(1)]]);
    e.request.anchors = [id(2)];
    expect(suggest(e).outcome).toBe('INVALID_ANCHORS');
  });
  it('supports jewelry-only collections and distinguishes exhausted from impossible', () => {
    const e = engine({
      items: [item(1), item(2, { role: 'earrings' })],
      preferences: { ...defaults, avoidedPairs: [[id(1), id(2)]] },
    });
    e.request.slots = ['necklace', 'earrings'];
    expect(suggest(e).outcome).toBe('NO_VALID_COMBINATION');
    expect(suggest({ ...e, budget: 1 }).outcome).toBe(
      'SEARCH_BUDGET_EXHAUSTED',
    );
  });
  it('normalizes supported feature weights and validates date boundaries', () => {
    const e = engine({
      items: [item(1, { colors: ['blue'], warmth: 2 })],
      preferences: { ...defaults, favoredColors: ['blue'] },
    });
    e.request.warmth = 3;
    const s = scoreCandidate([id(1)], e);
    expect(s.features).toEqual({ suitability: 0.5, style: 1 });
    expect(s.score).toBeCloseTo(0.6875);
    expect(dateSchema.safeParse('2026-02-30').success).toBe(false);
    expect(
      localDate('America/Los_Angeles', new Date('2026-12-25T01:00:00Z')),
    ).toBe('2026-12-24');
  });
});

describe('refinement invariants', () => {
  it('omits session-rejected combinations without changing long-term feedback', () => {
    const e = engine();
    e.request.excludeCombinations = [[id(1)]];
    expect(suggest(e).results.map((s) => s.itemIds)).toEqual([[id(2)]]);
    expect(e.feedback).toEqual([]);
  });
  it('uses personal accessory limits while anchors stay fixed', () => {
    const e = engine({
      items: [item(1), item(2)],
      preferences: {
        ...defaults,
        capacities: { ...defaults.capacities, necklace: 2 },
      },
    });
    e.request.anchors = [id(1), id(2)];
    expect(suggest(e).results[0].itemIds).toEqual([id(1), id(2)]);
    e.preferences.capacities.necklace = 1;
    expect(suggest(e).outcome).toBe('INVALID_ANCHORS');
  });
  it('ignores personal color notes in baseline v1', () => {
    const a = engine(),
      b = engine({
        preferences: {
          ...defaults,
          coloring: {
            ...defaults.coloring,
            undertone: 'warm',
            hairColor: 'red',
            eyeColor: 'green',
            contrast: 'high',
            preferredFinishes: ['gold'],
            mode: 'coordinate',
          },
        },
      });
    expect(suggest(a)).toEqual(suggest(b));
  });
});

describe('prepared scoring formulas', () => {
  it('keeps exact Jaccard novelty for all exploration modes and duplicate reference sets', () => {
    const e = engine({
      logs: [
        log('2026-12-24', [id(1), id(2)]),
        log('2026-12-23', [id(1), id(2)]),
      ],
    });
    for (const [mode, value] of [
      ['familiar', 0.5],
      ['varied', 0.5],
      ['balanced', 1],
    ] as const) {
      e.request.exploration = mode;
      expect(scoreCandidate([id(1)], e).features.novelty).toBe(value);
    }
  });
  it('counts partial-day known wears without crediting partial coverage', () => {
    const e = engine({
      items: [item(1, { trackedSince: '2026-12-19' })],
      logs: Array.from({ length: 7 }, (_, i) =>
        log(
          addDays('2026-12-25', -i),
          i < 2 ? [id(1)] : [],
          i < 3 ? 'partial' : 'complete',
        ),
      ),
    });
    expect(scoreCandidate([id(1)], e).features.rotation).toBeCloseTo(
      (0.6 * 4) / 7,
    );
  });
});
