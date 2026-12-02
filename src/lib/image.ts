import { MEDIA_LIMITS } from '@shared/constants';

export interface PreparedImage { blob: Blob; width: number; height: number; url: string }

/**
 * Re-encode through a canvas: strips EXIF/GPS (the server rejects images that still carry it),
 * applies orientation, downsizes to the target edge, and steps quality down until under the size cap.
 */
export async function prepareImage(file: File, maxBytes = MEDIA_LIMITS.maxStoredBytes, edge = MEDIA_LIMITS.targetEdgePx): Promise<PreparedImage> {
  if (!/^image\//.test(file.type) && file.type !== '') throw new Error('unsupported_type');
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
    throw new Error('unsupported_type');
  });
  let scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
  for (let attempt = 0; attempt < 6; attempt++) {
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas_unavailable');
    ctx.drawImage(bitmap, 0, 0, w, h);
    for (const q of [0.82, 0.72, 0.6]) {
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', q));
      if (blob && blob.size <= maxBytes) {
        bitmap.close();
        return { blob, width: w, height: h, url: URL.createObjectURL(blob) };
      }
    }
    scale *= 0.75;
  }
  bitmap.close();
  throw new Error('file_too_large');
}

export function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}
