import { useState, type FormEvent } from 'react';
import { Button, Field, Input, Select, Textarea } from '@/components/ui';
import { COLORS, type Color } from '@shared/constants';
import { COLOR_LABELS } from '@shared/labels';
import { ErrorLine, useReference } from './lib';

export type ItemDraft = {
  titleRu: string; titleKk: string; descriptionPublic: string; category: string; primaryColor: Color;
  location: string; foundOn: string; storageSlot: string; searchKeywords: string; privateNotes: string;
};

export const today = () => new Date().toISOString().slice(0, 10);
export const emptyDraft = (): ItemDraft => ({
  titleRu: '', titleKk: '', descriptionPublic: '', category: '', primaryColor: 'unknown',
  location: '', foundOn: today(), storageSlot: '', searchKeywords: '', privateNotes: '',
});

/** Shared by inventory create/edit and found-report approval. */
export function ItemForm({ initial, submitLabel, pending, error, onSubmit }: {
  initial: ItemDraft; submitLabel: string; pending: boolean; error: unknown; onSubmit: (d: ItemDraft) => void;
}) {
  const ref = useReference();
  const [d, setD] = useState(initial);
  const set = <K extends keyof ItemDraft>(k: K) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setD({ ...d, [k]: e.target.value });
  const submit = (e: FormEvent) => { e.preventDefault(); onSubmit(d); };
  const cats = ref.data?.categories ?? [];
  const locs = ref.data?.locations ?? [];
  const slots = ref.data?.slots.filter((s) => s.active || s.code === d.storageSlot) ?? [];

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Название (рус.)">{(p) => <Input {...p} value={d.titleRu} onChange={set('titleRu')} required minLength={2} maxLength={80} />}</Field>
        <Field label="Название (қаз.)" optional="необязательно">{(p) => <Input {...p} value={d.titleKk} onChange={set('titleKk')} maxLength={80} />}</Field>
        <Field label="Категория">{(p) => (
          <Select {...p} value={d.category} onChange={set('category')} required>
            <option value="">Выберите…</option>
            {cats.map((c) => <option key={c.slug} value={c.slug}>{c.nameRu}{c.active ? '' : ' (скрыта)'}</option>)}
          </Select>
        )}</Field>
        <Field label="Основной цвет">{(p) => (
          <Select {...p} value={d.primaryColor} onChange={set('primaryColor')}>
            {COLORS.map((c) => <option key={c} value={c}>{COLOR_LABELS[c].ru}</option>)}
          </Select>
        )}</Field>
        <Field label="Место находки" optional="необязательно">{(p) => (
          <Select {...p} value={d.location} onChange={set('location')}>
            <option value="">Не указано</option>
            {locs.map((l) => <option key={l.slug} value={l.slug}>{l.nameRu}</option>)}
          </Select>
        )}</Field>
        <Field label="Дата находки">{(p) => <Input {...p} type="date" value={d.foundOn} onChange={set('foundOn')} required max={today()} />}</Field>
        <Field label="Место хранения" optional="необязательно">{(p) => (
          <Select {...p} value={d.storageSlot} onChange={set('storageSlot')}>
            <option value="">Не назначено</option>
            {slots.map((s) => <option key={s.code} value={s.code}>{s.code} · {s.zone}</option>)}
          </Select>
        )}</Field>
        <Field label="Ключевые слова для поиска" hint="Синонимы через пробел: «рюкзак портфель»." optional="необязательно">
          {(p) => <Input {...p} value={d.searchKeywords} onChange={set("searchKeywords")} maxLength={1000} />}
        </Field>
      </div>
      <Field label="Публичное описание" hint="Видно всем. Не указывайте имена, надписи и содержимое: по этим признакам проверяется владелец." optional="необязательно">
        {(p) => <Textarea {...p} value={d.descriptionPublic} onChange={set('descriptionPublic')} maxLength={600} />}
      </Field>
      <Field label="Скрытые заметки" hint="Доступно только администраторам: надписи, содержимое, особые приметы. Используются для проверки владельца." optional="необязательно">
        {(p) => <Textarea {...p} value={d.privateNotes} onChange={set('privateNotes')} maxLength={600} />}
      </Field>
      <ErrorLine error={error} />
      <Button type="submit" loading={pending}>{submitLabel}</Button>
    </form>
  );
}
