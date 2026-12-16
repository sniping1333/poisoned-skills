import { expect, test, type Page } from '@playwright/test';

const ROUTES = ['/', '/manual', '/flagged', '/findings', '/network', '/framework', '/methodology', '/datasets', '/about'];

function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

test.describe('repository', () => {
  test('homepage shows the exact headline and verified counts', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('What lies beneath the skill?');
    await expect(page.locator('a[aria-label^="Manual Investigation"]')).toContainText('340');
    await expect(page.locator('a[aria-label^="Flagged Dataset"]')).toContainText('4,020');
    const body = (await page.locator('body').innerText()).toLowerCase();
    expect(body).not.toContain('ai-generated');
    expect(errors).toEqual([]);
  });

  for (const route of ROUTES) {
    test(`renders ${route} without errors, iframes or horizontal overflow`, async ({ page }) => {
      const errors = trackErrors(page);
      await page.goto(route);
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
      expect(await page.locator('iframe').count()).toBe(0);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(1);
      expect(errors).toEqual([]);
    });
  }

  test('unknown routes show the not-found page', async ({ page }) => {
    await page.goto('/does-not-exist');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: /overview|home|repository/i }).first()).toBeVisible();
  });

  test('production security headers are served', async ({ request }) => {
    const res = await request.get('/');
    const csp = res.headers()['content-security-policy'] ?? '';
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toContain('unsafe-eval');
    expect(csp).toContain("frame-ancestors 'none'");
    expect(res.headers()['x-content-type-options']).toBe('nosniff');
  });
});

test.describe('workspace', () => {
  test('open dataset from the overview, search, inspect and deep link', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/');
    await page.locator('a[aria-label^="Manual Investigation"]').click();
    await expect(page).toHaveURL(/\/manual$/);
    await page.getByRole('searchbox').fill('linkedin');
    await expect(page).toHaveURL(/q=linkedin/);
    await page.locator('[aria-rowindex="2"]').first().click();
    await expect(page).toHaveURL(/\/manual\/MI-[0-9A-F]{10}\?q=linkedin/);
    await expect(page.getByText('Investigation findings', { exact: false }).first()).toBeVisible();
    const url = page.url();
    await page.reload();
    await expect(page).toHaveURL(url);
    await expect(page.getByText('Investigation findings', { exact: false }).first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('each dataset keeps its own search state when switching', async ({ page }) => {
    await page.goto('/manual?q=linkedin');
    await page.getByRole('radio', { name: 'Flagged Dataset' }).click();
    await expect(page).toHaveURL(/\/flagged$/);
    await expect(page.getByRole('searchbox')).toHaveValue('');
    await page.getByRole('radio', { name: 'Manual Investigation' }).click();
    await expect(page).toHaveURL(/\/manual\?q=linkedin/);
    await expect(page.getByRole('searchbox')).toHaveValue('linkedin');
  });

  test('flagged records use neutral status wording and safe external links', async ({ page }) => {
    await page.goto('/flagged');
    await page.locator('[aria-rowindex="2"]').first().click();
    await expect(page.getByText('Reason for flagging').first()).toBeVisible();
    await expect(page.getByText('Flagged for review').first()).toBeVisible();
    // Negated disclaimers ("Not a confirmed classification") are required; affirmative claims are not allowed.
    const text = (await page.locator('body').innerText()).toLowerCase();
    expect(text).toContain('not a confirmed classification');
    const affirmative = text.replace(/(not|never presented as|do not represent)( a)? confirmed/g, '');
    expect(affirmative).not.toMatch(/confirmed/);
    const external = page.locator('a[href^="http"]');
    const n = await external.count();
    expect(n).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) {
      const a = external.nth(i);
      const href = (await a.getAttribute('href')) ?? '';
      if (new URL(href).host === 'localhost:4173') continue;
      expect(await a.getAttribute('target')).toBe('_blank');
      expect(await a.getAttribute('rel')).toMatch(/noopener/);
      expect(await a.getAttribute('rel')).toMatch(/noreferrer/);
    }
  });

  test('filters narrow results and are reflected in the URL', async ({ page }) => {
    await page.goto('/manual');
    await page.locator('aside[aria-label="Filters"] label', { hasText: /^Poisoning/ }).click();
    await expect(page).toHaveURL(/class=poisoning/);
    await expect(page.getByText(/Showing\s+1–25\s+of\s+110/)).toBeVisible();
  });

  test('table supports keyboard selection', async ({ page }) => {
    await page.goto('/manual');
    const first = page.locator('[aria-rowindex="2"]').first();
    await first.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/manual\/MI-/);
    await expect(page.getByText('Investigation findings', { exact: false }).first()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/\/manual$/);
  });
});

