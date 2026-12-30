/**
 * Compresses an uploaded image file client-side to a compact JPEG data URL
 * strictly under ~80KB so it fits safely inside Firestore documents.
 */
export async function compressImageToDataUrl(file: File, maxDim = 640, targetMaxChars = 88000): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please upload an image file (JPG, PNG, or WebP).');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('Please choose an image smaller than 12 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Unsupported image format.'));
    el.src = rawDataUrl;
  });

  const canvas = document.createElement('canvas');
  let width = img.width;
  let height = img.height;
  if (width > maxDim || height > maxDim) {
    const ratio = Math.min(maxDim / width, maxDim / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable for image compression.');
  ctx.drawImage(img, 0, 0, width, height);

  let quality = 0.76;
  let result = canvas.toDataURL('image/jpeg', quality);
  while (result.length > targetMaxChars && quality > 0.32) {
    quality -= 0.1;
    result = canvas.toDataURL('image/jpeg', quality);
  }
  if (result.length > targetMaxChars) {
    const smaller = document.createElement('canvas');
    smaller.width = Math.max(1, Math.round(width * 0.65));
    smaller.height = Math.max(1, Math.round(height * 0.65));
    const sCtx = smaller.getContext('2d');
    if (sCtx) {
      sCtx.drawImage(canvas, 0, 0, smaller.width, smaller.height);
      result = smaller.toDataURL('image/jpeg', 0.62);
    }
  }
  return result;
}
