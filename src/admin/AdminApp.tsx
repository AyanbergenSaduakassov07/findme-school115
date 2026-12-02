import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Archive, BarChart3, FileSearch, Inbox, LayoutDashboard, LogOut, PackageCheck, ScrollText, Settings, Sparkles, Warehouse } from 'lucide-react';
import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react';
import { Logo, SchoolEmblem } from '@/components/Layout';
import { cx } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { AuthScreen } from './Auth';
import { Loading } from './lib';

const SECTIONS: { id: string; label: string; icon: ComponentType<{ className?: string }>; load: () => Promise<{ default: ComponentType }> }[] = [
  { id: 'dashboard', label: 'Сводка', icon: LayoutDashboard, load: () => import('./Dashboard') },
  { id: 'inventory', label: 'Вещи', icon: Archive, load: () => import('./Inventory') },
  { id: 'found', label: 'Сдали находку', icon: Inbox, load: () => import('./Reports').then((m) => ({ default: m.FoundReports })) },
  { id: 'lost', label: 'Потеряли', icon: FileSearch, load: () => import('./Reports').then((m) => ({ default: m.LostReports })) },
  { id: 'claims', label: 'Заявки и выдача', icon: PackageCheck, load: () => import('./Claims') },
  { id: 'matches', label: 'Совпадения', icon: Sparkles, load: () => import('./Matches') },
  { id: 'storage', label: 'Хранение', icon: Warehouse, load: () => import('./System').then((m) => ({ default: m.Storage })) },
  { id: 'analytics', label: 'Аналитика', icon: BarChart3, load: () => import('./Dashboard').then((m) => ({ default: m.Analytics })) },
  { id: 'settings', label: 'Настройки', icon: Settings, load: () => import('./System').then((m) => ({ default: m.SettingsSection })) },
  { id: 'audit', label: 'Журнал', icon: ScrollText, load: () => import('./System').then((m) => ({ default: m.Audit })) },
];
const LAZY = Object.fromEntries(SECTIONS.map((s) => [s.id, lazy(s.load)]));

const readHash = () => {
  const h = window.location.hash.slice(1);
  return SECTIONS.some((s) => s.id === h) ? h : 'dashboard';
};

function useHashSection(): [string, (id: string) => void] {
  const [section, setSection] = useState(readHash);
  useEffect(() => {
    const on = () => setSection(readHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return [section, (id) => { window.location.hash = id; }];
}

function Shell({ username }: { username: string }) {
  const [section, go] = useHashSection();
  const qc = useQueryClient();
  const Section = LAZY[section]!;
  const logout = async () => {
    await api.post('/api/auth/logout').catch(() => undefined);
    qc.setQueryData(['admin', 'me'], null); // notify the observer so the login screen replaces the shell
    qc.clear();
  };
  useEffect(() => { document.title = `${SECTIONS.find((s) => s.id === section)?.label} · FindMe Admin`; }, [section]);

  return (
    <div className="min-h-dvh bg-background lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="bg-navy text-white lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto">
        <div className="flex items-center justify-between gap-3 px-4 py-4 lg:block lg:px-5 lg:py-6">
          <Link to="/" className="flex items-center gap-2.5 [&_span]:!text-white" aria-label="FindMe — на сайт"><Logo /><SchoolEmblem className="size-7" /></Link>
          <p className="text-xs text-white/60 lg:mt-3">Панель бюро находок</p>
        </div>
        <nav aria-label="Разделы" className="flex gap-1 overflow-x-auto px-3 pb-3 lg:grid lg:overflow-visible lg:pb-6">
          {SECTIONS.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" onClick={() => go(id)} aria-current={section === id ? 'page' : undefined}
              className={cx('flex h-10 shrink-0 items-center gap-2.5 rounded-[10px] px-3 text-left text-sm transition-colors',
                section === id ? 'bg-white text-navy font-semibold' : 'text-white/80 hover:bg-white/10 hover:text-white')}>
              <Icon className="size-4" aria-hidden />{label}
            </button>
          ))}
        </nav>
        <div className="hidden border-t border-white/10 px-5 py-4 text-sm lg:block">
          <p className="text-white/60">Вы вошли как</p>
          <p className="font-medium">{username}</p>
          <button type="button" onClick={logout} className="mt-3 inline-flex items-center gap-2 text-white/80 hover:text-white"><LogOut className="size-4" aria-hidden />Выйти</button>
        </div>
      </aside>
      <main className="min-w-0 px-4 py-6 sm:px-8 lg:py-10">
        <div className="mb-4 flex justify-end lg:hidden">
          <button type="button" onClick={logout} className="inline-flex items-center gap-2 text-sm text-muted"><LogOut className="size-4" aria-hidden />Выйти ({username})</button>
        </div>
        <div className="mx-auto max-w-6xl">
          <Suspense fallback={<Loading />}><Section /></Suspense>
        </div>
      </main>
    </div>
  );
}

export default function AdminApp(): React.JSX.Element {
  const me = useQuery({
    queryKey: ['admin', 'me'],
    queryFn: () => api.get<{ admin: { id: number; username: string } }>('/api/auth/me'),
    retry: false,
  });
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots'; meta.content = 'noindex';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);
  if (me.isPending) return <Loading />;
  if (me.isError && !(me.error instanceof ApiError && me.error.status === 401)) {
    return <p className="p-10 text-center text-destructive" role="alert">Не удалось связаться с сервером. Обновите страницу.</p>;
  }
  if (me.isError || !me.data) return <AuthScreen />;
  return <Shell username={me.data.admin.username} />;
}

