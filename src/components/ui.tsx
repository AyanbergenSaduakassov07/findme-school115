import { Link, type LinkProps } from '@tanstack/react-router';
import { AlertCircle, CheckCircle2, Info, Loader2 } from 'lucide-react';
import { forwardRef, useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'navy';
type Size = 'sm' | 'md' | 'lg';
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-primary text-white hover:bg-primary-hover',
  secondary: 'bg-white text-foreground border border-border shadow-[var(--shadow-card)] hover:border-border-strong hover:bg-surface',
  ghost: 'text-foreground hover:bg-surface',
  danger: 'bg-destructive text-white hover:brightness-95',
  navy: 'bg-navy text-white hover:bg-primary-hover',
};
const SIZES: Record<Size, string> = { sm: 'h-9 px-3 text-sm gap-1.5', md: 'h-11 px-5 text-[15px] gap-2', lg: 'h-13 px-7 text-base gap-2' };
export const buttonClass = (variant: Variant = 'primary', size: Size = 'md', extra?: string) =>
  cx('inline-flex items-center justify-center rounded-[var(--radius-control)] font-medium whitespace-nowrap select-none',
    'transition-[background-color,transform,filter] duration-150 ease-[var(--ease-out-soft)] active:scale-[.98]',
    'disabled:opacity-50 disabled:pointer-events-none', VARIANTS[variant], SIZES[size], extra);

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> { variant?: Variant; size?: Size; loading?: boolean }
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(({ variant, size, loading, className, children, disabled, ...rest }, ref) => (
  <button ref={ref} className={buttonClass(variant, size, className)} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
    {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
    {children}
  </button>
));
Button.displayName = 'Button';

export function ButtonLink({ variant, size, className, ...rest }: LinkProps & { variant?: Variant; size?: Size; className?: string; children?: ReactNode }) {
  return <Link className={buttonClass(variant, size, className)} {...rest} />;
}

const control = 'w-full rounded-[var(--radius-card)] border border-border bg-white px-3.5 text-[15px] text-foreground placeholder:text-muted/80 transition-colors hover:border-border-strong focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 aria-[invalid=true]:border-destructive';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => (
  <input ref={ref} className={cx(control, 'h-11', className)} {...p} />
));
Input.displayName = 'Input';
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => (
  <textarea ref={ref} className={cx(control, 'min-h-28 py-3 leading-relaxed', className)} {...p} />
));
Textarea.displayName = 'Textarea';
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(({ className, ...p }, ref) => (
  <select ref={ref} className={cx(control, 'h-11 appearance-none bg-[url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2716%27 height=%2716%27 fill=%27none%27 stroke=%27%235C625D%27 stroke-width=%272%27%3E%3Cpath d=%27m4 6 4 4 4-4%27/%3E%3C/svg%3E")] bg-[right_12px_center] bg-no-repeat pr-10', className)} {...p} />
));
Select.displayName = 'Select';

/** Label + control + hint/error wiring with aria-describedby. */
export function Field({ label, hint, error, optional, children }: {
  label: string; hint?: string; error?: string; optional?: string;
  children: (props: { id: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }) => ReactNode;
}) {
  const id = useId();
  const describedBy = error ? `${id}-err` : hint ? `${id}-hint` : undefined;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="flex items-baseline gap-2 text-sm font-medium">
        {label}
        {optional && <span className="text-xs font-normal text-muted">{optional}</span>}
      </label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy })}
      {error ? <p id={`${id}-err`} className="text-sm text-destructive">{error}</p> : hint ? <p id={`${id}-hint`} className="text-sm text-muted">{hint}</p> : null}
    </div>
  );
}

const STATUS_TONE: Record<string, string> = {
  in_storage: 'bg-accent', open: 'bg-accent', suggested: 'bg-accent', approved: 'bg-success', returned: 'bg-success', completed: 'bg-success',
  resolved: 'bg-success', confirmed: 'bg-success', matched: 'bg-success', reserved: 'bg-warning', pending: 'bg-warning', draft: 'bg-muted',
  rejected: 'bg-destructive', cancelled: 'bg-muted', closed: 'bg-muted', archived: 'bg-muted', dismissed: 'bg-muted',
};
export function StatusDot({ status, label, className }: { status: string; label: string; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 text-sm', className)}>
      <span className={cx('size-2 shrink-0 rounded-full', STATUS_TONE[status] ?? 'bg-muted')} aria-hidden />
      {label}
    </span>
  );
}

export function CodeTag({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx('font-mono text-[13px] tracking-tight text-muted', className)}>{children}</span>;
}

export function DemoBadge({ label }: { label: string }) {
  return <span className="rounded-[4px] bg-warning-soft px-1.5 py-0.5 text-[11px] font-semibold tracking-wide text-warning">{label}</span>;
}

export const Skeleton = ({ className }: { className?: string }) => <div className={cx('animate-pulse rounded-[var(--radius-card)] bg-surface', className)} aria-hidden />;

export function Alert({ tone = 'info', children, className }: { tone?: 'info' | 'error' | 'success' | 'warning'; children: ReactNode; className?: string }) {
  const map = {
    info: ['bg-surface text-foreground', Info], error: ['bg-destructive-soft text-destructive', AlertCircle],
    success: ['bg-success-soft text-success', CheckCircle2], warning: ['bg-warning-soft text-warning', AlertCircle],
  } as const;
  const [cls, Icon] = map[tone];
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cx('flex gap-2.5 rounded-[var(--radius-card)] px-4 py-3 text-sm', cls, className)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function EmptyState({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-[var(--radius-sheet)] bg-surface px-6 py-14 text-center">
      {icon && <div className="mb-4 text-muted">{icon}</div>}
      <h2 className="text-xl font-semibold">{title}</h2>
      {text && <p className="mt-2 max-w-md text-muted">{text}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, lead, children }: { title: string; lead?: string; children?: ReactNode }) {
  return (
    <header className="pb-8 pt-10 sm:pt-14">
      <h1 className="text-[32px] font-bold sm:text-[44px]">{title}</h1>
      {lead && <p className="mt-3 max-w-2xl text-lg text-muted">{lead}</p>}
      {children}
    </header>
  );
}
