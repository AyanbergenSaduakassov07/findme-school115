import { useMutation } from '@tanstack/react-query';
import { Check, Loader2, X } from 'lucide-react';
import { useState } from 'react';
import { MEDIA_LIMITS } from '@shared/constants';
import { api } from '@/lib/api';
import { useErrorText, useRefData } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';
import type { PreparedImage } from '@/lib/image';
import type { PublicItem } from '@/lib/types';
import { Alert, cx } from './ui';
import { ItemCard, PhotoPicker } from './widgets';

export interface VisualResult { detected: { category: string | null; color: string | null; keywords: string[] }; items: PublicItem[] }

export function VisualSearch({ onClose }: { onClose: () => void }) {
  const { t, color } = useLang();
  const ref = useRefData();
  const errorText = useErrorText();
  const [photo, setPhoto] = useState<PreparedImage | null>(null);
  const run = useMutation({
    mutationFn: (img: PreparedImage) => {
      const fd = new FormData();
      fd.append('photo', img.blob, 'photo.jpg');
      return api.post<VisualResult>('/api/public/visual-search', fd);
    },
  });
  const pick = (img: PreparedImage | null) => {
    setPhoto(img);
    if (img) run.mutate(img);
    else run.reset();
  };
  const steps = [t('visual.steps1'), t('visual.steps2'), t('visual.steps3')];
  const d = run.data?.detected;

  return (
    <section aria-labelledby="vs-h" className="mb-8 rounded-[var(--radius-sheet)] border border-border bg-white p-5 shadow-[var(--shadow-float)] sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="vs-h" className="text-xl font-bold">{t('visual.title')}</h2>
          <p className="mt-1 text-sm text-muted">{t('visual.lead')}</p>
        </div>
        <button type="button" onClick={onClose} className="inline-flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-surface" aria-label={t('common.close')}>
          <X className="size-5" aria-hidden />
        </button>
      </div>
      <div className="mt-5 grid gap-6 md:grid-cols-[240px_1fr]">
        <PhotoPicker value={photo} onChange={pick} maxBytes={MEDIA_LIMITS.maxStoredBytes} label={t('visual.pick')} />
        <div className="min-w-0">
          {run.isPending && (
            <ol className="space-y-2" aria-live="polite">
              {steps.map((s, i) => (
                <li key={s} className={cx('flex items-center gap-2 text-sm', i === 0 ? 'text-foreground' : 'text-muted')}>
                  {i === 0 ? <Loader2 className="size-4 animate-spin text-primary" aria-hidden /> : <span className="size-4 rounded-full border border-border" aria-hidden />}{s}
                </li>
              ))}
            </ol>
          )}
          {run.isError && <Alert tone="warning">{t('visual.unavailable')} <span className="text-muted">({errorText(run.error)})</span></Alert>}
          {run.isSuccess && d && (
            <div aria-live="polite">
              <p className="flex flex-wrap items-center gap-2 text-sm">
                <Check className="size-4 text-success" aria-hidden /><span className="text-muted">{t('visual.detected')}:</span>
                {[d.category && ref.category(d.category), d.color && color(d.color), ...d.keywords].filter(Boolean).map((k) => (
                  <span key={String(k)} className="rounded-full bg-surface px-2.5 py-0.5">{k}</span>
                ))}
              </p>
              {run.data.items.length === 0
                ? <p className="mt-4 text-muted">{t('visual.none')}</p>
                : (
                  <>
                    <h3 className="mt-5 font-sans text-[15px] font-semibold">{t('visual.result')}</h3>
                    <div className="mt-3 grid grid-cols-2 gap-4 lg:grid-cols-4">{run.data.items.map((it) => <ItemCard key={it.code} item={it} />)}</div>
                  </>
                )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
