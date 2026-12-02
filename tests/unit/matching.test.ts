import { describe, expect, it } from 'vitest';
import { scoreMatch, matchReasons, MATCH_WEIGHTS, type MatchSubject } from '@shared/matching';

const lost: MatchSubject = { category: 'pencil_case', color: 'black', location: 'canteen', date: '2026-11-20', text: 'Чёрный пенал с молнией и брелоком' };
const item: MatchSubject = { category: 'pencil_case', color: 'black', location: 'canteen', date: '2026-11-21', text: 'Пенал чёрный на молнии, тканевый' };

describe('scoreMatch', () => {
  it('weights sum to 1', () => {
    expect(Object.values(MATCH_WEIGHTS).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });

  it('scores a strong match high and explains it', () => {
    const r = scoreMatch(lost, item);
    expect(r.compatible).toBe(true);
    expect(r.score).toBeGreaterThan(0.8);
    expect(matchReasons(r)).toEqual(expect.arrayContaining(['category', 'text', 'color', 'location', 'time']));
  });

  it('rejects a different known category', () => {
    const r = scoreMatch(lost, { ...item, category: 'backpack' });
    expect(r.compatible).toBe(false);
    expect(r.rejectReason).toBe('category');
  });

  it('rejects items found well before the loss', () => {
    const r = scoreMatch(lost, { ...item, date: '2026-11-10' });
    expect(r.compatible).toBe(false);
    expect(r.rejectReason).toBe('time');
  });

  it('does not treat unknown attributes as agreement', () => {
    const sparse = scoreMatch({ ...lost, color: 'unknown', location: null, date: null }, item);
    const full = scoreMatch(lost, item);
    expect(sparse.features.color.status).toBe('unknown');
    expect(sparse.features.location.score).toBe(0);
    expect(sparse.score).toBeLessThan(full.score - 0.3);
  });

  it('gives neighbouring colours partial credit', () => {
    const r = scoreMatch({ ...lost, color: 'navy' }, item);
    expect(r.features.color.status).toBe('partial');
  });

  it('matches across inflections and ru/kk mix', () => {
    const r = scoreMatch(
      { category: 'backpack', color: 'blue', location: null, date: null, text: 'синий рюкзак с котиком' },
      { category: 'backpack', color: 'blue', location: 'gym', date: '2026-11-21', text: 'Синего цвета рюкзак, көк рюкзак, брелок котик' },
    );
    expect(r.features.text.score).toBe(1);
  });

  it('decays with time gap', () => {
    const near = scoreMatch(lost, item).features.time.score;
    const far = scoreMatch(lost, { ...item, date: '2026-12-15' }).features.time.score;
    expect(near).toBe(1);
    expect(far).toBeLessThan(0.3);
  });
});
