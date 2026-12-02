import { useQuery } from '@tanstack/react-query';
import { api, ApiError } from './api';
import { useLang } from './i18n';
import type { PublicConfig, PublicStats } from './types';

export const useConfig = () => useQuery({ queryKey: ['config'], queryFn: () => api.get<PublicConfig>('/api/public/config'), staleTime: 5 * 60_000 });
export const useStats = () => useQuery({ queryKey: ['stats'], queryFn: () => api.get<PublicStats>('/api/public/stats'), staleTime: 60_000 });

/** Map an API error to a translated, user-facing message. */
export function useErrorText() {
  const { t } = useLang();
  return (e: unknown): string => {
    if (!(e instanceof Error)) return t('errors.generic');
    if (e instanceof ApiError) {
      if (e.status === 0) return t('errors.network');
      if (e.status === 429) return t('errors.rate_limited');
      if (e.status === 401) return t('errors.unauthorized');
      if (e.status === 422) return e.code === 'image_has_metadata' ? t('errors.image_has_metadata') : e.code === 'invalid_token' ? t('errors.invalid_token') : t('errors.validation');
      if (e.status === 413) return t('errors.file_too_large');
      if (e.status === 415) return t('errors.unsupported_type');
      if (e.status === 507) return t('errors.storage_full');
      const known = `errors.${e.code}`;
      const text = t(known);
      if (text !== known) return text;
      if (e.status === 404) return t('errors.not_found');
      if (e.status === 409) return t('errors.conflict');
      return t('errors.generic');
    }
    const known = `errors.${e.message}`;
    const text = t(known);
    return text !== known ? text : t('errors.generic');
  };
}

/** Name lookups for categories/locations from the cached config. */
export function useRefData() {
  const { data } = useConfig();
  const { name } = useLang();
  return {
    category: (slug: string | null | undefined) => name(data?.categories.find((c) => c.slug === slug)) || '',
    location: (slug: string | null | undefined) => name(data?.locations.find((l) => l.slug === slug)) || '',
    categories: data?.categories ?? [],
    locations: data?.locations ?? [],
  };
}
