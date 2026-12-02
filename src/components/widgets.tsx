import { Link } from '@tanstack/react-router';
import { Backpack, BookOpen, Cable, Camera, Check, Copy, GlassWater, Headphones, Package, PencilRuler, PenLine, Shirt, Volleyball, Watch, X, type LucideIcon } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useRef, useState } from 'react';
import { useConfig, useErrorText, useRefData } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';
import { prepareImage, type PreparedImage } from '@/lib/image';
import type { PublicItem } from '@/lib/types';
import { Button, cx, DemoBadge, StatusDot } from './ui';

/** Reads a theme colour token so canvas-drawn graphics follow app.css. */
export const cssColor = (name: string, fallback: string): string =>
  (typeof document === 'undefined' ? '' : getComputedStyle(document.documentElement).getPropertyValue(`--color-${name}`).trim()) || fallback;

/** QR rendered locally as a PNG data URL — no third-party QR service. */
export function QrImage({ value, size = 200, label, className }: { value: string; size?: number; label: string; className?: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(value, { width: size * 2, margin: 2, errorCorrectionLevel: 'M', color: { dark: cssColor('navy', '#0f2a1c'), light: '#ffffff' } })
      .then((url) => alive && setSrc(url))
      .catch(() => alive && setSrc(''));
    return () => { alive = false; };
  }, [value, size]);
  return src
    ? <img src={src} width={size} height={size} alt={label} className={cx('rounded-[var(--radius-card)] bg-white', className)} />
    : <div style={{ width: size, height: size }} className={cx('animate-pulse rounded-[var(--radius-card)] bg-surface', className)} aria-hidden />;
}

const CATEGORY_ICON: Record<string, LucideIcon> = {
  backpack: Backpack, bottle: GlassWater, headphones: Headphones, pencil_case: PencilRuler, book: BookOpen,
  clothing: Shirt, accessory: Watch, sports: Volleyball, electronics: Cable, stationery: PenLine,
};

export function ItemPhoto({ item, className, eager }: { item: PublicItem; className?: string; eager?: boolean }) {
  const { t, title } = useLang();
  const img = item.images[0];
  if (!img) {
    const Icon = CATEGORY_ICON[item.category ?? ''] ?? Package;
    return (
      <div role="img" aria-label={t('item.noPhoto')} className={cx('photo-placeholder grid place-items-center text-primary/70', className)}>
        <Icon className="size-10 stroke-[1.5]" aria-hidden />
      </div>
    );
  }
  return (
    <img src={img.url} alt={title(item)} width={img.width ?? undefined} height={img.height ?? undefined}
      loading={eager ? 'eager' : 'lazy'} decoding="async" className={cx('bg-surface object-cover', className)} />
  );
}

export function ItemCard({ item }: { item: PublicItem }) {
  const { t, title, date } = useLang();
  const ref = useRefData();
  return (
    <Link to="/items/$code" params={{ code: item.code }}
      className="group block rounded-[var(--radius-sheet)] outline-offset-4 transition-transform duration-200 ease-[var(--ease-out-soft)] hover:-translate-y-0.5">
      <div className="relative overflow-hidden rounded-[var(--radius-sheet)] ring-1 ring-black/[0.04]">
        <ItemPhoto item={item} className="aspect-[4/3] w-full transition-transform duration-300 group-hover:scale-[1.02]" />
        {item.isDemo && <span className="absolute left-2.5 top-2.5"><DemoBadge label={t('common.demo')} /></span>}
      </div>
      <div className="px-0.5 pt-3">
        <div className="flex items-start justify-between gap-3">
          <h3 className="line-clamp-2 font-sans text-[15px] font-semibold leading-snug">{title(item)}</h3>
        </div>
        <p className="mt-1 text-sm text-muted">{[ref.location(item.location), date(item.foundOn)].filter(Boolean).join(' · ')}</p>
        <StatusDot status={item.status} label={t(`status.${item.status}`)} className="mt-2 text-[13px] text-muted" />
      </div>
    </Link>
  );
}

export function CopyButton({ text, label }: { text: string; label?: string }) {
  const { t } = useLang();
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 1600);
    } catch {
      setDone(false);
    }
  };
  return (
    <Button type="button" variant="secondary" size="sm" onClick={copy} aria-live="polite">
      {done ? <Check className="size-4 text-success" aria-hidden /> : <Copy className="size-4" aria-hidden />}
      {done ? t('common.copied') : (label ?? t('common.copy'))}
    </Button>
  );
}

/** Picks a photo, re-encodes it client-side (EXIF stripped, resized) and returns the prepared blob. */
export function PhotoPicker({ value, onChange, maxBytes, label }: {
  value: PreparedImage | null; onChange: (img: PreparedImage | null) => void; maxBytes?: number; label?: string;
}) {
  const { t } = useLang();
  const errorText = useErrorText();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      onChange(await prepareImage(file, maxBytes));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };
  return (
    <div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/heic" className="sr-only" tabIndex={-1}
        aria-hidden onChange={(e) => void pick(e.target.files?.[0])} />
      {value ? (
        <div className="relative inline-block">
          <img src={value.url} alt="" className="h-40 w-auto max-w-full rounded-[var(--radius-card)] object-cover" />
          <div className="mt-2 flex gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => input.current?.click()}>{t('report.photoChange')}</Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}><X className="size-4" aria-hidden />{t('report.photoRemove')}</Button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => input.current?.click()} disabled={busy}
          className="flex h-32 w-full flex-col items-center justify-center gap-2 rounded-[var(--radius-card)] border border-dashed border-border-strong bg-surface text-muted transition-colors hover:border-primary hover:text-primary disabled:opacity-60">
          <Camera className="size-6" aria-hidden />
          <span className="text-sm font-medium">{busy ? t('common.loading') : (label ?? t('report.photoPick'))}</span>
        </button>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    </div>
  );
}

declare global {
  interface Window { turnstile?: { render: (el: HTMLElement, opts: Record<string, unknown>) => string; remove: (id: string) => void } }
}
const TURNSTILE_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

/** Renders Cloudflare Turnstile only when the server has it configured; otherwise renders nothing. */
export function Turnstile({ onToken }: { onToken: (token: string) => void }) {
  const { data } = useConfig();
  const { lang } = useLang();
  const box = useRef<HTMLDivElement>(null);
  const siteKey = data?.turnstileSiteKey ?? '';
  useEffect(() => {
    if (!siteKey || !box.current) return;
    let widget = '';
    const el = box.current;
    const render = () => {
      if (window.turnstile && !widget) {
        widget = window.turnstile.render(el, { sitekey: siteKey, language: lang, callback: onToken, 'expired-callback': () => onToken('') });
      }
    };
    if (window.turnstile) render();
    else {
      let s = document.querySelector<HTMLScriptElement>(`script[src="${TURNSTILE_SRC}"]`);
      if (!s) {
        s = document.createElement('script');
        s.src = TURNSTILE_SRC;
        s.async = true;
        document.head.appendChild(s);
      }
      s.addEventListener('load', render);
    }
    return () => { if (widget) window.turnstile?.remove(widget); };
  }, [siteKey, lang, onToken]);
  return siteKey ? <div ref={box} className="min-h-[65px]" /> : null;
}
