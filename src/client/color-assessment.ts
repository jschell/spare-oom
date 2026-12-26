import { detectFace } from './auto-samples';
import { samplesFromFace, type FaceFrame } from '../shared/face-samples';
import { renderColorStudio } from './color-studio';
import type { SeasonId } from '../shared/seasonal';
import {
  analyzeSamples,
  samplePatch,
  palettes,
  hex,
  type PhotoSample,
  type ColorChoice,
} from '../shared/color-analysis';
import { approvedPaletteSchema, type ApprovedPalette } from '../shared/schemas';
import { openLocalImage } from './local-photo';
const node = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '') => {
  const n = document.createElement(tag);
  n.textContent = text;
  return n;
};
function action(text: string, fn: () => void, cls = 'secondary') {
  const b = node('button', text);
  b.type = 'button';
  b.className = cls;
  b.addEventListener('click', fn);
  return b;
}
function field(text: string, control: HTMLElement) {
  const label = node('label', text);
  control.id = 'color-' + crypto.randomUUID();
  label.htmlFor = control.id;
  const wrapper = node('div');
  wrapper.className = 'field';
  wrapper.append(label, control);
  return wrapper;
}
function swatch(color: ColorChoice) {
  const n = node('span');
  n.className = 'color-swatch';
  n.style.backgroundColor = color.hex;
  n.setAttribute('aria-hidden', 'true');
  return n;
}
export function openColorAssessment(
  save: (palette: ApprovedPalette, enabled: boolean) => Promise<void>,
) {
  const dialog = node('dialog');
  dialog.className = 'color-dialog';
  const body = node('section');
  body.className = 'editor';
  const title = node('h2', 'Photo-assisted palette');
  title.id = 'assessment-title';
  dialog.setAttribute('aria-labelledby', title.id);
  body.append(
    title,
    action(
      'Close assessment',
      () => {
        if (!busy) dialog.close();
      },
      'quiet',
    ),
    node(
      'p',
      'Your photo is processed on this device and is not saved or uploaded. Only a palette you approve is saved. This is an experimental styling aid, not a verified undertone or seasonal-color diagnosis.',
    ),
  );
  const guidance = node('details');
  guidance.append(
    node('summary', 'Take a useful photo'),
    node(
      'p',
      'Use soft, even daylight, without mixed room lighting, filters, beauty effects or strong shadows. Face the light. Use areas without makeup when possible. Keep your face and natural hair visible. A matte neutral gray card beside your face can help check lighting; sample it only if you have one. A white reference may be overexposed and is not a calibrated substitute. Compare another photo if results seem inconsistent.',
    ),
  );
  body.append(guidance);
  const picker = node('input');
  picker.type = 'file';
  picker.accept = 'image/jpeg,image/png,image/webp';
  const status = node('p');
  status.setAttribute('role', 'status');
  const canvas = node('canvas');
  canvas.width = 0;
  canvas.height = 0;
  canvas.hidden = true;
  canvas.tabIndex = 0;
  canvas.className = 'assessment-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute(
    'aria-label',
    'Self-photo sampling canvas. Use arrow keys to move and Enter to sample.',
  );
  const kind = node('select');
  for (const [value, text] of [
    ['skin', 'Skin — select three different areas'],
    ['hair', 'Hair (optional)'],
    ['eyes', 'Eyes (optional)'],
    ['reference', 'Neutral gray reference (optional)'],
  ]) {
    const option = node('option', text);
    option.value = value;
    kind.append(option);
  }
  const instructions = node(
    'p',
    'Tap at least three separate, evenly lit skin areas (for example both cheeks and forehead). Optional hair, eye and gray-reference samples can follow. Keyboard: focus the photo, move with arrow keys, press Enter to sample.',
  );
  instructions.id = 'sampling-help';
  canvas.setAttribute('aria-describedby', instructions.id);
  const samplesList = node('div');
  samplesList.className = 'photo-samples';
  samplesList.setAttribute('aria-live', 'polite');
  const results = node('section');
  results.className = 'color-results';
  let samples: PhotoSample[] = [],
    pixels: ImageData | null = null,
    epoch = 0,
    cursor = { x: 0.5, y: 0.5 },
    busy = false;
  let autoAbort: AbortController | null = null;
  let autoRunning = false;
  let disposeStudio: (() => void) | null = null;
  let editIndex: number | null = null;
  let faceFrame: FaceFrame = { x: 0, y: 0, width: 1, height: 1 };
  const context = canvas.getContext('2d', {
    willReadFrequently: true,
    colorSpace: 'srgb',
  });
  function draw() {
    if (!pixels || !context) return;
    context.putImageData(pixels, 0, 0);
    for (const s of [...samples, { ...cursor, kind: kind.value }]) {
      context.beginPath();
      context.arc(
        s.x * canvas.width,
        s.y * canvas.height,
        Math.max(5, canvas.width * 0.012),
        0,
        Math.PI * 2,
      );
      context.lineWidth = 3;
      context.strokeStyle = 'white';
      context.stroke();
      context.lineWidth = 1;
      context.strokeStyle = '#172d28';
      context.stroke();
    }
  }
  function refreshSamples() {
    disposeStudio?.();
    disposeStudio = null;
    results.replaceChildren();
    samplesList.replaceChildren();
    for (const [index, s] of samples.entries()) {
      const row = node('p');
      const label = s.kind === 'reference' ? 'neutral reference' : s.kind;
      row.append(
        swatch({ label, hex: hex(s.rgb) }),
        document.createTextNode(`${index + 1}. ${label}: ${hex(s.rgb)}`),
      );
      row.append(
        action(
          'Adjust sample ' + (index + 1),
          () => {
            if (busy || autoRunning) return;
            editIndex = index;
            kind.value = s.kind;
            cursor = { x: s.x, y: s.y };
            status.textContent =
              'Tap the photo to replace sample ' + (index + 1) + '.';
            draw();
          },
          'quiet',
        ),
      );
      samplesList.append(row);
    }
    analyze.disabled =
      samples.filter((s) => s.kind === 'skin').length < 3 || busy;
    draw();
  }
  function sample() {
    if (!pixels || busy || autoRunning) return;
    try {
      const category = kind.value as PhotoSample['kind'];
      if (
        category === 'skin' &&
        samples.filter((s, i) => s.kind === 'skin' && i !== editIndex).length >=
          5
      )
        throw new Error(
          'Up to five skin samples are supported. Undo a sample to replace it.',
        );
      if (
        category === 'skin' &&
        samples.some(
          (s, index) =>
            index !== editIndex &&
            s.kind === 'skin' &&
            Math.hypot(s.x - cursor.x, s.y - cursor.y) < 0.04,
        )
      )
        throw new Error(
          'Choose a different skin area, farther from the previous sample.',
        );
      const point = samplePatch(
        pixels.data,
        pixels.width,
        pixels.height,
        cursor.x,
        cursor.y,
        category,
      );
      if (editIndex !== null) {
        samples[editIndex] = point;
        editIndex = null;
      } else {
        if (category !== 'skin')
          samples = samples.filter((s) => s.kind !== category);
        samples.push(point);
      }
      status.textContent = 'Sample added.';
      refreshSamples();
    } catch (e) {
      status.textContent = (e as Error).message;
    }
  }
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    cursor = {
      x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
    };
    sample();
  });
  canvas.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      sample();
      return;
    }
    const delta: Record<string, [number, number]> = {
      ArrowLeft: [-0.03, 0],
      ArrowRight: [0.03, 0],
      ArrowUp: [0, -0.03],
      ArrowDown: [0, 0.03],
    };
    const d = delta[event.key];
    if (d) {
      event.preventDefault();
      cursor = {
        x: Math.max(0, Math.min(1, cursor.x + d[0])),
        y: Math.max(0, Math.min(1, cursor.y + d[1])),
      };
      draw();
    }
  });
  kind.addEventListener('change', draw);
  const analyze = action(
    'Review photo colors',
    () => {
      if (!pixels || busy || autoRunning) return;
      try {
        const analysis = analyzeSamples(samples);
        disposeStudio?.();
        disposeStudio = null;
        results.replaceChildren(node('h3', 'Review your photo colors'));
        const observed = node('p');
        observed.append(
          swatch({ label: 'Sampled skin', hex: analysis.representative }),
          document.createTextNode(
            'Selected skin patches: ' + analysis.representative + '.',
          ),
        );
        results.append(
          observed,
          node(
            'p',
            analysis.hue === null
              ? 'These patches have little chroma; a stable photographed hue could not be determined.'
              : `Photo hue lies in the ${analysis.hue < 90 ? 'red–yellow' : analysis.hue < 180 ? 'yellow–green' : analysis.hue < 270 ? 'green–blue' : 'blue–red'} part of the color wheel. This describes the photographed pixels, not your undertone.`,
          ),
        );
        if (analysis.contrast)
          results.append(
            node(
              'p',
              'Photo-based skin/hair contrast: ' +
                analysis.contrast +
                '. Lighting and hair coloring affect this comparison.',
            ),
          );
        if (analysis.corrected)
          results.append(
            node(
              'p',
              'A modest neutral-reference correction was applied to the measured colors.',
            ),
          );
        for (const warning of analysis.warnings) {
          const n = node('p', warning);
          n.className = 'warning';
          results.append(n);
        }
        results.append(
          node(
            'p',
            'Compare the palettes beside your photo. Choose one, then keep or remove individual colors. Warm and cool are comparison labels; neither is an automatic assessment.',
          ),
        );
        const choices = node('div');
        choices.className = 'palette-options';
        const selectedPanel = node('div');
        function choosePalette(palette: {
          name: string;
          description: string;
          colors: ColorChoice[];
          id?: SeasonId;
        }) {
          choices
            .querySelectorAll('button')
            .forEach((b) =>
              b.setAttribute(
                'aria-pressed',
                String(b.dataset.palette === palette.name),
              ),
            );
          selectedPanel.replaceChildren(
            node('h3', palette.name),
            node('p', palette.description),
          );
          const selected = new Map(palette.colors.map((c) => [c.label, c]));
          for (const color of palette.colors) {
            const toggle = action(color.label, () => {
              if (selected.has(color.label)) selected.delete(color.label);
              else selected.set(color.label, color);
              toggle.setAttribute(
                'aria-pressed',
                String(selected.has(color.label)),
              );
            });
            toggle.className = 'palette-color';
            toggle.prepend(swatch(color));
            toggle.setAttribute('aria-pressed', 'true');
            selectedPanel.append(toggle);
          }
          const name = node('input');
          name.value = palette.name;
          name.maxLength = 60;
          const enabled = node('input');
          enabled.type = 'checkbox';
          enabled.checked = false;
          const acknowledge = node('input');
          acknowledge.type = 'checkbox';
          const error = node('p');
          error.className = 'form-error';
          error.setAttribute('role', 'alert');
          const approve = action(
            'Approve and save palette',
            async () => {
              if (busy) return;
              if (!acknowledge.checked) {
                error.textContent =
                  'Confirm that you have reviewed the approximate result.';
                return;
              }
              try {
                const approved = approvedPaletteSchema.parse({
                  version: 1,
                  source: 'photo-assisted',
                  season: palette.id ?? null,
                  name: name.value,
                  colors: [...selected.values()],
                  approvedAt: new Date().toISOString(),
                });
                busy = true;
                approve.disabled = true;
                picker.disabled = true;
                await save(approved, enabled.checked);
                dialog.close();
              } catch (e) {
                error.textContent = selected.size
                  ? (e as Error).message
                  : 'Keep at least one palette color.';
                busy = false;
                approve.disabled = false;
                picker.disabled = false;
              }
            },
            'button',
          );
          selectedPanel.append(
            field('Palette name', name),
            field(
              'Use this palette as a soft preference in suggestions',
              enabled,
            ),
            field(
              'I reviewed the palette and understand photo colors are approximate',
              acknowledge,
            ),
            error,
            approve,
          );
        }
        for (const palette of palettes) {
          const choose = action(palette.name, () => choosePalette(palette));
          choose.dataset.palette = palette.name;
          choose.setAttribute('aria-pressed', 'false');
          const strip = node('span');
          strip.className = 'palette-strip';
          palette.colors.forEach((c) => strip.append(swatch(c)));
          choose.append(strip);
          choices.append(choose);
        }
        results.append(choices);
        disposeStudio = renderColorStudio(
          results,
          pixels,
          samples,
          faceFrame,
          (season) =>
            choosePalette({
              ...season,
              description:
                'Experimental season comparison. Keep the colors you prefer.',
            }),
        );
        results.append(selectedPanel);
        results.scrollIntoView({ block: 'nearest' });
      } catch (e) {
        status.textContent = (e as Error).message;
      }
    },
    'button',
  );
  analyze.disabled = true;
  picker.addEventListener('change', async () => {
    if (busy) return;
    const token = ++epoch;
    autoAbort?.abort();
    editIndex = null;
    faceFrame = { x: 0, y: 0, width: 1, height: 1 };
    const file = picker.files?.[0];
    pixels = null;
    samples = [];
    disposeStudio?.();
    disposeStudio = null;
    results.replaceChildren();
    samplesList.replaceChildren();
    canvas.hidden = true;
    canvas.width = 0;
    canvas.height = 0;
    analyze.disabled = true;
    if (!file) return;
    status.textContent = 'Opening photo on this device…';
    try {
      const loaded = await openLocalImage(file);
      try {
        if (token !== epoch || !dialog.open) return;
        if (!context)
          throw new Error('Photo sampling is unavailable in this browser.');
        const scale = Math.min(
          1,
          960 / Math.max(loaded.image.naturalWidth, loaded.image.naturalHeight),
        );
        canvas.width = Math.max(
          1,
          Math.round(loaded.image.naturalWidth * scale),
        );
        canvas.height = Math.max(
          1,
          Math.round(loaded.image.naturalHeight * scale),
        );
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(loaded.image, 0, 0, canvas.width, canvas.height);
        pixels = context.getImageData(0, 0, canvas.width, canvas.height);
        canvas.hidden = false;
        cursor = { x: 0.5, y: 0.5 };
        draw();
        status.textContent =
          'Photo ready. Mark three different skin areas to begin.';
      } finally {
        loaded.release();
      }
    } catch (e) {
      if (token === epoch) status.textContent = (e as Error).message;
    }
    picker.value = '';
  });
  const automatic = action('Find face and suggest samples', async () => {
    if (!pixels || busy || autoRunning) {
      status.textContent = 'Choose a photo first.';
      return;
    }
    const token = epoch;
    autoAbort = new AbortController();
    autoRunning = true;
    automatic.disabled = true;
    cancelAutomatic.hidden = false;
    status.textContent =
      'Preparing local automatic sampling (about 18 MB the first time)…';
    try {
      const points = await detectFace(pixels, autoAbort.signal);
      if (token !== epoch || !dialog.open) return;
      const detected = samplesFromFace(
        pixels.data,
        pixels.width,
        pixels.height,
        points,
      );
      samples = [
        ...detected.samples,
        ...samples.filter((s) => s.kind === 'hair' || s.kind === 'reference'),
      ];
      faceFrame = detected.frame;
      editIndex = null;
      refreshSamples();
      status.textContent =
        'Face found. Review the suggested skin/eye samples, correct them if needed, and add a hair sample manually. Hair is not detected by this model.';
    } catch (e) {
      if (token === epoch && dialog.open)
        status.textContent = (e as Error).message;
    } finally {
      autoRunning = false;
      automatic.disabled = false;
      cancelAutomatic.hidden = true;
    }
  });
  const cancelAutomatic = action(
    'Cancel automatic sampling',
    () => autoAbort?.abort(),
    'quiet',
  );
  cancelAutomatic.hidden = true;
  body.append(
    field('Self photo (JPEG, PNG or WebP)', picker),
    status,
    automatic,
    cancelAutomatic,
    instructions,
    canvas,
    field('Sample area', kind),
    action(
      'Undo last sample',
      () => {
        if (busy) return;
        editIndex = null;
        samples.pop();
        refreshSamples();
      },
      'quiet',
    ),
    action(
      'Reset samples',
      () => {
        if (busy) return;
        editIndex = null;
        samples = [];
        refreshSamples();
      },
      'quiet',
    ),
    samplesList,
    analyze,
    results,
  );
  dialog.append(body);
  document.body.append(dialog);
  dialog.addEventListener('cancel', (event) => {
    if (busy) event.preventDefault();
  });
  dialog.addEventListener('close', () => {
    epoch++;
    autoAbort?.abort();
    disposeStudio?.();
    pixels = null;
    samples = [];
    canvas.width = 0;
    canvas.height = 0;
    picker.value = '';
    dialog.remove();
  });
  dialog.showModal();
  picker.focus();
}
