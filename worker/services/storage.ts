import { MEDIA_LIMITS } from '@shared/constants';
import { randomBase32 } from '@shared/tokens';
import type { Env } from '../env';
import { HttpError } from '../lib/http';

export interface StoredMedia { bytes: ArrayBuffer; contentType: string }

export interface StorageProvider {
  put(key: string, bytes: ArrayBuffer, contentType: string): Promise<void>;
  get(key: string): Promise<StoredMedia | null>;
  delete(key: string): Promise<void>;
  usageBytes(): Promise<number>;
}

class D1Storage implements StorageProvider {
  constructor(private db: D1Database) {}
  async put(key: string, bytes: ArrayBuffer, contentType: string) {
    await this.db.prepare('INSERT INTO media (key, content_type, bytes, size) VALUES (?, ?, ?, ?)')
      .bind(key, contentType, bytes, bytes.byteLength).run();
  }
  async get(key: string) {
    const row = await this.db.prepare('SELECT content_type, bytes FROM media WHERE key = ?').bind(key)
      .first<{ content_type: string; bytes: ArrayBuffer | number[] }>();
    if (!row) return null;
    const bytes = row.bytes instanceof ArrayBuffer ? row.bytes : new Uint8Array(row.bytes).buffer;
    return { bytes, contentType: row.content_type };
  }
  async delete(key: string) {
    await this.db.prepare('DELETE FROM media WHERE key = ?').bind(key).run();
  }
  async usageBytes() {
    const r = await this.db.prepare('SELECT COALESCE(SUM(size),0) AS s FROM media').first<{ s: number }>();
    return r?.s ?? 0;
  }
}

class R2Storage implements StorageProvider {
  constructor(private bucket: R2Bucket) {}
  async put(key: string, bytes: ArrayBuffer, contentType: string) {
    await this.bucket.put(key, bytes, { httpMetadata: { contentType } });
  }
  async get(key: string) {
    const obj = await this.bucket.get(key);
    if (!obj) return null;
    return { bytes: await obj.arrayBuffer(), contentType: obj.httpMetadata?.contentType ?? 'application/octet-stream' };
  }
  async delete(key: string) {
    await this.bucket.delete(key);
  }
  async usageBytes() {
    let total = 0;
    let cursor: string | undefined;
    do {
      const page = await this.bucket.list({ cursor });
      total += page.objects.reduce((s, o) => s + o.size, 0);
      cursor = page.truncated ? page.cursor : undefined;
    } while (cursor);
    return total;
  }
}

export function getStorage(env: Env): StorageProvider {
  if (env.STORAGE_DRIVER === 'r2') {
    if (!env.MEDIA) throw new HttpError(503, 'r2_not_bound');
    return new R2Storage(env.MEDIA);
  }
  return new D1Storage(env.MEDIA_DB);
}

/** App-level storage budget: well under the 500 MB D1 free-tier database limit. */
export const STORAGE_BUDGET_BYTES = 400 * 1024 * 1024;

type ImageType = (typeof MEDIA_LIMITS.types)[number];

export function sniffImageType(b: Uint8Array): ImageType | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  const ascii = (o: number, n: number) => String.fromCharCode(...b.subarray(o, o + n));
  if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return 'image/webp';
  return null;
}

/** True when the file still carries an EXIF block (JPEG APP1 "Exif", PNG eXIf, WebP EXIF). */
export function hasExif(b: Uint8Array): boolean {
  const head = b.subarray(0, Math.min(b.length, 128 * 1024));
  const needles = ['Exif\0\0', 'eXIf', 'EXIF'].map((s) => Array.from(s, (c) => c.charCodeAt(0)));
  for (let i = 0; i < head.length - 6; i++) {
    for (const n of needles) {
      let ok = true;
      for (let j = 0; j < n.length; j++) if (head[i + j] !== n[j]) { ok = false; break; }
      if (ok) return true;
    }
  }
  return false;
}

export interface ValidImage { bytes: ArrayBuffer; contentType: ImageType }

/** Validates type by magic bytes, size, and absence of EXIF metadata. */
export async function validateImage(file: File, maxBytes: number): Promise<ValidImage> {
  if (file.size > maxBytes) throw new HttpError(413, 'image_too_large');
  const bytes = await file.arrayBuffer();
  const view = new Uint8Array(bytes);
  const type = sniffImageType(view);
  if (!type) throw new HttpError(415, 'unsupported_image');
  if (hasExif(view)) throw new HttpError(422, 'image_has_metadata');
  return { bytes, contentType: type };
}

export async function storeImage(env: Env, img: ValidImage, prefix: 'item' | 'report'): Promise<string> {
  const storage = getStorage(env);
  if ((await storage.usageBytes()) + img.bytes.byteLength > STORAGE_BUDGET_BYTES) throw new HttpError(507, 'storage_full');
  const key = `${prefix}/${randomBase32(16)}`;
  await storage.put(key, img.bytes, img.contentType);
  return key;
}

export const toBase64DataUrl = (img: StoredMedia | ValidImage): string => {
  const u = new Uint8Array(img.bytes);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return `data:${img.contentType};base64,${btoa(s)}`;
};
