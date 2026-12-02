import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ArrowRight, Info, Tag } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { COLORS, TEXT_LIMITS } from '@shared/constants';
import { COLOR_LABELS } from '@shared/labels';
import { TokenReveal } from '@/components/TokenReveal';
import { Alert, Button, cx, Field, Input, PageHeader, Select, Textarea } from '@/components/ui';
import { PhotoPicker, Turnstile } from '@/components/widgets';
import { api } from '@/lib/api';
import { useErrorText, useRefData } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';
import type { PreparedImage } from '@/lib/image';

type Kind = 'lost' | 'found';
const today = () => new Date().toISOString().slice(0, 10);

const schema = (kind: Kind) => z.object({
  category: kind === 'lost' ? z.string().min(1, 'required') : z.string(),
  title: kind === 'lost' ? z.string().trim().min(2, 'required').max(TEXT_LIMITS.title) : z.string(),
  description: kind === 'found' ? z.string().trim().min(3, 'required').max(TEXT_LIMITS.description) : z.string().max(TEXT_LIMITS.description),
  color: z.enum(COLORS),
  date: z.string(),
  location: z.string(),
  privateDetails: z.string().max(TEXT_LIMITS.description),
});
type Values = z.infer<ReturnType<typeof schema>>;

function Section({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <fieldset className="grid gap-5 border-t border-border pt-6 first:border-0 first:pt-0">
      <legend className="float-left mb-1 flex items-center gap-3 font-display text-lg font-bold">
        <span className="tnum flex size-7 items-center justify-center rounded-full bg-navy text-sm text-white">{n}</span>{title}
      </legend>
      {children}
    </fieldset>
  );
}

function ColorPicker({ value, onChange }: { value: string; onChange: (c: (typeof COLORS)[number]) => void }) {
  const { t, color } = useLang();
  return (
    <div role="radiogroup" aria-label={t('report.color')} className="flex flex-wrap gap-2">
      {COLORS.map((c) => (
        <button key={c} type="button" role="radio" aria-checked={value === c} onClick={() => onChange(c)} title={color(c)}
          className={cx('inline-flex h-9 items-center gap-2 rounded-full border px-3 text-sm transition-colors',
            value === c ? 'border-primary bg-soft font-medium text-foreground' : 'border-border hover:border-border-strong')}>
          <span className="size-4 rounded-full ring-1 ring-black/10" style={{ background: c === 'multicolor' ? 'conic-gradient(#e44,#fc3,#3b6,#39f,#e44)' : COLOR_LABELS[c].hex }} aria-hidden />
          {color(c)}
        </button>
      ))}
    </div>
  );
}

