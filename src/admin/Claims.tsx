import { useQuery } from '@tanstack/react-query';
import { ScanLine } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { Alert, Button, CodeTag, DemoBadge, Input, StatusDot } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { useLang } from '@/lib/i18n';
import { Empty, ErrorLine, Loading, Panel, SectionTitle, StatusFilter, useAdminAction } from './lib';

const QrScanner = lazy(() => import('@/components/QrScanner').then((m) => ({ default: m.QrScanner })));

interface Claim {
  id: number; status: string; evidence: string; decision_reason: string | null; created_at: string; decided_at: string | null;
  completed_at: string | null; is_demo: number; item_id: number; item_code: string; item_title: string; item_private_notes: string;
  item_status: string; competing: number;
}
interface PickupInfo { claimId: number; itemId: number; itemCode: string; itemTitle: string; storageSlot: string | null; expiresAt: string }

const CLAIM_STATUSES = ['pending', 'approved', 'rejected', 'cancelled', 'completed'] as const;

function Decision({ c }: { c: Claim }) {
  const [reason, setReason] = useState('');
  const approve = useAdminAction(() => api.post(`/api/admin/claims/${c.id}/approve`, { reason }));
  const reject = useAdminAction(() => api.post(`/api/admin/claims/${c.id}/reject`, { reason }));
  const id = `reason-${c.id}`;
  return (
    <div className="mt-4 space-y-2">
      <label htmlFor={id} className="text-sm font-medium">Комментарий к решению</label>
      <Input id={id} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="Обязателен при отказе: укажите, что не совпало" />
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" loading={approve.isPending} onClick={() => approve.mutate(undefined)}>Одобрить и забронировать</Button>
        <Button type="button" size="sm" variant="danger" loading={reject.isPending} disabled={reason.trim().length < 3} onClick={() => reject.mutate(undefined)}>Отклонить</Button>
      </div>
      <ErrorLine error={approve.error ?? reject.error} />
    </div>
  );
}

function ClaimCard({ c }: { c: Claim }) {
  const { t, dateTime } = useLang();
  const cancel = useAdminAction(() => api.post(`/api/admin/claims/${c.id}/cancel`));
  return (
    <Panel>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-sans text-[16px] font-semibold">{c.item_title}</h3>
        <CodeTag>{c.item_code}</CodeTag>
        <StatusDot status={c.status} label={t(`status.${c.status}`)} />
        {c.is_demo === 1 && <DemoBadge label="ДЕМО" />}
      </div>
      <p className="mt-1 text-sm text-muted">Подана {dateTime(c.created_at)}{c.decided_at && ` · решение ${dateTime(c.decided_at)}`}{c.completed_at && ` · выдана ${dateTime(c.completed_at)}`}</p>
      {c.status === 'pending' && c.competing > 1 && <Alert tone="warning" className="mt-3">Других заявок на эту вещь: {c.competing - 1}. Сравните ответы до принятия решения.</Alert>}
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <div className="rounded-[10px] bg-surface p-3">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Приметы, указанные заявителем</p>
          <p className="mt-1 whitespace-pre-line text-[15px]">{c.evidence}</p>
        </div>
        <div className="rounded-[10px] bg-warning-soft p-3">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Скрытые приметы вещи</p>
          <p className="mt-1 whitespace-pre-line text-[15px]">{c.item_private_notes || 'Приметы не указаны. Осмотрите вещь лично.'}</p>
        </div>
      </div>
      {c.decision_reason && <p className="mt-2 text-sm text-muted">Комментарий: {c.decision_reason}</p>}
      {c.status === 'pending' && <Decision c={c} />}
      {c.status === 'approved' && (
        <div className="mt-4">
          <p className="text-sm text-muted">Ожидает выдачи. Введите или отсканируйте код, который предъявит владелец.</p>
          <Button type="button" size="sm" variant="ghost" className="mt-2" loading={cancel.isPending} onClick={() => cancel.mutate(undefined)}>Отменить бронь</Button>
          <ErrorLine error={cancel.error} />
        </div>
      )}
    </Panel>
  );
}

function Pickup() {
  const { dateTime } = useLang();
  const [code, setCode] = useState('');
  const [scanning, setScanning] = useState(false);
  const [info, setInfo] = useState<PickupInfo | null>(null);
  const [done, setDone] = useState<PickupInfo | null>(null);
  const verify = useAdminAction(async (c: string) => { setDone(null); setInfo(await api.post<PickupInfo>('/api/admin/pickup/verify', { code: c })); });
  const complete = useAdminAction(async () => { setDone(await api.post<PickupInfo>('/api/admin/pickup/complete', { code })); setInfo(null); setCode(''); });
  const onScan = (text: string) => { setScanning(false); setCode(text); verify.mutate(text); };
  return (
    <Panel className="mb-6">
      <h2 className="font-sans text-[17px] font-semibold">Выдача вещи</h2>
      <p className="mt-1 text-sm text-muted">Владелец получает код выдачи после одобрения заявки. Код одноразовый.</p>
      <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); verify.mutate(code); }}>
        <label htmlFor="pickup-code" className="sr-only">Код выдачи</label>
        <Input id="pickup-code" value={code} onChange={(e) => { setCode(e.target.value); setInfo(null); }} placeholder="ABCDE-FGHJK" autoComplete="off" required minLength={10} className="max-w-56 font-mono uppercase" />
        <Button type="submit" variant="secondary" loading={verify.isPending}>Проверить</Button>
        <Button type="button" variant="ghost" onClick={() => setScanning(true)}><ScanLine className="size-4" aria-hidden />Сканировать</Button>
      </form>
      {scanning && <Suspense fallback={<Loading />}><QrScanner onResult={onScan} onClose={() => setScanning(false)} /></Suspense>}
      <ErrorLine error={verify.error ?? complete.error} />
      {info && (
        <div className="mt-4 rounded-[10px] border border-success/40 bg-success-soft p-4">
          <p className="font-medium">{info.itemTitle} <CodeTag>{info.itemCode}</CodeTag></p>
          <p className="mt-1 text-sm">Место: <span className="font-mono font-semibold">{info.storageSlot ?? 'не назначено'}</span> · код действует до {dateTime(info.expiresAt)}</p>
          <Button type="button" className="mt-3" loading={complete.isPending} onClick={() => complete.mutate(undefined)}>Вещь передана владельцу</Button>
        </div>
      )}
      {done && <p role="status" className="mt-3 text-sm font-medium text-success">Выдано: {done.itemTitle} ({done.itemCode}). Вещь снята с публикации в каталоге.</p>}
    </Panel>
  );
}

export default function Claims(): React.JSX.Element {
  const [status, setStatus] = useState('pending');
  const list = useQuery({ queryKey: ['admin', 'claims', status], queryFn: () => api.get<{ claims: Claim[] }>(`/api/admin/claims${qs({ status })}`) });
  return (
    <>
      <SectionTitle title="Заявки и выдача" lead="Сравните приметы, указанные заявителем, со скрытыми приметами вещи. Система не одобряет заявки автоматически." />
      <Pickup />
      <StatusFilter value={status} options={CLAIM_STATUSES} onChange={setStatus} />
      {list.isPending ? <Loading /> : list.error ? <ErrorLine error={list.error} /> : list.data.claims.length === 0 ? <Empty text="Заявок нет." /> : (
        <div className="space-y-3">{list.data.claims.map((c) => <ClaimCard key={c.id} c={c} />)}</div>
      )}
    </>
  );
}
