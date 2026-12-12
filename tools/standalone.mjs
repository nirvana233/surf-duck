// Produce a self-contained edition that can be opened over file:// with
// networking disabled. The normal Vite build keeps its lazy asset loading.
import { build } from 'esbuild'
import { mkdirSync, readFileSync, readdirSync, writeFileSync, statSync } from 'node:fs'
import { basename, extname } from 'node:path'

const edition = 'release/SurfDuck.html'
mkdirSync('release', { recursive: true })
const read = (path) => readFileSync('dist/' + path, 'utf8')
const mime = { '.webp': 'image/webp', '.png': 'image/png', '.ttf': 'font/ttf', '.woff2': 'font/woff2' }
const embed = (path) =>
  'data:' + mime[extname(path)] + ';base64,' + readFileSync('dist/' + path).toString('base64')
const images = Object.fromEntries(
  readdirSync('dist/art')
    .filter((a) => a.endsWith('.webp'))
    .map((file) => [basename(file, '.webp'), embed('art/' + file)]),
)
const cssFile = readdirSync('dist/assets').find((f) => f.endsWith('.css'))
const properties = new Set()
const css = read('assets/' + cssFile).replace(/url\(\.\.\/(art|fonts)\/([^)]+)\)/g, (_, type, file) => {
  if (type === 'fonts') return 'url(' + embed(type + '/' + file) + ')'
  const id = basename(file, '.webp')
  if (!images[id]) throw new Error('Missing sprite ' + id)
  properties.add(id)
  return 'var(--file-' + id + ')'
})
const out = await build({
  entryPoints: ['src/main.ts'],
  bundle: true,
  minify: true,
  format: 'iife',
  write: false,
  target: 'es2020',
  legalComments: 'none',
  loader: { '.css': 'empty' },
})
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
const setup = `window.duckFiles=${JSON.stringify(images)};
for(const [name,src] of Object.entries(window.duckFiles)){
  if(${JSON.stringify([...properties])}.includes(name))document.documentElement.style.setProperty('--file-'+name,'url("'+src+'")');
}
for(const el of document.querySelectorAll('[data-local-file]')){
  el.setAttribute(el.tagName==='SOURCE'?'srcset':'src',window.duckFiles[el.dataset.localFile]);
}`
const notices = ['THIRD-PARTY.txt', 'fonts/Noto-LICENSE.txt', 'fonts/Lilita-LICENSE.txt']
  .map(read)
  .join('\n\n')
let html = read('index.html')
  .replace(/\s*<link rel="(preload|stylesheet|manifest|apple-touch-icon)"[^>]*>/g, '')
  .replace(/\s*<script type="module"[^>]*><\/script>/g, '')
  .replace('./art/icon.png', () => embed('art/icon.png'))
  .replace(/(?:srcset|src)="\.\/art\/([a-z0-9-]+)\.webp"/g, (_, name) => {
    if (!images[name]) throw new Error('Missing image ' + name)
    return 'data-local-file="' + name + '"'
  })
  .replace('</head>', () => '<style>' + css + '</style></head>')
  .replace(
    '</body>',
    () =>
      '  <script type="text/plain" id="third-party-licenses">\n' +
      notices +
      '\n</script><script>' +
      setup +
      '\n' +
      js +
      '\n</script></body>',
  )
if (/(?:src|href)="\.\//.test(html)) throw new Error('Unresolved local references')
writeFileSync(edition, html)
console.log(edition, statSync(edition).size, 'bytes', Object.keys(images).length, 'embedded images')
