import { useQuery } from '@tanstack/react-query';
import { Plus, Printer, Trash2, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useState, type ReactNode } from 'react';
import { Button, CodeTag, DemoBadge, Input, StatusDot } from '@/components/ui';
import { PhotoPicker, QrImage } from '@/components/widgets';
import { api, qs } from '@/lib/api';
import { useLang } from '@/lib/i18n';
import { ITEM_STATUSES } from '@shared/constants';
import { MANUAL_ITEM_TARGETS } from '@shared/states';
import { emptyDraft, ItemForm, type ItemDraft } from './ItemForm';
import { Empty, ErrorLine, Loading, Panel, SectionTitle, StatusFilter, useAdminAction, useReference, type AdminItem } from './lib';

interface ItemPage { items: AdminItem[]; total: number; page: number; pageSize: number }

const TRANSITION_LABEL: Record<string, string> = { in_storage: 'Убрать на хранение', archived: 'В архив' };

const toDraft = (i: AdminItem): ItemDraft => ({
  titleRu: i.titleRu, titleKk: i.titleKk, descriptionPublic: i.descriptionPublic, category: i.category, primaryColor: i.primaryColor,
  location: i.location ?? '', foundOn: i.foundOn, storageSlot: i.storageSlot ?? '', searchKeywords: i.searchKeywords, privateNotes: i.privateNotes,
});

