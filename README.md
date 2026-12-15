# Poisoned Skills — Interactive Research Repository

A static, client-side research repository for exploring two collections of agent skills:

| Collection | Source file | Verified records | Intended size |
| --- | --- | --- | --- |
| Manual Investigation | `public/datasets/original/manual-investigation.csv` | 100 (34 poisoning · 14 conditional risk · 52 not poisoning) | 340 |
| Flagged Dataset | `public/datasets/original/flagged-dataset.csv` | 4,020 across 1,271 repositories | 4,021 |

The interface always shows the **verified** counts computed from the supplied files. It never generates records to close the gap with the intended collection sizes; the gap is disclosed on the Datasets page and in `docs/validation-report.md`.

## Quick start

Requires Node 20+ (developed on Node 25).

```bash
npm install
npm run dev            # http://localhost:5173
```

| Script | What it does |
| --- | --- |
| `npm run validate:data` | Parses both CSVs, validates them and writes the processed JSON, normalized CSVs, `manifest.json` and `docs/validation-report.md`. |
| `npm run build` | `validate:data`, then type-check (`tsc -b`), then `vite build` into `dist/`. |
| `npm run preview` | Serves `dist/` with the same security headers as production (read from `vercel.json`). |
| `npm test` | Vitest unit tests (normalization, classification, IDs, search, filters, statistics, URL state, CSV safety, dataset integrity). |
| `npm run test:e2e` | Playwright end-to-end tests against `vite preview` (run `npm run build` first). |
| `npm run lint` | oxlint. |

## Updating the datasets

1. Replace the file(s) in `public/datasets/original/` (keep the column headers).
2. If the intended collection sizes change, edit `SOURCES` in `scripts/process-data.ts`.
3. Run `npm run validate:data` and read the warnings it prints (also written to `docs/validation-report.md`).
4. Run `npm test`. The "current source files" assertions in `tests/unit/analytics.test.ts` pin today's counts and must be updated deliberately when the data changes.

### Data rules enforced by the pipeline

- Manual classification is derived only from the `Poison?`, `Not Poison` and `Conditional Risk` Boolean columns. Exactly one true → that class; more than one → *conflicting*; none → *unclassified*. The `Classification` / `Total` columns are sheet summaries and are ignored (reported as `SUMMARY_COLUMNS_IGNORED`).
- Header rows and blank lines are never counted.
- Manual IDs (`MI-XXXXXXXXXX`) are an FNV-1a hash of the normalized source link, not the row number, so they stay stable when rows are reordered. Flagged records keep their `skill_id`.
- Original text is carried through verbatim. Duplicates and suspected encoding artifacts (e.g. `â€`) are reported, never silently fixed or removed.
- Original CSVs are published byte-for-byte; their SHA-256 is recorded in the manifest and checked by the tests.
- Processed JSON filenames carry a content hash, so they can be cached immutably.

## Project structure

```
scripts/process-data.ts        build-time data pipeline
src/data/                      normalization, search, filters, statistics, display config
src/workers/search.worker.ts   off-main-thread search (exact token match, then fuzzy fallback)
src/store/                     Zustand stores (preferences, data, per-dataset workspace, UI)
src/animation/                 GSAP setup, semantic events, channels, shared timelines
src/views/                     routes (Overview, Workspace, Findings, Network, Framework, Methodology, Datasets, About)
src/components/                navigation, research UI, filters, table, investigation panel, charts
src/visualization/             R3F flask (custom GLSL) with static fallback; network canvas
public/datasets/               original/ (as supplied) and processed/ (generated)
tests/unit, tests/e2e          Vitest and Playwright suites
docs/                          validation report, asset manifest
```

## Security model

All dataset text is treated as untrusted input.

- It is rendered as React text nodes only. There is no `dangerouslySetInnerHTML`, `innerHTML`, `eval` or `new Function` anywhere in `src/`.
- Links are shown only if they parse as `http(s)` URLs with no embedded credentials. They open with `target="_blank" rel="noopener noreferrer"`. Anything else is shown as plain text.
- Nothing from a record is executed, fetched, cloned or embedded, and there are no iframes.
- CSV exports offer a spreadsheet-safe mode, which prefixes cells starting with `= + - @`, tab or CR.
- `vercel.json` sets a restrictive Content-Security-Policy: `script-src 'self'`, no `unsafe-eval`, `connect-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`. It also sets `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP and `X-Frame-Options`.
- No analytics or tracking. The only third-party request is Google Fonts.
- Interface preferences (theme, motion, quality, density) live in `localStorage` under `ps-preferences`. Nothing else is stored.

## Deploying to GitHub Pages

`.github/workflows/deploy-pages.yml` runs on every push to `main`. It runs the unit tests and builds with `BASE_PATH=/<repo>/` (or `/` for a `<user>.github.io` repository). It copies `index.html` to `404.html` so direct record links work, then publishes to Pages.

1. Push the project to a GitHub repository on the `main` branch.
2. In the repository: *Settings → Pages → Build and deployment → Source: GitHub Actions*.
3. The site is published at `https://<user>.github.io/<repo>/`. The *Actions* tab shows each deployment.

Two limits of GitHub Pages:

- **No custom headers.** The production build includes the Content-Security-Policy as a `<meta>` tag instead. Without `frame-ancestors` and the other headers, the site can be embedded in frames.
- **Direct record links return 404.** They work, but the 404 status is visible in developer tools.

Vercel (below) sends the full header set.

To build for a subfolder locally:

```bash
BASE_PATH=/poisoned-skills/ npm run build
```

## Deploying to Vercel

The project is a static Vite build. `vercel.json` already defines the build command, the output directory, the SPA rewrite (which skips `/assets` and `/datasets`), cache headers and the security headers.

**Option A — Git import (recommended)**

1. Push this folder to a GitHub, GitLab or Bitbucket repository.
2. In Vercel: *Add New → Project → Import* the repository. The framework preset is detected as Vite and the settings come from `vercel.json`.
3. Deploy. Every push then produces a preview deployment.

**Option B — Vercel CLI**

```bash
npm i -g vercel
vercel login
vercel            # preview deployment
vercel --prod     # production deployment
```

After the first deploy, check:

- `/manual/<id>` and `/flagged/<id>` deep links load directly (SPA rewrite).
- `/datasets/original/*.csv` downloads.
- Response headers include `Content-Security-Policy`.
- The browser console shows no CSP violations.

## Content still awaiting approval

These are shown as "pending" placeholders rather than invented:

- research objectives, team, supervision and affiliation
- the paper and citation
- formal classification and category definitions
- the step-by-step methodology narrative

Add them only from approved research documentation.
