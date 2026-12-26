export const VISION_PATH = 'vision/1.5.0-64184e22/';
export const VISION_FILES = [
  'face_landmarker.task',
  'vision_wasm_module_internal.js',
  'vision_wasm_module_internal.wasm',
] as const;
export const visionCache = (base: string) =>
  'spare-oom-vision-' + encodeURIComponent(base) + '-1.5.0-64184e22';
