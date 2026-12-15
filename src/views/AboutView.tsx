import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useData } from '../store/data';
import { EditorialPage, Pending } from '../components/research/EditorialPage';

export default function AboutView() {
  const manifest = useData((s) => s.manifest);
  const m = manifest?.datasets.manual;
  const f = manifest?.datasets.flagged;
  return (
    <EditorialPage eyebrow="About the research" title={['Understanding the hidden', 'risks of agent skills.']}>
      <div className="grid grid-cols-12 gap-6">
        <div className="col-span-12 lg:col-span-7">
          <p className="font-display text-[clamp(1.2rem,1.6vw,1.5rem)] leading-[1.5] text-ink">
            Agent skills extend the capabilities of intelligent systems. However, the instructions and resources embedded within these skills may also introduce security risks. This research investigates potentially harmful behaviors through structured examination and classification.
          </p>
          <div className="mt-12 space-y-10">
            <section>
              <h2 className="t-eyebrow">Data availability</h2>
              <p className="mt-3 text-[16px] leading-relaxed text-body">
                Both research collections are published with this repository in their original form and as normalized, spreadsheet-safe exports.
                {m && f && (
                  <>
                    {' '}
                    The manual investigation currently contains <span className="t-num text-ink">{m.verifiedCount}</span> records and the flagged dataset <span className="t-num text-ink">{f.verifiedCount.toLocaleString('en-US')}</span> records.
                  </>
                )}
              </p>
              <Link to="/datasets" className="t-ui mt-3 inline-flex items-center gap-1 text-[14px] font-semibold text-accent hover:text-accent-strong">
                Go to the datasets <ArrowRight size={15} />
              </Link>
            </section>
            <section>
              <h2 className="t-eyebrow">How to use this repository</h2>
              <p className="mt-3 text-[16px] leading-relaxed text-body">
                Every figure is computed from the loaded data, and every finding is shown in its original wording. Flagged records are identified for further review and are never presented as confirmed classifications. This site does not execute, install or embed any skill; source links open the original repository in a new tab.
              </p>
            </section>
          </div>
        </div>
        <aside className="col-span-12 lg:col-span-4 lg:col-start-9">
          <dl className="divide-y divide-line border-y border-line">
            {['Research objectives', 'Research team', 'Faculty supervision', 'Institutional affiliation', 'Research paper', 'Project repository', 'Contact'].map((k) => (
              <div key={k} className="py-4">
                <dt className="t-ui text-[14px] font-bold text-ink">{k}</dt>
                <dd className="mt-2">
                  <Pending>To be published with approval</Pending>
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-[12.5px] leading-snug text-muted">Only information approved by the research team is shown here. No profiles, affiliations or publication details have been inferred.</p>
        </aside>
      </div>
    </EditorialPage>
  );
}
