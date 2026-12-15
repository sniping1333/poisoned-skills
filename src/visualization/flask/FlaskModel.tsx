/**
 * The flask object: glass shell, liquid volume, level liquid surface, bubbles,
 * suspended particles and ground shadow, plus the motion model (idle float, pointer
 * response, rotation spring, damped liquid slosh).
 */
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MeshTransmissionMaterial } from '@react-three/drei';
import * as THREE from 'three';
import {
  bubbleFragment,
  bubbleVertex,
  glassFragment,
  glassVertex,
  liquidFragment,
  liquidVertex,
  particleFragment,
  particleVertex,
  shadowFragment,
  shadowVertex,
  surfaceFragment,
  surfaceVertex,
} from '../../shaders/flask';
import {
  BASE,
  BODY_R,
  NECK_TOP,
  PROFILE_Y0,
  PROFILE_Y1,
  createLiquidGeometry,
  createShellGeometry,
  fillHeight,
  innerRadiusTable,
  makeInnerRadius,
} from './geometry';

export type Quality = 'high' | 'standard' | 'low';

export interface FlaskModelProps {
  quality: Quality;
  reducedMotion: boolean;
  exploring: boolean;
  rotateNudge: number;
  resetToken: number;
  backdrop: string;
  dragDelta: React.MutableRefObject<number>;
  pointer: React.MutableRefObject<{ x: number; y: number; active: boolean }>;
  onFrameStats?: (dt: number) => void;
}

const QUALITY = {
  high: { segments: 128, bubbles: 40, particles: 70, surfaceSeg: 96 },
  standard: { segments: 80, bubbles: 18, particles: 28, surfaceSeg: 64 },
  low: { segments: 96, bubbles: 6, particles: 0, surfaceSeg: 40 },
} as const;

const COLORS = {
  pale: new THREE.Color('#C4DFBA'),
  liquid: new THREE.Color('#77B65A'),
  deep: new THREE.Color('#427653'),
  shadow: new THREE.Color('#14263D'),
  caustic: new THREE.Color('#9FCC86'),
  glassTint: new THREE.Color('#EEF3F6'),
  glassEdge: new THREE.Color('#3E5164'),
};

const FILL_FRACTION = 0.46;
const NUDGE_STEP = THREE.MathUtils.degToRad(25);
const UP = new THREE.Vector3(0, 1, 0);
/** Render layer for the reflective glass edge layer (main pass only). */
export const EDGE_LAYER = 1;

interface Bubble {
  x: number;
  z: number;
  y: number;
  speed: number;
  size: number;
  phase: number;
  wob: number;
  delay: number;
  fade: number;
}

function rand(a: number, b: number) {
  return a + Math.random() * (b - a);
}

