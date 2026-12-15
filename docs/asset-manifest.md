# Visual asset manifest

All visual assets shipped with Poisoned Skills are listed here, with their origin and licensing.

## Shipped assets

| Path | Origin | Size | Notes |
| --- | --- | --- | --- |
| `public/assets/images/flask-fallback.webp` | Captured from the project's own real-time `FlaskScene` (HIGH quality, still frame) via Playwright | 1140×1440, ~43 KB, alpha | Desktop static fallback (light appearance) |
| `public/assets/images/flask-fallback-mobile.webp` | Same capture, downscaled | 570×720, ~18 KB, alpha | Mobile static fallback (light) |
| `public/assets/images/flask-fallback-dark.webp` | Same scene with backdrop `#101B2A` | 1140×1440, ~46 KB, alpha | Desktop static fallback (dark appearance) |
| `public/assets/images/flask-fallback-dark-mobile.webp` | Same, downscaled | 570×720, ~19 KB, alpha | Mobile static fallback (dark) |
| `public/assets/images/flask-fallback.png` | Same capture, 256-colour PNG | 570×720, ~14 KB, alpha | Last-resort `<img>` source for browsers without WebP |

Framing: every fallback is a 760×960 (aspect 0.79) capture of the live scene using the identical camera, so
`object-fit: contain` in the flask container swaps seamlessly with the 3D canvas.

Licensing: original work produced for this project; no third-party imagery.

## 3D model

No GLB is shipped. The flask is constructed procedurally at runtime (`src/visualization/flask/geometry.ts`):
a lathed closed wall cross-section (outer surface, rolled lip, inner surface) gives real glass thickness
(side wall 0.034, base 0.07 in scene units); the liquid volume follows the inner cavity and is clipped in its
shader by a gravity-aligned plane; the liquid surface is a separate world-space mesh clipped to the inner
profile. No textures, no baked lighting or shadows, no external HDR (lighting is a procedural Lightformer
studio rendered to a cubemap at runtime).
