// Genereert vercel.json en public/_headers (Netlify en Cloudflare) uit security-headers.mjs.
// Draai na een wijziging aan de headers: npm run hosting-config
import { rmSync, writeFileSync } from 'node:fs'
import { SECURITY_HEADERS } from '../security-headers.mjs'

const list = Object.entries(SECURITY_HEADERS).map(([key, value]) => ({ key, value }))
const vercel = {
  $schema: 'https://openapi.vercel.sh/vercel.json',
  framework: 'vite',
  buildCommand: 'npm run build',
  outputDirectory: 'dist',
  rewrites: [{ source: '/((?!assets/|.*\\..*).*)', destination: '/index.html' }],
  headers: [
    { source: '/(.*)', headers: list },
    { source: '/assets/(.*)', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
    { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] },
  ],
}
writeFileSync('vercel.json', JSON.stringify(vercel, null, 2) + '\n')

const headers = [
  '# Gegenereerd door scripts/hosting-config.mjs (Netlify en Cloudflare).',
  '/*',
  ...Object.entries(SECURITY_HEADERS).map(([k, v]) => `  ${k}: ${v}`),
  '',
  '/assets/*',
  '  Cache-Control: public, max-age=31536000, immutable',
  '',
  '/sw.js',
  '  Cache-Control: no-cache',
  '',
].join('\n')
writeFileSync('public/_headers', headers)
// SPA-doorverwijzing: Netlify via netlify.toml, Cloudflare doet het zelf. Een oude
// public/_redirects zou Cloudflare als oneindige lus zien, dus die ruimen we op.
rmSync('public/_redirects', { force: true })
console.log('vercel.json en public/_headers bijgewerkt')
