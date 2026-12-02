export interface Env {
  DB: D1Database;
  MEDIA_DB: D1Database;
  MEDIA?: R2Bucket;
  ASSETS: Fetcher;
  APP_ENV: 'local' | 'demo' | 'production';
  DEMO_MODE: string;
  STORAGE_DRIVER: 'd1' | 'r2';
  PUBLIC_URL: string;
  TURNSTILE_SITE_KEY: string;
  TURNSTILE_SECRET?: string;
  TURNSTILE_HOSTNAME?: string;
  ADMIN_BOOTSTRAP_TOKEN?: string;
  IP_HASH_SALT?: string;
  AI_PROVIDER: 'groq' | 'openrouter' | 'none';
  GROQ_API_KEY?: string;
  GROQ_MODEL: string;
  GROQ_VISION_MODEL: string;
  OPENROUTER_API_KEY?: string;
  OPENROUTER_FREE_MODELS: string;
  AI_DAILY_LIMIT: string;
  AI_PER_CLIENT_DAILY_LIMIT: string;
}

export interface AdminCtx { id: number; username: string }

export type AppEnv = { Bindings: Env; Variables: { admin: AdminCtx; clientHash: string } };
