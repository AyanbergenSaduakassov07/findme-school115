import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Button, CodeTag, cx } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { useLang } from '@/lib/i18n';
import { COLOR_LABELS } from '@shared/labels';
import type { Color } from '@shared/constants';
import type { FeatureStatus } from '@shared/matching';
import { Empty, ErrorLine, Loading, Panel, SectionTitle, StatusFilter, useAdminAction } from './lib';

interface Match {
  id: number; score: number; features: Record<string, { score: number; status: FeatureStatus }>; status: string;
  lost_id: number; lost_title: string; lost_description: string; lost_color: Color; lost_on: string; lost_status: string;
  item_id: number; item_code: string; item_title: string; item_color: Color; found_on: string; item_status: string; itemImage: string | null;
}

const FEATURE_LABEL: Record<string, string> = { text: 'Описание', category: 'Категория', color: 'Цвет', location: 'Место', time: 'Время' };
const FEATURE_TONE: Record<FeatureStatus, string> = {
  match: 'bg-success-soft text-success', partial: 'bg-warning-soft text-warning', mismatch: 'bg-destructive-soft text-destructive', unknown: 'bg-surface text-muted',
};
const FEATURE_WORD: Record<FeatureStatus, string> = { match: 'совпадает', partial: 'частично', mismatch: 'не совпадает', unknown: 'нет данных' };

function MatchCard({ m }: { m: Match }) {
  const { date } = useLang();
  const decide = useAdminAction((d: 'confirm' | 'dismiss') => api.post(`/api/admin/matches/${m.id}/${d}`));
  return (
    <Panel>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="tnum font-display text-[26px] font-bold leading-none">{Math.round(m.score * 100)}<span className="text-base text-muted">/100</span></p>
        <p className="text-sm text-muted">Оценка носит рекомендательный характер.</p>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <div className="rounded-[10px] bg-surface p-3">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Заявка о потере · {date(m.lost_on)}</p>
          <p className="mt-1 font-medium">{m.lost_title}</p>
          <p className="text-sm text-muted">{COLOR_LABELS[m.lost_color].ru}</p>
          {m.lost_description && <p className="mt-1 line-clamp-3 text-sm">{m.lost_description}</p>}
        </div>
        <div className="flex gap-3 rounded-[10px] bg-surface p-3">
          {m.itemImage && <img src={m.itemImage} alt="" className="size-16 shrink-0 rounded-[8px] object-cover" />}
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted">Находка · {date(m.found_on)}</p>
            <p className="mt-1 font-medium">{m.item_title} <CodeTag>{m.item_code}</CodeTag></p>
            <p className="text-sm text-muted">{COLOR_LABELS[m.item_color].ru}</p>
          </div>
        </div>
      </div>
      <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Основания для совпадения">
        {Object.entries(m.features).map(([k, f]) => (
          <li key={k} className={cx('rounded-full px-2.5 py-1 text-xs font-medium', FEATURE_TONE[f.status])}>{FEATURE_LABEL[k] ?? k}: {FEATURE_WORD[f.status]}</li>
        ))}
      </ul>
      {m.status === 'suggested' && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="button" size="sm" loading={decide.isPending && decide.variables === 'confirm'} onClick={() => decide.mutate('confirm')}>Подтвердить совпадение</Button>
          <Button type="button" size="sm" variant="ghost" loading={decide.isPending && decide.variables === 'dismiss'} onClick={() => decide.mutate('dismiss')}>Отклонить</Button>
        </div>
      )}
      {m.status === 'confirmed' && <p className="mt-3 text-sm text-muted">Совпадение подтверждено. Владелец увидит вещь на странице статуса и сможет подать запрос, который также проверяется вручную.</p>}
      <ErrorLine error={decide.error} />
    </Panel>
  );
}

const MATCH_STATUSES = ['suggested', 'confirmed', 'dismissed'] as const;

export default function Matches(): React.JSX.Element {
  const [status, setStatus] = useState('suggested');
  const list = useQuery({ queryKey: ['admin', 'matches', status], queryFn: () => api.get<{ matches: Match[] }>(`/api/admin/matches${qs({ status })}`) });
  const recompute = useAdminAction(() => api.post<{ suggestions: number }>('/api/admin/matches/recompute'));
  return (
    <>
      <SectionTitle title="Совпадения" lead="Алгоритм сопоставляет заявки о потере с вещами на хранении по описанию, категории, цвету, месту и дате. Искусственный интеллект не используется.">
        <Button type="button" variant="secondary" loading={recompute.isPending} onClick={() => recompute.mutate(undefined)}><RefreshCw className="size-4" aria-hidden />Пересчитать</Button>
      </SectionTitle>
      {recompute.data && <p role="status" className="mb-3 text-sm text-success">Пересчёт завершён. Новых предложений: {recompute.data.suggestions}.</p>}
      <ErrorLine error={recompute.error} />
      <StatusFilter value={status} options={MATCH_STATUSES} onChange={setStatus} all={false} />
      {list.isPending ? <Loading /> : list.error ? <ErrorLine error={list.error} /> : list.data.matches.length === 0 ? <Empty text="Совпадений нет." /> : (
        <div className="space-y-3">{list.data.matches.map((m) => <MatchCard key={m.id} m={m} />)}</div>
      )}
    </>
  );
}
