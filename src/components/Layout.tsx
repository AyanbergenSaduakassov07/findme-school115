import { Link, Outlet, useRouterState } from '@tanstack/react-router';
import { Home, LayoutGrid, Menu, PlusCircle, Ticket, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useState, type ReactNode } from 'react';
import { useConfig } from '@/lib/hooks';
import { setLang, useLang, type Lang } from '@/lib/i18n';
import { cx } from './ui';

/** FindMe mark in school green with a gold check — echoes the School 115 emblem. */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-2', className)}>
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden>
        <rect width="32" height="32" rx="10" className="fill-primary" />
        <circle cx="14" cy="14" r="6.5" fill="none" stroke="#fff" strokeWidth="2.6" />
        <path d="m19 19 5.5 5.5" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
        <path d="m11.2 14.2 2 2 3.8-4" fill="none" className="stroke-gold" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="font-display text-[19px] font-bold tracking-tight text-foreground">FindMe</span>
    </span>
  );
}

/** Official School 115 emblem (public/brand). Decorative next to text that names the school. */
export function SchoolEmblem({ className }: { className?: string }) {
  return <img src="/brand/school-115.png" alt="" width={146} height={146} className={cx('size-8 rounded-full', className)} />;
}

function LangSwitch({ className }: { className?: string }) {
  const { lang, t } = useLang();
  const opts: Lang[] = ['ru', 'kk'];
  return (
    <div role="group" aria-label={t('nav.language')} className={cx('inline-flex rounded-full bg-surface p-0.5 text-[13px] font-semibold', className)}>
      {opts.map((l) => (
        <button key={l} type="button" onClick={() => setLang(l)} aria-pressed={lang === l}
          className={cx('h-8 rounded-full px-3 uppercase transition-colors', lang === l ? 'bg-background text-foreground shadow-sm' : 'text-muted hover:text-foreground')}>
          {l === 'ru' ? 'РУС' : 'ҚАЗ'}
        </button>
      ))}
    </div>
  );
}

const MAIN_NAV = [
  { to: '/catalog', key: 'nav.catalog' }, { to: '/report/lost', key: 'nav.lost' }, { to: '/report/found', key: 'nav.found' },
  { to: '/track', key: 'nav.track' }, { to: '/assistant', key: 'nav.assistant' },
] as const;
const MORE_NAV = [
  { to: '/point', key: 'nav.point' }, { to: '/tags', key: 'nav.tags' }, { to: '/impact', key: 'nav.impact' },
  { to: '/assistant', key: 'nav.assistant' }, { to: '/report/found', key: 'nav.found' }, { to: '/about', key: 'nav.about' },
  { to: '/privacy', key: 'nav.privacy' },
] as const;

