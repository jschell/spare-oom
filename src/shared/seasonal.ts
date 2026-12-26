import {
  analyzeSamples,
  applyGains,
  lab,
  type PhotoSample,
  type ColorChoice,
  type RGB,
} from './color-analysis';
export const seasonIds = [
  'light-spring',
  'warm-spring',
  'bright-spring',
  'light-summer',
  'cool-summer',
  'soft-summer',
  'soft-autumn',
  'warm-autumn',
  'deep-autumn',
  'bright-winter',
  'cool-winter',
  'deep-winter',
] as const;
export type SeasonId = (typeof seasonIds)[number];
const definitions = [
  ['light-spring', 'Light Spring', 0.55, 0.8, 0.25],
  ['warm-spring', 'Warm Spring', 0.9, 0.35, 0.55],
  ['bright-spring', 'Bright Spring', 0.5, 0.05, 0.95],
  ['light-summer', 'Light Summer', -0.5, 0.8, -0.2],
  ['cool-summer', 'Cool Summer', -0.9, 0.25, -0.35],
  ['soft-summer', 'Soft Summer', -0.35, 0.05, -0.85],
  ['soft-autumn', 'Soft Autumn', 0.35, -0.05, -0.85],
  ['warm-autumn', 'Warm Autumn', 0.9, -0.3, -0.25],
  ['deep-autumn', 'Deep Autumn', 0.5, -0.85, 0.05],
  ['bright-winter', 'Bright Winter', -0.5, -0.05, 0.95],
  ['cool-winter', 'Cool Winter', -0.9, -0.25, 0.55],
  ['deep-winter', 'Deep Winter', -0.5, -0.85, 0.2],
] as const;
const clamp = (v: number) => Math.max(-1, Math.min(1, v));
function hsl(h: number, s: number, l: number) {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return (
    '#' +
    [f(0), f(8), f(4)]
      .map((v) =>
        Math.round(v * 255)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}
export const seasons = definitions.map(
  ([id, name, temperature, depth, chroma]) => {
    const hues =
      temperature > 0
        ? [15, 32, 48, 78, 130, 165, 195, 305]
        : [335, 355, 215, 240, 268, 292, 170, 190];
    const colors: ColorChoice[] = [];
    const labels =
      temperature > 0
        ? ['coral', 'earth', 'golden', 'olive', 'leaf', 'teal', 'blue', 'berry']
        : ['rose', 'red', 'blue', 'indigo', 'violet', 'plum', 'teal', 'aqua'];
    for (const tone of [-0.12, 0, 0.12])
      for (let i = 0; i < hues.length; i++)
        colors.push({
          label: (tone < 0 ? 'Deep ' : tone > 0 ? 'Light ' : '') + labels[i],
          hex: hsl(
            hues[i],
            Math.max(0.2, Math.min(0.9, 0.55 + chroma * 0.3)),
            Math.max(0.18, Math.min(0.85, 0.5 + depth * 0.2 + tone)),
          ),
        });
    return { id, name, temperature, depth, chroma, colors };
  },
);
export type Season = (typeof seasons)[number];
export function estimateSeasons(
  samples: PhotoSample[],
  options: {
    omitHair?: boolean;
    temperature?: 'photo' | 'warm' | 'cool' | 'neutral';
  } = {},
) {
  const warnings: string[] = [
    'Season estimates use experimental styling rules, not a trained or validated personal-color classifier.',
  ];
  const skin = samples.filter((s) => s.kind === 'skin'),
    hair = samples.find((s) => s.kind === 'hair'),
    eyes = samples.find((s) => s.kind === 'eyes');
  const unavailable = (reason: string) => ({
    candidates: [] as Season[],
    axes: null,
    reason,
    warnings,
  });
  if (skin.length < 3)
    return unavailable('Add three skin samples before estimating seasons.');
  if (options.omitHair || !hair)
    return unavailable(
      'Add a reviewed hair sample to estimate seasons, or compare all season drapes without a prediction.',
    );
  if (!eyes)
    return unavailable(
      'Add an eye sample to estimate seasons. If the iris is too small, use manual sampling or compare drapes.',
    );
  if (skin.filter((s) => s.clipped > 0.2).length >= 2)
    return unavailable(
      'Too many skin patches are clipped. Retake or replace those samples.',
    );
  const observed = analyzeSamples(samples);
  const rgb = observed.representative
    .match(/[a-f\d]{2}/gi)!
    .map((v) => parseInt(v, 16)) as RGB;
  const skinLab = lab(rgb);
  const hue = observed.hue;
  if (hue === null)
    return unavailable(
      'Skin hue is too weak to estimate temperature. Compare drapes without a prediction.',
    );
  warnings.push(...observed.warnings);
  if (observed.warnings.some((w) => w.startsWith('The selected skin')))
    return unavailable(
      'Skin patches are inconsistent. Replace shadowed or colored patches before estimating seasons.',
    );
  // Original, documented heuristics. Depth is not used as an undertone proxy.
  const photoTemperature = clamp((hue - 55) / 24);
  const temperature =
    options.temperature === 'warm'
      ? 0.6
      : options.temperature === 'cool'
        ? -0.6
        : options.temperature === 'neutral'
          ? 0
          : photoTemperature;
  const hairLab = lab(applyGains(hair.rgb, observed.gains)),
    eyeLab = lab(applyGains(eyes.rgb, observed.gains));
  const depth = clamp(
    (0.25 * skinLab[0] + 0.5 * hairLab[0] + 0.25 * eyeLab[0] - 45) / 30,
  );
  const contrast = Math.abs(skinLab[0] - hairLab[0]);
  const chroma = clamp(
    0.65 * (contrast / 30 - 1) +
      0.35 * ((Math.hypot(skinLab[1], skinLab[2]) - 22) / 25),
  );
  const candidates = [...seasons]
    .sort(
      (a, b) =>
        Math.hypot(
          a.temperature - temperature,
          a.depth - depth,
          a.chroma - chroma,
        ) -
        Math.hypot(
          b.temperature - temperature,
          b.depth - depth,
          b.chroma - chroma,
        ),
    )
    .slice(0, 3);
  return {
    candidates,
    axes: { temperature, depth, chroma },
    reason:
      'Nearest rule-based matches. Compare alternatives visually; these are not confidence probabilities.',
    warnings,
  };
}