/** Right-side sheet used for item create/edit. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-navy/30 backdrop-blur-[2px]" />
        <Dialog.Content aria-describedby={undefined} className="fixed inset-y-0 right-0 z-50 w-full max-w-2xl overflow-y-auto bg-background p-6 shadow-[var(--shadow-float)] focus:outline-none">
          <div className="mb-5 flex items-center justify-between gap-3">
            <Dialog.Title className="text-xl font-bold">{title}</Dialog.Title>
            <Dialog.Close className="inline-flex size-10 items-center justify-center rounded-full hover:bg-surface" aria-label="Закрыть"><X className="size-5" aria-hidden /></Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Photos({ item }: { item: AdminItem }) {
  const add = useAdminAction(async (img: { blob: Blob; width: number; height: number }) => {
    const fd = new FormData();
    fd.append('photo', img.blob, 'photo.jpg');
    fd.append('width', String(img.width));
    fd.append('height', String(img.height));
    await api.post(`/api/admin/items/${item.id}/images`, fd);
  });
  const remove = useAdminAction((url: string) => api.del(`/api/admin/items/${item.id}/images/${url.replace(/^\/media\//, '')}`));
  return (
    <div>
      <h3 className="font-sans text-[15px] font-semibold">Фото ({item.images.length}/4)</h3>
      <p className="mt-1 text-sm text-muted">Фотографируйте так, чтобы имена и надписи не попадали в кадр. Данные EXIF удаляются автоматически.</p>
      <div className="mt-3 flex flex-wrap gap-3">
        {item.images.map((img) => (
          <div key={img.url} className="relative">
            <img src={img.url} alt="" className="size-28 rounded-[var(--radius-card)] object-cover" />
            <button type="button" onClick={() => remove.mutate(img.url)} aria-label="Удалить фото"
              className="absolute right-1 top-1 inline-flex size-8 items-center justify-center rounded-full bg-white/90 text-destructive shadow"><Trash2 className="size-4" aria-hidden /></button>
          </div>
        ))}
      </div>
      {item.images.length < 4 && <div className="mt-3 max-w-xs"><PhotoPicker value={null} onChange={(img) => img && add.mutate(img)} label={add.isPending ? 'Загрузка…' : 'Добавить фото'} /></div>}
      <ErrorLine error={add.error ?? remove.error} />
    </div>
  );
}

function Label({ item }: { item: AdminItem }) {
  const url = `${window.location.origin}/items/${item.code}`;
  return (
    <div>
      <div className="print-area inline-flex items-center gap-4 rounded-[var(--radius-card)] border border-dashed border-border-strong bg-white p-4">
        <QrImage value={url} size={112} label={`QR-код вещи ${item.code}`} />
        <div>
          <p className="font-mono text-xl font-bold">{item.code}</p>
          <p className="mt-1 max-w-48 text-sm">{item.titleRu}</p>
          {item.storageSlot && <p className="mt-1 text-sm text-muted">Место: {item.storageSlot}</p>}
        </div>
      </div>
      <Button type="button" variant="secondary" size="sm" className="mt-3" onClick={() => window.print()}><Printer className="size-4" aria-hidden />Печать этикетки</Button>
    </div>
  );
}

function ItemControls({ item }: { item: AdminItem }) {
  const { t } = useLang();
  const transition = useAdminAction((to: string) => api.post(`/api/admin/items/${item.id}/transition`, { to }));
  const publish = useAdminAction((published: boolean) => api.post(`/api/admin/items/${item.id}/publish`, { published }));
  const publishable = item.status === 'in_storage' || item.status === 'reserved';
  return (
    <Panel className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <StatusDot status={item.status} label={t(`status.${item.status}`)} />
        <span className="text-sm text-muted">{item.isPublished ? '· опубликовано в каталоге' : '· не в каталоге'}</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {MANUAL_ITEM_TARGETS[item.status as keyof typeof MANUAL_ITEM_TARGETS]?.map((to) => (
          <Button key={to} type="button" size="sm" variant={to === 'archived' ? 'secondary' : 'primary'} loading={transition.isPending && transition.variables === to} onClick={() => transition.mutate(to)}>
            {TRANSITION_LABEL[to] ?? t(`status.${to}`)}
          </Button>
        ))}
        {publishable && (
          <Button type="button" size="sm" variant={item.isPublished ? 'secondary' : 'navy'} loading={publish.isPending} onClick={() => publish.mutate(!item.isPublished)}>
            {item.isPublished ? 'Скрыть из каталога' : 'Опубликовать'}
          </Button>
        )}
      </div>
      {item.status === 'reserved' && <p className="text-sm text-muted">Забронировано по одобренной заявке. Выдача производится в разделе «Заявки и выдача» по коду владельца.</p>}
      <ErrorLine error={transition.error ?? publish.error} />
      <Photos item={item} />
      <Label item={item} />
    </Panel>
  );
}

function Editor({ id, onClose }: { id: number | 'new'; onClose: () => void }) {
  const [createdId, setCreatedId] = useState<number | null>(null);
  const realId = id === 'new' ? createdId : id;
  const item = useQuery({
    queryKey: ['admin', 'item', realId], enabled: realId !== null,
    queryFn: () => api.get<{ item: AdminItem }>(`/api/admin/items/${realId}`).then((r) => r.item),
  });
  const save = useAdminAction(async (d: ItemDraft) => {
    // Keep fields the form does not edit (secondary colours, attributes) on update.
    const body = item.data ? { ...d, secondaryColors: item.data.secondaryColors, attributes: item.data.attributes } : d;
    const r = realId === null ? await api.post<{ item: AdminItem }>('/api/admin/items', body) : await api.put<{ item: AdminItem }>(`/api/admin/items/${realId}`, body);
    setCreatedId(r.item.id);
  });
  const title = item.data ? `${item.data.code} · ${item.data.titleRu}` : 'Новая вещь';
  return (
    <Sheet open onClose={onClose} title={title}>
      {realId !== null && item.isPending ? <Loading /> : (
        <div className="space-y-6">
          {item.data && <ItemControls item={item.data} />}
          <ItemForm key={item.data?.updatedAt ?? 'new'} initial={item.data ? toDraft(item.data) : emptyDraft()}
            submitLabel={realId === null ? 'Создать черновик' : 'Сохранить'} pending={save.isPending} error={save.error} onSubmit={(d) => save.mutate(d)} />
          {save.isSuccess && <p role="status" className="text-sm text-success">Сохранено.</p>}
        </div>
      )}
    </Sheet>
  );
}

export default function Inventory(): React.JSX.Element {
  const { t, date } = useLang();
  const ref = useReference();
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<number | 'new' | null>(null);
  const list = useQuery({
    queryKey: ['admin', 'items', status, q, page],
    queryFn: () => api.get<ItemPage>(`/api/admin/items${qs({ status, q, page })}`),
  });
  const catName = (slug: string) => ref.data?.categories.find((c) => c.slug === slug)?.nameRu ?? slug;
  const pages = list.data ? Math.max(1, Math.ceil(list.data.total / list.data.pageSize)) : 1;

  return (
    <>
      <SectionTitle title="Вещи" lead="Порядок регистрации: черновик, фотография, размещение на хранение, публикация.">
        <Button type="button" onClick={() => setOpen('new')}><Plus className="size-4" aria-hidden />Добавить вещь</Button>
      </SectionTitle>
      <StatusFilter value={status} options={ITEM_STATUSES} onChange={(s) => { setStatus(s); setPage(1); }} />
      <label htmlFor="inv-q" className="sr-only">Поиск</label>
      <Input id="inv-q" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Поиск по названию, коду, ключевым словам" className="mb-4 max-w-md" />
      {list.isPending ? <Loading /> : list.error ? <ErrorLine error={list.error} /> : list.data.items.length === 0 ? <Empty text="Ничего не найдено." /> : (
        <Panel className="overflow-x-auto p-0">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-border text-muted">
              <tr><th className="px-4 py-3 font-medium">Вещь</th><th className="px-4 py-3 font-medium">Категория</th><th className="px-4 py-3 font-medium">Найдено</th><th className="px-4 py-3 font-medium">Место</th><th className="px-4 py-3 font-medium">Статус</th></tr>
            </thead>
            <tbody className="divide-y divide-border">
              {list.data.items.map((i) => (
                <tr key={i.id} className="cursor-pointer hover:bg-surface" onClick={() => setOpen(i.id)}>
                  <td className="px-4 py-3">
                    <button type="button" className="flex items-center gap-3 text-left" onClick={(e) => { e.stopPropagation(); setOpen(i.id); }}>
                      {i.images[0] ? <img src={i.images[0].url} alt="" className="size-10 rounded-[8px] object-cover" /> : <span className="size-10 rounded-[8px] bg-surface" aria-hidden />}
                      <span><span className="font-medium">{i.titleRu}</span> <CodeTag>{i.code}</CodeTag> {i.isDemo && <DemoBadge label="ДЕМО" />}</span>
                    </button>
                  </td>
                  <td className="px-4 py-3">{catName(i.category)}</td>
                  <td className="tnum px-4 py-3">{date(i.foundOn)}</td>
                  <td className="px-4 py-3 font-mono">{i.storageSlot ?? '—'}</td>
                  <td className="px-4 py-3"><StatusDot status={i.status} label={t(`status.${i.status}`)} />{i.isPublished && <span className="ml-2 text-xs text-muted">в каталоге</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
      {pages > 1 && (
        <div className="mt-4 flex items-center gap-3 text-sm">
          <Button type="button" size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Назад</Button>
          <span className="tnum">{page} / {pages}</span>
          <Button type="button" size="sm" variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>Вперёд</Button>
        </div>
      )}
      {open !== null && <Editor id={open} onClose={() => setOpen(null)} />}
    </>
  );
}
