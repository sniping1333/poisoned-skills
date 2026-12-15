import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown, Download, FileText, Info } from 'lucide-react';
import type { DatasetKey, DatasetManifestEntry } from '../types/research';
import { DATASET_COPY } from '../data/config';
import { useData } from '../store/data';
import { useUi } from '../store/ui';
import { EditorialPage, Pending } from '../components/research/EditorialPage';
import { gsap, EASE, isReducedMotion } from '../animation/motion';
import { publicUrl } from '../utils/base';

const FIELD_DOCS: Record<DatasetKey, Record<string, string>> = {
  manual: {
    SkillName: 'Name of the investigated skill.',
    Link: 'Source link to the skill file. Repository and path are derived from it.',
    'Poison?': 'Boolean indicator: classified as poisoning.',
    'Not Poison': 'Boolean indicator: classified as not poisoning.',
    'Conditional Risk': 'Boolean indicator: classified as conditional risk.',
    'What was the Poison?': 'Investigation findings, written by the research team. Preserved verbatim.',
    Category: 'Comma-separated security categories.',
    Ranking: 'Research ranking label, as recorded. Not interpreted as a severity score.',
    Classification: 'Sheet-level summary column. Not used as a per-record classification.',
    Total: 'Sheet-level summary column. Not used as a per-record count.',
  },
  flagged: {
    skill_id: 'Skill identifier (unique per record).',
    skill_name: 'Skill name.',
    repo: 'Repository (owner/name).',
    path: 'Path of the skill file within the repository.',
    category: 'Flagged category.',
    reason_why_poisoned: 'Reason for flagging (shown in the interface as “Reason for flagging”). Not a confirmed classification.',
    github_link: 'Original source link.',
  },
};

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

