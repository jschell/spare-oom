/// <reference lib="webworker" />
import { FaceLandmarker } from '@mediapipe/tasks-vision';
import {
  VISION_PATH,
  VISION_FILES,
  visionCache,
} from '../shared/vision-config';
// The SDK has telemetry defaults. Permit only GETs for our public runtime/model
// assets; block logging and any cross-origin request before it can leave the worker.
const nativeFetch = globalThis.fetch.bind(globalThis);
const root = new URL(
  import.meta.env.BASE_URL + VISION_PATH,
  self.location.origin,
);
globalThis.fetch = async (input, init) => {
  const url = new URL(
    input instanceof Request ? input.url : String(input),
    self.location.href,
  );
  const method =
    init?.method ?? (input instanceof Request ? input.method : 'GET');
  if (
    url.origin !== root.origin ||
    !VISION_FILES.some((name) => url.pathname === root.pathname + name) ||
    url.search !== '' ||
    method !== 'GET'
  )
    return Promise.reject(
      new Error('Automatic sampling allows only local model downloads.'),
    );
  const cache = await caches.open(visionCache(import.meta.env.BASE_URL));
  return (await cache.match(url.href)) ?? nativeFetch(input, init);
};
Object.defineProperty(globalThis, 'XMLHttpRequest', { value: undefined });
self.onmessage = async (event: MessageEvent<{ pixels: ImageData }>) => {
  let task: FaceLandmarker | undefined;
  try {
    task = await FaceLandmarker.createFromOptions(
      {
        wasmLoaderPath: new URL('vision_wasm_module_internal.js', root).href,
        wasmBinaryPath: new URL('vision_wasm_module_internal.wasm', root).href,
        crossOriginStorage: false,
      },
      {
        baseOptions: {
          modelAssetPath: new URL('face_landmarker.task', root).href,
          delegate: 'CPU',
          crossOriginStorage: false,
        },
        runningMode: 'IMAGE',
        numFaces: 2,
        outputFaceBlendshapes: false,
        outputFacialTransformationMatrixes: false,
      },
    );
    const canvas = new OffscreenCanvas(
      event.data.pixels.width,
      event.data.pixels.height,
    );
    canvas.getContext('2d')!.putImageData(event.data.pixels, 0, 0);
    const result = task.detect(canvas);
    if (result.faceLandmarks.length !== 1)
      throw new Error(
        result.faceLandmarks.length
          ? 'More than one face found. Choose a photo with one person or sample manually.'
          : 'No face found. Try a clear front-facing photo, or sample manually.',
      );
    self.postMessage({ points: result.faceLandmarks[0] });
  } catch (error) {
    self.postMessage({ error: (error as Error).message });
  } finally {
    task?.close();
  }
};
