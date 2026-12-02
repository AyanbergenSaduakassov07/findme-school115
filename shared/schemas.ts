import { z } from 'zod';
import { COLORS, ITEM_STATUSES, TEXT_LIMITS } from './constants';

const slug = z.string().trim().min(1).max(40).regex(/^[a-z0-9_]+$/);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const optionalDate = isoDate.optional().or(z.literal('').transform(() => undefined));
const optionalSlug = slug.optional().or(z.literal('').transform(() => undefined));
const text = (max: number) => z.string().trim().max(max);

export const colorSchema = z.enum(COLORS);
export const itemStatusSchema = z.enum(ITEM_STATUSES);
export const langSchema = z.enum(['ru', 'kk']);
export type Lang = z.infer<typeof langSchema>;

// ---------- public ----------

export const catalogQuerySchema = z.object({
  q: text(100).optional(),
  category: optionalSlug,
  color: colorSchema.optional().or(z.literal('').transform(() => undefined)),
  location: optionalSlug,
  status: z.enum(['in_storage', 'reserved']).optional().or(z.literal('').transform(() => undefined)),
  from: optionalDate,
  to: optionalDate,
  sort: z.enum(['newest', 'oldest']).default('newest'),
  page: z.coerce.number().int().min(1).max(500).default(1),
});
export type CatalogQuery = z.infer<typeof catalogQuerySchema>;

export const lostReportSchema = z.object({
  category: slug,
  title: text(TEXT_LIMITS.title).min(2),
  description: text(TEXT_LIMITS.description).default(''),
  color: colorSchema.default('unknown'),
  lostOn: optionalDate,
  location: optionalSlug,
  privateDetails: text(TEXT_LIMITS.description).default(''),
  turnstileToken: z.string().max(2048).default(''),
});
export type LostReportInput = z.infer<typeof lostReportSchema>;

export const foundReportSchema = z.object({
  category: optionalSlug,
  description: text(TEXT_LIMITS.description).min(3),
  color: colorSchema.default('unknown'),
  foundOn: optionalDate,
  location: optionalSlug,
  tagId: z.string().regex(/^[0-9A-Z]{10}$/).optional().or(z.literal('').transform(() => undefined)),
  turnstileToken: z.string().max(2048).default(''),
});
export type FoundReportInput = z.infer<typeof foundReportSchema>;

export const claimSchema = z.object({
  itemCode: z.string().regex(/^FM-\d{4,6}$/),
  evidence: text(TEXT_LIMITS.evidence).min(TEXT_LIMITS.minEvidence),
  turnstileToken: z.string().max(2048).default(''),
});
export type ClaimInput = z.infer<typeof claimSchema>;

export const trackSchema = z.object({ token: z.string().trim().min(10).max(40) });

export const tagCreateSchema = z.object({
  label: text(40).default(''),
  turnstileToken: z.string().max(2048).default(''),
});

export const chatSchema = z.object({
  lang: langSchema.default('ru'),
  messages: z.array(z.object({
    role: z.enum(['user', 'assistant']),
    content: text(TEXT_LIMITS.chatMessage).min(1),
  })).min(1).max(TEXT_LIMITS.chatHistory),
});
export type ChatInput = z.infer<typeof chatSchema>;

// ---------- admin ----------

export const loginSchema = z.object({
  username: z.string().trim().min(3).max(40),
  password: z.string().min(1).max(200),
});

export const bootstrapSchema = z.object({
  bootstrapToken: z.string().min(16).max(200),
  username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9_.-]+$/),
  password: z.string().min(12).max(200),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(12).max(200),
});

export const itemInputSchema = z.object({
  titleRu: text(TEXT_LIMITS.title).min(2),
  titleKk: text(TEXT_LIMITS.title).default(''),
  descriptionPublic: text(TEXT_LIMITS.description).default(''),
  category: slug,
  primaryColor: colorSchema.default('unknown'),
  secondaryColors: z.array(colorSchema).max(4).default([]),
  attributes: z.record(z.string().max(40), z.string().max(120)).default({}),
  searchKeywords: text(1000).default(''),
  location: optionalSlug,
  foundOn: isoDate,
  storageSlot: z.string().max(20).optional().or(z.literal('').transform(() => undefined)),
  privateNotes: text(TEXT_LIMITS.description).default(''),
  vision: z.unknown().optional(),
});
export type ItemInput = z.infer<typeof itemInputSchema>;

export const itemTransitionSchema = z.object({
  to: itemStatusSchema,
  reason: text(300).default(''),
});

export const publishSchema = z.object({ published: z.boolean() });

export const decisionSchema = z.object({ reason: text(300).default('') });
export const rejectSchema = z.object({ reason: text(300).min(3) });

export const pickupCodeSchema = z.object({
  code: z.string().trim().min(10).max(40),
});

export const settingsSchema = z.record(
  z.enum([
    'school_name_ru', 'school_name_kk', 'city_ru', 'city_kk', 'address',
    'point_location_ru', 'point_location_kk', 'point_hours_ru', 'point_hours_kk',
    'pickup_ttl_hours', 'retention_days_reports', 'retention_days_returned',
  ]),
  z.string().max(300),
);

export const categoryInputSchema = z.object({
  slug, nameRu: text(60).min(1), nameKk: text(60).min(1),
  aliases: z.array(text(40)).max(30).default([]), sort: z.number().int().default(50), active: z.boolean().default(true),
});
export const locationInputSchema = z.object({
  slug, nameRu: text(60).min(1), nameKk: text(60).min(1), zone: text(40).default('school'),
  sort: z.number().int().default(50), active: z.boolean().default(true),
});
export const storageSlotInputSchema = z.object({
  code: z.string().trim().regex(/^[A-Z0-9-]{1,12}$/), zone: text(20).min(1), note: text(80).default(''), active: z.boolean().default(true),
});

// ---------- AI ----------

const unknownable = z.string().trim().max(120).catch('unknown');

/** Structured attributes the vision model must return. "unknown" when not determinable. */
export const visionAttributesSchema = z.object({
  title_ru: z.string().trim().min(1).max(80),
  title_kk: z.string().trim().max(80).catch(''),
  category: z.string().trim().max(40),
  primary_color: colorSchema.catch('unknown'),
  secondary_colors: z.array(colorSchema.catch('unknown')).max(4).catch([]),
  material: unknownable,
  brand_if_visible: unknownable,
  visible_attributes: z.array(z.string().trim().max(60)).max(8).catch([]),
  condition: z.enum(['new', 'good', 'worn', 'damaged', 'unknown']).catch('unknown'),
  public_description: z.string().trim().max(400).catch(''),
  search_keywords: z.array(z.string().trim().max(40)).max(12).catch([]),
  contains_personal_info: z.boolean().catch(false),
});
export type VisionAttributes = z.infer<typeof visionAttributesSchema>;
