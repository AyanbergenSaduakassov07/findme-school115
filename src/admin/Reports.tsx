import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, CodeTag, DemoBadge, Input, StatusDot } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { useLang } from '@/lib/i18n';
import { COLOR_LABELS } from '@shared/labels';
import type { Color } from '@shared/constants';
import { Sheet } from './Inventory';
import { emptyDraft, ItemForm, type ItemDraft } from './ItemForm';
import { Empty, ErrorLine, Loading, Panel, SectionTitle, StatusFilter, useAdminAction, useReference } from './lib';

interface FoundReport {
  id: number; category: string; description: string; color: Color; found_on: string; location: string | null; tag_id: string | null;
  status: string; decision_reason: string | null; is_demo: number; created_at: string; item_code: string | null; photo: string | null;
}
interface LostReport {
  id: number; category: string; title: string; description: string; color: Color; lost_on: string; location: string | null;
  private_details: string; status: string; is_demo: number; created_at: string; suggestions: number; photo: string | null;
}

/** Looks up ru names for category/location slugs from admin reference data. */
function useNames() {
  const ref = useReference();
  return {
    cat: (s: string) => ref.data?.categories.find((c) => c.slug === s)?.nameRu ?? s,
    loc: (s: string | null) => (s ? ref.data?.locations.find((l) => l.slug === s)?.nameRu ?? s : 'место не указано'),
  };
}

function Meta({ children }: { children: React.ReactNode }) {
  return <p className="mt-1 text-sm text-muted">{children}</p>;
}

function RejectForm({ onReject, pending }: { onReject: (reason: string) => void; pending: boolean }) {
  const [reason, setReason] = useState('');
  return (
    <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); onReject(reason); }}>
      <label className="sr-only" htmlFor="reject-reason">Причина отказа</label>
      <Input id="reject-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Причина (видна в журнале)" required minLength={3} maxLength={300} className="max-w-xs" />
      <Button type="submit" size="sm" variant="danger" loading={pending}>Отклонить</Button>
    </form>
  );
}

function FoundCard({ r }: { r: FoundReport }) {
  const { t, date } = useLang();
  const names = useNames();
  const [approving, setApproving] = useState(false);
  const approve = useAdminAction((d: ItemDraft) => api.post(`/api/admin/found-reports/${r.id}/approve`, d), () => setApproving(false));
  const reject = useAdminAction((reason: string) => api.post(`/api/admin/found-reports/${r.id}/reject`, { reason }));
  const initial: ItemDraft = {
    ...emptyDraft(), titleRu: names.cat(r.category), category: r.category, primaryColor: r.color,
    location: r.location ?? '', foundOn: r.found_on, privateNotes: r.description,
  };
  return (
    <Panel className="flex flex-col gap-4 sm:flex-row">
      {r.photo ? <img src={r.photo} alt="" className="size-28 shrink-0 rounded-[var(--radius-card)] object-cover" /> : <div className="size-28 shrink-0 rounded-[var(--radius-card)] bg-surface" aria-hidden />}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-sans text-[16px] font-semibold">{names.cat(r.category)}</h3>
          <StatusDot status={r.status} label={t(`status.${r.status}`)} />
          {r.item_code && <CodeTag>{r.item_code}</CodeTag>}
          {r.is_demo === 1 && <DemoBadge label="ДЕМО" />}
        </div>
        <Meta>{COLOR_LABELS[r.color].ru} · {names.loc(r.location)} · найдено {date(r.found_on)}{r.tag_id && ` · метка ${r.tag_id}`}</Meta>
        {r.description && <p className="mt-2 whitespace-pre-line text-[15px]">{r.description}</p>}
        {r.decision_reason && <Meta>Причина: {r.decision_reason}</Meta>}
        {r.status === 'pending' && (
          <div className="mt-4 flex flex-wrap items-start gap-3">
            <Button type="button" size="sm" onClick={() => setApproving(true)}>Принять вещь</Button>
            <RejectForm pending={reject.isPending} onReject={(reason) => reject.mutate(reason)} />
          </div>
        )}
        <ErrorLine error={reject.error} />
      </div>
      {approving && (
        <Sheet open onClose={() => setApproving(false)} title="Принять находку">
          <p className="mb-4 text-sm text-muted">Создастся черновик вещи с фото из заявки. Описание из сообщения перенесено в скрытые заметки. Составьте публичное описание без отличительных примет.</p>
          <ItemForm initial={initial} submitLabel="Создать черновик" pending={approve.isPending} error={approve.error} onSubmit={(d) => approve.mutate(d)} />
        </Sheet>
      )}
    </Panel>
  );
}

