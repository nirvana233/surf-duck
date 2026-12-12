// Serve the real deployment under a subdirectory. Count encoded HTTP body
// bytes on cold and repeat visits. This is not a concurrency benchmark.
import { chromium } from 'playwright'
import { createServer } from 'node:http'
import { existsSync, readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs'
import { extname } from 'node:path'
import { strict as assert } from 'node:assert'
import { gzipSync } from 'node:zlib'
import { unzipSync } from 'fflate'

const packagePath = process.argv[2]
const files = packagePath
  ? unzipSync(readFileSync(packagePath))
  : Object.fromEntries(
      readdirSync('dist', { recursive: true, withFileTypes: true })
        .filter((d) => d.isFile())
        .map((d) => {
          const path = d.parentPath.replaceAll('\\', '/') + '/' + d.name
          return [path.slice(path.indexOf('dist/') + 5), readFileSync(path)]
        }),
    )
const prefix = '/h5/surf-duck/'
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain',
}
const transferred = []
const invalid = []
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://localhost/').pathname
  const name = path.startsWith(prefix) ? path.slice(prefix.length) || 'index.html' : ''
  if (!Object.hasOwn(files, name)) {
    res.writeHead(404)
    res.end()
    invalid.push(path)
    return
  }
  const extension = extname(name)
  const useGzip =
    /\bgzip\b/.test(req.headers['accept-encoding'] || '') &&
    /\.(?:js|html|css|ttf|webmanifest|txt)$/.test(name)
  const data = useGzip ? gzipSync(files[name], { level: 7 }) : files[name]
  const headers = {
    'Content-Type': mime[extension],
    'Content-Length': data.length,
    'Cache-Control': extension === '.html' ? 'no-cache' : 'public,max-age=86400',
    'Content-Security-Policy':
      "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'",
    'X-Content-Type-Options': 'nosniff',
    Vary: 'Accept-Encoding',
  }
  if (useGzip) headers['Content-Encoding'] = 'gzip'
  transferred.push({ name, bytes: data.length })
  res.writeHead(200, headers)
  res.end(data)
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  args: ['--enable-unsafe-swiftshader'],
  headless: true,
})
const origin = 'http://127.0.0.1:' + server.address().port
mkdirSync('reports', { recursive: true })
const stats = []
try {
  const appUrl = origin + prefix
  const manifest = JSON.parse(new TextDecoder().decode(files['manifest.webmanifest']))
  for (const icon of manifest.icons) assert.ok(files[icon.src.slice(2)])
  for (const quality of [2, 1]) {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    })
    page.on('request', (r) => {
      if (!r.url().startsWith(appUrl) && !r.url().startsWith('blob:') && !r.url().startsWith('data:'))
        invalid.push(r.url().slice(0, 128))
    })
    page.on('pageerror', (e) => invalid.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') invalid.push(m.text().slice(0, 200))
    })
    await page.addInitScript((q) => {
      if (location.protocol !== 'http:') return
      localStorage.setItem('surf-duck:v1', JSON.stringify({ quality: q, muted: true }))
    }, quality)
    for (const visit of ['cold', 'warm']) {
      transferred.length = 0
      await page.goto(appUrl)
      await page.waitForLoadState('networkidle')
      await page.getByRole('button', { name: '开始游戏' }).tap()
      await page.waitForSelector('#track canvas:visible')
      await page.waitForLoadState('networkidle')
      await page.waitForFunction(() => parseInt(document.querySelector('.score-chip').textContent) > 0)
      const renderer = await page
        .locator('canvas')
        .evaluate((c) => (c.getContext('2d') ? 'canvas' : 'webgl'))
      assert.equal(renderer, quality === 2 ? 'canvas' : 'webgl')
      await page.getByRole('button', { name: '暂停游戏' }).tap()
      await page.getByRole('heading', { name: '休息一下' }).waitFor()
      const bytes = transferred.reduce((sum, f) => sum + f.bytes, 0)
      const result = { visit, renderer, bytes, requests: transferred.length }
      console.log(result)
      stats.push({ ...result, files: [...transferred] })
      assert.ok(bytes < (visit === 'cold' ? 1600000 : 100000), JSON.stringify(transferred))
      assert.ok(!transferred.some((f) => f.name.includes('qrcode-') || f.name.includes('poster-')))
      if (quality === 2) assert.ok(!transferred.some((f) => f.name.includes('three-')))
      else assert.ok(!transferred.some((f) => f.name.match(/skin\d\.webp$/)))
      await page.goto('about:blank')
    }
    await page.close()
  }
  assert.deepEqual(invalid, [])
  writeFileSync('reports/delivery.json', JSON.stringify(stats, null, 2) + '\n')
  console.log('Nested-path deployment, cache and asset isolation verified.')
} finally {
  await browser.close()
  server.close()
}
