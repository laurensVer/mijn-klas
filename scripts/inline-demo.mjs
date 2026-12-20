// Zet dist-demo om naar één zelfstandig HTML-bestand: dist-demo/mijn-klas-demo.html
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = 'dist-demo'
let html = readFileSync(join(dir, 'index.html'), 'utf8')
const read = (href) => readFileSync(join(dir, href.replace(/^\.\//, '')), 'utf8')

html = html.replace(/<link rel="modulepreload"[^>]*>\s*/g, '')
html = html.replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (_, href) => `<style>${read(href)}</style>`)
html = html.replace(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/g, (_, src) =>
  `<script type="module">${read(src).replace(/<\/script/gi, '<\\/script')}</script>`,
)
const svg = readFileSync(join(dir, 'favicon.svg'))
html = html.replace(/<link rel="icon"[^>]*>/, `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,${svg.toString('base64')}">`)
html = html.replace(/<link rel="apple-touch-icon"[^>]*>\s*/g, '')
const search = 'Demoversie van Mijn Klas, een gedrags- en leerlingvolgsysteem voor de leerkracht van een lagere school. ' +
  'Je tikt op een leerling om positief gedrag of een aandachtspunt te registreren, spaart met de klas sterren voor beloningen en bekijkt grafieken en rapporten. ' +
  'Lichte, vriendelijke app met leerlingkaarten in een raster, met fictieve leerlingen. Ook bekend als klasmanagement-app of puntensysteem voor de klas.'
html = html.replace(/(<title>[^<]*<\/title>)/, `$1\n    <meta name="claude:search" content="${search}">`)
writeFileSync(join(dir, 'mijn-klas-demo.html'), html)
console.log(`dist-demo/mijn-klas-demo.html (${(html.length / 1024 / 1024).toFixed(2)} MB)`)