/** Real downloads only: feedback reflects whether the browser could begin the download. */
function DownloadButton({ href, filename, children, primary }: { href: string; filename: string; children: React.ReactNode; primary?: boolean }) {
  const icon = useRef<SVGSVGElement>(null);
  const [busy, setBusy] = useState(false);
  const onClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    if (!isReducedMotion()) gsap.fromTo(icon.current, { y: 0 }, { y: 3, duration: 0.14, yoyo: true, repeat: 1, ease: 'power2.inOut' });
    try {
      const res = await fetch(publicUrl(href));
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      useUi.getState().showToast(`Download started: ${filename}`);
    } catch {
      useUi.getState().showToast('The download could not be started. Please try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <a
      href={publicUrl(href)}
      download={filename}
      onClick={onClick}
      aria-busy={busy}
      className={`t-ui inline-flex h-10 items-center gap-2 rounded-md px-3.5 text-[13.5px] font-semibold transition-colors ${primary ? 'bg-accent text-white hover:bg-accent-strong' : 'border border-line bg-surface text-ink hover:border-accent/60'}`}
    >
      <Download ref={icon} size={15} />
      {children}
    </a>
  );
}

function DatasetBlock({ entry }: { entry: DatasetManifestEntry }) {
  const [docs, setDocs] = useState(false);
  const docRef = useRef<HTMLDivElement>(null);
  const copy = DATASET_COPY[entry.id];
  useEffect(() => {
    if (docs && docRef.current) gsap.fromTo(docRef.current, { height: 0, opacity: 0 }, { height: 'auto', opacity: 1, duration: isReducedMotion() ? 0 : 0.4, ease: EASE.out });
  }, [docs]);
  return (
    <article className="grid grid-cols-12 gap-6 border-t border-line py-10">
      <div className="col-span-12 lg:col-span-4">
        <p className="t-eyebrow">{copy.panelLabel}</p>
        <h2 className="t-ui mt-2 text-[26px] font-extrabold tracking-[-0.02em] text-ink">{copy.title}</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-body">{entry.id === 'flagged' ? 'Identified for further review. These records are not confirmed poisoning classifications.' : 'Manually investigated and classified by the research team.'}</p>
      </div>
      <div className="col-span-12 min-w-0 lg:col-span-8">
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-lg)] border border-line bg-line sm:grid-cols-4">
          {[
            ['Verified records', entry.verifiedCount.toLocaleString('en-US')],
            ['Columns', String(entry.fields.length)],
            ['Format', 'CSV (UTF-8)'],
            ['File size', formatBytes(entry.fileSizeBytes)],
          ].map(([k, v]) => (
            <div key={k} className="bg-surface px-4 py-3">
              <dt className="text-[12.5px] text-muted">{k}</dt>
              <dd className="t-num mt-0.5 text-[18px] text-ink">{v}</dd>
            </div>
          ))}
        </dl>
        <dl className="mt-4 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-1.5 text-[13.5px] sm:grid-cols-[repeat(2,minmax(0,1fr))]">
          <div className="flex justify-between gap-3 border-b border-line/70 py-1.5">
            <dt className="text-muted">Research status</dt>
            <dd className="text-ink">{entry.id === 'flagged' ? 'Flagged for review' : 'Manually reviewed'}</dd>
          </div>
          <div className="flex justify-between gap-3 border-b border-line/70 py-1.5">
            <dt className="text-muted">Version</dt>
            <dd className="t-num text-ink">{entry.version}</dd>
          </div>
          <div className="flex justify-between gap-3 border-b border-line/70 py-1.5 sm:col-span-2">
            <dt className="shrink-0 text-muted">SHA-256</dt>
            <dd className="t-num min-w-0 truncate text-[12px] text-ink" title={entry.sha256}>
              {entry.sha256}
            </dd>
          </div>
        </dl>
        {entry.verifiedCount !== entry.intendedCount && (
          <p className="mt-3 flex items-start gap-2 text-[13px] leading-snug text-muted">
            <Info size={14} className="mt-[2px] shrink-0" aria-hidden="true" />
            <span>
              The research team's intended collection size is <span className="t-num">{entry.intendedCount.toLocaleString('en-US')}</span>; the supplied file contains <span className="t-num">{entry.verifiedCount.toLocaleString('en-US')}</span> records. Only verified records are published.
            </span>
          </p>
        )}
        <div className="mt-6 flex flex-wrap gap-2">
          <DownloadButton primary href={entry.originalFile} filename={entry.sourceFilename}>
            Download original CSV
          </DownloadButton>
          <DownloadButton href={entry.normalizedCsv} filename={`${entry.id === 'manual' ? 'manual-investigation' : 'flagged-dataset'}.normalized.spreadsheet-safe.csv`}>
            Download normalized CSV
          </DownloadButton>
          <button type="button" aria-expanded={docs} onClick={() => setDocs((v) => !v)} className="t-ui inline-flex h-10 items-center gap-2 rounded-md border border-line bg-surface px-3.5 text-[13.5px] font-semibold text-ink hover:border-accent/60">
            <FileText size={15} /> Dataset documentation <ChevronDown size={14} className={`transition-transform ${docs ? 'rotate-180' : ''}`} />
          </button>
          <Link to={copy.route} state={{ fromApp: true }} className="t-ui inline-flex h-10 items-center gap-1.5 px-2 text-[13.5px] font-semibold text-accent hover:text-accent-strong">
            Explore dataset <ArrowRight size={15} />
          </Link>
        </div>
        <p className="mt-3 text-[12.5px] leading-snug text-muted">
          The original file is published byte-for-byte as supplied. The normalized file adds derived fields (identifier, classification, repository) and is spreadsheet-safe: cells beginning with formula characters are prefixed so spreadsheet software treats them as text.
        </p>
        {docs && (
          <div ref={docRef} className="overflow-hidden">
            <table className="mt-5 w-full border-collapse text-left text-[13.5px]">
              <caption className="sr-only">Columns in the original {copy.title} file</caption>
              <thead>
                <tr className="border-b border-line">
                  <th scope="col" className="t-ui py-2 pr-4 text-[11.5px] font-bold uppercase tracking-[0.08em] text-muted">
                    Source column
                  </th>
                  <th scope="col" className="t-ui py-2 text-[11.5px] font-bold uppercase tracking-[0.08em] text-muted">
                    Description
                  </th>
                </tr>
              </thead>
              <tbody>
                {entry.fields.map((f) => (
                  <tr key={f} className="border-b border-line/70 align-top">
                    <td className="py-2 pr-4 font-mono text-[12.5px] text-ink">{f}</td>
                    <td className="py-2 text-body">{FIELD_DOCS[entry.id][f] ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </article>
  );
}

export default function DownloadsView() {
  const manifest = useData((s) => s.manifest);
  const status = useData((s) => s.manifestStatus);
  return (
    <EditorialPage eyebrow="Datasets / Open research" title={['Research, made', 'accessible.']} lede="Access the underlying datasets and explore the findings independently.">
      {status === 'error' && <p className="text-[15px] text-body">This research collection could not be loaded. Please try again.</p>}
      {manifest && (
        <>
          <DatasetBlock entry={manifest.datasets.manual} />
          <DatasetBlock entry={manifest.datasets.flagged} />
          <p className="border-t border-line pt-6 text-[13.5px] leading-relaxed text-muted">
            Filtered exports are available from each dataset workspace (“Export CSV”). Dataset text is untrusted research material: open source links with care, and never run commands copied from a skill.
          </p>
        </>
      )}
      <section aria-labelledby="cite" className="mt-16 grid grid-cols-12 gap-6 border-t border-line pt-10">
        <div className="col-span-12 lg:col-span-4">
          <h2 id="cite" className="t-ui text-[22px] font-bold tracking-[-0.02em] text-ink">
            Research citation
          </h2>
        </div>
        <div className="col-span-12 min-w-0 lg:col-span-8">
          <Pending>Citation formats (APA, IEEE, BibTeX), the paper link and DOI will be published once the research paper is approved.</Pending>
        </div>
      </section>
    </EditorialPage>
  );
}
