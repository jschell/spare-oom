// Local feasibility adapter, not imported by either production Worker or browser.
// Uploads stay gated until a private runtime and representative phone inputs pass.
import sharp from 'sharp';
import { createHash } from 'node:crypto';
export const photoLimits = {
  inputBytes: 15 * 1024 * 1024,
  inputPixels: 40_000_000,
  sourceBytes: 5 * 1024 * 1024,
  sourceEdge: 2048,
  thumbnailBytes: { 256: 128 * 1024, 640: 384 * 1024 },
} as const;
export class PhotoError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}
function format(bytes: Uint8Array) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return 'jpeg';
  if (
    Buffer.from(bytes.subarray(0, 8)).equals(
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    )
  )
    return 'png';
  if (
    Buffer.from(bytes.subarray(0, 4)).toString() === 'RIFF' &&
    Buffer.from(bytes.subarray(8, 12)).toString() === 'WEBP'
  )
    return 'webp';
  throw new PhotoError(
    'UNSUPPORTED_FORMAT',
    'Choose a JPEG, PNG or WebP file. Convert HEIC on your device first.',
  );
}
function rejectAnimation(bytes: Uint8Array, kind: string) {
  // Detect animation control chunks independently of decoder page reporting.
  const data = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (kind === 'png') {
    let at = 8;
    while (at + 12 <= data.length) {
      const size = data.readUInt32BE(at);
      if (size > data.length - at - 12) break;
      if (data.toString('ascii', at + 4, at + 8) === 'acTL')
        throw new PhotoError('ANIMATION_UNSUPPORTED', 'Choose a still image.');
      at += size + 12;
    }
  }
  if (kind === 'webp') {
    let at = 12;
    while (at + 8 <= data.length) {
      const size = data.readUInt32LE(at + 4);
      if (['ANIM', 'ANMF'].includes(data.toString('ascii', at, at + 4)))
        throw new PhotoError('ANIMATION_UNSUPPORTED', 'Choose a still image.');
      if (size > data.length - at - 8) break;
      at += 8 + size + (size % 2);
    }
  }
}
export async function normalizePhoto(bytes: Uint8Array, signal?: AbortSignal) {
  if (signal?.aborted) throw new PhotoError('CANCELED', 'Processing canceled.');
  if (!bytes.length || bytes.length > photoLimits.inputBytes)
    throw new PhotoError(
      'INPUT_TOO_LARGE',
      'Choose an image no larger than 15 MiB.',
    );
  const kind = format(bytes);
  rejectAnimation(bytes, kind);
  const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let metadata: Awaited<ReturnType<ReturnType<typeof sharp>['metadata']>>;
  try {
    metadata = await sharp(buffer, {
      limitInputPixels: photoLimits.inputPixels,
      failOn: 'warning',
    }).metadata();
  } catch {
    throw new PhotoError(
      'INVALID_IMAGE',
      'This image is corrupt or exceeds the 40 megapixel limit.',
    );
  }
  if (metadata.format !== kind)
    throw new PhotoError(
      'INVALID_IMAGE',
      'Image format does not match its contents.',
    );
  if (
    !metadata.width ||
    !metadata.height ||
    metadata.width * metadata.height > photoLimits.inputPixels
  )
    throw new PhotoError(
      'PIXEL_LIMIT',
      'Choose an image no larger than 40 megapixels.',
    );
  if ((metadata.pages ?? 1) > 1)
    throw new PhotoError('ANIMATION_UNSUPPORTED', 'Choose a still image.');
  const pipeline = sharp(buffer, {
    limitInputPixels: photoLimits.inputPixels,
    failOn: 'warning',
  })
    .timeout({ seconds: 10 })
    .rotate()
    .resize({
      width: 2048,
      height: 2048,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .toColourspace('srgb')
    .webp({ quality: 90, effort: 4 });
  const cancel = () =>
    pipeline.destroy(new PhotoError('CANCELED', 'Processing canceled.'));
  signal?.addEventListener('abort', cancel, { once: true });
  try {
    const source = await pipeline.toBuffer({ resolveWithObject: true });
    if (source.data.length > photoLimits.sourceBytes)
      throw new PhotoError(
        'OUTPUT_TOO_LARGE',
        'Crop this image or explicitly choose a smaller source before saving.',
      );
    const thumbs = [];
    for (const edge of [256, 640] as const) {
      const thumb = await sharp(source.data)
        .timeout({ seconds: 10 })
        .resize({
          width: edge,
          height: edge,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({ quality: 85, effort: 4 })
        .toBuffer({ resolveWithObject: true });
      if (thumb.data.length > photoLimits.thumbnailBytes[edge])
        throw new PhotoError(
          'THUMBNAIL_TOO_LARGE',
          'This image needs a smaller crop.',
        );
      thumbs.push({
        edge,
        bytes: thumb.data,
        width: thumb.info.width,
        height: thumb.info.height,
        mime: 'image/webp',
      });
    }
    if (signal?.aborted)
      throw new PhotoError('CANCELED', 'Processing canceled.');
    return {
      source: {
        bytes: source.data,
        width: source.info.width,
        height: source.info.height,
        mime: 'image/webp',
        checksum: createHash('sha256').update(source.data).digest('hex'),
      },
      thumbnails: thumbs,
      provenance: {
        pipeline: 'sharp-normalize-v1',
        sharpVersion: sharp.versions.sharp,
        operations: [
          'auto-orient',
          'resize-without-upscaling',
          'convert-srgb',
          'decode-reencode-strip-metadata',
        ],
        location: 'local-feasibility-runtime',
        sourceFormat: kind,
      },
    };
  } catch (error) {
    if (error instanceof PhotoError) throw error;
    throw new PhotoError(
      'NORMALIZATION_FAILED',
      'The image could not be normalized. Keep the original and try another file.',
    );
  } finally {
    signal?.removeEventListener('abort', cancel);
    pipeline.destroy();
  }
}
