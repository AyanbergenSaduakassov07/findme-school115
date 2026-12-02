import { useMutation } from '@tanstack/react-query';
import { Link, useRouterState } from '@tanstack/react-router';
import { Clock, QrCode, ScanLine } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useState, type FormEvent } from 'react';
import { formatToken, TRACK_QR_PREFIX } from '@/components/TokenReveal';
import { Alert, Button, CodeTag, Input, PageHeader, StatusDot } from '@/components/ui';
import { QrImage } from '@/components/widgets';
import { api } from '@/lib/api';
import { useErrorText } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';
import type { TrackResult } from '@/lib/types';

const QrScanner = lazy(() => import('@/components/QrScanner').then((m) => ({ default: m.QrScanner })));

const clean = (s: string) => s.replace(TRACK_QR_PREFIX, '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();

function Result({ r, token, onChange }: { r: TrackResult; token: string; onChange: () => void }) {
  const { t, dateTime } = useLang();
  const errorText = useErrorText();
  const [confirming, setConfirming] = useState(false);
  const cancel = useMutation({ mutationFn: () => api.post('/api/public/track/cancel', { token }), onSuccess: onChange });

  return (
    <section aria-live="polite" className="mt-8 rounded-[var(--radius-sheet)] border border-border bg-white p-6 shadow-[var(--shadow-float)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">{t(`track.${r.kind}`)}</h2>
        {'status' in r && <StatusDot status={r.status} label={t(`status.${r.status}`)} />}
      </div>
      <p className="mt-1 flex items-center gap-1.5 text-sm text-muted"><Clock className="size-4" aria-hidden />{t('track.created')}: {dateTime(r.createdAt)}</p>

      {r.kind === 'lost' && (
        <>
          <p className="mt-4 font-medium">{r.title}</p>
          {r.items.length > 0 ? (
            <>
              <p className="mt-2 text-muted">{t('track.matchesConfirmed')}</p>
              <ul className="mt-3 space-y-2">{r.items.map((i) => (
                <li key={i.code}><Link to="/items/$code" params={{ code: i.code }} className="inline-flex items-center gap-2 font-medium text-primary hover:underline">{i.title} <CodeTag>{i.code}</CodeTag></Link></li>
              ))}</ul>
            </>
          ) : (r.status === 'open' || r.status === 'matched') && <p className="mt-2 text-muted">{t('track.noMatches')}</p>}
        </>
      )}
      {r.kind === 'found' && r.itemCode && (
        <Link to="/items/$code" params={{ code: r.itemCode }} className="mt-4 inline-block text-primary hover:underline">{t('track.itemPage')} <CodeTag>{r.itemCode}</CodeTag></Link>
      )}
      {r.kind === 'claim' && (
        <div className="mt-4 space-y-4">
          <Link to="/items/$code" params={{ code: r.itemCode }} className="inline-flex items-center gap-2 font-medium hover:underline">{r.itemTitle} <CodeTag>{r.itemCode}</CodeTag></Link>
          {r.reason && <Alert tone={r.status === 'rejected' ? 'warning' : 'info'}><strong>{t('track.reason')}:</strong> {r.reason}</Alert>}
          {r.pickup && (
            <div className="grid items-center gap-5 rounded-[var(--radius-card)] bg-soft p-5 sm:grid-cols-[auto_1fr]">
              <QrImage value={r.pickup.qr} size={200} label={t('track.pickupTitle')} />
              <div>
                <h3 className="flex items-center gap-2 font-sans text-[17px] font-semibold"><QrCode className="size-5 text-primary" aria-hidden />{t('track.pickupTitle')}</h3>
                <p className="mt-1 text-[15px]">{t('track.pickupText', { date: dateTime(r.pickup.expiresAt) })}</p>
                <p className="mt-3 text-sm text-muted">{t('track.pickupCode')}</p>
                <p className="tnum font-mono text-lg font-semibold tracking-wider">{r.pickup.code}</p>
              </div>
            </div>
          )}
          {(r.status === 'pending' || r.status === 'approved') && (
            confirming ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm">{t('track.cancelConfirm')}</span>
                <Button variant="danger" size="sm" loading={cancel.isPending} onClick={() => cancel.mutate()}>{t('common.yes')}</Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>{t('common.no')}</Button>
              </div>
            ) : <Button variant="secondary" size="sm" onClick={() => setConfirming(true)}>{t('track.cancelClaim')}</Button>
          )}
          {cancel.isError && <Alert tone="error">{errorText(cancel.error)}</Alert>}
        </div>
      )}
      {r.kind === 'tag' && (
        <div className="mt-4">
          <p className="font-medium">{r.label} <CodeTag>{r.tagId}</CodeTag></p>
          <h3 className="mt-4 font-sans text-[15px] font-semibold">{t('track.tagReports')}</h3>
          {r.reports.length === 0 ? <p className="mt-1 text-muted">{t('track.tagNoReports')}</p> : (
            <ul className="mt-2 divide-y divide-border">
              {r.reports.map((rep) => (
                <li key={rep.created_at} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <span className="text-sm">{dateTime(rep.created_at)}</span>
                  <StatusDot status={rep.status} label={t(`status.${rep.status}`)} />
                  {rep.item_code && <Link to="/items/$code" params={{ code: rep.item_code }} className="text-sm text-primary hover:underline">{rep.item_code}</Link>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

export default function TrackPage(): React.JSX.Element {
  const { t } = useLang();
  const errorText = useErrorText();
  // TokenReveal hands the token over in router state so it never appears in the URL.
  const initial = useRouterState({ select: (s) => (s.location.state as { token?: string }).token ?? '' });
  const [value, setValue] = useState(initial ? formatToken(initial) : '');
  const [scanning, setScanning] = useState(false);
  const lookup = useMutation({ mutationFn: (token: string) => api.post<TrackResult>('/api/public/track', { token }) });
  const { mutate } = lookup;

  useEffect(() => { if (initial) mutate(clean(initial)); }, [initial, mutate]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const token = clean(value);
    if (token.length >= 10) mutate(token);
  };
  const onScan = useCallback((text: string) => {
    setScanning(false);
    const token = clean(text);
    setValue(formatToken(token));
    mutate(token);
  }, [mutate]);

  return (
    <div className="container-page max-w-3xl">
      <PageHeader title={t('track.title')} lead={t('track.lead')} />
      <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="track-token" className="sr-only">{t('track.token')}</label>
        <Input id="track-token" value={value} onChange={(e) => setValue(e.target.value)} placeholder={t('track.tokenPh')} autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={60} className="tnum font-mono tracking-wider" />
        <Button type="submit" loading={lookup.isPending}>{t('track.check')}</Button>
        <Button type="button" variant="secondary" onClick={() => setScanning(true)}><ScanLine className="size-4" aria-hidden />{t('track.scan')}</Button>
      </form>
      {scanning && <div className="mt-4 max-w-sm"><Suspense fallback={<div className="aspect-square animate-pulse rounded-[var(--radius-card)] bg-surface" />}><QrScanner onResult={onScan} onClose={() => setScanning(false)} /></Suspense></div>}
      {lookup.isError && <Alert tone="error" className="mt-6">{errorText(lookup.error)}</Alert>}
      {lookup.isSuccess && <Result r={lookup.data} token={clean(value)} onChange={() => mutate(clean(value))} />}
    </div>
  );
}
