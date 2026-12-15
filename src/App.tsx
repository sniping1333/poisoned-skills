import { Suspense, lazy, useEffect, useRef } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { Nav } from './components/navigation/Nav';
import { Loader } from './components/navigation/Loader';
import { Toast } from './components/navigation/Toast';
import { FlaskStage } from './components/research/FlaskStage';
import { useData } from './store/data';
import { useUi } from './store/ui';
import { usePreferences } from './store/preferences';
import { gsap, isReducedMotion } from './animation/motion';
import OverviewView from './views/OverviewView';
import WorkspaceView from './views/WorkspaceView';

const FindingsView = lazy(() => import('./views/FindingsView'));
const NetworkView = lazy(() => import('./views/NetworkView'));
const FrameworkView = lazy(() => import('./views/FrameworkView'));
const MethodologyView = lazy(() => import('./views/MethodologyView'));
const DownloadsView = lazy(() => import('./views/DownloadsView'));
const AboutView = lazy(() => import('./views/AboutView'));
const NotFoundView = lazy(() => import('./views/NotFoundView'));

function ViewFallback() {
  return <div className="h-full" aria-busy="true" />;
}

export default function App() {
  const { pathname } = useLocation();
  const phase = useUi((s) => s.phase);
  const theme = usePreferences((s) => s.theme);
  const motion = usePreferences((s) => s.motion);
  const navRef = useRef<HTMLDivElement>(null);
  const initialPath = useRef(pathname);
  const needsFlask = initialPath.current === '/';

  // Load research data immediately (in parallel with fonts and the flask).
  useEffect(() => {
    void useData.getState().loadAll();
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#101B2A' : '#F7F8FA');
  }, [theme]);
  useEffect(() => {
    if (motion === 'system') delete document.documentElement.dataset.motion;
    else document.documentElement.dataset.motion = motion;
  }, [motion]);

  // Navigation enters after the loader.
  useEffect(() => {
    if (phase !== 'intro') return;
    if (isReducedMotion()) return;
    gsap.fromTo(navRef.current, { opacity: 0, y: -10 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out', delay: 0.05, clearProps: 'transform,opacity' });
  }, [phase]);

  // Move focus to main content on route changes (for keyboard and screen-reader users).
  const mainRef = useRef<HTMLElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const segment = pathname.split('/')[1];
    if (segment === 'manual' || segment === 'flagged') return; // record changes keep focus in the workspace
    mainRef.current?.focus({ preventScroll: true });
  }, [pathname]);

  const titles: Record<string, string> = {
    '': 'Research Repository',
    manual: 'Manual Investigation',
    flagged: 'Flagged Dataset',
    findings: 'Research Findings',
    network: 'Research Network',
    framework: 'Classification Framework',
    methodology: 'Methodology',
    datasets: 'Datasets',
    about: 'About the Research',
  };
  useEffect(() => {
    const seg = pathname.split('/')[1] ?? '';
    document.title = `${titles[seg] ?? 'Not found'} — Poisoned Skills`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  return (
    <div className="flex h-[100dvh] flex-col bg-bg text-ink">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[70] focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:shadow-[var(--shadow-md)]">
        Skip to content
      </a>
      <div ref={navRef} className="relative z-40">
        <Nav />
      </div>
      <main id="main" ref={mainRef} tabIndex={-1} className="relative min-h-0 flex-1 outline-none">
        <Suspense fallback={<ViewFallback />}>
          <Routes>
            <Route path="/" element={<OverviewView />} />
            <Route path="/manual/:recordId?" element={<WorkspaceView dataset="manual" />} />
            <Route path="/flagged/:recordId?" element={<WorkspaceView dataset="flagged" />} />
            <Route path="/findings" element={<FindingsView />} />
            <Route path="/network" element={<NetworkView />} />
            <Route path="/framework" element={<FrameworkView />} />
            <Route path="/methodology" element={<MethodologyView />} />
            <Route path="/datasets" element={<DownloadsView />} />
            <Route path="/about" element={<AboutView />} />
            <Route path="*" element={<NotFoundView />} />
          </Routes>
        </Suspense>
      </main>
      <FlaskStage />
      <Loader needsFlask={needsFlask} />
      <Toast />
    </div>
  );
}