const FOUND_STATUSES = ['pending', 'approved', 'rejected'] as const;
const LOST_STATUSES = ['open', 'matched', 'resolved', 'closed'] as const;

export function FoundReports(): React.JSX.Element {
  const [status, setStatus] = useState('pending');
  const list = useQuery({ queryKey: ['admin', 'found', status], queryFn: () => api.get<{ reports: FoundReport[] }>(`/api/admin/found-reports${qs({ status })}`) });
  return (
    <>
      <SectionTitle title="Сообщения о находках" lead="Сообщения учащихся о найденных вещах. Принимайте вещь только после её фактической передачи." />
      <StatusFilter value={status} options={FOUND_STATUSES} onChange={setStatus} />
      {list.isPending ? <Loading /> : list.error ? <ErrorLine error={list.error} /> : list.data.reports.length === 0 ? <Empty text="Заявок нет." /> : (
        <div className="space-y-3">{list.data.reports.map((r) => <FoundCard key={r.id} r={r} />)}</div>
      )}
    </>
  );
}

function LostCard({ r }: { r: LostReport }) {
  const { t, date } = useLang();
  const names = useNames();
  const set = useAdminAction((status: string) => api.post(`/api/admin/lost-reports/${r.id}/status`, { status }));
  const open = r.status === 'open' || r.status === 'matched';
  return (
    <Panel className="flex flex-col gap-4 sm:flex-row">
      {r.photo && <img src={r.photo} alt="" className="size-24 shrink-0 rounded-[var(--radius-card)] object-cover" />}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-sans text-[16px] font-semibold">{r.title}</h3>
          <StatusDot status={r.status} label={t(`status.${r.status}`)} />
          {r.is_demo === 1 && <DemoBadge label="ДЕМО" />}
        </div>
        <Meta>{names.cat(r.category)} · {COLOR_LABELS[r.color].ru} · {names.loc(r.location)} · потеряно {date(r.lost_on)}</Meta>
        {r.description && <p className="mt-2 whitespace-pre-line text-[15px]">{r.description}</p>}
        {r.private_details && <p className="mt-2 rounded-[10px] bg-warning-soft px-3 py-2 text-sm"><span className="font-medium">Скрытые приметы:</span> {r.private_details}</p>}
        {r.suggestions > 0 && <a href="#matches" className="mt-2 inline-block text-sm font-medium text-primary underline">Совпадений на проверке: {r.suggestions}</a>}
        <div className="mt-4 flex flex-wrap gap-2">
          {open ? (
            <>
              <Button type="button" size="sm" variant="secondary" loading={set.isPending && set.variables === 'resolved'} onClick={() => set.mutate('resolved')}>Вещь нашлась</Button>
              <Button type="button" size="sm" variant="ghost" loading={set.isPending && set.variables === 'closed'} onClick={() => set.mutate('closed')}>Закрыть</Button>
            </>
          ) : <Button type="button" size="sm" variant="ghost" loading={set.isPending} onClick={() => set.mutate('open')}>Открыть снова</Button>}
        </div>
        <ErrorLine error={set.error} />
      </div>
    </Panel>
  );
}

export function LostReports(): React.JSX.Element {
  const [status, setStatus] = useState('open');
  const list = useQuery({ queryKey: ['admin', 'lost', status], queryFn: () => api.get<{ reports: LostReport[] }>(`/api/admin/lost-reports${qs({ status })}`) });
  return (
    <>
      <SectionTitle title="Заявки о потере" lead="Скрытые приметы доступны только в этом разделе и используются для проверки владельца." />
      <StatusFilter value={status} options={LOST_STATUSES} onChange={setStatus} />
      {list.isPending ? <Loading /> : list.error ? <ErrorLine error={list.error} /> : list.data.reports.length === 0 ? <Empty text="Заявок нет." /> : (
        <div className="space-y-3">{list.data.reports.map((r) => <LostCard key={r.id} r={r} />)}</div>
      )}
    </>
  );
}
