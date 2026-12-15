/**
 * Custom GLSL for the laboratory flask: liquid volume, liquid surface, bubbles,
 * suspended particles, the fresnel glass layer (LOW quality) and the ground shadow.
 *
 * All shaders end with three's tone-mapping and colour-space chunks so they match
 * the renderer's output pipeline. Colours arrive as linear THREE.Color uniforms.
 */

/** Shared: gravity plane + inner radius lookup table. */
export const COMMON = /* glsl */ `
  #define PROFILE_N 64
  uniform float uProfile[PROFILE_N];
  uniform float uProfileY0;
  uniform float uProfileY1;
  uniform vec3 uPlanePoint;   // world-space point on the liquid surface plane
  uniform vec3 uPlaneNormal;  // world-space surface normal (gravity up + slosh)
  uniform mat4 uFlaskInverse; // world → flask local

  float innerRadius(float y) {
    float t = clamp((y - uProfileY0) / (uProfileY1 - uProfileY0), 0.0, 1.0) * float(PROFILE_N - 1);
    int i = int(floor(t));
    int j = min(i + 1, PROFILE_N - 1);
    float f = fract(t);
    float a = 0.0; float b = 0.0;
    for (int k = 0; k < PROFILE_N; k++) {
      if (k == i) a = uProfile[k];
      if (k == j) b = uProfile[k];
    }
    return mix(a, b, f);
  }

  float planeDistance(vec3 worldPos) {
    return dot(worldPos - uPlanePoint, uPlaneNormal);
  }
`;

const OUTPUT = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

// ---------------------------------------------------------------------------
// Liquid volume
// ---------------------------------------------------------------------------
export const liquidVertex = /* glsl */ `
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec3 vLocal;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    vLocal = position;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

export const liquidFragment = /* glsl */ `
  ${COMMON}
  uniform vec3 uPale;
  uniform vec3 uLiquid;
  uniform vec3 uDeep;
  uniform float uOpacity;
  uniform float uDepth;      // liquid depth at rest (for normalising)
  uniform float uTime;
  uniform float uBack;       // 1 when rendering back faces
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec3 vLocal;

  // Cheap value noise for soft internal light variation.
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }

  void main() {
    float pd = planeDistance(vWorld);
    if (pd > 0.0) discard;

    vec3 V = normalize(cameraPosition - vWorld);
    vec3 N = normalize(vNormalW) * (uBack > 0.5 ? -1.0 : 1.0);
    float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
    float fres = pow(1.0 - ndv, 2.2);
    float thick = ndv;                         // longer path through the centre
    float depth = clamp(-pd / uDepth, 0.0, 1.0);

    vec3 col = mix(mix(uPale, uLiquid, 0.55), uLiquid, smoothstep(0.1, 0.7, thick));
    col = mix(col, uDeep, 0.22 + 0.5 * depth * thick);

    // Soft transmitted light pooling below the surface and slow internal variation.
    float n = noise(vLocal.xz * 3.2 + vec2(uTime * 0.05, -uTime * 0.04));
    float n2 = noise(vLocal.xy * 5.0 + uTime * 0.03);
    col += uPale * (0.08 * smoothstep(0.22, 0.0, depth));
    col *= 0.97 + 0.06 * (n * n2);

    // Bright meniscus line where the surface meets the glass, seen from the side.
    float line = smoothstep(0.03, 0.0, -pd) * (0.35 + 0.65 * fres);
    col = mix(col, uPale + 0.1, line * 0.3);

    // Edge brightening (light wrapping round the curved liquid).
    col = mix(col, uPale, fres * 0.3);

    float alpha = mix(0.6, 0.9, thick) * uOpacity;
    alpha = mix(alpha, alpha * 0.55, uBack);
    alpha = max(alpha, line * 0.5 * uOpacity);
    gl_FragColor = vec4(col, alpha);
    ${OUTPUT}
  }