function Header() {
  const { t } = useLang();
  return (
    <header className="glass sticky top-0 z-40 border-b border-border/70">
      <div className="container-page flex h-16 items-center gap-6">
        <Link to="/" aria-label="FindMe" className="flex items-center gap-3 rounded-md">
          <Logo />
          <span className="hidden h-6 w-px bg-border sm:block" aria-hidden />
          <SchoolEmblem className="hidden sm:block" />
        </Link>
        <nav aria-label={t('nav.menu')} className="hidden flex-1 items-center gap-1 lg:flex">
          {MAIN_NAV.map((n) => (
            <Link key={n.to} to={n.to} className="rounded-full px-3 py-2 text-[15px] text-muted transition-colors hover:text-foreground"
              activeProps={{ className: '!text-foreground font-medium bg-surface' }}>
              {t(n.key)}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Link to="/admin" className="hidden rounded-full px-3 py-2 text-sm text-muted transition-colors hover:bg-surface hover:text-foreground md:inline-flex">{t('nav.admin')}</Link>
          <LangSwitch />
          <MoreSheet trigger={
            <button type="button" className="hidden size-10 items-center justify-center rounded-full text-foreground hover:bg-surface lg:inline-flex" aria-label={t('nav.menu')}>
              <Menu className="size-5" aria-hidden />
            </button>
          } />
        </div>
      </div>
    </header>
  );
}

function MoreSheet({ trigger }: { trigger: ReactNode }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-navy/30 backdrop-blur-[2px] data-[state=open]:animate-in" />
        <Dialog.Content className="fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto rounded-t-[20px] bg-white p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] shadow-[var(--shadow-float)] focus:outline-none lg:inset-x-auto lg:bottom-auto lg:right-4 lg:top-4 lg:w-80 lg:rounded-[var(--radius-sheet)]">
          <div className="flex items-center justify-between">
            <Dialog.Title className="text-lg font-semibold">{t('nav.menu')}</Dialog.Title>
            <Dialog.Close className="inline-flex size-10 items-center justify-center rounded-full hover:bg-surface" aria-label={t('nav.close')}>
              <X className="size-5" aria-hidden />
            </Dialog.Close>
          </div>
          <Dialog.Description className="sr-only">FindMe</Dialog.Description>
          <nav className="mt-2 grid">
            {MORE_NAV.map((n) => (
              <Link key={n.key} to={n.to} onClick={() => setOpen(false)} className="rounded-[var(--radius-card)] px-3 py-3 text-[16px] hover:bg-surface"
                activeProps={{ className: 'text-primary font-medium' }}>
                {t(n.key)}
              </Link>
            ))}
            <Link to="/admin" onClick={() => setOpen(false)} className="mt-2 border-t border-border px-3 pt-4 text-sm text-muted hover:text-foreground">{t('nav.admin')}</Link>
          </nav>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function TabBar() {
  const { t } = useLang();
  const tab = 'flex flex-1 flex-col items-center justify-center gap-0.5 pt-2 pb-1 text-[11px] font-medium text-muted';
  const active = { className: '!text-primary' };
  return (
    <nav aria-label={t('nav.menu')} className="fixed inset-x-0 bottom-0 z-40 bg-background border-t border-border/70 pb-[env(safe-area-inset-bottom)] lg:hidden">
      <div className="flex h-16">
        <Link to="/" className={tab} activeProps={active} activeOptions={{ exact: true }}><Home className="size-[22px]" aria-hidden />{t('nav.home')}</Link>
        <Link to="/catalog" className={tab} activeProps={active}><LayoutGrid className="size-[22px]" aria-hidden />{t('nav.catalog')}</Link>
        <Link to="/report/lost" className={tab} activeProps={active}><PlusCircle className="size-[22px]" aria-hidden />{t('nav.lost')}</Link>
        <Link to="/track" className={tab} activeProps={active}><Ticket className="size-[22px]" aria-hidden />{t('nav.track')}</Link>
        <MoreSheet trigger={<button type="button" className={tab}><Menu className="size-[22px]" aria-hidden />{t('nav.more')}</button>} />
      </div>
    </nav>
  );
}

const FOOTER_A = [['/catalog', 'nav.catalog'], ['/report/lost', 'nav.lost'], ['/report/found', 'nav.found'], ['/track', 'nav.track'], ['/tags', 'nav.tags']] as const;
const FOOTER_B = [['/point', 'nav.point'], ['/impact', 'nav.impact'], ['/about', 'nav.about'], ['/privacy', 'nav.privacy'], ['/admin', 'nav.admin']] as const;

function Footer() {
  const { t, lang } = useLang();
  const { data } = useConfig();
  const school = (lang === 'kk' ? data?.school.school_name_kk : data?.school.school_name_ru) || t('footer.rights');
  return (
    <footer className="mt-24 border-t border-border bg-surface pb-24 lg:pb-0">
      <div className="container-page grid gap-8 py-10 sm:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-4 font-display text-xl font-semibold tracking-tight">{t('brand.slogan')}</p>
          <div className="mt-5 flex items-center gap-3">
            <SchoolEmblem className="size-11" />
            <div>
              <p className="text-sm font-medium">{school}</p>
              <p className="text-sm text-muted">{t('footer.source')}</p>
            </div>
          </div>
        </div>
        <nav className="grid content-start gap-2 text-sm">
          {FOOTER_A.map(([to, key]) => <Link key={to} to={to} className="text-muted hover:text-foreground">{t(key)}</Link>)}
        </nav>
        <nav className="grid content-start gap-2 text-sm">
          {FOOTER_B.map(([to, key]) => <Link key={to} to={to} className="text-muted hover:text-foreground">{t(key)}</Link>)}
        </nav>
      </div>
    </footer>
  );
}

function DemoBanner() {
  const { t } = useLang();
  const { data } = useConfig();
  if (!data?.demo) return null;
  return <div className="bg-warning-soft px-4 py-2 text-center text-[13px] font-medium text-warning">{t('common.demoBanner')}</div>;
}

export function PublicLayout(): React.JSX.Element {
  const { t } = useLang();
  const path = useRouterState({ select: (s) => s.location.pathname });
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-2">{t('nav.skip')}</a>
      <DemoBanner />
      <Header />
      <main id="main" key={path.split('/')[1]} className="min-h-[60dvh]">
        <Outlet />
      </main>
      <Footer />
      <TabBar />
    </>
  );
}

