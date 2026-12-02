import { useQuery } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { StatsView } from '@/pages/Impact';
import { api } from '@/lib/api';
import type { PublicStats } from '@/lib/types';
import { cx } from '@/components/ui';
import { ErrorLine, Loading, Panel, SectionTitle } from './lib';

interface DashboardData {
  counts: Record<'drafts' | 'in_storage' | 'reserved' | 'unpublished' | 'pending_claims' | 'pending_found' | 'open_lost' | 'suggested_matches' | 'stale_items', number>;
  stats: PublicStats;
  storageBytes: number;
}

const useDashboard = () => useQuery({ queryKey: ['admin', 'dashboard'], queryFn: () => api.get<DashboardData>('/api/admin/dashboard') });

/** What needs a human today, ordered by urgency. Each row links to its section. */
const QUEUE: { key: keyof DashboardData['counts']; label: string; section: string }[] = [
  { key: 'pending_claims', label: 'Заявки владельцев ждут решения', section: 'claims' },
  { key: 'pending_found', label: 'Сданные находки ждут приёма', section: 'found' },
  { key: 'suggested_matches', label: 'Совпадения ждут проверки', section: 'matches' },
  { key: 'drafts', label: 'Черновики не убраны на хранение', section: 'inventory' },
  { key: 'unpublished', label: 'На хранении, но не опубликованы', section: 'inventory' },
  { key: 'stale_items', label: 'Лежат дольше 60 дней', section: 'inventory' },
];

const mb = (bytes: number) => `${(bytes / 1_048_576).toFixed(1)} МБ`;

export default function Dashboard(): React.JSX.Element {
  const { data, isPending, error } = useDashboard();
  if (isPending) return <Loading />;
  if (!data) return <ErrorLine error={error} />;
  const { counts } = data;
  const tiles = [
    ['На хранении', counts.in_storage], ['Забронировано', counts.reserved], ['Ищут владельцы', counts.open_lost], ['Фото в хранилище', mb(data.storageBytes)],
  ] as const;
  return (
    <>
      <SectionTitle title="Сводка" lead="Задачи, требующие рассмотрения." />
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Panel className="p-0">
          <h2 className="px-5 pt-5 font-sans text-[17px] font-semibold">Очередь дел</h2>
          <ul className="mt-2 divide-y divide-border">
            {QUEUE.map((q) => (
              <li key={q.key}>
                <a href={`#${q.section}`} className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-surface">
                  <span className={cx(counts[q.key] === 0 && 'text-muted')}>{q.label}</span>
                  <span className="flex items-center gap-2">
                    <span className={cx('tnum min-w-8 rounded-full px-2.5 py-0.5 text-center text-sm font-semibold', counts[q.key] > 0 ? 'bg-warning-soft text-warning' : 'bg-surface text-muted')}>{counts[q.key]}</span>
                    <ArrowRight className="size-4 text-muted" aria-hidden />
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </Panel>
        <dl className="grid grid-cols-2 content-start gap-px overflow-hidden rounded-[var(--radius-sheet)] border border-border bg-border">
          {tiles.map(([l, v]) => (
            <div key={l} className="bg-white p-5"><dt className="text-sm text-muted">{l}</dt><dd className="tnum mt-2 font-display text-[28px] font-bold leading-none">{v}</dd></div>
          ))}
        </dl>
      </div>
    </>
  );
}

export function Analytics(): React.JSX.Element {
  const { data, isPending, error } = useDashboard();
  if (isPending) return <Loading />;
  if (!data) return <ErrorLine error={error} />;
  return (
    <>
      <SectionTitle title="Аналитика" lead="Показатели рассчитываются по записям базы данных. Черновики не учитываются." />
      <StatsView data={data.stats} />
    </>
  );
}