function ReportForm({ kind, tagId }: { kind: Kind; tagId?: string }) {
  const { t, name } = useLang();
  const { categories, locations } = useRefData();
  const errorText = useErrorText();
  const [photo, setPhoto] = useState<PreparedImage | null>(null);
  const [captcha, setCaptcha] = useState('');
  const form = useForm<Values>({
    resolver: zodResolver(schema(kind)),
    defaultValues: { category: '', title: '', description: '', color: 'unknown', date: today(), location: '', privateDetails: '' },
  });
  const { register, handleSubmit, watch, setValue, formState: { errors } } = form;
  const err = (m?: string) => (m ? (m === 'required' ? t('errors.required') : m) : undefined);

  const submit = useMutation({
    mutationFn: (v: Values) => {
      const fd = new FormData();
      const fields: Record<string, string> = kind === 'lost'
        ? { category: v.category, title: v.title, description: v.description, color: v.color, lostOn: v.date, location: v.location, privateDetails: v.privateDetails }
        : { category: v.category, description: v.description, color: v.color, foundOn: v.date, location: v.location, tagId: tagId ?? '' };
      Object.entries(fields).forEach(([k, val]) => fd.append(k, val));
      fd.append('turnstileToken', captcha);
      if (photo) fd.append('photo', photo.blob, 'photo.jpg');
      return api.post<{ token: string }>(`/api/public/${kind}-reports`, fd);
    },
  });

  if (submit.isSuccess) {
    return <div className="pt-10"><TokenReveal token={submit.data.token} title={t('report.sent')} text={t(kind === 'lost' ? 'lost.sentText' : 'found.sentText')} /></div>;
  }

  return (
    <form noValidate onSubmit={handleSubmit((v) => submit.mutate(v))} className="grid max-w-2xl gap-8">
      <Alert tone="info">{t('report.noPersonal')}</Alert>
      {tagId && <Alert tone="success"><Tag className="mr-1 inline size-4" aria-hidden />{t('found.tagNote')}</Alert>}

      <Section n={1} title={t('report.whatT')}>
        <Field label={t('report.category')} error={err(errors.category?.message)} optional={kind === 'found' ? t('common.optional') : undefined}>
          {(p) => (
            <Select {...p} {...register('category')}>
              <option value="">{t('report.chooseCategory')}</option>
              {categories.map((c) => <option key={c.slug} value={c.slug}>{name(c)}</option>)}
            </Select>
          )}
        </Field>
        {kind === 'lost' && (
          <Field label={t('lost.itemTitle')} error={err(errors.title?.message)}>
            {(p) => <Input {...p} {...register('title')} placeholder={t('lost.itemTitlePh')} maxLength={TEXT_LIMITS.title} />}
          </Field>
        )}
        <div className="space-y-1.5">
          <span className="text-sm font-medium">{t('report.color')}</span>
          <ColorPicker value={watch('color')} onChange={(c) => setValue('color', c)} />
        </div>
      </Section>

      <Section n={2} title={t('report.whereT')}>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={t('report.location')} optional={t('common.optional')}>
            {(p) => (
              <Select {...p} {...register('location')}>
                <option value="">—</option>
                {locations.map((l) => <option key={l.slug} value={l.slug}>{name(l)}</option>)}
              </Select>
            )}
          </Field>
          <Field label={t('report.date')}>
            {(p) => <Input {...p} type="date" max={today()} {...register('date')} />}
          </Field>
        </div>
      </Section>

      <Section n={3} title={t('report.detailsT')}>
        <Field label={t('report.description')} error={err(errors.description?.message)} optional={kind === 'lost' ? t('common.optional') : undefined}>
          {(p) => <Textarea {...p} {...register('description')} placeholder={t(kind === 'lost' ? 'lost.descriptionPh' : 'found.descriptionPh')} maxLength={TEXT_LIMITS.description} />}
        </Field>
        {kind === 'lost' && (
          <Field label={t('lost.private')} hint={t('lost.privateHint')} optional={t('common.optional')}>
            {(p) => <Textarea {...p} {...register('privateDetails')} placeholder={t('lost.privatePh')} maxLength={TEXT_LIMITS.description} className="min-h-20" />}
          </Field>
        )}
        <div className="space-y-1.5">
          <span className="text-sm font-medium">{t('report.photo')} <span className="text-xs font-normal text-muted">{t('common.optional')}</span></span>
          <PhotoPicker value={photo} onChange={setPhoto} />
          <p className="text-sm text-muted">{t('report.photoHint')}</p>
        </div>
      </Section>

      <Turnstile onToken={setCaptcha} />
      {submit.isError && <Alert tone="error">{errorText(submit.error)}</Alert>}
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" size="lg" loading={submit.isPending}>{submit.isPending ? t('report.sending') : t('common.submit')}</Button>
        {kind === 'found' && <p className="flex items-center gap-1.5 text-sm text-muted"><Info className="size-4" aria-hidden />{t('found.bring')}</p>}
      </div>
    </form>
  );
}

const foundRoute = getRouteApi('/public/report/found');

export function ReportLostPage(): React.JSX.Element {
  const { t } = useLang();
  return (
    <div className="container-page">
      <PageHeader title={t('lost.title')} lead={t('lost.lead')}>
        <Link to="/catalog" className="mt-4 inline-flex items-center gap-1 text-[15px] font-medium text-primary hover:underline">{t('lost.checkFirst')}<ArrowRight className="size-4" aria-hidden /></Link>
      </PageHeader>
      <ReportForm kind="lost" />
    </div>
  );
}

export function ReportFoundPage(): React.JSX.Element {
  const { t } = useLang();
  const { tag } = foundRoute.useSearch();
  return (
    <div className="container-page">
      <PageHeader title={t('found.title')} lead={t('found.lead')} />
      <ReportForm kind="found" tagId={tag} />
    </div>
  );
}
