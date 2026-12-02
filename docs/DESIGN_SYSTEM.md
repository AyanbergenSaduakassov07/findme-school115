# FindMe — Porcelain & Teal

A calm, white, editorial product. Photography carries the colour; teal marks only what you can act on.

## Principles taken from references (not their interfaces)

| Reference | Principle we take | How it shows up |
|---|---|---|
| Apple product pages | One idea per viewport; type does the work; huge whitespace; photography on neutral ground | Hero = one headline + one search field + one photo; sections never stack two ideas |
| iOS / Liquid Glass | Glass only on chrome that floats above content, never on content | Header, mobile tab bar, assistant launcher, menus; opaque fallback under `prefers-reduced-transparency` and no `backdrop-filter` |
| Airbnb search | Search is the product: a single pill-free search bar that expands into structured filters; photo-first cards with 3 lines of meta | Catalog search bar + filter sheet; 4:3 photo cards, code / title / place·date |
| Meta AI | Conversation feels like a person, suggestions remove the blank page, results are rich objects not text | Suggested prompts, inline item cards inside replies |
| Xbox dashboard | Big touch targets, focus that is impossible to miss, rows you can scan | 44px minimum targets, 2px teal focus ring with offset, horizontal "recent finds" rail |
| Linear | Dense, quiet admin: neutral greys, one accent, keyboard-first, status as small coloured dots | Admin sidebar, tables with status dots, no card soup |
| Arc | Personality in small details, not in chrome | Reference codes set in mono, the dotted "trail" line in the return-process diagram |

## Tokens (validated contrast on #FFFFFF)

| Token | Value | Use | Contrast |
|---|---|---|---|
| `--background` | #FFFFFF | page | — |
| `--surface` | #F3F5F7 | sections, inputs, image well | — |
| `--surface-2` | #E9EDF0 | hover, pressed | — |
| `--foreground` | #17191D | text | 17.9:1 |
| `--muted-foreground` | #646B75 | secondary text (spec #737A84 was 4.3:1, darkened) | 5.4:1 |
| `--border` | #E4E7EB | hairlines | — |
| `--brand-navy` | #112B3C | dark band, footer, admin active | 14.6:1 |
| `--brand-primary` | #007A70 | buttons, links, focus (spec #008F83 was 4.0:1 with white text) | 5.2:1 |
| `--brand-accent` | #008F83 | non-text accents, icons ≥24px, chart series 1 | 4.0:1 (non-text only) |
| `--brand-soft` | #E1F4F0 | selected chip bg, AI highlight | — |
| `--success` | #237A53 | returned, approved | 5.3:1 |
| `--warning` | #96610F | pending, aging (spec #B7791F was 3.6:1) | 5.3:1 |
| `--destructive` | #C73B45 | reject, errors | 5.0:1 |

Ratio target: ~60% white, 25% surface greys, 10% navy/ink, 5% teal. Teal is never a background for a section.

## Type

- UI: Inter Variable (self-hosted via @fontsource, Cyrillic + Cyrillic-ext → full Kazakh: Ә Ғ Қ Ң Ө Ұ Ү Һ І).
- Display: Manrope Variable (Cyrillic supported; Kazakh letters verified in glyph test page `/about`).
- Mono for reference codes: `ui-monospace, "SF Mono", Menlo`.
- Scale (px): 12 / 14 / 16 / 18 / 22 / 28 / 36 / 48 / 64. Display tracking −0.02em, body 1.55 line-height.
- Numbers: `font-variant-numeric: tabular-nums` on every statistic.

## Shape, depth, space

- Radius: 6 (controls), 10 (cards, inputs), 16 (sheets/dialogs). No full pills except the 3-state status dot.
- Shadow: one level only — `0 1px 2px rgb(17 25 29 / .06), 0 8px 24px rgb(17 25 29 / .06)` for floating chrome.
- Spacing: 4-pt scale; section rhythm 96px desktop / 64px mobile; max width 1280px; 12-col grid ≥1024px, 4-col mobile, 16px gutter.

## Motion

150–220ms, `cubic-bezier(.2,.8,.2,1)`. Press = scale .98. Filter change = cross-fade grid 150ms.
AI analysis = determinate step list (validate → analyse → match), not a spinner. All motion disabled
under `prefers-reduced-motion`.

## Components (src/components/ui)

Button (primary / secondary / ghost / danger; sm, md, lg), Input, Textarea, Select, Field (label + hint + error),
Chip (filter), StatusDot, Badge (only for item status), Card, ItemCard, Sheet (mobile filters), Dialog,
Tabs, Toast, Skeleton, EmptyState, Stat, CodeTag (FM-0012 mono), QrImage, PhotoPicker (compress + strip EXIF).

## Page-by-page

| Route | Layout | Key decisions |
|---|---|---|
| `/` | Hero (headline left, photo collage right on desktop; stacked on mobile) → live stats strip → recent finds rail → "How it returns" 4-step trail → FindMe Intelligence (3 real capabilities, each links to the working feature) → FindMe Point → about/school footer | Search field in hero submits to `/catalog?q=` |
| `/catalog` | Sticky search + filter row; grid 1/2/3/4 cols; mobile filters in bottom sheet | URL holds filter state; "Search by photo" opens visual search sheet; empty state offers lost report |
| `/items/:code` | Gallery left (sticky), facts right: code, status, place, date, return steps, «Это моя вещь», share, QR | Confidential features never shown |
| `/report/lost`, `/report/found` | Single-column form, max 640px, 3 grouped sections, photo optional | Result screen shows token in mono with copy + save-as-image + warning |
| `/claim/:code` | Item summary + evidence form | Explains that admin reviews manually |
| `/track` | Token field → status timeline + matches + pickup QR | Token in POST, cleared from memory on leave |
| `/assistant` | Full-height chat, suggested prompts, inline ItemCards; floating launcher elsewhere | Mode label "AI" vs "Basic search" when fallback |
| `/point`, `/tags`, `/tag/:id`, `/impact`, `/about`, `/privacy` | Editorial single column | Values from settings; "not set" shown honestly |
| `/admin/*` | Linear-style: 240px sidebar, top bar with search, tables with status dots; mobile → bottom tab bar | Destructive/sensitive transitions require a reason |

## Anti-slop guardrails

No gradients except the photo scrim. No glow. No emoji icons. No testimonials, logos, or invented numbers —
every number on screen comes from `/api/public/stats`. No decorative badges. Demo data always labelled.
