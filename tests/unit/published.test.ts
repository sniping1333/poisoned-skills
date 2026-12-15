import { describe, expect, it } from 'vitest';
import { CATEGORY_SETS_TABLE as T, PUBLISHED_REVIEW } from '../../src/data/published';

describe('published Table II (most common sets of categories)', () => {
  const sum = (k: 'poisoned' | 'conditional' | 'total') => T.rows.reduce((a, r) => a + r[k].count, 0);

  it('columns add up to the published totals', () => {
    expect(sum('poisoned')).toBe(T.totals.poisoned);
    expect(sum('conditional')).toBe(T.totals.conditional);
    expect(sum('total')).toBe(T.totals.total);
    expect(T.totals.poisoned).toBe(PUBLISHED_REVIEW.poisoned);
    expect(T.totals.conditional).toBe(PUBLISHED_REVIEW.conditional);
  });

  it('each row total is poisoned + conditional', () => {
    for (const r of T.rows) expect(r.total.count, r.label).toBe(r.poisoned.count + r.conditional.count);
  });

  it('every printed percentage matches its count (rounded to a whole number)', () => {
    for (const r of T.rows) {
      expect(Math.round((r.poisoned.count / T.totals.poisoned) * 100), `${r.label} poisoned`).toBe(r.poisoned.pct);
      expect(Math.round((r.conditional.count / T.totals.conditional) * 100), `${r.label} conditional`).toBe(r.conditional.pct);
      expect(Math.round((r.total.count / T.totals.total) * 100), `${r.label} total`).toBe(r.total.pct);
    }
  });
});
