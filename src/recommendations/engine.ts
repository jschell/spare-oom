import { paletteAffinity, colorKey } from '../shared/color-analysis';
import {
  addDays,
  dayDistance,
  type Item,
  type DailyLog,
  type Combination,
  type Feedback,
  type Entity,
  type Preferences,
  type SuggestionRequest,
} from '../shared/schemas';
export const ENGINE_VERSION = 2;
export function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
// Nonsecurity FNV-1a tie key; stable for each seed and sorted item set.
export function tieKey(ids: string[], seed: number) {
  let h = (2166136261 ^ seed) >>> 0;
  for (const c of fingerprint(ids)) {
    h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  }
  return h;
}
export const fingerprint = (ids: string[]) => [...ids].sort().join('|');
export function similarity(a: string[], b: string[]) {
  const x = new Set(a),
    y = new Set(b);
  return [...x].filter((id) => y.has(id)).length / new Set([...x, ...y]).size;
}
type Features = Partial<
  Record<'approval' | 'suitability' | 'style' | 'novelty' | 'rotation', number>
>;
export interface EngineInput {
  items: Entity<Item>[];
  logs: Entity<DailyLog>[];
  combinations: Entity<Combination>[];
  feedback: Entity<Feedback>[];
  preferences: Preferences;
  request: SuggestionRequest;
  budget?: number;
}
export interface Suggestion {
  itemIds: string[];
  score: number | null;
  features: Features;
  reasons: string[];
  starter: boolean;
  seed: number;
  engineVersion: 2;
}
const weights = {
  approval: 0.3,
  suitability: 0.25,
  style: 0.15,
  novelty: 0.15,
  rotation: 0.15,
};
const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
function prepareScoring(input: EngineInput) {
  const references = new Map<string, Set<string>>();
  for (const ids of [
    ...input.logs
      .filter((l) => l.id <= input.request.date)
      .map((l) => l.data.itemIds),
    ...input.feedback
      .filter((l) => l.data.action === 'like')
      .map((l) => l.data.itemIds),
  ])
    if (ids.length) references.set(fingerprint(ids), new Set(ids));
  const feedback = new Map<string, Entity<Feedback>>();
  for (const f of input.feedback) {
    const key = fingerprint(f.data.itemIds);
    if (!feedback.has(key)) feedback.set(key, f);
  }
  const recentStart = addDays(input.request.date, -29);
  return {
    byId: new Map(input.items.map((i) => [i.id, i])),
    references: [...references.values()],
    feedback,
    recentStart,
    recentLogs: input.logs.filter(
      (l) => l.id >= recentStart && l.id <= input.request.date,
    ),
  };
}
export function scoreCandidate(
  ids: string[],
  input: EngineInput,
  prepared = prepareScoring(input),
): Suggestion {
  const { items, preferences: p, request: q, logs } = input;
  const chosen = ids.map((id) => prepared.byId.get(id)!).filter(Boolean);
  const f: Features = {};
  const observations: number[] = [];
  const explicit = prepared.feedback.get(fingerprint(ids));
  if (explicit) observations.push(explicit.data.action === 'like' ? 1 : 0);
  for (const pair of p.likedPairs)
    if (pair.every((id) => ids.includes(id))) observations.push(1);
  if (observations.length) f.approval = mean(observations);
  const suits: number[] = [];
  for (const { data: i } of chosen) {
    for (const [value, tags] of [
      [q.occasion, i.occasions],
      [q.season, i.seasons],
    ] as const)
      if (value && tags.length) suits.push(tags.includes(value) ? 1 : 0);
    if (q.warmth && i.warmth) suits.push(1 - Math.abs(q.warmth - i.warmth) / 2);
  }
  if (suits.length) f.suitability = mean(suits);
  const style: number[] = [];
  for (const { data: i } of chosen)
    for (const c of i.colors) {
      if (p.favoredColors.some((v) => colorKey(v) === colorKey(c)))
        style.push(1);
      if (p.avoidedColors.some((v) => colorKey(v) === colorKey(c)))
        style.push(0);
    }
  const metals = chosen.map((i) => i.data.metalTone).filter(Boolean);
  if (p.mixedMetals === 'usually_match' && metals.length >= 2)
    style.push(new Set(metals).size === 1 ? 1 : 0.25);
  let paletteApplied = false;
  if (style.length) f.style = mean(style);
  else if (p.coloring.mode === 'coordinate' && p.coloring.approvedPalette) {
    const nearFace = chosen.filter((i) =>
      [
        'top',
        'one_piece',
        'outer',
        'neckwear',
        'headwear',
        'earrings',
        'necklace',
      ].includes(i.data.role),
    );
    const affinity = paletteAffinity(
      nearFace.flatMap((i) => i.data.colors),
      p.coloring.approvedPalette.colors,
    );
    if (affinity !== null) {
      f.style = 0.5 + 0.1 * affinity;
      paletteApplied = true;
    }
  }
  if (prepared.references.length) {
    let s = 0;
    for (const reference of prepared.references) {
      const intersection = ids.reduce(
        (n, id) => n + Number(reference.has(id)),
        0,
      );
      s = Math.max(
        s,
        intersection / (ids.length + reference.size - intersection),
      );
      if (s === 1) break;
    }
    f.novelty =
      q.exploration === 'familiar'
        ? s
        : q.exploration === 'varied'
          ? 1 - s
          : 1 - 2 * Math.abs(s - 0.5);
  }
  const rotation: number[] = [],
    coverages: number[] = [];
  for (const { id, data: i } of chosen) {
    if (i.recurring || i.sentimental || i.occasionOnly) continue;
    const start =
      i.trackedSince > prepared.recentStart
        ? i.trackedSince
        : prepared.recentStart;
    const days = dayDistance(start, q.date) + 1;
    if (days < 7) continue;
    const within = prepared.recentLogs.filter((l) => l.id >= start);
    const coverage =
      within.filter((l) => l.data.coverage === 'complete').length / days;
    if (coverage < 0.5) continue;
    const wears = within.filter((l) => l.data.itemIds.includes(id)).length;
    rotation.push(1 - Math.min(wears / 5, 1));
    coverages.push(coverage);
  }
  if (rotation.length) f.rotation = mean(rotation) * mean(coverages);
  const supported = Object.keys(f) as (keyof Features)[];
  const total = supported.reduce((s, k) => s + weights[k], 0);
  const score = total
    ? supported.reduce((s, k) => s + f[k]! * weights[k], 0) / total
    : null;
  return {
    itemIds: [...ids].sort(),
    features: f,
    score,
    reasons: supported.map(
      (k) =>
        ({
          approval: 'Uses your explicit feedback',
          suitability: 'Uses your occasion, season or warmth tags',
          style: paletteApplied
            ? 'Uses your approved palette as a soft preference'
            : 'Uses your stated color or metal preferences',
          novelty: 'Uses your recorded combinations',
          rotation: 'Uses recorded wears with sufficient coverage',
        })[k],
    ),
    starter: !total,
    seed: q.seed,
    engineVersion: ENGINE_VERSION,
  };
}
export function suggest(input: EngineInput) {
  const { request: q, preferences: p } = input;
  const rng = random(q.seed);
  let expanded = 0,
    exhausted = false;
  const budget = input.budget ?? 5000;
  const eligible = input.items
    .filter(
      (i) =>
        !i.deleted &&
        !i.data.archived &&
        i.data.status === 'available' &&
        p.enabledCategories.includes(i.data.category) &&
        !i.data.colors.some((c) =>
          p.excludedColors.some((v) => colorKey(v) === colorKey(c)),
        ),
    )
    .sort((a, b) => a.id.localeCompare(b.id));
  const byId = new Map(eligible.map((i) => [i.id, i]));
  const anchors = [...new Set(q.anchors)];
  const avoids = (ids: string[]) =>
    p.avoidedPairs.some((pair) => pair.every((id) => ids.includes(id)));
  if (anchors.some((id) => !byId.has(id)) || avoids(anchors))
    return { results: [], outcome: 'INVALID_ANCHORS' as const, expanded };
  const capacities: Record<string, number> = {
    ...p.capacities,
  };
  const fits = (ids: string[]) => {
    const counts: Record<string, number> = {};
    for (const id of ids) {
      const role = byId.get(id)!.data.role;
      counts[role] = (counts[role] ?? 0) + 1;
      if (counts[role] > (capacities[role] ?? 1)) return false;
    }
    return !(counts.one_piece && (counts.top || counts.bottom));
  };
  if (!fits(anchors))
    return { results: [], outcome: 'INVALID_ANCHORS' as const, expanded };
  // Requested slots are required, not the optional slots in an outfit template.
  const slots =
    q.mode === 'outfit'
      ? [
          [
            'top',
            'bottom',
            ...q.slots.filter(
              (s) => !['top', 'bottom', 'one_piece'].includes(s),
            ),
          ],
          [
            'one_piece',
            ...q.slots.filter(
              (s) => !['top', 'bottom', 'one_piece'].includes(s),
            ),
          ],
        ]
      : [q.slots];
  const excluded = new Set((q.excludeCombinations ?? []).map(fingerprint));
  const valid = (ids: string[]) =>
    !excluded.has(fingerprint(ids)) &&
    ids.length > 0 &&
    ids.every((id) => byId.has(id)) &&
    anchors.every((id) => ids.includes(id)) &&
    !avoids(ids) &&
    fits(ids) &&
    slots.some((template) =>
      template.every((slot) =>
        ids.some((id) => byId.get(id)!.data.role === slot),
      ),
    );
  const candidates = new Map<string, string[]>();
  for (const combo of [...input.combinations]
    .sort(
      (a, b) =>
        Number(b.data.favorite) - Number(a.data.favorite) ||
        a.id.localeCompare(b.id),
    )
    .slice(0, 100))
    if (valid(combo.data.itemIds))
      candidates.set(fingerprint(combo.data.itemIds), combo.data.itemIds);
  function walk(template: string[], index: number, ids: string[]) {
    if (candidates.size >= 100) {
      exhausted = true;
      return;
    }
    if (index === template.length) {
      if (valid(ids)) candidates.set(fingerprint(ids), [...ids]);
      return;
    }
    const role = template[index];
    if (ids.some((id) => byId.get(id)!.data.role === role)) {
      walk(template, index + 1, ids);
      return;
    }
    const choices = eligible.filter(
      (i) => i.data.role === role && !ids.includes(i.id),
    );
    for (let j = choices.length - 1; j > 0; j--) {
      const k = Math.floor(rng() * (j + 1));
      [choices[j], choices[k]] = [choices[k], choices[j]];
    }
    for (const item of choices) {
      if (expanded >= budget) {
        exhausted = true;
        return;
      }
      expanded++;
      const next = [...ids, item.id];
      if (!avoids(next) && fits(next)) walk(template, index + 1, next);
      if (exhausted) return;
    }
  }
  for (const template of slots) {
    walk(template, 0, anchors);
    if (exhausted) break;
  }
  const prepared = prepareScoring(input);
  const ranked = [...candidates.values()]
    .map((ids) => scoreCandidate(ids, input, prepared))
    .sort(
      (a, b) =>
        (b.score ?? 0.5) - (a.score ?? 0.5) ||
        tieKey(a.itemIds, q.seed) - tieKey(b.itemIds, q.seed),
    );
  const results: Suggestion[] = [];
  for (const r of ranked) {
    if (
      results.every(
        (old) =>
          r.itemIds
            .filter((id) => !anchors.includes(id))
            .some((id) => !old.itemIds.includes(id)) ||
          old.itemIds
            .filter((id) => !anchors.includes(id))
            .some((id) => !r.itemIds.includes(id)),
      )
    )
      results.push(r);
    if (results.length === 3) break;
  }
  return {
    results,
    outcome: results.length
      ? ('OK' as const)
      : exhausted
        ? ('SEARCH_BUDGET_EXHAUSTED' as const)
        : ('NO_VALID_COMBINATION' as const),
    expanded,
  };
}
