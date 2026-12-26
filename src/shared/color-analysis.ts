export type RGB = [number, number, number];
export type ColorChoice = { label: string; hex: string };
export type PhotoSample = {
  kind: 'skin' | 'hair' | 'eyes' | 'reference';
  rgb: RGB;
  clipped: number;
  x: number;
  y: number;
};
export const colorNames: Record<string, string> = {
  black: '#202124',
  white: '#f5f5f0',
  cream: '#f1e3c6',
  beige: '#d7bc97',
  camel: '#b88b56',
  brown: '#795548',
  chocolate: '#5c3b2e',
  rust: '#b85532',
  orange: '#e48637',
  coral: '#e77c71',
  red: '#b83d45',
  burgundy: '#783545',
  pink: '#d792aa',
  rose: '#be768c',
  mauve: '#a87c9d',
  purple: '#835a9b',
  lavender: '#b6a2cd',
  blue: '#4d77b6',
  navy: '#293f61',
  teal: '#358784',
  green: '#56866b',
  olive: '#7b8047',
  yellow: '#ddbd54',
  gray: '#858a91',
  silver: '#aeb6c0',
  gold: '#cba453',
};
export const palettes: {
  name: string;
  description: string;
  colors: ColorChoice[];
}[] = [
  {
    name: 'Warm comparison',
    description: 'Earthy and golden colors to compare beside your photo.',
    colors: [
      'cream',
      'camel',
      'brown',
      'rust',
      'coral',
      'olive',
      'teal',
      'gold',
    ].map((label) => ({ label, hex: colorNames[label] })),
  },
  {
    name: 'Cool comparison',
    description: 'Blue-based and rosy colors to compare beside your photo.',
    colors: [
      'white',
      'gray',
      'navy',
      'blue',
      'rose',
      'mauve',
      'purple',
      'silver',
    ].map((label) => ({ label, hex: colorNames[label] })),
  },
  {
    name: 'Balanced comparison',
    description:
      'A mixture of warm and cool options; keep the colors you like.',
    colors: [
      'cream',
      'navy',
      'teal',
      'burgundy',
      'pink',
      'green',
      'brown',
      'gray',
    ].map((label) => ({ label, hex: colorNames[label] })),
  },
];
export const linear = (v: number) => {
  const s = v / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const encoded = (v: number) =>
  255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
export function lab(rgb: RGB): RGB {
  const [r, g, b] = rgb.map(linear);
  const f = (v: number) =>
    v > 216 / 24389 ? Math.cbrt(v) : ((24389 / 27) * v + 16) / 116;
  const x = f((0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047);
  const y = f(0.2126729 * r + 0.7151522 * g + 0.072175 * b);
  const zz = f((0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - zz)];
}
export const distance = (a: RGB, b: RGB) =>
  Math.hypot(...a.map((v, i) => v - b[i]));
export const hex = (rgb: RGB) =>
  '#' +
  rgb
    .map((v) =>
      Math.round(Math.max(0, Math.min(255, v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
export function colorKey(value: string) {
  const normalized = value.trim().toLowerCase().replace('grey', 'gray');
  return colorNames[normalized] ?? normalized;
}
export function parseColor(value: string): RGB | null {
  const h = colorKey(value);
  return /^#[\da-f]{6}$/i.test(h)
    ? [
        parseInt(h.slice(1, 3), 16),
        parseInt(h.slice(3, 5), 16),
        parseInt(h.slice(5, 7), 16),
      ]
    : null;
}
function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}
export function samplePatch(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  x: number,
  y: number,
  kind: PhotoSample['kind'],
): PhotoSample {
  const px = Math.round(Math.max(0, Math.min(1, x)) * (width - 1));
  const py = Math.round(Math.max(0, Math.min(1, y)) * (height - 1));
  const radius = Math.max(2, Math.round(Math.min(width, height) * 0.012));
  const channels: number[][] = [[], [], []];
  let clipped = 0,
    count = 0;
  for (
    let yy = Math.max(0, py - radius);
    yy <= Math.min(height - 1, py + radius);
    yy++
  )
    for (
      let xx = Math.max(0, px - radius);
      xx <= Math.min(width - 1, px + radius);
      xx++
    ) {
      const offset = (yy * width + xx) * 4;
      if (pixels[offset + 3] < 250) continue;
      const rgb = [pixels[offset], pixels[offset + 1], pixels[offset + 2]];
      rgb.forEach((v, i) => channels[i].push(v));
      if (rgb.some((v) => v >= 250) || rgb.every((v) => v <= 8)) clipped++;
      count++;
    }
  if (!count) throw new Error('Choose an opaque area of the photo.');
  return {
    kind,
    rgb: channels.map(median) as RGB,
    clipped: clipped / count,
    x,
    y,
  };
}
export function applyGains(rgb: RGB, gains: RGB): RGB {
  return rgb.map((v, i) =>
    Math.max(0, Math.min(255, encoded(linear(v) * gains[i]))),
  ) as RGB;
}
export function correctedBytes(data: Uint8ClampedArray, gains: RGB) {
  const output = new Uint8ClampedArray(data);
  const lut = Array.from({ length: 256 }, (_, value) =>
    applyGains([value, value, value], gains),
  );
  for (let i = 0; i < data.length; i += 4)
    for (let c = 0; c < 3; c++) output[i + c] = lut[data[i + c]][c];
  return output;
}
export function analyzeSamples(samples: PhotoSample[]) {
  const skin = samples.filter((s) => s.kind === 'skin');
  if (skin.length < 3)
    throw new Error('Mark at least three separate skin areas.');
  const warnings: string[] = [];
  const reference = samples.find((s) => s.kind === 'reference');
  let gains: RGB = [1, 1, 1];
  if (reference) {
    const values = reference.rgb.map(linear);
    const target = values.reduce((a, b) => a + b, 0) / 3;
    if (
      reference.clipped > 0.05 ||
      Math.min(...reference.rgb) < 25 ||
      Math.max(...reference.rgb) > 240
    )
      warnings.push(
        'The neutral reference is too dark or bright. Retake it; no reference correction was applied.',
      );
    else {
      const raw = values.map((v) => target / v);
      if (raw.some((v) => v < 0.75 || v > 1.33))
        warnings.push(
          'The reference suggests a strong color cast. Retake in even light; no reference correction was applied.',
        );
      else gains = raw as RGB;
    }
  } else
    warnings.push(
      'No neutral reference was sampled. Lighting and camera white balance can shift these colors.',
    );
  const correct = (rgb: RGB) => applyGains(rgb, gains);
  const colors = skin.map((s) => correct(s.rgb));
  const representative = [0, 1, 2].map((i) =>
    median(colors.map((c) => c[i])),
  ) as RGB;
  const observed = lab(representative);
  if (skin.some((s) => s.clipped > 0.05))
    warnings.push(
      'Some skin samples include clipped highlights or very dark pixels. Choose evenly lit areas.',
    );
  if (colors.some((c) => distance(lab(c), observed) > 18))
    warnings.push(
      'The selected skin areas differ noticeably. Check for shadows, blush, makeup or mixed lighting.',
    );
  const hair = samples.find((s) => s.kind === 'hair');
  const contrast = hair
    ? Math.abs(lab(correct(hair.rgb))[0] - observed[0])
    : null;
  const hue =
    ((Math.atan2(observed[2], observed[1]) * 180) / Math.PI + 360) % 360;
  return {
    representative: hex(representative),
    hue: Math.hypot(observed[1], observed[2]) < 4 ? null : Math.round(hue),
    contrast:
      contrast === null
        ? null
        : contrast < 20
          ? 'low'
          : contrast < 40
            ? 'medium'
            : 'high',
    warnings,
    gains,
    corrected: gains.some((v) => v !== 1),
  };
}
// The wearer chooses a comparison palette; skin RGB is not an undertone classifier.
export function paletteAffinity(colors: string[], palette: ColorChoice[]) {
  const targets = palette
    .map((c) => parseColor(c.hex))
    .filter((c): c is RGB => c !== null)
    .map(lab);
  if (!targets.length) return null;
  const values = colors.map(parseColor).filter((c): c is RGB => c !== null);
  if (!values.length) return null;
  return (
    values.reduce(
      (sum, c) =>
        sum +
        Math.max(
          0,
          1 - Math.min(...targets.map((t) => distance(lab(c), t))) / 45,
        ),
      0,
    ) / values.length
  );
}
