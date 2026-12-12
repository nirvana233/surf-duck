// Exercise the companion map without storing a player profile.
import { chromium } from 'playwright'
import { preview } from 'vite'
import { existsSync, mkdirSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { levels, trials } from '../public/stage-samples.js'
const site = process.env.URL
  ? null
  : await preview({ preview: { host: '127.0.0.1', port: 4279, open: false } })
const base = process.env.URL || site.resolvedUrls.local[0]
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
})
mkdirSync('reports/guide', { recursive: true })
const errors = []
try {
  const page = await browser.newPage({ hasTouch: true, isMobile: true, reducedMotion: 'reduce' })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url())
  })
  await page.goto(base + 'guide.html?level=24')
  await page.waitForLoadState('networkidle')
  assert.equal(await page.locator('.bar').count(), 24)
  const shot = async (tag) =>
    page.screenshot({ path: 'reports/guide/' + tag + '.png', fullPage: true, animations: 'disabled' })
  for (const [width, height, select] of [
    [1280, 860, 24],
    [390, 844, 22],
    [320, 560, 5],
    [768, 1024, 8],
    [680, 360, 15],
    [430, 932, 1],
  ]) {
    await page.setViewportSize({ width, height })
    await page.locator(width === 390 ? '#perfect' : '#normal').tap()
    await page
      .locator('.bar')
      .nth(select - 1)
      .tap()
    await page.evaluate(() => document.fonts.ready)
    await shot('map-' + width)
    for (const s of levels) {
      const state = await page.evaluate((n) => {
        const bar = document.querySelectorAll('.bar')[n - 1]
        bar.click()
        const bars = Array.from(document.querySelectorAll('.bar'))
        return {
          selected: bars.filter((el) => el.getAttribute('aria-pressed') === 'true').length,
          current: bar.getAttribute('aria-pressed'),
          title: document.querySelector('#name').textContent,
          link: document.querySelector('#play').getAttribute('href'),
          summary: document.querySelector('#summary').textContent,
          width: document.documentElement.scrollWidth,
          gap:
            document.getElementById('facts').getBoundingClientRect().left -
            document.getElementById('play').getBoundingClientRect().right,
        }
      }, s.id)
      const context = JSON.stringify({ width, ...state })
      assert.equal(state.selected, 1, context)
      assert.equal(state.current, 'true', context)
      assert.equal(state.title, s.name, context)
      assert.equal(state.link, './#trial=' + s.id, context)
      assert.ok(state.width <= width + 1, context)
      assert.ok(state.gap >= 0, context)
      const remaining = trials - (width === 390 ? s.perfect : s.won)
      assert.ok(state.summary.includes(Math.round((100 * remaining) / trials) + '%'), context)
    }
  }
  await page.keyboard.press('Tab')
  await page.locator('.bar').last().focus()
  await page.keyboard.press('ArrowLeft')
  assert.equal(await page.locator('#name').textContent(), '黄金风暴')
  await page.locator('#play').tap()
  await page.getByRole('heading', { name: /黄金风暴/ }).waitFor()
  await page.goBack()
  await page.locator('#play').waitFor()
  assert.equal(await page.locator('#name').textContent(), '黄金风暴')
  assert.deepEqual(errors, [])
  console.log('Map passed: 24 stages, 6 sizes, two metrics, keyboard and touch navigation, round trip.')
} finally {
  await browser.close()
  await site?.close()
}
