/**
 * Procedural Erlenmeyer flask geometry.
 *
 * The flask is a solid of revolution: a closed wall cross-section (outer surface up,
 * rolled lip, inner surface back down) is lathed around the Y axis, giving genuine glass
 * thickness with separate inner and outer surfaces. The liquid volume follows the inner
 * cavity and is clipped in its shader by a gravity-aligned plane.
 *
 * Units: flask height ≈ 3.2, base radius ≈ 1.05, origin at the centre of the base.
 */
import * as THREE from 'three';

export const WALL = 0.034; // side wall thickness
export const BASE = 0.07; // base thickness
export const NECK_R = 0.34;
export const NECK_TOP = 3.2;
export const BODY_R = 1.05;

type P = [number, number];

function bezier(a: P, c: P, b: P, n: number): P[] {
  const out: P[] = [];
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    out.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]);
  }
  return out;
}

function arc(cx: number, cy: number, r: number, a0: number, a1: number, n: number): P[] {
  const out: P[] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return out;
}

function resample(points: P[], step: number): P[] {
  const out: P[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    const len = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.ceil(len / step));
    for (let k = 1; k <= n; k++) out.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]);
  }
  return out;
}

/** Outer profile from the base centre to the top of the neck (before the lip roll). */
export function outerProfile(): P[] {
  const pts: P[] = [];
  const corner = 0.11;
  pts.push([0, 0]);
  pts.push([BODY_R - corner, 0]);
  // Rounded heel: quarter arc into the conical wall.
  const coneTop: P = [0.58, 1.75];
  const heelEnd: P = [BODY_R - 0.012, corner * 0.9];
  pts.push(...bezier([BODY_R - corner, 0], [BODY_R + 0.004, 0.004], heelEnd, 10));
  // Straight conical wall.
  pts.push(coneTop);
  // Shoulder blending into the neck.
  // Control point sits where the cone line meets the neck line, so the tangent is continuous.
  const slope = (coneTop[0] - heelEnd[0]) / (coneTop[1] - heelEnd[1]);
  const ctrlY = coneTop[1] + (NECK_R - coneTop[0]) / slope;
  pts.push(...bezier(coneTop, [NECK_R, ctrlY], [NECK_R, ctrlY + 0.12], 20));
  // Neck.
  pts.push([NECK_R, NECK_TOP]);
  return resample(pts, 0.05);
}

/**
 * Offset a profile inward along its normals by a constant wall thickness, then flatten
 * everything below the base thickness onto the inner floor. Avoids folded geometry at the heel.
 */
function offsetInward(profile: P[], t: number, baseT: number): P[] {
  const raw: P[] = [];
  for (let i = 0; i < profile.length; i++) {
    const a = profile[Math.max(0, i - 1)];
    const b = profile[Math.min(profile.length - 1, i + 1)];
    const tx = b[0] - a[0];
    const ty = b[1] - a[1];
    const len = Math.hypot(tx, ty) || 1;
    // Outward normal for a profile walking up the outside is (ty, -tx); inward is the opposite.
    raw.push([Math.max(0, profile[i][0] - (ty / len) * t), profile[i][1] + (tx / len) * t]);
  }
  const out: P[] = [[0, baseT]];
  for (const [x, y] of raw) {
    if (y <= baseT + 1e-4) continue;
    const prev = out[out.length - 1];
    if (y <= prev[1]) continue; // keep strictly rising
    if (out.length === 1) out.push([x + (baseT - y) * 0, baseT]);
    out.push([x, y]);
  }
  // Inner floor meets the wall with a small rounded fillet.
  if (out.length > 3) {
    const [x2, y2] = out[2];
    out[1] = [x2 - 0.03, baseT];
    out.splice(2, 0, [x2 - 0.006, baseT + Math.min(0.02, (y2 - baseT) * 0.5)]);
  }
  return out;
}

export function innerProfile(): P[] {
  return offsetInward(outerProfile(), WALL, BASE);
}

/** Closed wall cross-section: outer up → rolled lip → inner down. */
export function shellProfile(): THREE.Vector2[] {
  const outer = outerProfile();
  const inner = innerProfile();
  const lipR = WALL * 0.5 + 0.012;
  const cx = NECK_R - WALL * 0.5 + 0.012;
  const cy = NECK_TOP;
  // Slight outward flare then a rounded bead.
  const lip = arc(cx, cy, lipR, 0, Math.PI, 14);
  const innerTop = inner[inner.length - 1];
  const pts: P[] = [...outer.slice(0, -1), [NECK_R + 0.006, NECK_TOP - 0.06], ...lip, [innerTop[0], NECK_TOP - 0.02], ...inner.slice(0, -1).reverse()];
  return pts.map(([x, y]) => new THREE.Vector2(x, y));
}

/** Inner radius at height y (linear interpolation over the inner profile). */
export function makeInnerRadius(): (y: number) => number {
  const inner = innerProfile().filter((p, i, arr) => i === 0 || p[1] > arr[i - 1][1] + 1e-5);
  return (y: number) => {
    if (y <= inner[0][1]) return 0;
    for (let i = 1; i < inner.length; i++) {
      if (y <= inner[i][1]) {
        const [r0, y0] = inner[i - 1];
        const [r1, y1] = inner[i];
        return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0 || 1);
      }
    }
    return inner[inner.length - 1][0];
  };
}

export const PROFILE_SAMPLES = 64;
export const PROFILE_Y0 = BASE;
export const PROFILE_Y1 = NECK_TOP;

/** Uniformly sampled inner radius table for shaders. */
export function innerRadiusTable(): Float32Array {
  const f = makeInnerRadius();
  const out = new Float32Array(PROFILE_SAMPLES);
  for (let i = 0; i < PROFILE_SAMPLES; i++) out[i] = f(PROFILE_Y0 + ((PROFILE_Y1 - PROFILE_Y0) * i) / (PROFILE_SAMPLES - 1));
  return out;
}

/** Height at which the liquid occupies `fraction` of the cavity volume (up to the neck top). */
export function fillHeight(fraction: number): number {
  const f = makeInnerRadius();
  const dy = 0.002;
  let total = 0;
  for (let y = BASE; y < NECK_TOP; y += dy) total += Math.PI * f(y) ** 2 * dy;
  let acc = 0;
  for (let y = BASE; y < NECK_TOP; y += dy) {
    acc += Math.PI * f(y) ** 2 * dy;
    if (acc >= total * fraction) return y;
  }
  return NECK_TOP;
}

export function createShellGeometry(segments: number): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry(shellProfile(), segments);
  g.computeVertexNormals();
  return g;
}

/** Liquid cavity: inner profile slightly inset, from the base to below the neck top (clipped by shader). */
export function createLiquidGeometry(segments: number, maxY: number): THREE.BufferGeometry {
  const inset = 0.006;
  const inner = innerProfile().filter((p) => p[1] <= maxY);
  const pts = inner.map(([x, y], i) => new THREE.Vector2(i === 0 ? 0 : Math.max(0, x - inset), y + (i === 0 ? inset : 0)));
  const g = new THREE.LatheGeometry(pts, segments);
  g.computeVertexNormals();
  return g;
}
