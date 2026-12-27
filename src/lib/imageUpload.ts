const MAX_AVATAR_BYTES = 10 * 1024 * 1024;
const TARGET_SIZE = 192;
const MAX_DATA_URL_LEN = 75000;

/**
 * Center-crops and compresses an uploaded image file to a crisp 192x192 data URL
 * suitable for storing directly on the user's Firestore profile.
 */
export async function compressAvatarFile(file: File): Promise<string> {
  const lowerName = (file.name || '').toLowerCase();
  const hasImageExt = /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/.test(lowerName);
  if (!file.type.startsWith('image/') && !(file.type === '' && hasImageExt)) {
    throw new Error('Please select an image file (PNG, JPG, WebP, or GIF).');
  }
  if (file.size > MAX_AVATAR_BYTES) {
    throw new Error('Image is too large. Please pick a photo under 10 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Browser could not decode this image file.'));
    el.src = rawDataUrl;
  });

  const canvas = document.createElement('canvas');
  canvas.width = TARGET_SIZE;
  canvas.height = TARGET_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable in this browser.');

  // Center-crop square
  const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
  const sx = Math.max(0, Math.floor(((img.naturalWidth || img.width) - side) / 2));
  const sy = Math.max(0, Math.floor(((img.naturalHeight || img.height) - side) / 2));

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, side, side, 0, 0, TARGET_SIZE, TARGET_SIZE);

  // Try WebP first, then progressively compress JPEG to guarantee compact Firestore doc
  const attempts: Array<{ mime: string; q: number }> = [
    { mime: 'image/webp', q: 0.84 },
    { mime: 'image/webp', q: 0.68 },
    { mime: 'image/jpeg', q: 0.82 },
    { mime: 'image/jpeg', q: 0.64 },
    { mime: 'image/jpeg', q: 0.45 },
  ];

  for (const { mime, q } of attempts) {
    const out = canvas.toDataURL(mime, q);
    if (out && out.length <= MAX_DATA_URL_LEN && out.startsWith(`data:${mime}`)) {
      return out;
    }
  }

  // Final smaller fallback (128x128)
  const small = document.createElement('canvas');
  small.width = 128;
  small.height = 128;
  const sctx = small.getContext('2d');
  if (!sctx) throw new Error('Canvas is unavailable in this browser.');
  sctx.drawImage(canvas, 0, 0, 128, 128);
  const finalOut = small.toDataURL('image/jpeg', 0.6);
  if (finalOut.length > MAX_DATA_URL_LEN) {
    throw new Error('Could not compress this image small enough. Try a simpler photo.');
  }
  return finalOut;
}