`;

// ---------------------------------------------------------------------------
// Liquid surface (a level disk clipped to the flask's inner profile)
// ---------------------------------------------------------------------------
export const surfaceVertex = /* glsl */ `
  ${COMMON}
  uniform float uTime;
  uniform float uWave;
  varying vec3 vWorld;
  varying vec3 vN;
  varying float vEdge;
  varying float vInside;

  float waves(vec2 p, float t) {
    return sin(p.x * 6.3 + t * 1.25) * cos(p.y * 5.1 - t * 1.05) * 0.55
         + sin((p.x + p.y) * 10.7 + t * 2.1) * 0.25
         + sin((p.x - p.y) * 15.0 - t * 2.7) * 0.12;
  }

  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vec3 local = (uFlaskInverse * w).xyz;
    float rIn = innerRadius(local.y);
    float r = length(local.xz);
    float edge = rIn - r;                     // distance to the glass
    vEdge = edge;
    vInside = edge;

    float e = 0.02;
    float h  = waves(position.xz, uTime);
    float hx = waves(position.xz + vec2(e, 0.0), uTime);
    float hz = waves(position.xz + vec2(0.0, e), uTime);
    float damp = smoothstep(0.0, 0.12, edge);
    // Meniscus: the surface climbs the glass very slightly.
    float men = exp(-max(edge, 0.0) * 55.0) * 0.022;
    vec3 n = normalize(vec3(-(hx - h) / e * uWave * damp, 1.0, -(hz - h) / e * uWave * damp));
    vec3 displaced = position + vec3(0.0, h * uWave * damp + men, 0.0);
    w = modelMatrix * vec4(displaced, 1.0);
    vWorld = w.xyz;
    vN = normalize(mat3(modelMatrix) * n);
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

