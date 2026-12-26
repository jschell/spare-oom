import {
  itemSchema,
  defaults,
  type Entity,
  type Item,
  type DailyLog,
} from '../src/shared/schemas';
import type { EngineInput } from '../src/recommendations/engine';
export function id(n: number) {
  return `00000000-0000-4000-a000-${String(n).padStart(12, '0')}`;
}
export function item(n: number, overrides: Partial<Item> = {}): Entity<Item> {
  return {
    id: id(n),
    revision: 1,
    sequence: n,
    deleted: false,
    data: itemSchema.parse({
      name: 'Piece ' + n,
      category: 'jewelry',
      role: 'necklace',
      trackedSince: '2026-11-01',
      ...overrides,
    }),
  };
}
export function log(
  date: string,
  ids: string[],
  coverage: 'partial' | 'complete' = 'complete',
): Entity<DailyLog> {
  return {
    id: date,
    revision: 1,
    sequence: 1,
    deleted: false,
    data: { itemIds: ids, coverage, note: '', occasion: '' },
  };
}
export function engine(overrides: Partial<EngineInput> = {}): EngineInput {
  return {
    items: [item(1), item(2)],
    logs: [],
    combinations: [],
    feedback: [],
    preferences: defaults,
    request: {
      excludeCombinations: [],
      date: '2026-12-25',
      seed: 42,
      mode: 'accessories',
      anchors: [],
      slots: ['necklace'],
      occasion: '',
      season: '',
      exploration: 'balanced',
    },
    ...overrides,
  };
}
