import { describe, expect, it } from 'vitest';
import { STUDY_OVERVIEW as S } from '../../src/data/methodology';
import { PUBLISHED_REVIEW } from '../../src/data/published';
import { TAXONOMY } from '../../src/data/taxonomy';

describe('study overview figure', () => {
  const c = S.collection;
  const r = S.review.classification;
  it('exclusion steps run from the flagged count to the eligible count', () => {
    let n = c.flagged.skills;
    for (const e of c.exclusions) {
      n -= e.removed;
      expect(e.remaining, e.label).toBe(n);
    }
    expect(n).toBe(c.eligible);
  });
  it('the exclusion summary uses the same numbers as the steps', () => {
    for (const e of c.exclusions) expect(c.exclusionSummary).toContain(e.removed.toLocaleString('en-US'));
  });
  it('the classification adds up to the sample', () => {
    expect(r.poisoned + r.conditional).toBe(r.included);
    expect(r.included + r.notPoisoned).toBe(c.sample.skills);
  });
  it('agrees with the published results and taxonomy shown elsewhere on the site', () => {
    expect(c.sample.skills).toBe(PUBLISHED_REVIEW.reviewedSkills);
    expect(r.poisoned).toBe(PUBLISHED_REVIEW.poisoned);
    expect(r.conditional).toBe(PUBLISHED_REVIEW.conditional);
    expect(S.review.categories.categories).toBe(TAXONOMY.categories.length);
    expect(S.review.categories.subcategories).toBe(TAXONOMY.categories.reduce((a, x) => a + x.subcategories.length, 0));
  });
});
