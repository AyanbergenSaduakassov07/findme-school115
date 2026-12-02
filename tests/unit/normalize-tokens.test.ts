import { describe, expect, it } from 'vitest';
import { normalizeText, tokenize, detectColor, detectCategory } from '@shared/normalize';
import { newTrackingToken, normalizeToken, derivePickupCode, formatToken } from '@shared/tokens';
import { canTransitionItem, canTransitionClaim } from '@shared/states';

describe('normalize', () => {
  it('handles Unicode case, ё and Kazakh letters', () => {
    expect(normalizeText('ЁЛКА Қара ӘЖЕ!')).toBe('елка қара әже');
  });
  it('drops stopwords', () => {
    expect(tokenize('я потерял мой синий рюкзак')).toEqual(['синий', 'рюкзак']);
  });
  it('detects colours in ru/kk', () => {
    expect(detectColor('чёрный пенал')).toBe('black');
    expect(detectColor('көк рюкзак')).toBe('blue');
    expect(detectColor('голубая бутылка')).toBe('light_blue');
    expect(detectColor('наушники')).toBeNull();
  });
  it('detects categories via aliases', () => {
    const cats = [{ slug: 'headphones', aliases: ['наушники', 'airpods'], names: ['Наушники'] }, { slug: 'backpack', aliases: ['рюкзак'], names: [] }];
    expect(detectCategory('Нашли ли наушники на этой неделе?', cats)).toBe('headphones');
    expect(detectCategory('есть синие рюкзаки?', cats)).toBe('backpack');
    expect(detectCategory('погода', cats)).toBeNull();
  });
});

describe('tokens', () => {
  it('generates 100-bit formatted tokens that normalize back', () => {
    const t = newTrackingToken();
    expect(t).toMatch(/^[0-9A-HJKMNP-TV-Z]{5}(-[0-9A-HJKMNP-TV-Z]{5}){3}$/);
    expect(formatToken(normalizeToken(t)!)).toBe(t);
    expect(formatToken(t)).toBe(t); // already grouped: must not re-split
    expect(normalizeToken(t.toLowerCase().replace(/-/g, ' '))).toBe(t.replace(/-/g, ''));
  });
  it('rejects malformed tokens', () => {
    expect(normalizeToken('abc')).toBeNull();
    expect(normalizeToken('UUUUU-UUUUU-UUUUU-UUUUU')).toBeNull();
  });
  it('tokens are unique', () => {
    expect(new Set(Array.from({ length: 500 }, newTrackingToken)).size).toBe(500);
  });
  it('pickup code is deterministic per token+nonce and differs otherwise', async () => {
    const a = await derivePickupCode('TOKEN1', 'n1');
    expect(a).toHaveLength(10);
    expect(await derivePickupCode('TOKEN1', 'n1')).toBe(a);
    expect(await derivePickupCode('TOKEN1', 'n2')).not.toBe(a);
    expect(await derivePickupCode('TOKEN2', 'n1')).not.toBe(a);
  });
});

describe('state machines', () => {
  it('item lifecycle', () => {
    expect(canTransitionItem('draft', 'in_storage')).toBe(true);
    expect(canTransitionItem('in_storage', 'returned')).toBe(false);
    expect(canTransitionItem('reserved', 'returned')).toBe(true);
    expect(canTransitionItem('returned', 'in_storage')).toBe(false);
  });
  it('claim lifecycle is terminal after decision', () => {
    expect(canTransitionClaim('pending', 'approved')).toBe(true);
    expect(canTransitionClaim('rejected', 'approved')).toBe(false);
    expect(canTransitionClaim('completed', 'cancelled')).toBe(false);
    expect(canTransitionClaim('approved', 'completed')).toBe(true);
  });
});
