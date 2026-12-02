import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button, buttonClass, CodeTag, Field, Input, StatusDot } from '@/components/ui';
import { api } from '@/lib/api';
import { useLang } from '@/lib/i18n';
import { Empty, ErrorLine, Loading, Panel, SectionTitle, useAdminAction, useReference, type RefCategory, type RefLocation, type RefSlot } from './lib';

// ---------- storage ----------

interface StorageData {
  slots: { code: string; zone: string; note: string; active: number; items: number }[];
  unslotted: { id: number; code: string; title_ru: string; status: string }[];
}

export function Storage(): React.JSX.Element {
  const { t } = useLang();
  const q = useQuery({ queryKey: ['admin', 'storage'], queryFn: () => api.get<StorageData>('/api/admin/storage') });
  if (q.isPending) return <Loading />;
  if (!q.data) return <ErrorLine error={q.error} />;
  return (
    <>
      <SectionTitle title="Хранение" lead="Места хранения и количество вещей в каждом. Новые места добавляются в разделе «Настройки»." />
      {q.data.slots.length === 0 ? <Empty text="Мест хранения пока нет. Добавьте их в разделе «Настройки»." /> : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {q.data.slots.map((s) => (
            <li key={s.code} className={`rounded-[var(--radius-card)] border border-border bg-white p-4 ${s.active ? '' : 'opacity-60'}`}>
              <p className="font-mono text-lg font-bold">{s.code}</p>
              <p className="text-sm text-muted">{s.zone}{s.note && ` · ${s.note}`}{!s.active && ' · отключено'}</p>
              <p className="tnum mt-3 font-display text-[28px] font-bold leading-none">{s.items}</p>
              <p className="text-xs text-muted">вещей</p>
            </li>
          ))}
        </ul>
      )}
      <h2 className="mb-3 mt-8 font-sans text-[17px] font-semibold">Без места ({q.data.unslotted.length})</h2>
      {q.data.unslotted.length === 0 ? <p className="text-muted">Все вещи размещены по местам хранения.</p> : (
        <Panel className="divide-y divide-border p-0">
          {q.data.unslotted.map((i) => (
            <div key={i.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
              <span>{i.title_ru} <CodeTag>{i.code}</CodeTag></span>
              <StatusDot status={i.status} label={t(`status.${i.status}`)} />
            </div>
          ))}
        </Panel>
      )}
    </>
  );
}

// ---------- settings ----------

const SETTING_FIELDS: { key: string; label: string; hint?: string }[] = [
  { key: 'school_name_ru', label: 'Название школы (рус.)' },
  { key: 'school_name_kk', label: 'Название школы (қаз.)' },
  { key: 'city_ru', label: 'Город (рус.)' },
  { key: 'city_kk', label: 'Город (қаз.)' },
  { key: 'address', label: 'Адрес' },
  { key: 'point_location_ru', label: 'Где бюро находок (рус.)', hint: 'Например: кабинет, этаж. Показывается на странице «Пункт выдачи».' },
  { key: 'point_location_kk', label: 'Где бюро находок (қаз.)' },
  { key: 'point_hours_ru', label: 'Часы работы (рус.)' },
  { key: 'point_hours_kk', label: 'Часы работы (қаз.)' },
  { key: 'pickup_ttl_hours', label: 'Срок действия кода выдачи, часов' },
  { key: 'retention_days_reports', label: 'Хранить заявки, дней' },
  { key: 'retention_days_returned', label: 'Хранить выданные вещи, дней' },
];

function SchoolFacts() {
  const q = useQuery({ queryKey: ['admin', 'settings'], queryFn: () => api.get<{ settings: Record<string, string> }>('/api/admin/settings') });
  if (q.isPending) return <Loading />;
  if (!q.data) return <ErrorLine error={q.error} />;
  return <SchoolFactsForm initial={q.data.settings} />;
}

function SchoolFactsForm({ initial }: { initial: Record<string, string> }) {
  const [v, setV] = useState(initial);
  const save = useAdminAction(() => api.put('/api/admin/settings', v));
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate(undefined); };
  return (
    <Panel>
      <h2 className="font-sans text-[17px] font-semibold">Данные школы</h2>
      <p className="mt-1 text-sm text-muted">Пустые поля на сайте не показываются. Вносите только проверенные сведения.</p>
      <form onSubmit={submit} className="mt-4 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {SETTING_FIELDS.map((f) => (
            <Field key={f.key} label={f.label} hint={f.hint}>{(p) => <Input {...p} value={v[f.key] ?? ''} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} maxLength={300} />}</Field>
          ))}
        </div>
        <ErrorLine error={save.error} />
        <div className="flex items-center gap-3">
          <Button type="submit" loading={save.isPending}>Сохранить</Button>
          {save.isSuccess && <span role="status" className="text-sm text-success">Сохранено.</span>}
        </div>
      </form>
    </Panel>
  );
}

