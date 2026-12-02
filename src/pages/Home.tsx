import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { ArrowRight, Camera, FileText, MapPin, MessageCircle, Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { SchoolEmblem } from '@/components/Layout';
import { ItemCard } from '@/components/widgets';
import { ButtonLink, Skeleton } from '@/components/ui';
import { api } from '@/lib/api';
import { useConfig, useStats } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';
import type { ItemList } from '@/lib/types';

function HeroSearch() {
  const { t } = useLang();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void navigate({ to: '/catalog', search: q.trim() ? { q: q.trim() } : {} });
  };
  return (
    <form onSubmit={submit} role="search" className="mt-9 flex max-w-xl items-center gap-2 rounded-full border border-border bg-white p-1.5 pl-5 shadow-[var(--shadow-float)] transition-shadow focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/10">
      <Search className="size-5 shrink-0 text-muted" aria-hidden />
      <label htmlFor="hero-q" className="sr-only">{t('common.search')}</label>
      <input id="hero-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('home.searchPlaceholder')} maxLength={100}
        className="h-11 min-w-0 flex-1 bg-transparent text-[16px] placeholder:text-muted/80 focus:outline-none" />
      <button type="submit" className="h-11 shrink-0 rounded-full bg-primary px-5 font-medium text-white transition-colors hover:bg-primary-hover">{t('home.searchCta')}</button>
    </form>
  );
}

function Stats() {
  const { t, num } = useLang();
  const { data, isLoading } = useStats();
  if (isLoading) return <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>;
  if (!data || data.foundTotal === 0) return <p className="text-muted">{t('home.statsEmpty')}</p>;
  const tiles = [
    [num(data.inStorage), t('home.statInStorage')],
    [num(data.returned), t('home.statReturned')],
    [num(data.last30Found), t('home.statLast30')],
    [data.returnRate === null ? '—' : `${data.returnRate}%`, t('home.statRate')],
  ] as const;
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-sheet)] border border-border bg-border shadow-[var(--shadow-card)] sm:grid-cols-4">
      {tiles.map(([v, l]) => (
        <div key={l} className="bg-white px-5 py-6 sm:px-6">
          <dt className="sr-only">{l}</dt>
          <dd className="tnum font-display text-[36px] font-bold leading-none tracking-tight sm:text-[44px]">{v}</dd>
          <dd className="mt-2.5 text-sm text-muted" aria-hidden>{l}</dd>
        </div>
      ))}
    </dl>
  );
}

function Recent() {
  const { t } = useLang();
  const { data, isLoading } = useQuery({ queryKey: ['items', 'recent'], queryFn: () => api.get<ItemList>('/api/public/items?sort=newest') });
  const items = data?.items.slice(0, 8) ?? [];
  return (
    <section className="container-page mt-20" aria-labelledby="recent-h">
      <div className="flex items-end justify-between gap-4">
        <h2 id="recent-h" className="text-[26px] font-bold sm:text-[32px]">{t('home.recentTitle')}</h2>
        <Link to="/catalog" className="inline-flex items-center gap-1 text-[15px] font-medium text-primary hover:underline">{t('home.recentAll')}<ArrowRight className="size-4" aria-hidden /></Link>
      </div>
      {isLoading ? (
        <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="aspect-[4/3]" />)}</div>
      ) : items.length === 0 ? (
        <p className="mt-6 rounded-[var(--radius-sheet)] bg-surface p-8 text-muted">{t('home.recentEmpty')}</p>
      ) : (
        <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4">{items.map((it) => <ItemCard key={it.code} item={it} />)}</div>
      )}
    </section>
  );
}

