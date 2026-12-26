import { samplePatch, type PhotoSample, type RGB } from './color-analysis';
export type Landmark = { x: number; y: number; z?: number };
export type FaceFrame = { x: number; y: number; width: number; height: number };
export function frameForFace(points: Landmark[]): FaceFrame {
  if (
    points.length < 478 ||
    points.some(
      (p) =>
        !Number.isFinite(p.x) ||
        !Number.isFinite(p.y) ||
        p.x < 0 ||
        p.x > 1 ||
        p.y < 0 ||
        p.y > 1,
    )
  )
    throw new Error(
      'Face is clipped or landmarks are unreliable. Use a front-facing photo or manual samples.',
    );
  const xs = points.slice(0, 468).map((p) => p.x),
    ys = points.slice(0, 468).map((p) => p.y);
  const x = Math.min(...xs),
    y = Math.min(...ys),
    width = Math.max(...xs) - x,
    height = Math.max(...ys) - y;
  if (width < 0.12 || height < 0.18)
    throw new Error(
      'The face is too small. Crop closer or use manual samples.',
    );
  return {
    x: Math.max(0, x - width * 0.15),
    y: Math.max(0, y - height * 0.15),
    width: Math.min(1 - x, width * 1.3),
    height: Math.min(1 - y, height * 1.25),
  };
}
function iris(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  points: Landmark[],
  start: number,
): PhotoSample | null {
  const rim = points.slice(start, start + 4);
  const x = rim.reduce((s, p) => s + p.x, 0) / 4,
    y = rim.reduce((s, p) => s + p.y, 0) / 4;
  const rx =
    ((Math.max(...rim.map((p) => p.x)) - Math.min(...rim.map((p) => p.x))) *
      width) /
    2;
  const ry =
    ((Math.max(...rim.map((p) => p.y)) - Math.min(...rim.map((p) => p.y))) *
      height) /
    2;
  if (Math.min(rx, ry) < 2) return null;
  const rows: RGB[] = [];
  for (
    let yy = Math.max(0, Math.floor(y * height - ry));
    yy <= Math.min(height - 1, Math.ceil(y * height + ry));
    yy++
  )
    for (
      let xx = Math.max(0, Math.floor(x * width - rx));
      xx <= Math.min(width - 1, Math.ceil(x * width + rx));
      xx++
    ) {
      const radius = Math.hypot((xx - x * width) / rx, (yy - y * height) / ry);
      if (radius < 0.45 || radius > 0.85) continue;
      const o = (yy * width + xx) * 4;
      const rgb = [pixels[o], pixels[o + 1], pixels[o + 2]] as RGB;
      if (
        pixels[o + 3] < 250 ||
        rgb.some((v) => v >= 250) ||
        rgb.every((v) => v <= 8)
      )
        continue;
      rows.push(rgb);
    }
  if (rows.length < 8) return null;
  return {
    kind: 'eyes',
    x,
    y,
    clipped: 0,
    rgb: [0, 1, 2].map(
      (i) =>
        rows.map((v) => v[i]).sort((a, b) => a - b)[
          Math.floor(rows.length / 2)
        ],
    ) as RGB,
  };
}
export function samplesFromFace(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  points: Landmark[],
) {
  const frame = frameForFace(points);
  const samples = [151, 205, 425].map((index) =>
    samplePatch(
      pixels,
      width,
      height,
      points[index].x,
      points[index].y,
      'skin',
    ),
  );
  const eyes =
    iris(pixels, width, height, points, 469) ??
    iris(pixels, width, height, points, 474);
  if (eyes) samples.push(eyes);
  return { frame, samples };
}
