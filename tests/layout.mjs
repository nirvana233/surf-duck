import { chromium } from 'playwright'
import { preview } from 'vite'
import { mkdirSync, existsSync, writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
const dimensions = [
  [320, 500],
  [320, 568],
  [320, 970],
  [360, 560],
  [375, 667],
  [375, 812, 44, 34],
  [390, 844],
  [393, 852, 59, 34],
  [412, 915],
  [430, 932, 59, 34],
  [360, 970],
  [540, 720],
  [768, 1024],
  [800, 1000],
  [900, 900],
  [568, 320],
  [640, 360],
  [740, 360, 0, 21, 44],
  [844, 390, 0, 21, 47],
  [932, 430, 0, 21, 59],
  [1024, 768],
  [1280, 720],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
  [2560, 1080],
]
const dir = 'reports/layout'
mkdirSync(dir, { recursive: true })
const server = process.env.URL
  ? null
  : await preview({ preview: { port: 4296, host: '127.0.0.1', open: false } })
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
const issues = []
let count = 0
try {
  const page = await browser.newPage({ hasTouch: true, isMobile: true, reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    if (location.protocol === 'about:') return
    localStorage.setItem(
      'surf-duck:v1',
      JSON.stringify({
        coins: 20445,
        quality: 2,
        muted: true,
        owned: [0, 1, 2],
        skin: 1,
        levels: Array.from({ length: 18 }, () => ({ score: 4257, stars: 3 })),
      }),
    )
  })
  page.on('pageerror', (e) => issues.push(e.message))
  await page.goto(process.env.URL || server.resolvedUrls.local[0])
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
  const tap = (name) =>
    page
      .locator('[data-action="' + name + '"]:visible')
      .last()
      .evaluate((el) => el.click())
  for (const [width, height, top = 0, bottom = 0, side = 0] of dimensions) {
    const tag = width + 'x' + height
    await page.setViewportSize({ width, height })
    await page.evaluate(
      ([t, b, s]) => {
        const style = document.documentElement.style
        for (const [name, value] of Object.entries({ left: s, right: s, top: t, bottom: b }))
          style.setProperty('--' + name, value + 'px')
      },
      [top, bottom, side],
    )
    const capture = async (name) => {
      count++
      const problems = await page.evaluate(() => {
        const panel = document.querySelector('#overlay:not([hidden])')
        const root = panel || document.querySelector('#home')
        const visible = [...root.querySelectorAll('button:not(:disabled)')].filter(
          (el) => el.offsetWidth > 0,
        )
        const list = []
        const close = root.querySelector('header button.close')
        const title = root.querySelector('#dialog-title')
        if (close && title) {
          const range = document.createRange()
          range.selectNodeContents(title)
          const gap = close.getBoundingClientRect().left - range.getBoundingClientRect().right
          if (gap < 4) list.push(['title near close button', title.textContent, Math.round(gap)])
        }
        const body = root.querySelector('.panel-body')
        if (body && body.scrollWidth > body.clientWidth + 2)
          list.push(['wide', body.scrollWidth - body.clientWidth])
        for (const button of visible) {
          const rect = button.getBoundingClientRect()
          if (
            body &&
            rect.bottom > body.getBoundingClientRect().bottom &&
            body.scrollHeight > body.clientHeight
          ) {
            button.scrollIntoView({ block: 'center', behavior: 'instant' })
          }
          const { left, right, top, bottom, width, height } = button.getBoundingClientRect()
          const hit = document.elementFromPoint(left + width / 2, top + height / 2)?.closest('button')
          const action = button.dataset.action
          if (hit !== button) list.push(['obstructed', action, hit?.dataset.action])
          if (
            action !== 'quack' &&
            (left < -0.5 || right > innerWidth + 0.5 || top < -0.5 || bottom > innerHeight + 0.5)
          ) {
            list.push(['clipped', action, Math.round(left), Math.round(top), Math.round(bottom)])
          }
        }
        if (body) body.scrollTop = 0
        return list
      })
      if (problems.length) issues.push([tag, name, problems])
      if (
        problems.length ||
        process.env.SHOTS === 'all' ||
        (process.env.SHOTS === 'home' && name === 'home')
      ) {
        await page.screenshot({ path: dir + '/' + tag + '-' + name + '.png', animations: 'disabled' })
      }
    }
    await capture('home')
    for (const a of [
      'settings',
      'help',
      'settings',
      'close',
      'levels',
      'trial-24',
      'close',
      'trial-21',
      'close',
      'trial-22',
      'close',
      'endless',
      'close',
      'closet',
      'pick-4',
      'close',
      'daily',
      'close',
    ]) {
      await tap(a)
      if (!['close', 'pick-4'].includes(a)) await capture(a)
    }
  }
  writeFileSync(dir + '/results.json', JSON.stringify(issues, null, 2))
  console.log(
    dimensions.length,
    'sizes,',
    count,
    'views,',
    issues.length,
    'problems.',
    JSON.stringify(issues.slice(0, 6)),
  )
  assert.equal(issues.length, 0)
} finally {
  await browser.close()
  await server?.close()
}