export function FlaskModel({ quality, reducedMotion, exploring, rotateNudge, resetToken, backdrop, dragDelta, pointer, onFrameStats }: FlaskModelProps) {
  const q = QUALITY[quality];
  const { camera, invalidate } = useThree();

  const fillY = useMemo(() => fillHeight(FILL_FRACTION), []);
  const innerR = useMemo(() => makeInnerRadius(), []);
  const profile = useMemo(() => innerRadiusTable(), []);
  const shellGeo = useMemo(() => createShellGeometry(q.segments), [q.segments]);
  const liquidGeo = useMemo(() => createLiquidGeometry(q.segments, Math.min(NECK_TOP - 0.2, fillY + 0.6)), [q.segments, fillY]);
  const surfaceGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(2.3, 2.3, q.surfaceSeg, q.surfaceSeg);
    g.rotateX(-Math.PI / 2);
    return g;
  }, [q.surfaceSeg]);
  const bubbleGeo = useMemo(() => new THREE.SphereGeometry(1, 14, 10), []);
  useEffect(() => () => [shellGeo, liquidGeo, surfaceGeo, bubbleGeo].forEach((g) => g.dispose()), [shellGeo, liquidGeo, surfaceGeo, bubbleGeo]);

  // Shared uniforms (plane + profile) referenced by several materials.
  const shared = useMemo(
    () => ({
      uProfile: { value: Array.from(profile) },
      uProfileY0: { value: PROFILE_Y0 },
      uProfileY1: { value: PROFILE_Y1 },
      uPlanePoint: { value: new THREE.Vector3(0, fillY, 0) },
      uPlaneNormal: { value: new THREE.Vector3(0, 1, 0) },
      uFlaskInverse: { value: new THREE.Matrix4() },
      uTime: { value: 0 },
      uOpacity: { value: 1 },
      uPale: { value: COLORS.pale },
      uLiquid: { value: COLORS.liquid },
      uDeep: { value: COLORS.deep },
    }),
    [profile, fillY],
  );

  const liquidFront = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: liquidVertex,
        fragmentShader: liquidFragment,
        uniforms: { ...shared, uDepth: { value: fillY - BASE }, uBack: { value: 0 } },
        transparent: true,
        depthWrite: false,
        side: THREE.FrontSide,
      }),
    [shared, fillY],
  );
  const liquidBack = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: liquidVertex,
        fragmentShader: liquidFragment,
        uniforms: { ...shared, uDepth: { value: fillY - BASE }, uBack: { value: 1 } },
        transparent: true,
        depthWrite: false,
        side: THREE.BackSide,
      }),
    [shared, fillY],
  );
  const surfaceMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: surfaceVertex,
        fragmentShader: surfaceFragment,
        uniforms: { ...shared, uWave: { value: 0.003 } },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    [shared],
  );
  const bubbleMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: bubbleVertex,
        fragmentShader: bubbleFragment,
        uniforms: { uPale: shared.uPale, uOpacity: shared.uOpacity },
        transparent: true,
        depthWrite: false,
      }),
    [shared],
  );
  const particleMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: particleVertex,
        fragmentShader: particleFragment,
        uniforms: {
          uPlanePoint: shared.uPlanePoint,
          uPlaneNormal: shared.uPlaneNormal,
          uColor: { value: new THREE.Color('#E6F2DF') },
          uOpacity: { value: 0.32 },
          uPixelRatio: { value: 1 },
          uSize: { value: 2.2 },
        },
        transparent: true,
        depthWrite: false,
      }),
    [shared],
  );
  const glassEdgeMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: glassVertex,
        fragmentShader: glassFragment,
        uniforms: { uTint: { value: COLORS.glassTint }, uEdge: { value: COLORS.glassEdge }, uStrength: { value: quality === 'low' ? 1 : 0.62 } },
        transparent: true,
        depthWrite: false,
        // Coincides with the transmission glass surface: pull forward to avoid z-fighting.
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        side: THREE.DoubleSide,
      }),
    [quality],
  );
  const shadowMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: shadowVertex,
        fragmentShader: shadowFragment,
        uniforms: {
          uShadow: { value: COLORS.shadow },
          uCaustic: { value: COLORS.caustic },
          uStrength: { value: 0.32 },
          uSpread: { value: 1 },
          uCausticStrength: { value: quality === 'low' ? 0 : 0.16 },
          uTime: shared.uTime,
        },
        transparent: true,
        depthWrite: false,
      }),
    [quality, shared],
  );
  useEffect(
    () => () => [liquidFront, liquidBack, surfaceMat, bubbleMat, particleMat, glassEdgeMat, shadowMat].forEach((m) => m.dispose()),
    [liquidFront, liquidBack, surfaceMat, bubbleMat, particleMat, glassEdgeMat, shadowMat],
  );

  // Bubbles ---------------------------------------------------------------
  const bubbleMesh = useRef<THREE.InstancedMesh>(null);
  const bubbles = useMemo<Bubble[]>(() => {
    const list: Bubble[] = [];
    for (let i = 0; i < q.bubbles; i++) list.push(spawnBubble(innerR, fillY, true));
    return list;
  }, [q.bubbles, innerR, fillY]);
  const fadeAttr = useMemo(() => new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, q.bubbles)), 1), [q.bubbles]);
  useEffect(() => {
    bubbleGeo.setAttribute('aFade', fadeAttr);
  }, [bubbleGeo, fadeAttr]);

  // Particles -------------------------------------------------------------
  const particleGeo = useMemo(() => {
    const n = q.particles;
    const pos = new Float32Array(n * 3);
    const size = new Float32Array(n);
    const seeds: number[] = [];
    for (let i = 0; i < n; i++) {
      const y = rand(BASE + 0.08, fillY - 0.05);
      const r = Math.sqrt(Math.random()) * innerR(y) * 0.85;
      const a = Math.random() * Math.PI * 2;
      pos.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3);
      size[i] = rand(0.5, 1.4);
      seeds.push(Math.random() * 100);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    g.userData.base = pos.slice();
    g.userData.seeds = seeds;
    return g;
  }, [q.particles, innerR, fillY]);
  useEffect(() => () => particleGeo.dispose(), [particleGeo]);

  // Motion state ------------------------------------------------------------
  const flask = useRef<THREE.Group>(null);
  const edgeMesh = useRef<THREE.Mesh>(null);
  const surface = useRef<THREE.Mesh>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const st = useRef({
    t: 0,
    rotY: -0.35,
    rotYv: 0,
    rotX: 0,
    rotZ: 0,
    prevRotX: 0,
    prevRotZ: 0,
    prevVX: 0,
    prevVZ: 0,
    prevRotY: -0.35,
    floatY: 0,
    prevFloatV: 0,
    prevFloatY: 0,
    sx: 0,
    sxv: 0,
    sz: 0,
    szv: 0,
    energy: 0,
    explore: exploring ? 1 : 0,
    camX: 0,
    camY: 0,
    nudgeBase: 0,
    drag: 0,
    settled: false,
    /** Frames still to render in on-demand mode (the transmission buffer lags one frame). */
    pending: 4,
  });

  // Reset: rotation and camera return to default.
  const firstReset = useRef(true);
  useEffect(() => {
    if (firstReset.current) {
      firstReset.current = false;
      return;
    }
    st.current.nudgeBase = rotateNudge;
    st.current.drag = 0;
    dragDelta.current = 0;
    invalidate();
    // rotateNudge intentionally read at reset time only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetToken]);

  useEffect(() => {
    st.current.settled = false;
    st.current.pending = 4;
    invalidate();
  }, [rotateNudge, exploring, reducedMotion, quality, resetToken, invalidate]);

  useEffect(() => {
    edgeMesh.current?.layers.set(EDGE_LAYER);
  }, []);

  // Main render pass (priority 1 → runs after the transmission material has filled its
  // buffer at priority 0). Only this pass sees the edge layer.
  useFrame(({ gl, scene, camera: cam }) => {
    cam.layers.enable(EDGE_LAYER);
    gl.render(scene, cam);
    cam.layers.disable(EDGE_LAYER);
  }, 1);

  const tmpV = useMemo(() => new THREE.Vector3(), []);
  const tmpQ = useMemo(() => new THREE.Quaternion(), []);
  const tmpM = useMemo(() => new THREE.Matrix4(), []);
  const tmpN = useMemo(() => new THREE.Vector3(), []);

  useFrame((state, rawDt) => {
    const s = st.current;
    const dt = Math.min(rawDt, 1 / 30);
    if (s.pending > 0) {
      s.pending--;
      invalidate();
    }
    onFrameStats?.(rawDt);
    const still = reducedMotion;
    s.t += still ? 0 : dt;
    const t = s.t;
    shared.uTime.value = t;

    // Drag (exploring) accumulates into rotation target.
    if (dragDelta.current) {
      s.drag += dragDelta.current;
      dragDelta.current = 0;
    }

    // Exploration blend (~0.85s to settle).
    const targetE = exploring ? 1 : 0;
    s.explore = still ? targetE : s.explore + (targetE - s.explore) * (1 - Math.exp(-dt * 4.2));

    // Rotation spring about Y.
    const idleRot = still ? 0 : Math.sin(t * 0.13) * 0.045;
    const targetRotY = -0.35 + (rotateNudge - s.nudgeBase) * NUDGE_STEP + s.drag + idleRot;
    if (still) {
      s.rotY = targetRotY;
      s.rotYv = 0;
    } else {
      const k = 38;
      const c = 2 * 0.82 * Math.sqrt(k);
      s.rotYv += (-k * (s.rotY - targetRotY) - c * s.rotYv) * dt;
      s.rotY += s.rotYv * dt;
    }

    // Pointer tilt (a few degrees) and float.
    const p = pointer.current;
    const px = still ? 0 : p.x;
    const py = still ? 0 : p.y;
    const follow = 1 - Math.exp(-dt * 2.6);
    s.rotX += (py * 0.055 - s.rotX) * follow;
    s.rotZ += (-px * 0.045 - s.rotZ) * follow;
    s.floatY = still ? 0 : Math.sin(t * 0.55) * 0.032 + Math.sin(t * 0.91 + 1.3) * 0.008;

    const g = flask.current;
    if (g) {
      g.position.set(0, s.floatY + s.explore * 0.05, 0);
      g.rotation.set(s.rotX, s.rotY, s.rotZ);
      g.updateMatrixWorld(true);
    }

    // Camera: slight pointer parallax; dolly closer when exploring.
    s.camX += (px * 0.2 - s.camX) * follow;
    s.camY += (py * 0.12 - s.camY) * follow;
    const camZ = THREE.MathUtils.lerp(10.4, 8.7, s.explore);
    const camY = THREE.MathUtils.lerp(3.25, 2.95, s.explore) + s.camY;
    camera.position.set(s.camX, camY, camZ);
    camera.lookAt(0, THREE.MathUtils.lerp(1.38, 1.55, s.explore), 0);

    // Liquid slosh: damped spring driven by the flask's angular acceleration (lags, then settles).
    const vX = dt > 0 ? (s.rotX - s.prevRotX) / dt : 0;
    const vZ = dt > 0 ? (s.rotZ - s.prevRotZ) / dt : 0;
    const aX = dt > 0 ? (vX - s.prevVX) / dt : 0;
    const aZ = dt > 0 ? (vZ - s.prevVZ) / dt : 0;
    const floatV = dt > 0 ? (s.floatY - s.prevFloatY) / dt : 0;
    const vRotY = dt > 0 ? (s.rotY - s.prevRotY) / dt : 0;
    s.prevRotX = s.rotX;
    s.prevRotZ = s.rotZ;
    s.prevVX = vX;
    s.prevVZ = vZ;
    s.prevRotY = s.rotY;
    s.prevFloatV = floatV;
    s.prevFloatY = s.floatY;
    if (still) {
      s.sx = s.sz = s.sxv = s.szv = 0;
    } else {
      const k = 26; // ~0.8 Hz, plausible for a flask this size
      const c = 2 * 0.16 * Math.sqrt(k); // light damping: restrained, decays over ~2 s
      const drive = 0.9;
      s.sxv += (-k * s.sx - c * s.sxv + drive * aX * 0.02 + vX * 1.4) * dt;
      s.szv += (-k * s.sz - c * s.szv + drive * aZ * 0.02 + vZ * 1.4) * dt;
      // A gentle rotation impulse also nudges the surface sideways.
      s.szv += vRotY * 0.02 * dt * 60 * 0.02;
      s.sx = THREE.MathUtils.clamp(s.sx + s.sxv * dt, -0.12, 0.12);
      s.sz = THREE.MathUtils.clamp(s.sz + s.szv * dt, -0.12, 0.12);
      const excite = Math.abs(vX) + Math.abs(vZ) + Math.abs(vRotY) * 0.35 + Math.abs(s.sxv) + Math.abs(s.szv);
      s.energy += (Math.min(1, excite) - s.energy) * (1 - Math.exp(-dt * (excite > s.energy ? 6 : 0.8)));
    }

    // Plane: world-level (gravity) normal, tilted only by slosh, through the fill point.
    tmpN.set(s.sz, 1, -s.sx).normalize();
    shared.uPlaneNormal.value.copy(tmpN);
    if (g) {
      tmpV.set(0, fillY, 0).applyMatrix4(g.matrixWorld);
      shared.uPlanePoint.value.copy(tmpV);
      shared.uFlaskInverse.value.copy(tmpM.copy(g.matrixWorld).invert());
    }
    if (surface.current) {
      surface.current.position.copy(shared.uPlanePoint.value);
      tmpQ.setFromUnitVectors(UP, tmpN);
      surface.current.quaternion.copy(tmpQ);
    }
    (surfaceMat.uniforms.uWave as { value: number }).value = still ? 0 : 0.0028 + s.energy * 0.018;
    shared.uOpacity.value = THREE.MathUtils.lerp(1, 0.8, s.explore);

    // Shadow follows the flask on the ground; fainter and wider as it floats higher.
    if (shadow.current) {
      const h = s.floatY + s.explore * 0.05;
      shadow.current.position.set(Math.sin(s.rotZ) * -0.4, -0.06, 0);
      (shadowMat.uniforms.uStrength as { value: number }).value = 0.42 - h * 1.4;
      (shadowMat.uniforms.uSpread as { value: number }).value = 1 + h * 1.4;
    }

    // Bubbles rise inside the liquid and fade as they reach the surface.
    const mesh = bubbleMesh.current;
    if (mesh && g) {
      for (let i = 0; i < bubbles.length; i++) {
        const b = bubbles[i];
        if (!still) {
          if (b.delay > 0) {
            b.delay -= dt;
          } else {
            b.y += b.speed * dt;
            b.size = Math.min(b.size * (1 + dt * 0.05), 0.034);
          }
        }
        const wx = b.x + Math.sin(t * b.wob + b.phase) * 0.012;
        const wz = b.z + Math.cos(t * b.wob * 0.8 + b.phase) * 0.012;
        tmpV.set(wx, b.y, wz).applyMatrix4(g.matrixWorld);
        const dist = shared.uPlaneNormal.value.dot(tmpV.sub(shared.uPlanePoint.value)); // < 0 below surface
        const fadeIn = b.delay > 0 ? 0 : Math.min(1, (b.y - b.fade) / 0.12);
        const fadeOut = THREE.MathUtils.clamp(-dist / 0.08, 0, 1);
        const f = still ? 0.85 : fadeIn * fadeOut;
        fadeAttr.setX(i, f);
        tmpM.compose(tmpV.set(wx, b.y, wz), tmpQ.identity(), tmpN.setScalar(b.size * (0.6 + 0.4 * fadeOut)));
        mesh.setMatrixAt(i, tmpM);
        if (!still && dist > -0.015) Object.assign(b, spawnBubble(innerR, fillY, false));
      }
      tmpN.set(s.sz, 1, -s.sx).normalize();
      mesh.instanceMatrix.needsUpdate = true;
      fadeAttr.needsUpdate = true;
    }

    // Suspended particles drift very slowly.
    if (q.particles && !still) {
      const pos = particleGeo.getAttribute('position') as THREE.BufferAttribute;
      const base = particleGeo.userData.base as Float32Array;
      const seeds = particleGeo.userData.seeds as number[];
      for (let i = 0; i < q.particles; i++) {
        const sd = seeds[i];
        pos.setXYZ(i, base[i * 3] + Math.sin(t * 0.21 + sd) * 0.03, base[i * 3 + 1] + Math.sin(t * 0.13 + sd * 1.7) * 0.025, base[i * 3 + 2] + Math.cos(t * 0.17 + sd) * 0.03);
      }
      pos.needsUpdate = true;
      (particleMat.uniforms.uPixelRatio as { value: number }).value = state.gl.getPixelRatio();
    }
  });

  // Seen through the glass, the backdrop reads slightly brighter than the surrounding page.
  const transmissionBg = useMemo(() => new THREE.Color(backdrop).lerp(new THREE.Color('#ffffff'), 0.35), [backdrop]);
  const transmission =
    quality === 'low' ? null : (
      <MeshTransmissionMaterial
        background={transmissionBg}
        samples={2}
        resolution={quality === 'high' ? 1280 : 768}
        backside={false}
        backsideThickness={0.08}
        thickness={0.09}
        roughness={0}
        ior={1.47}
        chromaticAberration={0}
        anisotropicBlur={0}
        distortion={0}
        temporalDistortion={0}
        clearcoat={1}
        clearcoatRoughness={0.04}
        attenuationDistance={6}
        attenuationColor="#f4f8f6"
        color="#ffffff"
        envMapIntensity={1.15}
        toneMapped
      />
    );

  return (
    <>
      <group ref={flask}>
        {/* Liquid: back faces (depth), front faces, then the small highlights inside it. */}
        <mesh geometry={liquidGeo} material={liquidBack} renderOrder={1} />
        <mesh geometry={liquidGeo} material={liquidFront} renderOrder={2} />
        {q.particles > 0 && <points geometry={particleGeo} material={particleMat} renderOrder={3} />}
        <instancedMesh key={q.bubbles} ref={bubbleMesh} args={[bubbleGeo, bubbleMat, Math.max(1, q.bubbles)]} renderOrder={4} frustumCulled={false} />
        {/* Glass shell (outer + inner surfaces). */}
        {transmission && (
          <mesh geometry={shellGeo} renderOrder={6}>
            {transmission}
          </mesh>
        )}
        {/* Reflective edge layer lives on EDGE_LAYER so the transmission buffer never captures it. */}
        <mesh ref={edgeMesh} geometry={shellGeo} material={glassEdgeMat} renderOrder={7} />
      </group>
      {/* Level liquid surface lives in world space so it stays aligned with gravity. */}
      <mesh ref={surface} geometry={surfaceGeo} material={surfaceMat} renderOrder={5} frustumCulled={false} />
      <mesh ref={shadow} rotation-x={-Math.PI / 2} position={[0, -0.06, 0]} material={shadowMat} renderOrder={0}>
        <planeGeometry args={[BODY_R * 5.2, BODY_R * 5.2]} />
      </mesh>
    </>
  );
}

function spawnBubble(innerR: (y: number) => number, fillY: number, initial: boolean): Bubble {
  const y0 = rand(BASE + 0.05, BASE + 0.35);
  const y = initial ? rand(y0, fillY - 0.1) : y0;
  const r = Math.sqrt(Math.random()) * innerR(y0) * 0.72;
  const a = Math.random() * Math.PI * 2;
  return {
    x: Math.cos(a) * r,
    z: Math.sin(a) * r,
    y,
    speed: rand(0.06, 0.17),
    size: rand(0.013, 0.028),
    phase: Math.random() * 10,
    wob: rand(1.2, 2.6),
    delay: initial ? rand(0, 3) : rand(0.4, 5),
    fade: y0,
  };
}
