import { chromium } from '@playwright/test';
const [,, url, out, w = '1440', h = '900', wait = '3500', actions = ''] = process.argv;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--enable-webgl', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
if (process.env.THEME || process.env.MOTION) {
  const state = { theme: process.env.THEME || 'light', motion: process.env.MOTION || 'system', quality: 'auto', density: 'comfortable' };
  await page.addInitScript((st) => localStorage.setItem('ps-preferences', JSON.stringify({ state: st, version: 1 })), state);
}
if (process.env.MOTION === 'reduced') await page.emulateMedia({ reducedMotion: 'reduce' });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForTimeout(+wait);
for (const a of actions.split(';').filter(Boolean)) {
  const [kind, ...rest] = a.split(':'); const arg = rest.join(':');
  if (kind === 'click') await page.click(arg);
  else if (kind === 'type') { const [sel, txt] = arg.split('='); await page.fill(sel, txt); }
  else if (kind === 'key') await page.keyboard.press(arg);
  else if (kind === 'wait') await page.waitForTimeout(+arg);
  else if (kind === 'goto') await page.goto(arg, { waitUntil: 'networkidle' });
}
await page.screenshot({ path: out });
console.log(errors.slice(0, 15).join('\n') || 'no console errors');
await browser.close();
