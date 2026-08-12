import { deleteReceipt, getReceipt, putReceipt } from './db';
import { uid } from './util';

const MAX_EDGE = 1600;
const QUALITY = 0.82;

/**
 * Shrinks a camera photo before storing it. A modern phone photo is 3–6 MB;
 * this brings it down to roughly 150–400 KB with no visible loss on a receipt.
 */
export async function compressImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;

  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return file;
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY));
  return blob && blob.size < file.size ? blob : file;
}

export async function saveReceipt(file: File): Promise<string> {
  const blob = await compressImage(file);
  const id = uid('rcp_');
  await putReceipt(id, blob);
  return id;
}

export async function removeReceipt(id: string): Promise<void> {
  await deleteReceipt(id);
}

const urlCache = new Map<string, string>();

/** Object URLs are cached so re-rendering a list doesn't leak a URL per paint. */
export async function receiptUrl(id: string): Promise<string | null> {
  const cached = urlCache.get(id);
  if (cached) return cached;
  const blob = await getReceipt(id);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  urlCache.set(id, url);
  return url;
}

export function forgetReceiptUrl(id: string): void {
  const url = urlCache.get(id);
  if (url) {
    URL.revokeObjectURL(url);
    urlCache.delete(id);
  }
}

export async function receiptAsDataUrl(id: string): Promise<string | null> {
  const blob = await getReceipt(id);
  if (!blob) return null;
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

export async function restoreReceiptFromDataUrl(id: string, dataUrl: string): Promise<void> {
  const res = await fetch(dataUrl);
  await putReceipt(id, await res.blob());
}
