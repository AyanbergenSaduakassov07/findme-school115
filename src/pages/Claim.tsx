import { useMutation, useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { TEXT_LIMITS } from '@shared/constants';
import { TokenReveal } from '@/components/TokenReveal';
import { Alert, Button, CodeTag, Field, PageHeader, Skeleton, Textarea } from '@/components/ui';
import { ItemPhoto, Turnstile } from '@/components/widgets';
import { api } from '@/lib/api';
import { useErrorText } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';
import type { PublicItem } from '@/lib/types';

const route = getRouteApi('/public/claim/$code');

export default function ClaimPage(): React.JSX.Element {
  const { code } = route.useParams();
  const { t, title } = useLang();
  const errorText = useErrorText();
  const [evidence, setEvidence] = useState('');
  const [captcha, setCaptcha] = useState('');
  const [touched, setTouched] = useState(false);
  const item = useQuery({ queryKey: ['item', code], queryFn: () => api.get<{ item: PublicItem }>(`/api/public/items/${encodeURIComponent(code)}`) });
  const send = useMutation({ mutationFn: () => api.post<{ token: string }>('/api/public/claims', { itemCode: code, evidence: evidence.trim(), turnstileToken: captcha }) });
  const tooShort = evidence.trim().length < TEXT_LIMITS.minEvidence;

  if (send.isSuccess) return <div className="container-page pt-10"><TokenReveal token={send.data.token} title={t('claim.sentTitle')} text={t('claim.sentText')} /></div>;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!tooShort) send.mutate();
  };
  const it = item.data?.item;

  return (
    <div className="container-page max-w-2xl">
      <PageHeader title={t('claim.title')} lead={t('claim.lead')} />
      {item.isLoading ? <Skeleton className="h-24" /> : item.isError ? <Alert tone="error">{errorText(item.error)}</Alert> : it && (
        <div className="flex items-center gap-4 rounded-[var(--radius-sheet)] border border-border p-3">
          <ItemPhoto item={it} className="size-20 shrink-0 rounded-[var(--radius-card)]" />
          <div><p className="font-semibold">{title(it)}</p><CodeTag className="mt-1">{it.code}</CodeTag></div>
        </div>
      )}
      {it && it.status !== 'in_storage' ? <Alert tone="warning" className="mt-6">{t('claim.notClaimable')}</Alert> : (
        <form noValidate onSubmit={submit} className="mt-8 grid gap-6">
          <Field label={t('claim.evidence')} hint={t('claim.evidenceHint')} error={touched && tooShort ? t('errors.minChars', { n: TEXT_LIMITS.minEvidence }) : undefined}>
            {(p) => <Textarea {...p} value={evidence} onChange={(e) => setEvidence(e.target.value)} placeholder={t('claim.evidencePh')} maxLength={TEXT_LIMITS.evidence} className="min-h-36" />}
          </Field>
          <p className="tnum -mt-4 text-right text-xs text-muted">{evidence.length}/{TEXT_LIMITS.evidence}</p>
          <Turnstile onToken={setCaptcha} />
          {send.isError && <Alert tone="error">{errorText(send.error)}</Alert>}
          <Button type="submit" size="lg" loading={send.isPending} className="justify-self-start">{t('common.submit')}</Button>
        </form>
      )}
    </div>
  );
}
