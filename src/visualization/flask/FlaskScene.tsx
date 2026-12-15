/**
 * Real-time laboratory flask scene (React Three Fiber).
 *
 * A visual metaphor only: nothing about the liquid, bubbles or motion encodes
 * a measured threat level or any research value.
 */
import { Component, useCallback, useEffect, useRef, type ReactNode } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { FlaskModel, type Quality } from './FlaskModel';

export interface FlaskSceneProps {
  quality: Quality;
  /** true → no idle float/wobble; a stable still rendered on demand. */
  reducedMotion: boolean;
  /** false → rendering stops entirely; state is preserved. */
  active: boolean;
  /** Expanded mode: camera dollies closer, liquid slightly more translucent. Enables drag-to-rotate. */
  exploring: boolean;
  /** Integer; each step rotates the flask ~25° about Y with a damped spring. */
  rotateNudge: number;
  /** Changing this returns rotation and camera to their defaults. */
  resetToken: number;
  onReady?: () => void;
  onError?: () => void;
  /** Called once, after ~90 frames, with the quality the device sustained. */
  onPerformance?: (q: Quality) => void;
  className?: string;
  /** Colour seen through the glass (should match the page background). Default porcelain. */
  backdrop?: string;
}

const DPR: Record<Quality, [number, number]> = { high: [1, 2], standard: [1, 1.5], low: [1, 1] };