/** One generic upsert row editor: list existing rows, click to edit, blank form adds new. */
function RefEditor<T extends { active: unknown }>({ title, rows, keyOf, describe, blank, fields, endpoint, toBody }: {
  title: string; rows: T[]; keyOf: (r: T) => string; describe: (r: T) => string; blank: T;
  fields: { name: keyof T & string; label: string; hint?: string }[]; endpoint: string; toBody: (r: T) => Record<string, unknown>;
}) {
  const [draft, setDraft] = useState<T>(blank);
  const [editing, setEditing] = useState<string | null>(null);
  const save = useAdminAction(() => api.put(endpoint, toBody(draft)), () => { setDraft(blank); setEditing(null); });
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate(undefined); };
  return (
    <Panel>
      <h2 className="font-sans text-[17px] font-semibold">{title}</h2>
      <ul className="mt-3 flex flex-wrap gap-1.5">
        {rows.map((r) => (
          <li key={keyOf(r)}>
            <button type="button" onClick={() => { setDraft(r); setEditing(keyOf(r)); }} aria-pressed={editing === keyOf(r)}
              className={`h-9 rounded-full border px-3 text-sm ${editing === keyOf(r) ? 'border-navy bg-navy text-white' : 'border-border bg-white hover:border-border-strong'} ${r.active ? '' : 'line-through opacity-60'}`}>
              {describe(r)}
            </button>
          </li>
        ))}
      </ul>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <p className="text-sm font-medium">{editing ? `Изменить: ${editing}` : 'Добавить новое'}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {fields.map((f) => (
            <Field key={f.name} label={f.label} hint={f.hint}>
              {(p) => <Input {...p} value={String(draft[f.name] ?? "")} disabled={editing !== null && f.name === fields[0]!.name}
                onChange={(e) => setDraft({ ...draft, [f.name]: e.target.value })} required={f.name === fields[0]!.name} />}
            </Field>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={Boolean(draft.active)} onChange={(e) => setDraft({ ...draft, active: e.target.checked })} className="size-4" />
          Активно (видно в формах)
        </label>
        <ErrorLine error={save.error} />
        <div className="flex gap-2">
          <Button type="submit" size="sm" loading={save.isPending}>Сохранить</Button>
          {editing && <Button type="button" size="sm" variant="ghost" onClick={() => { setDraft(blank); setEditing(null); }}>Отмена</Button>}
        </div>
      </form>
    </Panel>
  );
}

function ReferenceEditors() {
  const ref = useReference();
  if (ref.isPending) return <Loading />;
  if (!ref.data) return <ErrorLine error={ref.error} />;
  type Cat = RefCategory & { aliasText: string };
  return (
    <>
      <RefEditor<Cat> title="Категории" endpoint="/api/admin/categories"
        rows={ref.data.categories.map((c) => ({ ...c, aliasText: c.aliases.join(', ') }))}
        keyOf={(r) => r.slug} describe={(r) => r.nameRu}
        blank={{ slug: '', nameRu: '', nameKk: '', aliases: [], sort: 50, active: true, aliasText: '' }}
        fields={[
          { name: 'slug', label: 'Код', hint: 'Латиница, цифры, _. Не меняется.' },
          { name: 'nameRu', label: 'Название (рус.)' }, { name: 'nameKk', label: 'Название (қаз.)' },
          { name: 'aliasText', label: 'Синонимы через запятую' },
        ]}
        toBody={(r) => ({ slug: r.slug.trim(), nameRu: r.nameRu, nameKk: r.nameKk, aliases: r.aliasText.split(',').map((s) => s.trim()).filter(Boolean), sort: Number(r.sort) || 50, active: Boolean(r.active) })} />
      <RefEditor<RefLocation> title="Места в школе" endpoint="/api/admin/locations"
        rows={ref.data.locations} keyOf={(r) => r.slug} describe={(r) => r.nameRu}
        blank={{ slug: '', nameRu: '', nameKk: '', zone: 'school', sort: 50, active: true }}
        fields={[
          { name: 'slug', label: 'Код', hint: 'Латиница, цифры, _. Не меняется.' },
          { name: 'nameRu', label: 'Название (рус.)' }, { name: 'nameKk', label: 'Название (қаз.)' }, { name: 'zone', label: 'Зона' },
        ]}
        toBody={(r) => ({ slug: r.slug.trim(), nameRu: r.nameRu, nameKk: r.nameKk, zone: r.zone, sort: Number(r.sort) || 50, active: Boolean(r.active) })} />
      <RefEditor<RefSlot> title="Места хранения" endpoint="/api/admin/slots"
        rows={ref.data.slots} keyOf={(r) => r.code} describe={(r) => `${r.code} · ${r.zone}`}
        blank={{ code: '', zone: '', note: '', active: 1 }}
        fields={[
          { name: 'code', label: 'Код', hint: 'A-Z, 0-9, дефис, до 12 символов. Например: SHELF-A1.' },
          { name: 'zone', label: 'Зона' }, { name: 'note', label: 'Заметка' },
        ]}
        toBody={(r) => ({ code: r.code.trim().toUpperCase(), zone: r.zone, note: r.note, active: Boolean(r.active) })} />
    </>
  );
}

function ChangePassword() {
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const save = useAdminAction(() => api.post('/api/auth/password', { currentPassword: cur, newPassword: next }), () => { setCur(''); setNext(''); });
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate(undefined); };
  return (
    <Panel>
      <h2 className="font-sans text-[17px] font-semibold">Пароль</h2>
      <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label="Текущий пароль">{(p) => <Input {...p} type="password" value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" required />}</Field>
        <Field label="Новый пароль" hint="Не короче 12 символов.">{(p) => <Input {...p} type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" required minLength={12} />}</Field>
        <div className="sm:col-span-2">
          <ErrorLine error={save.error} />
          <Button type="submit" size="sm" loading={save.isPending}>Сменить пароль</Button>
          {save.isSuccess && <span role="status" className="ml-3 text-sm text-success">Пароль изменён.</span>}
        </div>
      </form>
    </Panel>
  );
}

export function SettingsSection(): React.JSX.Element {
  return (
    <>
      <SectionTitle title="Настройки" />
      <div className="space-y-6">
        <SchoolFacts />
        <ReferenceEditors />
        <Panel>
          <h2 className="font-sans text-[17px] font-semibold">Резервная копия</h2>
          <p className="mt-1 text-sm text-muted">Полная выгрузка без паролей и сессий. Храните файл в защищённом месте: в нём скрытые приметы и заявки.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a href="/api/admin/export.json" className={buttonClass('secondary', 'sm')} download><Download className="size-4" aria-hidden />Вся база (JSON)</a>
            <a href="/api/admin/export/items.csv" className={buttonClass('secondary', 'sm')} download><Download className="size-4" aria-hidden />Вещи (CSV)</a>
          </div>
        </Panel>
        <ChangePassword />
      </div>
    </>
  );
}

// ---------- audit ----------

interface AuditEntry { id: number; ts: string; action: string; entity: string; entity_id: string | null; meta: string | null; username: string | null }

export function Audit(): React.JSX.Element {
  const { dateTime } = useLang();
  const q = useInfiniteQuery({
    queryKey: ['admin', 'audit'],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => api.get<{ entries: AuditEntry[] }>(`/api/admin/audit${pageParam ? `?before=${pageParam}` : ''}`),
    getNextPageParam: (last) => (last.entries.length === 100 ? last.entries[last.entries.length - 1]!.id : undefined),
  });
  if (q.isPending) return <Loading />;
  if (!q.data) return <ErrorLine error={q.error} />;
  const entries = q.data.pages.flatMap((p) => p.entries);
  return (
    <>
      <SectionTitle title="Журнал действий" lead="Сведения о действиях администраторов. Пароли, коды и тексты заявок в журнал не записываются." />
      {entries.length === 0 ? <Empty text="Записей нет." /> : (
        <Panel className="overflow-x-auto p-0">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-border text-muted"><tr><th className="px-4 py-3 font-medium">Время</th><th className="px-4 py-3 font-medium">Кто</th><th className="px-4 py-3 font-medium">Действие</th><th className="px-4 py-3 font-medium">Объект</th></tr></thead>
            <tbody className="divide-y divide-border">
              {entries.map((e) => (
                <tr key={e.id}>
                  <td className="tnum whitespace-nowrap px-4 py-2.5">{dateTime(e.ts)}</td>
                  <td className="px-4 py-2.5">{e.username ?? 'система'}</td>
                  <td className="px-4 py-2.5 font-mono text-[13px]">{e.action}</td>
                  <td className="px-4 py-2.5 text-muted">{e.entity}{e.entity_id && ` #${e.entity_id}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
      {q.hasNextPage && <Button type="button" variant="secondary" className="mt-4" loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>Показать ещё</Button>}
    </>
  );
}
