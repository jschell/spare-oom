import { seasonIds } from './seasonal';
import { z } from 'zod';
export const categories = [
  'clothing',
  'jewelry',
  'watches',
  'shoes',
  'bags',
  'belts',
  'scarves',
  'ties',
  'hats',
  'sunglasses',
] as const;
export const roles = [
  'top',
  'bottom',
  'one_piece',
  'base',
  'mid',
  'outer',
  'shoes',
  'bag',
  'headwear',
  'neckwear',
  'earrings',
  'necklace',
  'watch',
  'bracelet',
  'rings',
] as const;
export const statuses = [
  'available',
  'laundry',
  'repair',
  'lent',
  'missing',
] as const;
export const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (s) =>
      !Number.isNaN(Date.parse(s + 'T00:00:00Z')) &&
      new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s,
    'Use a real calendar date',
  );
export const uuid = z.string().uuid();
const labels = z.array(z.string().trim().min(1).max(60)).max(20).default([]);
export const itemSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    category: z.enum(categories),
    subcategory: z.string().max(60).default(''),
    role: z.enum(roles),
    description: z.string().max(2000).default(''),
    brand: z.string().max(100).default(''),
    colors: labels,
    seasons: labels,
    occasions: labels,
    pattern: z.string().max(100).default(''),
    material: z.string().max(100).default(''),
    storageLabel: z.string().max(100).default(''),
    status: z.enum(statuses).default('available'),
    favorite: z.boolean().default(false),
    sentimental: z.boolean().default(false),
    recurring: z.boolean().default(false),
    occasionOnly: z.boolean().default(false),
    archived: z.boolean().default(false),
    trackedSince: dateSchema,
    acquiredDate: dateSchema.nullable().default(null),
    warmth: z.number().int().min(1).max(3).nullable().default(null),
    metalTone: z.string().max(60).default(''),
    componentCount: z.number().int().min(1).max(20).default(1),
    schemaVersion: z.literal(1).default(1),
    attributes: z.record(z.string(), z.unknown()).default({}),
  })
  .strict();
const itemIds = z
  .array(uuid)
  .max(100)
  .refine((v) => new Set(v).size === v.length, 'Select each item once');
export const logSchema = z
  .object({
    itemIds,
    coverage: z.enum(['partial', 'complete']).default('partial'),
    note: z.string().max(2000).default(''),
    occasion: z.string().max(60).default(''),
  })
  .strict();
export const combinationSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    itemIds: itemIds.refine((v) => v.length > 0, 'Select at least one item'),
    favorite: z.boolean().default(false),
    note: z.string().max(2000).default(''),
    occasion: z.string().max(60).default(''),
    season: z.string().max(60).default(''),
  })
  .strict();
export const pairSchema = z.tuple([uuid, uuid]);
export const capacityDefaults = {
  necklace: 1,
  earrings: 1,
  watch: 1,
  bracelet: 2,
  rings: 3,
};
export const approvedPaletteSchema = z
  .object({
    version: z.literal(1),
    source: z.literal('photo-assisted'),
    season: z.enum(seasonIds).nullable().default(null),
    name: z.string().trim().min(1).max(60),
    colors: z
      .array(
        z
          .object({
            label: z.string().trim().min(1).max(40),
            hex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
          })
          .strict(),
      )
      .min(1)
      .max(24),
    approvedAt: z.string().datetime(),
  })
  .strict();
export type ApprovedPalette = z.infer<typeof approvedPaletteSchema>;
export const coloringSchema = z
  .object({
    undertone: z.enum(['warm', 'cool', 'neutral', 'unsure']).default('unsure'),
    hairColor: z.string().max(60).default(''),
    eyeColor: z.string().max(60).default(''),
    contrast: z.enum(['low', 'medium', 'high', 'unsure']).default('unsure'),
    preferredFinishes: labels,
    mode: z.enum(['ignore', 'coordinate', 'contrast']).default('ignore'),
    approvedPalette: approvedPaletteSchema.nullable().default(null),
  })
  .strict();