class SceneBoundary extends Component<{ onError?: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError?.();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function StudioEnvironment() {
  // Procedural studio: no external HDR files (CSP allows 'self' only).
  return (
    <Environment resolution={256} frames={1}>
      <color attach="background" args={['#e9edf1']} />
      {/* Broad softbox overhead */}
      <Lightformer form="rect" intensity={2.6} position={[0, 6, 1]} rotation-x={Math.PI / 2} scale={[10, 6, 1]} />
      {/* Tall strip lights left and right — the long vertical highlights on the glass */}
      <Lightformer form="rect" intensity={3.2} position={[5, 1.5, 1.5]} rotation-y={-Math.PI / 2} scale={[1.1, 9, 1]} />
      <Lightformer form="rect" intensity={1.6} position={[-5, 1.5, 0.5]} rotation-y={Math.PI / 2} scale={[0.7, 9, 1]} />
      {/* Dark cards behind and beside, for crisp glass edge definition */}
      <Lightformer form="rect" intensity={1} color="#1d2b3b" position={[-3.5, 1, -5]} scale={[3, 10, 1]} />
      <Lightformer form="rect" intensity={1} color="#22303f" position={[3.8, 1, -5]} scale={[2, 10, 1]} />
      {/* Soft fill from the front and a pale floor bounce */}
      <Lightformer form="rect" intensity={0.7} position={[0, 1, 6]} scale={[8, 4, 1]} />
      <Lightformer form="rect" intensity={0.5} color="#f2f4f1" position={[0, -4, 0]} rotation-x={-Math.PI / 2} scale={[12, 12, 1]} />
    </Environment>
  );
}

/** Keeps the renderer's frameloop in sync with active / reduced motion and reports context loss. */
function RendererControl({ active, reducedMotion, onError }: { active: boolean; reducedMotion: boolean; onError?: () => void }) {
  const { gl, setFrameloop, invalidate } = useThree();
  useEffect(() => {
    setFrameloop(!active ? 'never' : reducedMotion ? 'demand' : 'always');
    if (active) invalidate();
  }, [active, reducedMotion, setFrameloop, invalidate]);
  useEffect(() => {
    const el = gl.domElement;
    const lost = (e: Event) => {
      e.preventDefault();
      onError?.();
    };
    el.addEventListener('webglcontextlost', lost);
    return () => el.removeEventListener('webglcontextlost', lost);
  }, [gl, onError]);
  // Pause when the tab is hidden.
  useEffect(() => {
    const vis = () => setFrameloop(document.hidden || !active ? 'never' : reducedMotion ? 'demand' : 'always');
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  }, [active, reducedMotion, setFrameloop]);
  return null;
}

export default function FlaskScene({
  quality,
  reducedMotion,
  active,
  exploring,
  rotateNudge,
  resetToken,
  onReady,
  onError,
  onPerformance,
  className,
  backdrop = '#F7F8FA',
}: FlaskSceneProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const pointer = useRef({ x: 0, y: 0, active: false });
  const dragDelta = useRef(0);
  const readyFired = useRef(false);
  const perf = useRef({ frames: 0, total: 0, done: false });
  const cbs = useRef({ onReady, onPerformance });
  cbs.current = { onReady, onPerformance };

  // Pointer: window-level, normalised against the canvas centre; ignored while reduced motion.
  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch' && !exploring) return;
      const el = wrap.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const nx = ((e.clientX - (r.left + r.width / 2)) / Math.max(r.width, 1)) * 2;
      const ny = ((e.clientY - (r.top + r.height / 2)) / Math.max(r.height, 1)) * 2;
      // Response falls off with distance so far-away cursor movement barely registers.
      const falloff = 1 / (1 + Math.max(0, Math.hypot(nx, ny) - 1) * 1.5);
      pointer.current.x = THREE.MathUtils.clamp(nx, -1, 1) * falloff;
      pointer.current.y = THREE.MathUtils.clamp(ny, -1, 1) * falloff;
      pointer.current.active = true;
    };
    const leave = () => {
      pointer.current.x = 0;
      pointer.current.y = 0;
      pointer.current.active = false;
    };
    window.addEventListener('pointermove', move, { passive: true });
    document.documentElement.addEventListener('pointerleave', leave);
    return () => {
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', leave);
    };
  }, [exploring]);

  // Drag-to-rotate (mouse, pen and touch) while exploring.
  const dragging = useRef<{ id: number; x: number } | null>(null);
  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (!exploring) return;
      dragging.current = { id: e.pointerId, x: e.clientX };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    },
    [exploring],
  );
  const onPointerMove = useCallback((e: React.PointerEvent) => {
    const d = dragging.current;
    if (!d || d.id !== e.pointerId) return;
    dragDelta.current += (e.clientX - d.x) * 0.008;
    d.x = e.clientX;
  }, []);
  const endDrag = useCallback((e: React.PointerEvent) => {
    if (dragging.current?.id === e.pointerId) dragging.current = null;
  }, []);

  const onFrameStats = useCallback((dt: number) => {
    if (!readyFired.current) {
      readyFired.current = true;
      // Fire after the first frame has been presented.
      requestAnimationFrame(() => cbs.current.onReady?.());
    }
    const p = perf.current;
    if (p.done) return;
    p.frames++;
    if (p.frames > 12) p.total += dt;
    if (p.frames >= 102) {
      p.done = true;
      const avg = p.total / 90;
      cbs.current.onPerformance?.(avg < 0.021 ? 'high' : avg < 0.036 ? 'standard' : 'low');
    }
  }, []);

  return (
    <div
      ref={wrap}
      className={className}
      style={{ position: 'relative', width: '100%', height: '100%', touchAction: exploring ? 'none' : 'auto', cursor: exploring ? 'grab' : undefined }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <SceneBoundary onError={onError}>
        <Canvas
          dpr={DPR[quality]}
          // offsetSize: measure layout size, not the transformed rect — the shell scales this stage.
          resize={{ offsetSize: true, debounce: 0 }}
          frameloop={!active ? 'never' : reducedMotion ? 'demand' : 'always'}
          gl={{ alpha: true, antialias: true, powerPreference: 'high-performance', premultipliedAlpha: true, preserveDrawingBuffer: false }}
          camera={{ fov: 27, near: 0.1, far: 60, position: [0, 3.25, 10.4] }}
          onCreated={({ gl, scene, camera }) => {
            camera.lookAt(0, 1.38, 0);
            gl.setClearColor(0x000000, 0);
            gl.toneMapping = THREE.NeutralToneMapping;
            gl.toneMappingExposure = 1.0;
            scene.background = null;
          }}
          style={{ position: 'absolute', inset: 0 }}
          aria-hidden="true"
        >
          <RendererControl active={active} reducedMotion={reducedMotion} onError={onError} />
          <StudioEnvironment />
          <FlaskModel
            quality={quality}
            reducedMotion={reducedMotion}
            exploring={exploring}
            rotateNudge={rotateNudge}
            resetToken={resetToken}
            backdrop={backdrop}
            pointer={pointer}
            dragDelta={dragDelta}
            onFrameStats={onFrameStats}
          />
        </Canvas>
      </SceneBoundary>
    </div>
  );
}

export { isWebGLAvailable } from './webgl';
