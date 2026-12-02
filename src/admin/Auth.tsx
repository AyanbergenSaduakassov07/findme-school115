import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Logo, SchoolEmblem } from '@/components/Layout';
import { Alert, Button, Field, Input } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { ErrorLine, Loading } from './lib';

const MIN_PASSWORD = 12;

function Card({ title, lead, children }: { title: string; lead: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-surface px-4 py-10">
      <div className="w-full max-w-sm rounded-[var(--radius-sheet)] border border-border bg-white p-7 shadow-[var(--shadow-float)]">
        <div className="flex items-center gap-3"><Logo /><SchoolEmblem /></div>
        <h1 className="mt-6 text-2xl font-bold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-muted">{lead}</p>
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}

function LoginForm() {
  const qc = useQueryClient();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const login = useMutation({
    mutationFn: () => api.post('/api/auth/login', { username, password }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'me'] }),
  });
  const submit = (e: FormEvent) => { e.preventDefault(); login.mutate(); };
  const wrong = login.error instanceof ApiError && login.error.status === 401;
  return (
    <Card title="Вход" lead="Только для сотрудников бюро находок. Ученикам вход не нужен: искать вещи и подавать заявки можно на главной странице.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Логин">{(p) => <Input {...p} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required minLength={3} />}</Field>
        <Field label="Пароль">{(p) => <Input {...p} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />}</Field>
        {wrong ? <Alert tone="error">Неверный логин или пароль.</Alert> : <ErrorLine error={login.error} />}
        <Button type="submit" className="w-full" loading={login.isPending}>Войти</Button>
      </form>
    </Card>
  );
}

function BootstrapForm() {
  const qc = useQueryClient();
  const [form, setForm] = useState({ bootstrapToken: '', username: '', password: '', confirm: '' });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });
  const mismatch = form.confirm !== '' && form.confirm !== form.password;
  const create = useMutation({
    // Bootstrap creates the account but sets no session cookie, so log in right after.
    mutationFn: async () => {
      await api.post('/api/auth/bootstrap', { bootstrapToken: form.bootstrapToken, username: form.username, password: form.password });
      await api.post('/api/auth/login', { username: form.username, password: form.password });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin'] }),
  });
  const submit = (e: FormEvent) => { e.preventDefault(); if (!mismatch) create.mutate(); };
  return (
    <Card title="Первый администратор" lead="Одноразовая настройка. Код настройки задаётся секретом ADMIN_BOOTSTRAP_TOKEN на сервере и после создания учётной записи больше не работает.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Код настройки">{(p) => <Input {...p} type="password" value={form.bootstrapToken} onChange={set('bootstrapToken')} autoComplete="off" required minLength={16} />}</Field>
        <Field label="Логин" hint="Латиница, цифры, точка, дефис.">{(p) => <Input {...p} value={form.username} onChange={set('username')} autoComplete="username" required minLength={3} pattern="[a-zA-Z0-9_.\-]+" />}</Field>
        <Field label="Пароль" hint={`Не короче ${MIN_PASSWORD} символов.`}>{(p) => <Input {...p} type="password" value={form.password} onChange={set('password')} autoComplete="new-password" required minLength={MIN_PASSWORD} />}</Field>
        <Field label="Повторите пароль" error={mismatch ? 'Пароли не совпадают.' : undefined}>{(p) => <Input {...p} type="password" value={form.confirm} onChange={set('confirm')} autoComplete="new-password" required />}</Field>
        <ErrorLine error={create.error} />
        <Button type="submit" className="w-full" loading={create.isPending} disabled={mismatch}>Создать администратора</Button>
      </form>
    </Card>
  );
}

export function AuthScreen(): React.JSX.Element {
  const boot = useQuery({ queryKey: ['admin', 'bootstrap'], queryFn: () => api.get<{ available: boolean }>('/api/auth/bootstrap') });
  if (boot.isPending) return <Loading />;
  return boot.data?.available ? <BootstrapForm /> : <LoginForm />;
}
