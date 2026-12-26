import { seasons, estimateSeasons, type Season } from '../shared/seasonal';
import {
  lab,
  hex,
  analyzeSamples,
  correctedBytes,
  type PhotoSample,
} from '../shared/color-analysis';
import type { FaceFrame } from '../shared/face-samples';
const n = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '') => {
  const e = document.createElement(tag);
  e.textContent = text;
  return e;
};
function field(text: string, control: HTMLElement) {
  const wrapper = n('div');
  wrapper.className = 'field';
  const label = n('label', text);
  control.id = 'studio-' + crypto.randomUUID();
  label.htmlFor = control.id;
  wrapper.append(label, control);
  return wrapper;
}
function select(values: { id: string; name: string }[], value: string) {
  const e = n('select');
  for (const row of values) {
    const o = n('option', row.name);
    o.value = row.id;
    e.append(o);
  }
  e.value = value;
  return e;
}
function button(text: string, action: () => void) {
  const b = n('button', text);
  b.type = 'button';
  b.className = 'secondary';
  b.addEventListener('click', action);
  return b;
}
function download(canvas: HTMLCanvasElement, name: string) {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = n('a');
    link.href = url;
    link.download =
      name + '-' + new Date().toISOString().replaceAll(':', '-') + '.png';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }, 'image/png');
}
export function renderColorStudio(
  parent: HTMLElement,
  pixels: ImageData,
  samples: PhotoSample[],
  initialFrame: FaceFrame,
  choose: (season: Season) => void,
) {
  const section = n('section');
  section.className = 'color-studio';
  section.append(n('h3', 'Season estimates & virtual draping'));
  const notes = n(
    'p',
    'Compare the same photo under different color frames. These frames do not relight skin or simulate real fabric reflections. No selfie is saved. A downloaded comparison explicitly includes the photo.',
  );
  section.append(notes);
  const controls = n('div');
  const omit = n('input');
  omit.type = 'checkbox';
  const temperature = select(
    [
      { id: 'photo', name: 'Use photographed hue (experimental)' },
      { id: 'warm', name: 'Compare a warm direction' },
      { id: 'cool', name: 'Compare a cool direction' },
      { id: 'neutral', name: 'Compare a neutral direction' },
    ],
    'photo',
  );
  controls.append(
    field('Hair is dyed, covered or unsuitable — omit it from estimates', omit),
    field('Temperature comparison', temperature),
    n(
      'p',
      'Keep hair included to compare your current appearance. Omit dyed or covered hair when it is not useful; draping remains available without a season prediction.',
    ),
  );
  const estimate = n('div');
  const left = select(seasons, seasons[0].id),
    right = select(seasons, seasons[3].id);
  const leftColor = n('input');
  leftColor.type = 'range';
  leftColor.min = '0';
  leftColor.max = '23';
  leftColor.value = '0';
  const rightColor = n('input');
  rightColor.type = 'range';
  rightColor.min = '0';
  rightColor.max = '23';
  rightColor.value = '0';
  const canvases = [n('canvas'), n('canvas')];
  for (const c of canvases) {
    c.width = 300;
    c.height = 360;
    c.className = 'drape-canvas';
  }
  const previews = n('div');
  previews.className = 'drape-pair';
  const source = n('canvas');
  source.width = pixels.width;
  source.height = pixels.height;
  source.getContext('2d')!.putImageData(pixels, 0, 0);
  const correction = analyzeSamples(samples);
  const adjusted = n('canvas');
  adjusted.width = pixels.width;
  adjusted.height = pixels.height;
  adjusted
    .getContext('2d')!
    .putImageData(
      new ImageData(
        correctedBytes(pixels.data, correction.gains),
        pixels.width,
        pixels.height,
      ),
      0,
      0,
    );
  const lighting = n('input');
  lighting.type = 'checkbox';
  lighting.disabled = !correction.corrected;
  controls.append(
    field('Preview neutral-reference correction in drapes', lighting),
  );
  controls.append(
    n(
      'p',
      correction.corrected
        ? 'Estimates use the same modest reference correction. Toggle to compare it with the original photo.'
        : 'A usable, non-neutral reference correction is needed to enable this preview.',
    ),
  );
  lighting.addEventListener('change', draw);
  let frame = { ...initialFrame };
  const crop = n('details');
  crop.append(n('summary', 'Adjust face framing'));
  for (const key of ['x', 'y', 'width', 'height'] as const) {
    const input = n('input');
    input.type = 'range';
    input.min = key === 'width' || key === 'height' ? '.1' : '0';
    input.max = '1';
    input.step = '.01';
    input.value = String(frame[key]);
    input.addEventListener('input', () => {
      frame[key] = Number(input.value);
      draw();
    });
    crop.append(field('Face frame ' + key, input));
  }
  function paint(canvas: HTMLCanvasElement, season: Season, index: number) {
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = season.colors[index].hex;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const x = Math.min(0.9, Math.max(0, frame.x)),
      y = Math.min(0.9, Math.max(0, frame.y));
    const w = Math.max(0.1, Math.min(1 - x, frame.width)),
      h = Math.max(0.1, Math.min(1 - y, frame.height));
    const sw = w * pixels.width,
      sh = h * pixels.height,
      scale = Math.min(220 / sw, 250 / sh);
    ctx.drawImage(
      lighting.checked ? adjusted : source,
      x * pixels.width,
      y * pixels.height,
      sw,
      sh,
      (300 - sw * scale) / 2,
      35,
      sw * scale,
      sh * scale,
    );
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 315, 300, 45);
    ctx.fillStyle = '#172d28';
    ctx.font = '15px sans-serif';
    ctx.fillText(
      season.name + (lighting.checked ? ' · corrected' : ''),
      10,
      334,
    );
    ctx.font = '12px sans-serif';
    ctx.fillText(
      season.colors[index].label + ' · ' + season.colors[index].hex,
      10,
      352,
    );
    canvas.setAttribute('role', 'img');
    canvas.setAttribute(
      'aria-label',
      season.name + ' virtual color frame ' + season.colors[index].label,
    );
  }
  function draw() {
    paint(
      canvases[0],
      seasons.find((s) => s.id === left.value)!,
      Number(leftColor.value),
    );
    paint(
      canvases[1],
      seasons.find((s) => s.id === right.value)!,
      Number(rightColor.value),
    );
  }
  for (const [index, picker, slider] of [
    [0, left, leftColor],
    [1, right, rightColor],
  ] as const) {
    const panel = n('div');
    panel.append(
      field(index ? 'Right season' : 'Left season', picker),
      field(index ? 'Right drape color' : 'Left drape color', slider),
      canvases[index],
      button(
        index ? 'Choose right season palette' : 'Choose left season palette',
        () => choose(seasons.find((s) => s.id === picker.value)!),
      ),
    );
    picker.addEventListener('change', draw);
    slider.addEventListener('input', draw);
    previews.append(panel);
  }
  function estimateNow() {
    const result = estimateSeasons(samples, {
      omitHair: omit.checked,
      temperature: temperature.value as 'photo' | 'warm' | 'cool' | 'neutral',
    });
    estimate.replaceChildren(n('p', result.reason));
    if (result.axes)
      estimate.append(
        n(
          'p',
          `Experimental directions: temperature ${Math.abs(result.axes.temperature) < 0.15 ? 'neutral' : result.axes.temperature > 0 ? 'warm-leaning' : 'cool-leaning'}, depth ${result.axes.depth >= 0 ? 'lighter' : 'deeper'}, chroma ${result.axes.chroma >= 0 ? 'brighter' : 'softer'}.`,
        ),
      );
    for (const season of result.candidates)
      estimate.append(
        button('Compare ' + season.name, () => {
          left.value = season.id;
          draw();
        }),
      );
    if (result.candidates.length) {
      left.value = result.candidates[0].id;
      right.value = result.candidates[1].id;
    }
    draw();
  }
  omit.addEventListener('change', estimateNow);
  temperature.addEventListener('change', estimateNow);
  section.append(
    controls,
    estimate,
    crop,
    previews,
    button('Download drape comparison (includes photo)', () => {
      const output = n('canvas');
      output.width = 600;
      output.height = 390;
      const ctx = output.getContext('2d')!;
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, 600, 390);
      canvases.forEach((c, i) => ctx.drawImage(c, i * 300, 0));
      ctx.fillStyle = '#172d28';
      ctx.font = '12px sans-serif';
      ctx.fillText(
        'Spare Oom · experimental comparison, not a validated color diagnosis',
        8,
        380,
      );
      download(output, 'spare-oom-drapes');
    }),
  );
  const readings = n('details');
  readings.append(n('summary', 'Measured color guide'));
  for (const s of samples) {
    const [light, a, b] = lab(s.rgb);
    readings.append(
      n(
        'p',
        `${s.kind}: ${hex(s.rgb)} · Lab lightness ${light.toFixed(1)}, chroma ${Math.hypot(a, b).toFixed(1)}${Math.hypot(a, b) >= 4 ? ', hue ' + (((Math.atan2(b, a) * 180) / Math.PI + 360) % 360).toFixed(0) + '°' : ', hue unclear'}. These are photo measurements.`,
      ),
    );
  }
  section.append(readings);
  parent.append(section);
  estimateNow();
  return () => {
    source.width = 0;
    source.height = 0;
    adjusted.width = 0;
    adjusted.height = 0;
    canvases.forEach((canvas) => {
      canvas.width = 0;
      canvas.height = 0;
    });
  };
}
