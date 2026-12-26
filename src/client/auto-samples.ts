import {
  VISION_PATH,
  VISION_FILES,
  visionCache,
} from '../shared/vision-config';
import type { Landmark } from '../shared/face-samples';
export async function detectFace(
  pixels: ImageData,
  signal: AbortSignal,
): Promise<Landmark[]> {
  if (!globalThis.Worker || !globalThis.OffscreenCanvas)
    throw new Error(
      'Automatic sampling is unavailable in this browser. Manual sampling still works.',
    );
  const cache = await caches.open(visionCache(import.meta.env.BASE_URL));
  for (const name of VISION_FILES) {
    if (signal.aborted) throw new Error('Automatic sampling canceled.');
    const url = import.meta.env.BASE_URL + VISION_PATH + name;
    if (!(await cache.match(url))) {
      let response: Response;
      try {
        response = await fetch(url, { signal });
      } catch {
        throw new Error(
          signal.aborted
            ? 'Automatic sampling canceled.'
            : 'Automatic tools are not available offline yet. Connect once to prepare them, or sample manually.',
        );
      }
      if (!response.ok)
        throw new Error(
          'Automatic sampling tools could not download. Manual sampling is available.',
        );
      await cache.put(url, response);
    }
  }
  return new Promise((resolve, reject) => {
    if (!globalThis.Worker || !globalThis.OffscreenCanvas) {
      reject(
        new Error(
          'Automatic sampling is unavailable in this browser. Manual sampling still works.',
        ),
      );
      return;
    }
    const worker = new Worker(
      new URL('./color-landmarks.worker.ts', import.meta.url),
      { type: 'module' },
    );
    const timeout = setTimeout(
      () =>
        finish(
          new Error(
            'Automatic sampling timed out. Try a smaller photo or sample manually.',
          ),
        ),
      45000,
    );
    function finish(error?: Error, points?: Landmark[]) {
      clearTimeout(timeout);
      signal.removeEventListener('abort', cancel);
      worker.terminate();
      if (error) reject(error);
      else resolve(points!);
    }
    const cancel = () => finish(new Error('Automatic sampling canceled.'));
    signal.addEventListener('abort', cancel, { once: true });
    if (signal.aborted) {
      cancel();
      return;
    }
    worker.onerror = () =>
      finish(
        new Error(
          'Automatic sampling could not run. Manual sampling is available.',
        ),
      );
    worker.onmessage = (
      event: MessageEvent<{ error?: string; points?: Landmark[] }>,
    ) => {
      if (event.data.error) finish(new Error(event.data.error));
      else if (event.data.points) finish(undefined, event.data.points);
      else finish(new Error('Invalid automatic sampling response.'));
    };
    worker.postMessage({ pixels });
  });
}
