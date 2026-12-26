// Decode and re-encode on device; originals are never retained or uploaded.
export async function openLocalImage(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
    throw new Error(
      'Choose a JPEG, PNG or WebP photo. For HEIC, export a JPEG first.',
    );
  if (file.size > 12 * 1024 * 1024)
    throw new Error('Choose a photo smaller than 12 MB.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (image.naturalWidth * image.naturalHeight > 40_000_000)
      throw new Error('Choose a photo under 40 megapixels.');
    return { image, release: () => URL.revokeObjectURL(url) };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}
export async function prepareLocalPhoto(file: File): Promise<string> {
  const { image, release } = await openLocalImage(file);
  try {
    const scale = Math.min(
      1,
      1280 / Math.max(image.naturalWidth, image.naturalHeight),
    );
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context)
      throw new Error('Photo processing is not available in this browser.');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const result = canvas.toDataURL('image/jpeg', 0.85);
    if (
      result.length > 3_000_000 ||
      !result.startsWith('data:image/jpeg;base64,')
    )
      throw new Error(
        'Photo is too large after resizing. Choose a smaller image.',
      );
    return result;
  } finally {
    release();
  }
}
