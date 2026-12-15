import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'

// `vite preview` serves the same global security headers as production (vercel.json), so CSP issues surface locally.
const vercel = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8')) as {
  headers: { source: string; headers: { key: string; value: string }[] }[]
}
const securityHeaders = Object.fromEntries(vercel.headers.find((h) => h.source === '/(.*)')!.headers.map((h) => [h.key, h.value]))

// Hosts without custom headers (GitHub Pages) still get the CSP, as a <meta> tag in the built page.
// frame-ancestors is not allowed in <meta> and is dropped there; it still applies wherever headers are sent.
const metaCsp = securityHeaders['Content-Security-Policy']
  .split(';')
  .map((d) => d.trim())
  .filter((d) => d && !d.startsWith('frame-ancestors'))
  .join('; ')
const cspMeta = (): Plugin => ({
  name: 'csp-meta',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: metaCsp }, injectTo: 'head-prepend' }],
})

// Served from a subfolder on GitHub Pages (BASE_PATH=/poisoned-skills/); "/" everywhere else.
const base = process.env.BASE_PATH ?? '/'

export default defineConfig({
  base,
  plugins: [react(), tailwindcss(), cspMeta()],
  worker: { format: 'es' },
  preview: { headers: securityHeaders },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes('node_modules/three') || id.includes('@react-three')) return 'three'
          if (id.includes('node_modules/d3')) return 'd3'
          if (id.includes('node_modules/gsap')) return 'gsap'
        },
      },
    },
  },
})
