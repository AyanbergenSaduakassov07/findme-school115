import type { Context } from 'hono';
import type { ZodType } from 'zod';

export type HttpStatus = 400 | 401 | 403 | 404 | 409 | 413 | 415 | 422 | 429 | 503 | 507;

export class HttpError extends Error {
  constructor(public status: HttpStatus, public code: string, message?: string) {
    super(message ?? code);
  }
}

export const nowIso = (): string => new Date().toISOString();
export const addHours = (h: number): string => new Date(Date.now() + h * 3_600_000).toISOString();
export const today = (): string => new Date().toISOString().slice(0, 10);

export function parse<T>(schema: ZodType<T>, data: unknown): T {
  const r = schema.safeParse(data);
  if (!r.success) {
    const first = r.error.issues[0];
    throw new HttpError(422, 'validation', first ? `${first.path.join('.')}: ${first.message}` : 'invalid input');
  }
  return r.data;
}

export async function readJson<T>(c: Context, schema: ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    throw new HttpError(400, 'bad_json');
  }
  return parse(schema, body);
}

/** multipart/form-data: plain fields + optional file under `photo`. */
export async function readForm(c: Context): Promise<{ fields: Record<string, string>; file: File | null }> {
  let form: FormData;
  try {
    form = await c.req.formData();
  } catch {
    throw new HttpError(400, 'bad_form');
  }
  const fields: Record<string, string> = {};
  let file: File | null = null;
  for (const [k, v] of form.entries()) {
    if (typeof v === 'string') fields[k] = v;
    else if (k === 'photo' && v.size > 0) file = v;
  }
  return { fields, file };
}

export function jsonParse<T>(s: string | null | undefined, fallback: T): T {
  if (!s) return fallback;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
}
