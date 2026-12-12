// A real-time benchmark with regular keyboard events, music and transitions.
// This harness observes the page without replacing the animation clock.
import { chromium } from 'playwright'
import { preview } from 'vite'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'

const server = process.env.URL
  ? null
  : await preview({ preview: { port: 4297, host: '127.0.0.1', open: false } })
const url = process.env.URL || server.resolvedUrls.local[0]
mkdirSync('reports', { recursive: true })
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  args: ['--enable-unsafe-swiftshader'],
})
const specs = process.argv.slice(2)
const results = []
try {
  for (const spec of specs.length ? specs : ['390x844x2', '1366x768x1']) {
    const [width, height, deviceScaleFactor = 1] = spec.split('x').map(Number)
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor,
      isMobile: width < height,
      hasTouch: width < height,
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.addInitScript(() => {
      const deltas = []
      let start = 0,
        prev = 0,
        age = 0
      const commands = [
        [75, -1],
        [116, 1],
        [144, 0],
        [218, 1],
        [252, 0],
        [268, -1],
        [289, -1],
        [308, 1],
        [335, -1],
        [344, 0],
        [408, 1],
        [417, 0],
      ]
      window.addEventListener('surfduck:event', (e) => {
        const { detail } = e
        if (detail.name === 'ready') window.menu = performance.now()
        if (detail.name === 'start') {
          start = performance.now()
          function player(now) {
            if (window.measurement) return
            if (prev > 0) {
              deltas.push(now - prev)
              age += Math.min(now - prev, 100)
            }
            while (commands.length && age >= commands[0][0] * 50) {
              const [, dir] = commands.shift()
              const code = dir === 0 ? 'Space' : dir < 0 ? 'ArrowLeft' : 'ArrowRight'
              for (const type of ['keydown', 'keyup'])
                window.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true }))
            }
            prev = now
            requestAnimationFrame(player)
          }
          requestAnimationFrame(player)
        }
        if (detail.name === 'clear' || detail.name === 'fail') {
          const canvas = document.querySelector('#track canvas')
          window.measurement = {
            ready: window.menu,
            renderer: canvas.getContext('2d') ? 'canvas' : 'webgl',
            resolution: [canvas.width, canvas.height],
            deltas,
            wall: performance.now() - start,
            finish: detail,
            resources: performance.getEntriesByType('resource').reduce((n, e) => n + e.transferSize, 0),
          }
        }
      })
    })
    await page.goto(url)
    await page.waitForLoadState('networkidle')
    await page.locator('#play').click()
    await page.waitForFunction(() => window.measurement !== undefined, undefined, {
      timeout: 65_000,
      polling: 200,
    })
    const { deltas, ready, wall, resources, renderer, resolution, finish } = await page.evaluate(
      () => window.measurement,
    )
    const sorted = deltas.slice().sort((a, b) => a - b)
    const percentile = (n) =>
      +sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * n))].toFixed(2)
    const measurement = {
      chromium: browser.version(),
      spec,
      resolution,
      renderer,
      localReadyMs: Math.round(ready),
      wallSeconds: +(wall / 1000).toFixed(2),
      requestsBytes: resources,
      frames: deltas.length,
      averageFPS: +((1000 * deltas.length) / deltas.reduce((a, b) => a + b, 0)).toFixed(2),
      p50Ms: percentile(0.5),
      p95Ms: percentile(0.95),
      p99Ms: percentile(0.99),
      framesOver34ms: deltas.filter((n) => n > 34).length,
      ...finish,
    }
    console.log(measurement)
    results.push(measurement)
    writeFileSync('reports/performance.json', JSON.stringify(results, null, 2) + '\n')
    assert.deepEqual(errors, [])
    assert.equal(finish.name, 'clear')
    await page.close()
  }
} finally {
  await browser.close()
  await server?.close()
}