export const surfaceFragment = /* glsl */ `
  uniform vec3 uPale;
  uniform vec3 uLiquid;
  uniform vec3 uDeep;
  uniform float uOpacity;
  varying vec3 vWorld;
  varying vec3 vN;
  varying float vEdge;
  varying float vInside;

  void main() {
    if (vInside < 0.004) discard;
    vec3 V = normalize(cameraPosition - vWorld);
    vec3 N = normalize(vN);
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float fres = pow(1.0 - ndv, 3.0);

    // Studio reflection: a broad softbox overhead and a narrow strip to the right.
    vec3 R = reflect(-V, N);
    float softbox = smoothstep(0.55, 0.95, R.y) * 0.55;
    float strip = smoothstep(0.86, 0.99, dot(normalize(R), normalize(vec3(0.75, 0.55, 0.2)))) * 0.9;
    vec3 L = normalize(vec3(-0.35, 1.0, 0.45));
    float spec = pow(max(dot(reflect(-L, N), V), 0.0), 90.0) * 0.6;

    vec3 col = mix(uLiquid, uPale, 0.55);
    col = mix(col, uDeep, 0.12);
    col += (softbox + strip) * fres * 0.9 + spec;
    // Meniscus ring: brighter, slightly more opaque.
    float ring = smoothstep(0.05, 0.006, vEdge);
    col = mix(col, uPale + 0.18, ring * 0.55);

    float alpha = (0.5 + 0.35 * fres + ring * 0.25) * uOpacity;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// ---------------------------------------------------------------------------
// Bubbles (instanced)
// ---------------------------------------------------------------------------
export const bubbleVertex = /* glsl */ `
  attribute float aFade;
  varying vec3 vN;
  varying vec3 vV;
  varying float vFade;
  void main() {
    vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
    vV = normalize(cameraPosition - w.xyz);
    vFade = aFade;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

export const bubbleFragment = /* glsl */ `
  uniform vec3 uPale;
  uniform float uOpacity;
  varying vec3 vN;
  varying vec3 vV;
  varying float vFade;
  void main() {
    float ndv = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
    float rim = pow(1.0 - ndv, 2.5);
    vec3 L = normalize(vec3(-0.4, 0.9, 0.5));
    float spec = pow(max(dot(normalize(vN), L), 0.0), 40.0);
    vec3 col = mix(uPale, vec3(1.0), 0.6 * rim + spec);
    float alpha = (rim * 0.6 + spec * 0.8 + 0.04) * vFade * uOpacity;
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// ---------------------------------------------------------------------------
// Suspended particles
// ---------------------------------------------------------------------------
export const particleVertex = /* glsl */ `
  uniform float uPixelRatio;
  uniform float uSize;
  attribute float aSize;
  varying vec3 vWorld;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    vec4 mv = viewMatrix * w;
    gl_PointSize = uSize * aSize * uPixelRatio * (8.0 / -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`;

export const particleFragment = /* glsl */ `
  uniform vec3 uPlanePoint;
  uniform vec3 uPlaneNormal;
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec3 vWorld;
  void main() {
    if (dot(vWorld - uPlanePoint, uPlaneNormal) > -0.03) discard;
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    if (d > 0.5) discard;
    float a = smoothstep(0.5, 0.1, d) * uOpacity;
    gl_FragColor = vec4(uColor, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// ---------------------------------------------------------------------------
// Fresnel glass layer — used alone on LOW quality, and as a crisp edge layer elsewhere.
// ---------------------------------------------------------------------------
export const glassVertex = /* glsl */ `
  varying vec3 vN;
  varying vec3 vWorld;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

export const glassFragment = /* glsl */ `
  uniform vec3 uTint;
  uniform vec3 uEdge;
  uniform float uStrength;
  varying vec3 vN;
  varying vec3 vWorld;
  void main() {
    vec3 V = normalize(cameraPosition - vWorld);
    vec3 N = normalize(vN);
    if (!gl_FrontFacing) N = -N;
    float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
    float fres = pow(1.0 - ndv, 3.0);
    vec3 R = reflect(-V, N);
    // Tall strip lights left and right (crisp), a broad softbox overhead (soft).
    float stripR = smoothstep(0.90, 0.985, dot(R, normalize(vec3(0.97, 0.12, 0.22))));
    float stripR2 = smoothstep(0.965, 0.995, dot(R, normalize(vec3(0.55, 0.05, 0.84)))) * 0.55;
    float stripL = smoothstep(0.93, 0.99, dot(R, normalize(vec3(-0.96, 0.08, 0.26)))) * 0.75;
    float top = smoothstep(0.75, 0.98, R.y) * 0.35;
    float hi = stripR + stripR2 + stripL + top;
    // Thin dark silhouette line (like black cards in product photography).
    float edge = smoothstep(0.80, 0.985, 1.0 - ndv);
    vec3 col = mix(uTint, uEdge, edge);
    col = mix(col, vec3(1.0), clamp(hi, 0.0, 1.0));
    float alpha = (0.02 + fres * 0.22 + edge * 0.55 + hi * 0.7) * uStrength;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// ---------------------------------------------------------------------------
// Ground shadow + faint pale-green caustic
// ---------------------------------------------------------------------------
export const shadowVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const shadowFragment = /* glsl */ `
  uniform vec3 uShadow;
  uniform vec3 uCaustic;
  uniform float uStrength;
  uniform float uSpread;
  uniform float uCausticStrength;
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    // Soft core under the base plus a wide penumbra.
    float d = length(p * vec2(1.0, 1.9)) / uSpread;
    float core = smoothstep(0.62, 0.0, d);
    float pen = smoothstep(1.0, 0.0, d);
    float a = (core * core * 0.55 + pen * pen * 0.25) * uStrength;
    // Caustic: light focused through the liquid lands slightly in front of the flask.
    vec2 q = (p - vec2(0.12, -0.18)) * vec2(1.25, 2.6) / uSpread;
    float c = smoothstep(0.55, 0.0, length(q));
    float ripple = 0.75 + 0.25 * sin(length(q) * 22.0 - uTime * 0.6);
    float ca = c * c * ripple * uCausticStrength;
    vec3 col = mix(uShadow, uCaustic, clamp(ca / max(a + ca, 1e-3), 0.0, 1.0));
    gl_FragColor = vec4(col, clamp(a + ca * 0.6, 0.0, 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