test.describe('published results', () => {
  test('Category-sets table from the paper is shown, labelled as published, with its totals', async ({ page }) => {
    await page.goto('/findings');
    const table = page.getByRole('figure', { name: 'Most common sets of categories' });
    await table.scrollIntoViewIfNeeded();
    await expect(table).toContainText('Research paper');
    await expect(table.getByRole('row', { name: /Instruction Hijacking \+ Unsafe Command\s/ }).first()).toContainText('39 (35%)');
    await expect(table.locator('tfoot')).toContainText('110 (100%)');
    await expect(table.locator('tfoot')).toContainText('75 (100%)');
    await expect(table.locator('tfoot')).toContainText('185 (100%)');
    await expect(page.getByText(/complete review of\s+340\s+flagged skills/)).toBeVisible();
  });

  test('Taxonomy figure shows all 29 subcategories and links each category to its records', async ({ page }) => {
    await page.goto('/framework');
    const fig = page.getByRole('figure', { name: 'Taxonomy of Poisoned Skills' });
    await fig.scrollIntoViewIfNeeded();
    await expect(fig).toContainText('Research paper');
    await expect(fig.getByRole('list', { name: /^Subcategories of / })).toHaveCount(6);
    await expect(fig.locator('ul[aria-label^="Subcategories of"] > li')).toHaveCount(29);
    await expect(fig.getByRole('list', { name: 'Subcategories of Instruction Hijacking & Agent Deception' })).toContainText('Result Fabrication');
    const link = fig.getByRole('link', { name: /^Security Control Bypass: 5 subcategories/ });
    await link.focus();
    await expect(link).toBeFocused();
    await link.press('Enter');
    await expect(page).toHaveURL(/\/manual\?.*Security\+Control\+Bypass|\/manual\?.*Security%20Control%20Bypass/);
  });
});

test.describe('severity figures', () => {
  test('severity ranks group misspelled rank 8 labels and severity cells open matching records', async ({ page }) => {
    await page.goto('/findings');
    const ranking = page.locator('#fig-ranking');
    await ranking.scrollIntoViewIfNeeded();
    await expect(ranking).toContainText('8. Transaction Manipulation');
    await expect(ranking).toContainText('125');

    const grid = page.getByRole('grid', { name: 'Security category by severity rank' });
    await grid.scrollIntoViewIfNeeded();
    await grid.getByRole('gridcell', { name: 'Sensitive Data Exposure & Exfiltration, Rank 7: 23 records' }).click();
    await page.getByRole('button', { name: 'Explore 23 records' }).click();
    await expect(page).toHaveURL(/\/manual\?/);
    await expect(page.getByText(/Showing\s+1–23\s+of\s+23/)).toBeVisible();
  });
});

test.describe('methodology', () => {
  test('study overview figure shows the published pipeline and its exclusion steps', async ({ page }) => {
    await page.goto('/methodology');
    const fig = page.getByRole('figure', { name: 'Study overview' });
    await fig.scrollIntoViewIfNeeded();
    await expect(fig.getByRole('heading', { name: 'Step 1: Data Collection and Filtering' })).toBeVisible();
    await expect(fig.getByRole('heading', { name: 'Step 2: Manual Review and Analysis' })).toBeVisible();
    await expect(fig).toContainText('Flag code run without user permission');
    await expect(fig).toContainText('Two annotators resolved 62 disagreements');
    await expect(fig).toContainText('How severe are the potential security consequences of the identified risks?');
    const steps = fig.getByRole('list').filter({ hasText: 'skills remaining' });
    await expect(steps).toBeHidden();
    await fig.getByText('Exclusion steps').click();
    await expect(steps).toContainText('3,682 skills remaining');
    await expect(steps).toContainText('2,500 eligible skills');
    await fig.getByRole('link', { name: /^4,020 flagged skills from 1,271 repositories/ }).click();
    await expect(page).toHaveURL(/\/flagged/);
  });
});

test.describe('accessibility basics', () => {
  test('skip link moves focus to the main content', async ({ page }) => {
    await page.goto('/methodology');
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to content' });
    await expect(skip).toBeFocused();
  });

  test('reduced motion shows content immediately', async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto('/');
    const h1 = page.getByRole('heading', { level: 1 });
    await expect.poll(async () => Number(await h1.evaluate((el) => getComputedStyle(el).opacity)), { timeout: 10_000 }).toBeGreaterThan(0.99);
    // No staged choreography: by the time the headline is shown, every intro element is fully visible.
    const hidden = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('[data-intro]')].filter((el) => Number(getComputedStyle(el).opacity) < 0.99).map((el) => `${el.dataset.intro}:${getComputedStyle(el).opacity}`),
    );
    expect(hidden).toEqual([]);
    await ctx.close();
  });
});

test.describe('mobile', () => {
  test('@mobile workspace table and case file are usable on a phone', async ({ page }) => {
    await page.goto('/manual');
    await page.locator('[aria-rowindex="2"]').first().click();
    await expect(page.getByText('Investigation findings', { exact: false }).first()).toBeVisible();
    await page.getByRole('button', { name: /close investigation|back/i }).first().click();
    await expect(page).toHaveURL(/\/manual$/);
  });

  test('@mobile filter sheet opens and applies', async ({ page }) => {
    await page.goto('/manual');
    await page.getByRole('button', { name: 'Filters', exact: true }).click();
    const sheet = page.getByRole('dialog', { name: 'Filters' });
    await sheet.locator('label', { hasText: /^Conditional risk/ }).click();
    await sheet.getByRole('button', { name: /Show 75 instances/ }).click();
    await expect(page).toHaveURL(/class=conditional/);
  });
});
