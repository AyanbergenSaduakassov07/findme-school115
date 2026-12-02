import { Link } from '@tanstack/react-router';
import { Download, ShieldAlert } from 'lucide-react';
import QRCode from 'qrcode';
import { useLang } from '@/lib/i18n';
import { Button, buttonClass } from './ui';
import { CopyButton, cssColor, QrImage } from './widgets';

export const TRACK_QR_PREFIX = 'FINDME-TRACK:';
export { formatToken } from '@shared/tokens';
import { formatToken } from '@shared/tokens';

/** Draws token + QR onto a canvas and downloads a PNG so the user can keep it in their gallery. */
async function saveTokenImage(token: string, heading: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 900;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 720, 900);
  ctx.fillStyle = cssColor('primary', '#1d5234');
  ctx.font = '700 40px Manrope Variable, sans-serif';
  ctx.fillText('FindMe', 60, 100);
  ctx.fillStyle = cssColor('muted', '#5c625d');
  ctx.font = '500 26px Inter Variable, sans-serif';
  ctx.fillText(heading, 60, 150);
  const qr = new Image();
  qr.src = await QRCode.toDataURL(TRACK_QR_PREFIX + token, { width: 480, margin: 1, color: { dark: cssColor('navy', '#0f2a1c'), light: '#ffffff' } });
  await qr.decode();
  ctx.drawImage(qr, 120, 200, 480, 480);
  ctx.fillStyle = cssColor('foreground', '#14171a');
  ctx.font = '600 38px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(formatToken(token), 360, 770);
  const a = document.createElement('a');
  a.href = canvas.toDataURL('image/png');
  a.download = `findme-${token.slice(0, 5)}.png`;
  a.click();
}

export function TokenReveal({ token, title, text }: { token: string; title: string; text: string }) {
  const { t } = useLang();
  const pretty = formatToken(token);
  return (
    <section className="mx-auto max-w-xl rounded-[var(--radius-sheet)] border border-border bg-white p-6 shadow-[var(--shadow-float)] sm:p-8" aria-live="polite">
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="mt-2 text-muted">{text}</p>
      <div className="mt-6 rounded-[var(--radius-card)] bg-soft p-5 text-center">
        <p className="text-sm font-medium text-primary">{t('report.tokenTitle')}</p>
        <p className="mt-2 select-all break-all font-mono text-[22px] font-semibold tracking-wide sm:text-2xl">{pretty}</p>
        <div className="mt-4 flex justify-center">
          <QrImage value={TRACK_QR_PREFIX + token} size={148} label={t('report.tokenTitle')} />
        </div>
      </div>
      <div className="mt-4 flex gap-2.5 rounded-[var(--radius-card)] bg-warning-soft px-4 py-3 text-sm text-warning" role="note">
        <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
        {t('report.tokenWarning')}
      </div>
      <div className="mt-6 flex flex-wrap gap-2">
        <CopyButton text={pretty} />
        <Button type="button" variant="secondary" size="sm" onClick={() => void saveTokenImage(token, title)}>
          <Download className="size-4" aria-hidden />{t('report.saveImage')}
        </Button>
        <Link to="/track" state={{ token } as never} className={buttonClass('primary', 'sm', 'ml-auto')}>{t('report.openTrack')}</Link>
      </div>
    </section>
  );
}
