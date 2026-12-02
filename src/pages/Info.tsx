import { Clock, MapPin, QrCode, SearchX, ShieldCheck } from 'lucide-react';
import { ButtonLink, buttonClass, PageHeader } from '@/components/ui';
import { QrImage } from '@/components/widgets';
import { useConfig } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';

function useSchool() {
  const { t, lang } = useLang();
  const { data } = useConfig();
  const s = data?.school ?? {};
  return (key: string) => s[`${key}_${lang}`] || s[key] || t('common.notSet');
}

export function PointPage(): React.JSX.Element {
  const { t } = useLang();
  const school = useSchool();
  const rows = [
    { icon: MapPin, label: t('point.where'), value: school('point_location') },
    { icon: Clock, label: t('point.hours'), value: school('point_hours') },
    { icon: MapPin, label: t('point.address'), value: school('address') },
  ];
  return (
    <div className="container-page max-w-3xl">
      <PageHeader title={t('point.title')} lead={t('point.lead')} />
      <dl className="divide-y divide-border rounded-[var(--radius-sheet)] border border-border">
        {rows.map(({ icon: Icon, label, value }) => (
          <div key={label} className="flex gap-4 p-5">
            <Icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
            <div><dt className="text-sm text-muted">{label}</dt><dd className="mt-0.5 text-[17px] font-medium">{value}</dd></div>
          </div>
        ))}
      </dl>
      <section className="mt-10">
        <h2 className="flex items-center gap-2 text-xl font-bold"><QrCode className="size-5 text-primary" aria-hidden />{t('point.bring')}</h2>
        <p className="mt-2 text-[17px]">{t('point.bringText')}</p>
      </section>
      <section className="mt-10">
        <h2 className="text-xl font-bold">{t('point.rules')}</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-[17px]">{(['rule1', 'rule2', 'rule3'] as const).map((k) => <li key={k}>{t(`point.${k}`)}</li>)}</ul>
      </section>
      <div className="mt-10 flex items-center gap-4 rounded-[var(--radius-sheet)] bg-surface p-5">
        <QrImage value={window.location.origin} size={96} label="FindMe" />
        <p className="text-sm text-muted">{window.location.host}</p>
      </div>
    </div>
  );
}

export function AboutPage(): React.JSX.Element {
  const { t } = useLang();
  const blocks = [['problemT', 'problem'], ['solutionT', 'solution']] as const;
  return (
    <div className="container-page max-w-3xl">
      <PageHeader title={t('about.title')} lead={t('about.lead')} />
      {blocks.map(([h, p]) => (
        <section key={h} className="mt-8"><h2 className="text-xl font-bold">{t(`about.${h}`)}</h2><p className="mt-2 text-[17px] leading-relaxed">{t(`about.${p}`)}</p></section>
      ))}
      <section className="mt-8">
        <h2 className="text-xl font-bold">{t('about.principlesT')}</h2>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {(['p1', 'p2', 'p3', 'p4'] as const).map((k) => (
            <li key={k} className="flex gap-3 rounded-[var(--radius-card)] bg-surface p-4"><ShieldCheck className="size-5 shrink-0 text-primary" aria-hidden />{t(`about.${k}`)}</li>
          ))}
        </ul>
      </section>
      <p className="mt-12 text-center font-display text-lg font-bold text-primary">{t('brand.slogan')}</p>
      <p className="mt-1 text-center text-sm text-muted">{t('brand.madeBy')}</p>
    </div>
  );
}

export function PrivacyPage(): React.JSX.Element {
  const { t } = useLang();
  const { data } = useConfig();
  const days = data?.school.retention_days_reports || '180';
  const blocks = ['collect', 'private', 'ai', 'retention', 'security', 'contact'] as const;
  return (
    <div className="container-page max-w-3xl">
      <PageHeader title={t('privacy.title')} lead={t('privacy.lead')} />
      {blocks.map((k) => (
        <section key={k} className="mt-8"><h2 className="text-xl font-bold">{t(`privacy.${k}T`)}</h2><p className="mt-2 text-[17px] leading-relaxed">{t(`privacy.${k}`, { days })}</p></section>
      ))}
    </div>
  );
}

const RELOAD_FLAG = 'findme-chunk-reload';

/** After a deploy, open tabs request chunks that no longer exist: reload once to fetch the new build. */
export function ErrorPage({ error }: { error: unknown }): React.JSX.Element {
  const { t } = useLang();
  const staleChunk = error instanceof TypeError && /dynamically imported module|module script/i.test(error.message);
  let reloading = false;
  try {
    if (staleChunk && !sessionStorage.getItem(RELOAD_FLAG)) {
      sessionStorage.setItem(RELOAD_FLAG, '1');
      location.reload();
      reloading = true;
    } else sessionStorage.removeItem(RELOAD_FLAG);
  } catch { /* storage blocked: fall through to the message */ }
  if (reloading) return <></>;
  return (
    <div className="container-page flex flex-col items-center pt-20 text-center">
      <SearchX className="size-12 text-muted" aria-hidden />
      <h1 className="mt-5 text-[26px] font-bold">{t('errors.generic')}</h1>
      <button type="button" onClick={() => location.reload()} className={buttonClass('primary', 'md', 'mt-8')}>{t('errors.reload')}</button>
    </div>
  );
}

export function NotFoundPage(): React.JSX.Element {
  const { t } = useLang();
  return (
    <div className="container-page flex flex-col items-center pt-20 text-center">
      <SearchX className="size-12 text-muted" aria-hidden />
      <h1 className="mt-5 text-[30px] font-bold">{t('errors.pageNotFound')}</h1>
      <ButtonLink to="/" className="mt-8">{t('nav.home')}</ButtonLink>
    </div>
  );
}