export const preferencesSchema = z
  .object({
    timezone: z.string().refine((s) => {
      try {
        new Intl.DateTimeFormat('en', { timeZone: s });
        return true;
      } catch {
        return false;
      }
    }, 'Use an IANA timezone'),
    enabledCategories: z.array(z.enum(categories)).min(1).max(10),
    exploration: z.enum(['familiar', 'balanced', 'varied']).default('balanced'),
    favoredColors: labels,
    avoidedColors: labels,
    excludedColors: labels,
    mixedMetals: z
      .enum(['no_preference', 'usually_match', 'mix_welcome'])
      .default('no_preference'),
    likedPairs: z.array(pairSchema).max(100).default([]),
    avoidedPairs: z.array(pairSchema).max(100).default([]),
    trustedDeviceStorage: z.literal(false).default(false),
    capacities: z
      .object({
        necklace: z.number().int().min(1).max(3),
        earrings: z.number().int().min(1).max(2),
        watch: z.number().int().min(1).max(2),
        bracelet: z.number().int().min(1).max(5),
        rings: z.number().int().min(1).max(10),
      })
      .default(capacityDefaults),
    coloring: coloringSchema.default({
      undertone: 'unsure',
      hairColor: '',
      eyeColor: '',
      contrast: 'unsure',
      preferredFinishes: [],
      mode: 'ignore',
      approvedPalette: null,
    }),
  })
  .strict();
export const feedbackSchema = z
  .object({
    itemIds: itemIds.refine((v) => v.length > 0),
    action: z.enum(['like', 'dislike']),
  })
  .strict();
export const mutationSchema = z
  .object({
    mutationId: uuid,
    baseRevision: z.number().int().min(0),
    data: z.unknown(),
  })
  .strict();
export const suggestionSchema = z
  .object({
    date: dateSchema,
    excludeCombinations: z
      .array(z.array(uuid).min(1).max(100))
      .max(30)
      .default([]),
    seed: z.number().int().min(0).max(4294967295).default(1),
    mode: z.enum(['outfit', 'accessories', 'selected']).default('accessories'),
    anchors: z.array(uuid).max(20).default([]),
    slots: z
      .array(z.enum(roles))
      .min(1)
      .max(20)
      .default(['earrings', 'necklace']),
    occasion: z.string().max(60).default(''),
    season: z.string().max(60).default(''),
    warmth: z.number().int().min(1).max(3).optional(),
    exploration: z.enum(['familiar', 'balanced', 'varied']).default('balanced'),
  })
  .strict();
export type Item = z.infer<typeof itemSchema>;
export type DailyLog = z.infer<typeof logSchema>;
export type Combination = z.infer<typeof combinationSchema>;
export type Preferences = z.infer<typeof preferencesSchema>;
export type Feedback = z.infer<typeof feedbackSchema>;
export type SuggestionRequest = z.infer<typeof suggestionSchema>;
export type Entity<T> = {
  id: string;
  revision: number;
  data: T;
  deleted: boolean;
  sequence: number;
};
export type Kind =
  'items' | 'daily-logs' | 'combinations' | 'preferences' | 'feedback';
export const defaults: Preferences = {
  timezone: 'UTC',
  enabledCategories: [...categories],
  exploration: 'balanced',
  favoredColors: [],
  avoidedColors: [],
  excludedColors: [],
  mixedMetals: 'no_preference',
  likedPairs: [],
  avoidedPairs: [],
  trustedDeviceStorage: false,
  capacities: capacityDefaults,
  coloring: {
    undertone: 'unsure',
    hairColor: '',
    eyeColor: '',
    contrast: 'unsure',
    preferredFinishes: [],
    mode: 'ignore',
    approvedPalette: null,
  },
};
export function localDate(timezone: string, now = new Date()): string {
  const p = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  return ['year', 'month', 'day']
    .map((k) => p.find((v) => v.type === k)!.value)
    .join('-');
}
export function dayDistance(a: string, b: string) {
  return Math.round(
    (Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000,
  );
}
export function addDays(date: string, n: number) {
  return new Date(Date.parse(date + 'T00:00:00Z') + n * 86400000)
    .toISOString()
    .slice(0, 10);
}
