import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Alert, PageHeader, Skeleton } from '@/components/ui';
import { cssColor } from '@/components/widgets';
import { useRefData, useStats } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';
import type { PublicStats } from '@/lib/types';


function HBars({ title, rows }: { title: string; rows: { label: string; count: number }[] }) {
  const { t } = useLang();
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <section className="rounded-[var(--radius-sheet)] border border-border p-5">
      <h2 className="font-sans text-[17px] font-semibold">{title}</h2>
      {rows.length === 0 ? <p className="mt-3 text-muted">{t('impact.none')}</p> : (
        <ul className="mt-4 space-y-3">
          {rows.slice(0, 8).map((r) => (
            <li key={r.label}>
              <div className="flex justify-between text-sm"><span>{r.label}</span><span className="tnum font-medium">{r.count}</span></div>
              <div className="mt-1 h-2 rounded-full bg-surface"><div className="h-2 rounded-full bg-primary" style={{ width: `${(r.count / max) * 100}%` }} /></div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Stats tiles + charts. Shared by the public impact page and admin analytics. */
export function StatsView({ data }: { data: PublicStats }): React.JSX.Element {
  const { t, num } = useLang();
  const ref = useRefData();
  const axis = { fontSize: 12, fill: cssColor('muted', '#5c625d') };
  const tiles = [
    [num(data.foundTotal), t('impact.found')],
    [num(data.returned), t('impact.returned')],
    [num(data.inStorage), t('impact.inStorage')],
    [data.returnRate === null ? '—' : `${data.returnRate}%`, t('impact.rate')],
    [data.medianDaysToReturn === null ? '—' : `${data.medianDaysToReturn} ${t('impact.days')}`, t('impact.median')],
  ] as const;

  return (
    <>
      {data.includesDemo && <Alert tone="warning" className="mb-6">{t('impact.demoNote')}</Alert>}
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-sheet)] border border-border bg-border lg:grid-cols-5">
        {tiles.map(([v, l]) => (
          <div key={l} className="bg-white p-5"><dt className="text-sm text-muted">{l}</dt><dd className="tnum mt-2 font-display text-[30px] font-bold leading-none">{v}</dd></div>
        ))}
      </dl>
      <section className="mt-8 rounded-[var(--radius-sheet)] border border-border p-5">
        <h2 className="font-sans text-[17px] font-semibold">{t('impact.byMonth')}</h2>
        {data.byMonth.length === 0 ? <p className="mt-3 text-muted">{t('impact.none')}</p> : (
          <div className="mt-4 h-72" role="img" aria-label={t('impact.byMonth')}>
            <ResponsiveContainer>
              <BarChart data={data.byMonth} margin={{ left: -20 }}>
                <CartesianGrid vertical={false} stroke={cssColor('border', '#e6e3db')} />
                <XAxis dataKey="month" tick={axis} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tick={axis} tickLine={false} axisLine={false} />
                <Tooltip cursor={{ fill: cssColor('surface', '#f3f2ed') }} />
                <Legend wrapperStyle={{ fontSize: 13 }} />
                <Bar dataKey="found" name={t('impact.foundSeries')} fill={cssColor('navy', '#0f2a1c')} radius={[4, 4, 0, 0]} />
                <Bar dataKey="returned" name={t('impact.returnedSeries')} fill={cssColor('gold', '#c9a227')} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <HBars title={t('impact.byCategory')} rows={data.byCategory.map((r) => ({ label: ref.category(r.category), count: r.count }))} />
        <HBars title={t('impact.byLocation')} rows={data.byLocation.map((r) => ({ label: ref.location(r.location), count: r.count }))} />
      </div>
    </>
  );
}

export default function ImpactPage(): React.JSX.Element {
  const { t } = useLang();
  const { data, isLoading, isError } = useStats();
  if (isLoading) return <div className="container-page"><PageHeader title={t('impact.title')} /><Skeleton className="h-80" /></div>;
  if (isError || !data) return <div className="container-page"><PageHeader title={t('impact.title')} /><Alert tone="error">{t('errors.generic')}</Alert></div>;
  return (
    <div className="container-page">
      <PageHeader title={t('impact.title')} lead={t('impact.lead')} />
      <StatsView data={data} />
    </div>
  );
}
