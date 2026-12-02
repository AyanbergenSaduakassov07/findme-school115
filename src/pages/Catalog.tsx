import { useInfiniteQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Camera, PackageSearch, Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { COLORS, type Color } from '@shared/constants';
import { COLOR_LABELS } from '@shared/labels';
import { VisualSearch } from '@/components/VisualSearch';
import { Alert, Button, ButtonLink, cx, EmptyState, Input, PageHeader, Select, Skeleton } from '@/components/ui';
import { ItemCard } from '@/components/widgets';
import { api, qs } from '@/lib/api';
import { useConfig, useErrorText, useRefData } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';
import type { ItemList } from '@/lib/types';

const route = getRouteApi('/public/catalog');

export default function CatalogPage(): React.JSX.Element {
  const { t, name, color } = useLang();
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const { categories, locations } = useRefData();
  const { data: config } = useConfig();
  const errorText = useErrorText();
  const [q, setQ] = useState(search.q ?? '');
  const [showFilters, setShowFilters] = useState(false);
  useEffect(() => setQ(search.q ?? ''), [search.q]);

  const set = (patch: Partial<typeof search>) =>
    void navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true });
  const filters = { q: search.q, category: search.category, color: search.color, location: search.location, from: search.from, to: search.to, sort: search.sort };
  const active = [search.category, search.color, search.location, search.from, search.to].filter(Boolean).length;

  const query = useInfiniteQuery({
    queryKey: ['items', filters],
    queryFn: ({ pageParam }) => api.get<ItemList>(`/api/public/items${qs({ ...filters, page: pageParam })}`),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
  });
  const items = query.data?.pages.flatMap((p) => p.items) ?? [];
  const total = query.data?.pages[0]?.total ?? 0;

  return (
    <div className="container-page">
      <PageHeader title={t('catalog.title')} lead={t('catalog.lead')} />
      {search.photo && config?.ai.enabled && <VisualSearch onClose={() => set({ photo: undefined })} />}

      <div className="sticky top-16 z-30 -mx-4 bg-white/90 px-4 py-3 backdrop-blur sm:mx-0 sm:px-0">
        <form role="search" className="flex gap-2" onSubmit={(e) => { e.preventDefault(); set({ q: q.trim() || undefined }); }}>
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted" aria-hidden />
            <label htmlFor="cat-q" className="sr-only">{t('common.search')}</label>
            <Input id="cat-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('catalog.searchPlaceholder')} maxLength={100} className="pl-10" />
          </div>
          <Button type="button" variant="secondary" onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters} aria-controls="cat-filters" aria-label={t('catalog.filters')}>
            <SlidersHorizontal className="size-4" aria-hidden />
            <span className="hidden sm:inline">{t('catalog.filters')}</span>
            {active > 0 && <span className="tnum rounded-full bg-primary px-1.5 text-xs text-white">{active}</span>}
          </Button>
          {config?.ai.enabled && (
            <Button type="button" variant="secondary" onClick={() => set({ photo: 1 })} aria-label={t('catalog.photoSearch')}>
              <Camera className="size-4" aria-hidden /><span className="hidden md:inline">{t('catalog.photoSearch')}</span>
            </Button>
          )}
        </form>

        <div id="cat-filters" className={cx('mt-3 grid-cols-2 gap-3 md:grid-cols-6', showFilters ? 'grid' : 'hidden')}>
          <label className="text-sm font-medium">{t('catalog.category')}
            <Select className="mt-1" value={search.category ?? ''} onChange={(e) => set({ category: e.target.value || undefined })}>
              <option value="">{t('catalog.anyCategory')}</option>
              {categories.map((c) => <option key={c.slug} value={c.slug}>{name(c)}</option>)}
            </Select>
          </label>
          <label className="text-sm font-medium">{t('catalog.color')}
            <Select className="mt-1" value={search.color ?? ''} onChange={(e) => set({ color: (e.target.value || undefined) as Color | undefined })}>
              <option value="">{t('catalog.anyColor')}</option>
              {COLORS.filter((c) => c !== 'unknown').map((c) => <option key={c} value={c}>{color(c)}</option>)}
            </Select>
          </label>
          <label className="text-sm font-medium">{t('catalog.location')}
            <Select className="mt-1" value={search.location ?? ''} onChange={(e) => set({ location: e.target.value || undefined })}>
              <option value="">{t('catalog.anyLocation')}</option>
              {locations.map((l) => <option key={l.slug} value={l.slug}>{name(l)}</option>)}
            </Select>
          </label>
          <label className="text-sm font-medium">{t('catalog.dateFrom')}
            <Input type="date" className="mt-1" value={search.from ?? ''} onChange={(e) => set({ from: e.target.value || undefined })} />
          </label>
          <label className="text-sm font-medium">{t('catalog.dateTo')}
            <Input type="date" className="mt-1" value={search.to ?? ''} onChange={(e) => set({ to: e.target.value || undefined })} />
          </label>
          <label className="text-sm font-medium">{t('catalog.sort')}
            <Select className="mt-1" value={search.sort ?? 'newest'} onChange={(e) => set({ sort: e.target.value === 'oldest' ? 'oldest' : undefined })}>
              <option value="newest">{t('catalog.newest')}</option>
              <option value="oldest">{t('catalog.oldest')}</option>
            </Select>
          </label>
        </div>
        {(active > 0 || search.q) && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            {search.color && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1">
                <span className="size-3 rounded-full ring-1 ring-black/10" style={{ background: COLOR_LABELS[search.color].hex }} aria-hidden />{color(search.color)}
              </span>
            )}
            <button type="button" onClick={() => { setQ(''); void navigate({ search: {}, replace: true }); }} className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-primary hover:bg-soft">
              <X className="size-3.5" aria-hidden />{t('common.clear')}
            </button>
          </div>
        )}
      </div>

      <p className="tnum mb-4 mt-2 text-sm text-muted" aria-live="polite">{query.isSuccess && t('catalog.results', { count: total })}</p>

      {query.isError ? (
        <Alert tone="error">{t('catalog.loadError')} {errorText(query.error)} <button type="button" className="ml-1 underline" onClick={() => void query.refetch()}>{t('common.retry')}</button></Alert>
      ) : query.isLoading ? (
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="aspect-[4/3]" />)}</div>
      ) : items.length === 0 ? (
        <EmptyState icon={<PackageSearch className="size-10" />} title={t('catalog.emptyTitle')} text={t('catalog.emptyText')}
          action={<ButtonLink to="/report/lost">{t('catalog.reportLost')}</ButtonLink>} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4">{items.map((it) => <ItemCard key={it.code} item={it} />)}</div>
          {query.hasNextPage && (
            <div className="mt-10 flex justify-center">
              <Button variant="secondary" loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>{t('common.showMore')}</Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
