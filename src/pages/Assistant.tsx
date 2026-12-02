import { useMutation } from '@tanstack/react-query';
import { MessageCircle, RotateCcw, Send } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { TEXT_LIMITS } from '@shared/constants';
import { Alert, Button, cx, PageHeader } from '@/components/ui';
import { ItemCard } from '@/components/widgets';
import { api } from '@/lib/api';
import { useErrorText } from '@/lib/hooks';
import { useLang } from '@/lib/i18n';
import type { PublicItem } from '@/lib/types';

interface Msg { role: 'user' | 'assistant'; content: string; items?: PublicItem[]; mode?: 'ai' | 'basic' }
export interface AssistantReply { mode: 'ai' | 'basic'; reply: string; items: PublicItem[] }

export default function AssistantPage(): React.JSX.Element {
  const { t, lang } = useLang();
  const errorText = useErrorText();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const end = useRef<HTMLDivElement>(null);
  const chat = useMutation({
    mutationFn: (history: Msg[]) => api.post<AssistantReply>('/api/public/assistant', {
      lang, messages: history.slice(-TEXT_LIMITS.chatHistory).map(({ role, content }) => ({ role, content })),
    }),
    onSuccess: (r) => setMsgs((m) => [...m, { role: 'assistant', content: r.reply, items: r.items, mode: r.mode }]),
  });
  useEffect(() => end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }), [msgs, chat.isPending]);

  const ask = (text: string) => {
    const content = text.trim().slice(0, TEXT_LIMITS.chatMessage);
    if (!content || chat.isPending) return;
    const next = [...msgs, { role: 'user' as const, content }];
    setMsgs(next);
    setInput('');
    chat.mutate(next);
  };
  const submit = (e: FormEvent) => { e.preventDefault(); ask(input); };
  const suggestions = [t('assistant.suggest1'), t('assistant.suggest2'), t('assistant.suggest3'), t('assistant.suggest4')];

  return (
    <div className="container-page flex max-w-3xl flex-col">
      <PageHeader title={t('assistant.title')} lead={t('assistant.lead')}>
        {msgs.length > 0 && <Button variant="ghost" size="sm" className="mt-3" onClick={() => { setMsgs([]); chat.reset(); }}><RotateCcw className="size-4" aria-hidden />{t('assistant.newChat')}</Button>}
      </PageHeader>

      <div className="space-y-5" role="log" aria-live="polite">
        {msgs.length === 0 && (
          <div className="flex flex-wrap gap-2">
            {suggestions.map((s) => <button key={s} type="button" onClick={() => ask(s)} className="rounded-full border border-border px-4 py-2 text-[15px] transition-colors hover:border-primary hover:bg-soft">{s}</button>)}
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={cx('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
            <div className={cx('max-w-[85%]', m.role === 'user' && 'rounded-2xl rounded-br-md bg-navy px-4 py-2.5 text-white')}>
              <span className="sr-only">{m.role === 'user' ? t('assistant.you') : t('assistant.bot')}: </span>
              {m.role === 'assistant' && (
                <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted"><MessageCircle className="size-3.5 text-primary" aria-hidden />{m.mode === 'basic' ? t('assistant.modeBasic') : t('assistant.modeAi')}</p>
              )}
              {m.mode === 'basic' && <p className="mb-2 text-sm text-muted">{t('assistant.basicNote')}</p>}
              <p className="whitespace-pre-line text-[16px] leading-relaxed">{m.content}</p>
              {m.items && m.items.length > 0 && <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">{m.items.slice(0, 6).map((it) => <ItemCard key={it.code} item={it} />)}</div>}
            </div>
          </div>
        ))}
        {chat.isPending && <p className="animate-pulse text-muted">{t('assistant.thinking')}</p>}
        {chat.isError && <Alert tone="error">{errorText(chat.error)}</Alert>}
        <div ref={end} />
      </div>

      <form onSubmit={submit} className="sticky bottom-20 mt-8 flex gap-2 rounded-full border border-border bg-white p-1.5 pl-5 shadow-[var(--shadow-float)] focus-within:border-primary md:bottom-6">
        <label htmlFor="ask" className="sr-only">{t('assistant.placeholder')}</label>
        <input id="ask" value={input} onChange={(e) => setInput(e.target.value)} placeholder={t('assistant.placeholder')} maxLength={TEXT_LIMITS.chatMessage} autoComplete="off"
          className="h-11 min-w-0 flex-1 bg-transparent text-[16px] focus:outline-none" />
        <button type="submit" disabled={!input.trim() || chat.isPending} aria-label={t('assistant.send')}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-white transition-colors hover:bg-primary-hover disabled:opacity-40">
          <Send className="size-[18px]" aria-hidden />
        </button>
      </form>
      <p className="mt-2 text-center text-xs text-muted">{t('assistant.disclaimer')}</p>
    </div>
  );
}
