import { useMutation, useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { HeartHandshake, Printer, TagIcon } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { TokenReveal } from '@/components/TokenReveal';
import { Alert, Button, ButtonLink, CodeTag, Field, Input, PageHeader, Skeleton } from '@/components/ui';
import { QrImage, Turnstile } from '@/components/widgets';
import { api, ApiError } from '@/lib/api';
import { useErrorText } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';

const tagUrl = (id: string) => `${window.location.origin}/tag/${id}`;

function TagLabel({ id }: { id: string }) {
  const { t } = useLang();
  return (
    <div className="print-area inline-flex items-center gap-3 rounded-[var(--radius-card)] border-2 border-dashed border-border bg-white p-3">
      <QrImage value={tagUrl(id)} size={96} label={t('tags.labelOnQr')} />
      <div>
        <p className="font-display text-lg font-bold">FindMe</p>
        <p className="text-sm">{t('tags.labelOnQr')}</p>
        <CodeTag className="mt-1">{id}</CodeTag>
      </div>
    </div>
  );
}

export function TagsPage(): React.JSX.Element {
  const { t } = useLang();
  const errorText = useErrorText();
  const [label, setLabel] = useState('');
  const [captcha, setCaptcha] = useState('');
  const create = useMutation({ mutationFn: () => api.post<{ tagId: string; token: string }>('/api/public/tags', { label: label.trim(), turnstileToken: captcha }) });
  const submit = (e: FormEvent) => { e.preventDefault(); create.mutate(); };

  return (
    <div className="container-page">
      <PageHeader title={t('tags.title')} lead={t('tags.lead')} />
      <ol className="mb-10 grid gap-4 sm:grid-cols-3">
        {(['how1', 'how2', 'how3'] as const).map((k, i) => (
          <li key={k} className="border-t-2 border-foreground pt-3"><span className="tnum font-mono text-sm text-muted">0{i + 1}</span><p className="mt-1 font-medium">{t(`tags.${k}`)}</p></li>
        ))}
      </ol>
      {create.isSuccess ? (
        <div className="grid gap-8">
          <div>
            <h2 className="text-xl font-bold">{t('tags.created')}</h2>
            <p className="mt-1 text-muted">{t('tags.printHint')}</p>
            <div className="mt-4 flex flex-wrap items-center gap-4">
              <TagLabel id={create.data.tagId} />
              <Button variant="secondary" onClick={() => window.print()}><Printer className="size-4" aria-hidden />{t('common.print')}</Button>
            </div>
          </div>
          <TokenReveal token={create.data.token} title={t('track.token')} text={t('tags.tokenNote')} />
        </div>
      ) : (
        <form onSubmit={submit} className="grid max-w-md gap-5">
          <Field label={t('tags.label')} optional={t('common.optional')}>
            {(p) => <Input {...p} value={label} onChange={(e) => setLabel(e.target.value)} placeholder={t('tags.labelPh')} maxLength={40} />}
          </Field>
          <Turnstile onToken={setCaptcha} />
          {create.isError && <Alert tone="error">{errorText(create.error)}</Alert>}
          <Button type="submit" loading={create.isPending} className="justify-self-start"><TagIcon className="size-4" aria-hidden />{t('tags.create')}</Button>
        </form>
      )}
    </div>
  );
}

const scanRoute = getRouteApi('/public/tag/$id');

export function TagScanPage(): React.JSX.Element {
  const { id } = scanRoute.useParams();
  const { t } = useLang();
  const tagId = id.toUpperCase();
  const valid = /^[0-9A-Z]{10}$/.test(tagId);
  const tag = useQuery({
    queryKey: ['tag', tagId], enabled: valid, retry: false,
    queryFn: () => api.get<{ active: boolean }>(`/api/public/tags/${tagId}`),
  });
  const inactive = !valid || (tag.error instanceof ApiError && tag.error.status === 404);

  return (
    <div className="container-page max-w-xl pt-12 text-center">
      <HeartHandshake className="mx-auto size-12 text-primary" aria-hidden />
      {tag.isLoading ? <Skeleton className="mx-auto mt-6 h-24" /> : (
        <>
          <h1 className="mt-5 text-[30px] font-bold">{inactive ? t('tags.inactive') : t('tags.scanned')}</h1>
          {!inactive && <p className="mt-3 text-lg text-muted">{t('tags.scannedLead')}</p>}
          <ButtonLink to="/report/found" search={inactive ? {} : { tag: tagId }} size="lg" className="mt-8">{t('tags.report')}</ButtonLink>
        </>
      )}
    </div>
  );
}
