import i18n from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';
import { COLOR_LABELS } from '@shared/labels';
import type { Color } from '@shared/constants';
import { DISPLAY_TZ } from '@shared/constants';
import kk from '@/locales/kk';
import ru from '@/locales/ru';
import type { RefEntry } from './types';

export type Lang = 'ru' | 'kk';
const KEY = 'findme.lang';

const stored = (): Lang | null => {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'ru' || v === 'kk' ? v : null;
  } catch {
    return null;
  }
};
const initial: Lang = stored() ?? (navigator.language.toLowerCase().startsWith('kk') ? 'kk' : 'ru');

void i18n.use(initReactI18next).init({
  resources: { ru: { translation: ru }, kk: { translation: kk } },
  lng: initial,
  fallbackLng: 'ru',
  interpolation: { escapeValue: false },
  returnNull: false,
});
document.documentElement.lang = initial;

export function setLang(lang: Lang) {
  void i18n.changeLanguage(lang);
  document.documentElement.lang = lang;
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    // Storage unavailable (private mode): language still switches for this session.
  }
}

export function useLang() {
  const { t, i18n: inst } = useTranslation();
  const lang = (inst.language === 'kk' ? 'kk' : 'ru') as Lang;
  const locale = lang === 'kk' ? 'kk-KZ' : 'ru-RU';
  return {
    t,
    lang,
    name: (e: Pick<RefEntry, 'nameRu' | 'nameKk'> | undefined | null) => (e ? (lang === 'kk' ? e.nameKk : e.nameRu) : ''),
    color: (c: Color | string) => COLOR_LABELS[c as Color]?.[lang] ?? c,
    date: (iso: string | null | undefined) => {
      if (!iso) return '';
      const d = iso.length === 10 ? new Date(`${iso}T12:00:00Z`) : new Date(iso);
      return d.toLocaleDateString(locale, { day: 'numeric', month: 'long', timeZone: DISPLAY_TZ });
    },
    dateTime: (iso: string) => new Date(iso).toLocaleString(locale, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: DISPLAY_TZ }),
    num: (n: number) => n.toLocaleString(locale),
    title: (item: { titleRu: string; titleKk: string }) => (lang === 'kk' && item.titleKk ? item.titleKk : item.titleRu),
  };
}

export default i18n;
