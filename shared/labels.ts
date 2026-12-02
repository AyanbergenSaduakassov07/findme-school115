import type { Color } from './constants';

/** Colour names, used by both the UI and the search index (so "көк рюкзак" finds a blue backpack). */
export const COLOR_LABELS: Record<Color, { ru: string; kk: string; hex: string }> = {
  black: { ru: 'Чёрный', kk: 'Қара', hex: '#1d1f22' },
  white: { ru: 'Белый', kk: 'Ақ', hex: '#ffffff' },
  grey: { ru: 'Серый', kk: 'Сұр', hex: '#9aa0a6' },
  blue: { ru: 'Синий', kk: 'Көк', hex: '#2f5fd0' },
  navy: { ru: 'Тёмно-синий', kk: 'Қою көк', hex: '#1c2c5b' },
  light_blue: { ru: 'Голубой', kk: 'Көгілдір', hex: '#8cc4ee' },
  red: { ru: 'Красный', kk: 'Қызыл', hex: '#cf3a3a' },
  pink: { ru: 'Розовый', kk: 'Қызғылт', hex: '#ef9fbc' },
  purple: { ru: 'Фиолетовый', kk: 'Күлгін', hex: '#7b4bb7' },
  green: { ru: 'Зелёный', kk: 'Жасыл', hex: '#3d8b4f' },
  yellow: { ru: 'Жёлтый', kk: 'Сары', hex: '#f2c94c' },
  orange: { ru: 'Оранжевый', kk: 'Қызғылт сары', hex: '#ee8a2f' },
  brown: { ru: 'Коричневый', kk: 'Қоңыр', hex: '#7a5232' },
  beige: { ru: 'Бежевый', kk: 'Беж', hex: '#dccbb0' },
  silver: { ru: 'Серебристый', kk: 'Күміс түсті', hex: '#c4c8cc' },
  gold: { ru: 'Золотистый', kk: 'Алтын түсті', hex: '#c9a54a' },
  multicolor: { ru: 'Разноцветный', kk: 'Түрлі түсті', hex: 'conic-gradient' },
  transparent: { ru: 'Прозрачный', kk: 'Мөлдір', hex: 'transparent' },
  unknown: { ru: 'Не указан', kk: 'Көрсетілмеген', hex: '#e4e7eb' },
};
