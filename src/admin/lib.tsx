import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Alert, cx } from '@/components/ui';
import { api } from '@/lib/api';
import { useErrorText } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';
import type { Color } from '@shared/constants';

export interface AdminImage { url: string; width: number; height: number }
export interface AdminItem {
  id: number; code: string; titleRu: string; titleKk: string; descriptionPublic: string; category: string;
  primaryColor: Color; secondaryColors: Color[]; attributes: Record<string, string>; location: string | null;
  foundOn: string; storageSlot: string | null; status: string; isPublished: boolean; privateNotes: string; searchKeywords: string;
  isDemo: boolean; createdAt: string; updatedAt: string; returnedAt: string | null; images: AdminImage[];
}
export interface RefCategory { slug: string; nameRu: string; nameKk: string; aliases: string[]; sort: number; active: boolean }
export interface RefLocation { slug: string; nameRu: string; nameKk: string; zone: string; sort: number; active: boolean }
export interface RefSlot { code: string; zone: string; note: string; active: number }
export interface Reference { categories: RefCategory[]; locations: RefLocation[]; slots: RefSlot[] }

/** Admin reference data (includes inactive entries). */
export const useReference = () => useQuery({ queryKey: ['admin', 'reference'], queryFn: () => api.get<Reference>('/api/admin/reference') });

/** Mutation that refreshes every admin query on success. */
export function useAdminAction<V, R = unknown>(fn: (v: V) => Promise<R>, onDone?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: ['admin'] }); onDone?.(); },
  });
}

export function ErrorLine({ error }: { error: unknown }) {
  const errorText = useErrorText();
  return error ? <Alert tone="error" className="mt-3">{errorText(error)}</Alert> : null;
}

export function SectionTitle({ title, lead, children }: { title: string; lead?: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[28px] font-bold tracking-tight">{title}</h1>
        {lead && <p className="mt-1 max-w-2xl text-muted">{lead}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx('rounded-[var(--radius-sheet)] border border-border bg-white p-5 shadow-[var(--shadow-card)]', className)}>{children}</section>;
}

/** Status filter chips shared by list sections. */
export function StatusFilter({ value, options, onChange, all = true }: { value: string; options: readonly string[]; onChange: (v: string) => void; all?: boolean }) {
  const { t } = useLang();
  return (
    <div role="group" aria-label="Фильтр по статусу" className="mb-4 flex flex-wrap gap-1.5">
      {(all ? ['', ...options] : options).map((s) => (
        <button key={s || 'all'} type="button" aria-pressed={value === s} onClick={() => onChange(s)}
          className={cx('h-9 rounded-full border px-3.5 text-sm transition-colors', value === s ? 'border-navy bg-navy text-white' : 'border-border bg-white hover:border-border-strong')}>
          {s ? t(`status.${s}`) : 'Все'}
        </button>
      ))}
    </div>
  );
}

export const Loading = () => <p className="py-10 text-center text-muted" role="status">Загрузка…</p>;
export const Empty = ({ text }: { text: string }) => <p className="rounded-[var(--radius-card)] bg-surface px-4 py-10 text-center text-muted">{text}</p>;