function HowItWorks() {
  const { t } = useLang();
  const steps = [1, 2, 3, 4] as const;
  return (
    <section className="container-page mt-24" aria-labelledby="how-h">
      <h2 id="how-h" className="max-w-xl text-[26px] font-bold sm:text-[32px]">{t('home.howTitle')}</h2>
      <ol className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((n) => (
          <li key={n} className="border-t border-border-strong pt-5">
            <span className="tnum font-display text-[15px] font-bold text-gold-ink">0{n}</span>
            <h3 className="mt-2 font-sans text-[17px] font-semibold">{t(`home.how${n}t`)}</h3>
            <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{t(`home.how${n}d`)}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function WaysToFind() {
  const { t } = useLang();
  const { data } = useConfig();
  const aiOff = data?.ai.enabled === false;
  const cards = [
    { icon: Camera, k: 'ai1', to: '/catalog', search: { photo: 1 } },
    { icon: MessageCircle, k: 'ai2', to: '/assistant', search: {} },
    { icon: FileText, k: 'ai3', to: '/report/lost', search: {} },
  ] as const;
  return (
    <section className="container-page mt-24" aria-labelledby="ways-h">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12">
        <div>
          <h2 id="ways-h" className="text-[26px] font-bold sm:text-[32px]">{t('home.aiTitle')}</h2>
          <p className="mt-3 max-w-md text-[17px] leading-relaxed text-muted">{aiOff ? t('home.aiOff') : t('home.aiLead')}</p>
        </div>
        <ul className="grid gap-3">
          {cards.map(({ icon: Icon, k, to, search }) => (
            <li key={k}>
              <Link to={to} search={search as never}
                className="group flex items-center gap-4 rounded-[var(--radius-sheet)] border border-border bg-white p-4 shadow-[var(--shadow-card)] transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-px hover:border-border-strong hover:shadow-[var(--shadow-float)] sm:p-5">
                <span className="grid size-12 shrink-0 place-items-center rounded-full bg-soft text-primary"><Icon className="size-5" aria-hidden /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{t(`home.${k}t`)}</span>
                  <span className="mt-0.5 block text-[15px] text-muted">{t(`home.${k}d`)}</span>
                </span>
                <ArrowRight className="size-5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function PointTeaser() {
  const { t, lang } = useLang();
  const { data } = useConfig();
  const where = (lang === 'kk' ? data?.school.point_location_kk : data?.school.point_location_ru) || t('common.notSet');
  return (
    <section className="container-page mt-24"><div className="grid items-center gap-6 rounded-[var(--radius-sheet)] bg-navy p-6 text-white sm:grid-cols-[1fr_auto] sm:p-10">
      <div className="flex gap-4">
        <MapPin className="mt-1 size-6 shrink-0 text-gold" aria-hidden />
        <div>
          <h2 className="text-[24px] font-bold text-white">{t('home.pointTitle')}</h2>
          <p className="mt-1 text-white/70">{t('home.pointLead')}</p>
          <p className="mt-3 font-medium">{where}</p>
        </div>
      </div>
      <ButtonLink to="/point" variant="secondary" className="border-transparent">{t('common.open')}<ArrowRight className="size-4" aria-hidden /></ButtonLink>
    </div></section>
  );
}

export default function HomePage(): React.JSX.Element {
  const { t } = useLang();
  return (
    <>
      <section className="hero-atmosphere">
        <div className="container-page pb-8 pt-12 sm:pb-12 sm:pt-24">
          <p className="inline-flex items-center gap-2.5 rounded-full border border-border bg-white/70 py-1 pl-1 pr-3.5 text-[13px] font-semibold text-foreground">
            <SchoolEmblem className="size-7" />{t('home.eyebrow')}
          </p>
          <h1 className="mt-6 max-w-3xl text-[38px] font-extrabold leading-[1.04] sm:text-[64px]">{t('home.title')}</h1>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted sm:text-xl">{t('home.lead')}</p>
          <HeroSearch />
          <div className="mt-5 flex flex-wrap gap-2">
            <ButtonLink to="/report/lost" variant="primary">{t('home.lostCta')}</ButtonLink>
            <ButtonLink to="/report/found" variant="secondary">{t('home.foundCta')}</ButtonLink>
            <ButtonLink to="/track" variant="ghost">{t('nav.track')}</ButtonLink>
          </div>
          <p className="mt-3 text-[15px] text-muted">{t('home.noLogin')}</p>
        </div>
      </section>
      <section className="container-page mt-12" aria-label={t('home.statsTitle')}>
        <h2 className="mb-4 font-sans text-sm font-semibold uppercase tracking-[0.08em] text-muted">{t('home.statsTitle')}</h2>
        <Stats />
      </section>
      <Recent />
      <HowItWorks />
      <WaysToFind />
      <PointTeaser />
    </>
  );
}
