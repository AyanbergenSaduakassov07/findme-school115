import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ArrowLeft, Calendar, MapPin, PackageX, Palette, Share2 } from 'lucide-react';
import { useState } from 'react';
import { COLOR_LABELS } from '@shared/labels';
import { Alert, Button, ButtonLink, CodeTag, DemoBadge, EmptyState, Skeleton, StatusDot, cx } from '@/components/ui';
import { CopyButton, ItemCard, ItemPhoto, QrImage } from '@/components/widgets';
import { api, ApiError } from '@/lib/api';
import { useErrorText, useRefData } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';
import type { PublicItem } from '@/lib/types';

const route = getRouteApi('/public/items/$code');

function Gallery({ item }: { item: PublicItem }) {
  const { title } = useLang();
  const [idx, setIdx] = useState(0);
  const img = item.images[idx];
  return (
    <div>
      <div className="overflow-hidden rounded-[20px]">
        {img
          ? <img src={img.url} alt={title(item)} width={img.width ?? undefined} height={img.height ?? undefined} className="aspect-[4/3] w-full bg-surface object-cover" />
          : <ItemPhoto item={item} className="aspect-[4/3] w-full" eager />}
      </div>
      {item.images.length > 1 && (
        <div className="mt-3 flex gap-2">
          {item.images.map((im, i) => (
            <button key={im.url} type="button" onClick={() => setIdx(i)} aria-label={`${i + 1} / ${item.images.length}`} aria-current={i === idx}
              className={cx('overflow-hidden rounded-[var(--radius-card)] ring-2 ring-offset-2 transition', i === idx ? 'ring-primary' : 'ring-transparent opacity-70 hover:opacity-100')}>
              <img src={im.url} alt="" className="size-16 object-cover" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Similar({ code }: { code: string }) {
  const { t } = useLang();
  const { data } = useQuery({ queryKey: ['similar', code], queryFn: () => api.get<{ items: PublicItem[] }>(`/api/public/items/${code}/similar`) });
  if (!data?.items.length) return null;
  return (
    <section className="mt-20" aria-labelledby="sim-h">
      <h2 id="sim-h" className="text-[24px] font-bold">{t('item.similar')}</h2>
      <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">{data.items.map((it) => <ItemCard key={it.code} item={it} />)}</div>
    </section>
  );
}

export default function ItemPage(): React.JSX.Element {
  const { code } = route.useParams();
  const { t, title, date, color } = useLang();
  const ref = useRefData();
  const errorText = useErrorText();
  const { data, isLoading, error } = useQuery({
    queryKey: ['item', code],
    queryFn: () => api.get<{ item: PublicItem }>(`/api/public/items/${encodeURIComponent(code)}`),
    retry: (n, e) => !(e instanceof ApiError && e.status === 404) && n < 2,
  });
  const url = typeof window === 'undefined' ? '' : `${window.location.origin}/items/${code}`;

  if (isLoading) return <div className="container-page grid gap-10 pt-10 lg:grid-cols-[1.2fr_1fr]"><Skeleton className="aspect-[4/3]" /><Skeleton className="h-80" /></div>;
  if (error instanceof ApiError && error.status === 404) {
    return <div className="container-page pt-10"><EmptyState icon={<PackageX className="size-10" />} title={t('item.notFound')} action={<ButtonLink to="/catalog">{t('nav.catalog')}</ButtonLink>} /></div>;
  }
  if (error || !data) return <div className="container-page pt-10"><Alert tone="error">{errorText(error)}</Alert></div>;

  const item = data.item;
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: title(item), url });
      else await navigator.clipboard.writeText(url);
    } catch {
      // User dismissed the share sheet: nothing to do.
    }
  };
  const facts = [
    { icon: Calendar, label: t('item.foundOn'), value: date(item.foundOn) },
    { icon: MapPin, label: t('item.foundAt'), value: ref.location(item.location) },
    { icon: Palette, label: t('catalog.color'), value: color(item.primaryColor), swatch: COLOR_LABELS[item.primaryColor]?.hex },
  ].filter((f) => f.value);

  return (
    <div className="container-page">
      <Link to="/catalog" className="mt-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-foreground"><ArrowLeft className="size-4" aria-hidden />{t('nav.catalog')}</Link>
      <div className="mt-4 grid gap-10 lg:grid-cols-[1.2fr_1fr] lg:gap-14">
        <Gallery item={item} />
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <StatusDot status={item.status} label={t(`status.${item.status}`)} />
            <CodeTag>{item.code}</CodeTag>
            {item.isDemo && <DemoBadge label={t('common.demo')} />}
          </div>
          <h1 className="mt-3 text-[30px] font-bold leading-tight sm:text-[38px]">{title(item)}</h1>
          {ref.category(item.category) && <p className="mt-1 text-muted">{ref.category(item.category)}</p>}
          {item.description && <p className="mt-5 whitespace-pre-line text-[16px] leading-relaxed">{item.description}</p>}
          <dl className="mt-6 grid gap-3 border-y border-border py-5">
            {facts.map(({ icon: Icon, label, value, swatch }) => (
              <div key={label} className="flex items-center gap-3 text-[15px]">
                <Icon className="size-[18px] text-muted" aria-hidden />
                <dt className="w-28 text-muted">{label}</dt>
                <dd className="flex items-center gap-2 font-medium">{swatch && <span className="size-3.5 rounded-full ring-1 ring-black/10" style={{ background: swatch }} aria-hidden />}{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-sm text-muted">{t('item.privacyNote')}</p>

          <div className="mt-6">
            {item.status === 'in_storage'
              ? <ButtonLink to="/claim/$code" params={{ code: item.code }} size="lg" className="w-full sm:w-auto">{t('item.claimCta')}</ButtonLink>
              : <Alert tone="warning">{t('item.reservedNote')}</Alert>}
          </div>

          <div className="mt-8 rounded-[var(--radius-sheet)] bg-surface p-5">
            <h2 className="font-sans text-[15px] font-semibold">{t('item.howToGet')}</h2>
            <ol className="mt-3 space-y-2.5 text-[15px]">
              {[1, 2, 3, 4].map((n) => (
                <li key={n} className="flex gap-3"><span className="tnum flex size-6 shrink-0 items-center justify-center rounded-full bg-white text-xs font-semibold">{n}</span><span>{t(`item.step${n}`)}</span></li>
              ))}
            </ol>
          </div>

          <div className="mt-6 flex items-center gap-4">
            <QrImage value={url} size={88} label={t('item.qrLabel')} />
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => void share()}><Share2 className="size-4" aria-hidden />{t('item.share')}</Button>
              <CopyButton text={item.code} label={item.code} />
            </div>
          </div>
        </div>
      </div>
      <Similar code={item.code} />
    </div>
  );
}
