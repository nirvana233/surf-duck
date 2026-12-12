import { chromium, firefox, webkit, type Browser, type Page } from 'playwright'
import { preview } from 'vite'
import { existsSync, mkdirSync } from 'node:fs'
import jsQR from 'jsqr'
import sharp from 'sharp'
import { strict as assert } from 'node:assert'
import { Run } from '../src/game/run'
import { dayStamp, itemX, type Race } from '../src/game/course'
import { STORAGE_KEY, COLLECTION_BONUS, type Profile } from '../src/game/profile'
import { plan } from './pilot'
import { LANE } from '../src/game/flight'

const engine = process.env.BROWSER || 'chromium'
assert.ok(['chromium', 'webkit', 'firefox'].includes(engine))
const dir = process.env.REPORTS || (engine === 'chromium' ? 'reports' : 'reports/' + engine)
mkdirSync(dir, { recursive: true })
const offline = !!process.env.OFFLINE
const server =
  process.env.URL || offline
    ? null
    : await preview({ preview: { port: 4298, host: '127.0.0.1', open: false } })
const url =
  process.env.URL || (offline ? 'https://localhost/SurfDuck.html' : server!.resolvedUrls!.local[0])
const errors: string[] = []
let browser: Browser
const record = async (page: Page, name: string) => {
  await page.screenshot({ path: dir + '/' + name + '.png', animations: 'disabled' })
}
async function app(
  width: number,
  height: number,
  options: {
    quality?: number
    blockStorage?: boolean
    fragment?: string
    touch?: boolean
    hosted?: boolean
  } = {},
) {
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: options.touch ?? true,
    isMobile: engine === 'firefox' ? undefined : (options.touch ?? true),
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(10000)
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
  })
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.addInitScript(
    ({ quality, key, blockStorage }) => {
      if (location.protocol === 'about:') return
      // Step the browser's render clock. No access to private game state, no
      // production cheats. Inputs go through the normal keyboard and touch path.
      const frames = new Map<number, FrameRequestCallback>()
      let time = 1000,
        sequence = 1
      window.requestAnimationFrame = (fn) => {
        frames.set(++sequence, fn)
        return sequence
      }
      window.cancelAnimationFrame = (n) => {
        frames.delete(n)
      }
      Object.assign(window, {
        next(count: number, dt: number) {
          for (let n = 0; n < count; n++) {
            time += dt
            const callbacks = Array.from(frames.values())
            frames.clear()
            callbacks.forEach((cb) => cb(time))
          }
        },
      })
      const events: unknown[] = []
      window.addEventListener('surfduck:event', (e) => events.push((e as CustomEvent).detail))
      Object.assign(window, { events })
      if (blockStorage) {
        Object.defineProperty(window, 'localStorage', {
          get() {
            throw new DOMException('disabled')
          },
        })
      } else if (!localStorage.getItem(key)) {
        localStorage.setItem(key, JSON.stringify({ quality, music: false, sound: false }))
      }
    },
    { quality: options.quality ?? 2, key: STORAGE_KEY, blockStorage: !!options.blockStorage },
  )
  let base = url
  if (offline) {
    await page.context().setOffline(true)
    await page.route('**/*', async (route) => {
      // Supply just the downloaded document. Every other request must fail.
      if (route.request().url() === url) {
        return route.fulfill({ path: process.env.OFFLINE!, contentType: 'text/html; charset=utf-8' })
      }
      errors.push('External request in standalone version: ' + route.request().url().slice(0, 160))
      await route.abort()
    })
  }
  if (options.hosted) {
    // Simulate a deployed subdirectory, staying entirely on local fixtures.
    base = 'https://play.example.org/duck/?session=private'
    await page.route('**/*', async (route) => {
      const request = new URL(route.request().url())
      if (request.origin !== 'https://play.example.org' || !request.pathname.startsWith('/duck/'))
        return route.abort()
      const file = new URL(request.pathname.slice(6), url)
      return route.fulfill({ response: await page.request.get(file.href) })
    })
  }
  await page.goto(base + (options.fragment ?? ''))
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
  return page
}

async function tap(page: Page, name: string) {
  // Buttons behind a modal are inert.
  const loc = page.locator('button[data-action="' + name + '"]:visible').last()
  await loc.evaluate((el: HTMLButtonElement) => {
    if (el.disabled || el.closest('[inert]')) throw new Error('unavailable ' + el.dataset.action)
    el.click()
  })
}
const save = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)!) as Profile, STORAGE_KEY)
const events = (page: Page) => page.evaluate(() => (window as any).events)
const tick = (page: Page, count = 1, dt = 50) =>
  page.evaluate(([n, s]) => (window as any).next(n, s), [count, dt])
const title = (page: Page) => page.locator('#dialog-title').textContent()
const ready = async (page: Page) => {
  await page.waitForSelector('#track canvas:visible')
  await page.waitForSelector('#hud:visible')
  await tick(page)
}
async function follow(page: Page, race: Race, shots = false, touch = false) {
  // An external player that can only switch lanes and jump. Replaying this
  // set of key presses should match an independently simulated run exactly.
  const r = new Run(race)
  let lane = 0
  const keys: { t: number; key: string }[] = []
  let count = 0
  const dt = 0.05
  let last = 0
  while (r.outcome === 'racing' && count < 1300 && r.wave === 1) {
    const ahead = r.course.items.filter((o) => o.d >= r.distance)
    const coin = ahead.find((o) => o.kind === 'coin' && o.d > r.distance + r.course.speed * 0.095)
    const input = r.course.stage ? plan(r) : undefined
    const newLane = input ? input.lane : Math.round((coin?.x || 0) / 2.88)
    if (newLane !== lane) {
      for (let n = 0; n < Math.abs(newLane - lane); n++)
        keys.push({ t: count, key: newLane > lane ? 'ArrowRight' : 'ArrowLeft' })
      lane = newLane
      r.aim(lane * 2.88)
    }
    const red = ahead.find(
      (o) =>
        (o.kind === 'bar' || o.kind === 'puffer') &&
        o.d - r.distance < r.course.speed * 0.45 &&
        Math.abs(itemX(o, o.d) - r.targetX) < 1.6,
    )
    if (!r.flying && (input ? input.jump : r.boost < 0.56 && red)) {
      keys.push({ t: count, key: 'Space' })
      r.jump()
    }
    if (shots && [76, 141, 178, 191, 355].includes(count)) keys.push({ t: count, key: 'photo' })
    r.advance(dt)
    count++
  }
  assert.equal(r.outcome, race.mode === 'endless' ? 'racing' : 'clear')
  // Drive the same route with a real pointer capture and finger lifts in Chromium.
  const client = touch ? await page.context().newCDPSession(page) : undefined
  const { width, height } = page.viewportSize()!
  const pitch = (Math.min(width * 0.71, height * 0.773) * LANE) / 8
  let finger = 0
  const gesture = (type: 'touchStart' | 'touchMove' | 'touchEnd') =>
    client?.send('Input.dispatchTouchEvent', {
      type,
      touchPoints:
        type === 'touchEnd'
          ? []
          : [
              {
                x: width / 2 + finger * pitch,
                y: height * 0.65,
                id: 7,
                radiusX: 3,
                radiusY: 3,
                force: 0.6,
              },
            ],
    })
  if (touch) {
    await page.evaluate(() => {
      document.addEventListener('pointermove', (e) => {
        ;(window as any).fingerX = e.clientX
      })
    })
    await gesture('touchStart')
  }
  for (const action of keys) {
    if (action.t !== last) await tick(page, action.t - last)
    if (action.key === 'photo') await record(page, 'play-' + action.t)
    else if (!touch) await page.keyboard.press(action.key)
    else if (action.key === 'Space') {
      await gesture('touchEnd')
      await gesture('touchStart')
    } else {
      finger += action.key === 'ArrowRight' ? 1 : -1
      await gesture('touchMove')
      // Chromium may coalesce adjacent moves at a compositor frame boundary.
      // Advance virtual race time only once the game has seen each drag.
      await page.waitForFunction(
        (x) => Math.abs((window as any).fingerX - x) < 1,
        width / 2 + finger * pitch,
        { polling: 10, timeout: 2000 },
      )
    }
    last = action.t
  }
  await tick(page, count - last)
  if (touch) await gesture('touchEnd')
  if (race.mode === 'endless') {
    assert.equal(r.wave, 2)
    assert.equal((await events(page)).at(-1).name, 'wave')
    assert.equal(Number(await page.locator('.score-chip').textContent()), r.score)
    return r
  }
  await tick(page, 1)
  if (shots) await record(page, 'crossing')
  await tick(page, 29)
  const rows = await events(page)
  const event = rows.at(-1)
  assert.equal(event?.name, 'clear', JSON.stringify(event))
  assert.equal(event.score, r.score)
  assert.equal(event.coins, r.coins)
  return r
}

// Inspect actual pixels, not just collision flags. The side bands exclude the
// red board, the duck and the energy meter at the centre of the screen.
async function overflight() {
  for (const quality of [2, 1]) {
    for (const level of [8, 13]) {
      const page = await app(390, 844, { quality, fragment: '#trial=' + level })
      await tap(page, 'race-trial')
      await ready(page)
      const context = await page
        .locator('#track canvas')
        .evaluate((c, q) => !!(c as HTMLCanvasElement).getContext(q === 1 ? 'webgl2' : '2d'), quality)
      assert.equal(context, true, 'unexpected renderer')
      const prefix = 'jump-' + level + '-q' + quality
      const sample = async (phase: string) => {
        const pic = await page.screenshot({
          path: dir + '/' + prefix + '-' + phase + '.png',
          animations: 'disabled',
        })
        const { data, info } = await sharp(pic).removeAlpha().raw().toBuffer({ resolveWithObject: true })
        let count = 0,
          ys = 0
        for (let y = Math.floor(info.height * 0.66); y < info.height * 0.98; y++)
          for (let x = 0; x < info.width; x++) {
            if (Math.abs(x / info.width - 0.5) < 0.18) continue
            const i = (y * info.width + x) * info.channels
            const red = data[i],
              green = data[i + 1],
              blue = data[i + 2]
            const match =
              level === 8 ? red > 182 && green < 105 && blue < 90 : red > 226 && green > 238 && blue > 239
            if (match) {
              count++
              ys += y
            }
          }
        return { count, centre: ys / Math.max(1, count) }
      }
      await tick(page, level === 8 ? 57 : 51)
      await page.keyboard.press('Space')
      await tick(page, 8)
      const before = await sample('before')
      await tick(page, 2)
      const contact = await sample('contact')
      assert.match((await page.locator('#objective span').textContent())!, /飞跃 1\//)
      await tick(page, 2)
      const after = await sample('after')
      await tick(page, 10)
      const gone = await sample('gone')
      const results = JSON.stringify({ prefix, before, contact, after, gone })
      console.log(results)
      assert.ok(before.count > 450 && contact.count > 450 && after.count > 450, results)
      assert.ok(contact.centre > before.centre + 12 && after.centre > contact.centre + 14, results)
      // The next set of buoys and white lane ropes can enter the side bands.
      assert.ok(gone.count < after.count * 0.18, results)
      await page.close()
    }
  }
}
async function highStakes() {
  const page = await app(390, 844, { fragment: '#trial=21' })
  assert.match(await page.locator('.mission').innerText(), /仅 1 颗心/)
  await tap(page, 'race-trial')
  await ready(page)
  assert.equal(await page.locator('.hearts img:visible').count(), 1)
  await tick(page, 32, 100)
  assert.equal(await title(page), '翻船啦！')
  assert.equal((await events(page)).at(-1).hits, 1)
  await record(page, 'one-heart-loss')
  await page.keyboard.press('Space')
  await ready(page)
  assert.equal((await events(page)).at(-1).retry, true)
  assert.equal(await page.locator('.hearts img.lost').count(), 0)
  assert.ok(await page.locator('#last-stop').isVisible())
  const checkMarker = async (beaten: boolean) => {
    if (engine !== 'chromium') return
    const clip = await page.locator('#last-stop').boundingBox()
    assert.ok(clip)
    const img = await page.screenshot({ clip, animations: 'disabled' })
    const pixels = await sharp(img).removeAlpha().raw().toBuffer()
    let count = 0
    for (let i = 0; i < pixels.length; i += 3) {
      const red = pixels[i],
        green = pixels[i + 1]
      if (beaten ? green > 125 && red < 70 : red > 180 && green < 85) count++
    }
    assert.ok(count > 12, 'retry marker obscured at ' + (beaten ? 'pass' : 'start'))
  }
  await checkMarker(false)
  await page.keyboard.press('ArrowRight')
  await tick(page, 29, 100)
  assert.ok(await page.locator('#last-stop.beaten').isVisible())
  await checkMarker(true)
  await record(page, 'one-heart-recovery')
  await tap(page, 'pause')
  await tap(page, 'home')
  await tap(page, 'levels')
  for (let i = 0; i < 3; i++) await tap(page, 'next-world')
  assert.ok(await page.locator('.level.one-heart').isVisible())
  await record(page, 'high-stakes-map')
  await tap(page, 'trial-24')
  await tap(page, 'race-trial')
  await ready(page)
  assert.equal(await page.locator('.hearts img:visible').count(), 2)
  assert.ok(await page.locator('#last-stop').isHidden())
  await tap(page, 'pause')
  await tap(page, 'home')
  await tap(page, 'start')
  await ready(page)
  assert.equal(await page.locator('.hearts img:visible').count(), 3)
  await page.close()
  console.log('Single hit, instant retry, locked trial and heart resets passed.')
}

async function progression() {
  const page = await app(390, 844)
  await record(page, 'menu')
  await tap(page, 'start')
  await ready(page)
  await tick(page, 50)
  await tap(page, 'pause')
  await tick(page, 50)
  await record(page, 'paused')
  await tap(page, 'resume')
  await tick(page)
  const frozen = await page.locator('.score-chip').textContent()
  await tick(page, 15)
  assert.equal(await page.locator('.score-chip').textContent(), frozen)
  assert.equal(await page.locator('#ready-num').isVisible(), true)
  const flow = await events(page)
  assert.equal(flow.at(-1).seconds, flow.at(-2).seconds)
  await tick(page, 600)
  await record(page, 'failed')
  assert.equal(await title(page), '翻船啦！')
  const first = await save(page)
  assert.equal(first.current, 1)
  assert.equal(first.coins, (await events(page)).at(-1).coins)
  await tap(page, 'retry')
  await ready(page)
  const win = await follow(page, { mode: 'level', level: 1 }, true)
  await record(page, 'clear')
  assert.equal(await title(page), '完美冲线！')
  const next = await save(page)
  assert.equal(next.current, 2)
  assert.equal(next.levels[0].stars, 3)
  assert.equal(next.levels[0].gems, 7)
  assert.equal(next.coins, first.coins + win.coins + COLLECTION_BONUS)
  await tap(page, 'share')
  await page.waitForSelector('.card-frame img')
  const size = await page.locator('.card-frame img').evaluate(async (el: HTMLImageElement) => {
    await el.decode()
    return [el.naturalWidth, el.naturalHeight]
  })
  assert.deepEqual(size, [720, 1080])
  await record(page, 'poster')
  if (engine === 'chromium') {
    const file = page.waitForEvent('download')
    await tap(page, 'save-poster')
    await (await file).saveAs(dir + '/score.png')
  }
  await tap(page, 'back-result')
  await tap(page, 'next')
  await ready(page)
  assert.equal(await page.locator('.race-label').textContent(), '第 2 关')
  await tick(page, 70)
  await page.keyboard.press('Escape')
  await tap(page, 'home')
  const previous = await save(page)
  assert.equal(previous.coins, next.coins)
  await tap(page, 'daily')
  await record(page, 'daily')
  await tap(page, 'race-daily')
  await ready(page)
  const today = (await events(page)).at(-1).stage
  const daily = await follow(page, { mode: 'daily', day: today })
  await record(page, 'daily-clear')
  const earned = await save(page)
  assert.equal(earned.coins, previous.coins + daily.coins + 60)
  assert.equal(earned.daily.claimed, true)
  await tap(page, 'home')
  await tap(page, 'closet')
  await tap(page, 'pick-1')
  await record(page, 'wardrobe')
  await tap(page, 'equip')
  assert.equal((await save(page)).skin, 1)
  assert.equal((await save(page)).coins, earned.coins - 120)
  await tap(page, 'close')
  await page.reload()
  await page.waitForLoadState('networkidle')
  await record(page, 'after-purchase')
  assert.equal((await save(page)).skin, 1)
  await tap(page, 'start')
  await ready(page)
  await tick(page, 37)
  await record(page, 'mint')
  await page.close()
  console.log('Progress, results, daily bonus, outfit purchase and persistence passed.')
}

async function touchAndFallback() {
  const page = await app(360, 750, { blockStorage: true })
  assert.equal(
    await page.evaluate(() => {
      try {
        void localStorage
        return false
      } catch {
        return true
      }
    }),
    true,
  )
  const client = await page.context().newCDPSession(page)
  await page.touchscreen.tap(181, 526)
  await ready(page)
  await tick(page, 59)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y: 518, id: 3, radiusX: 3, radiusY: 3, force: 0.6 }],
    })
  await touch('touchStart', 219)
  await touch('touchMove', 124)
  await tick(page, 13)
  await touch('touchEnd', 124)
  await tick(page, 9)
  await record(page, 'touch-jump')
  await tick(page, 19)
  const lives = await page.locator('.hearts img.lost').count()
  assert.equal(lives, 0)
  assert.equal((await events(page)).find((s: any) => s.name === 'first_input').input, 'touch')
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  assert.equal(await title(page), '休息一下')
  await tap(page, 'resume')
  await tick(page, 86)
  await tap(page, 'pause')
  await tap(page, 'home')
  await page.close()
  console.log('Touch, visibility pause and blocked storage fallback passed.')
}

async function modes() {
  const page = await app(680, 344, { fragment: '#daily=' + dayStamp() + '&beat=1234' })
  assert.ok((await page.locator('.daily-stats').innerText()).includes('1234'))
  await record(page, 'landscape-invite')
  await tap(page, 'close')
  await tap(page, 'settings')
  await tap(page, 'toggle-sound')
  await tap(page, 'toggle-reduced')
  await tap(page, 'quality-2')
  await tap(page, 'close')
  await tap(page, 'levels')
  assert.equal(await page.locator('[data-action^="replay-"]:enabled').count(), 1)
  await tap(page, 'next-world')
  assert.equal(await page.locator('[data-action^="replay-"]:enabled').count(), 0)
  await record(page, 'landscape-locked')
  await tap(page, 'prev-world')
  await tap(page, 'replay-1')
  await ready(page)
  await tick(page, 640)
  await record(page, 'landscape-result')
  await tap(page, 'retry')
  await ready(page)
  await follow(page, { mode: 'level', level: 1 })
  await record(page, 'landscape-clear')
  const layout = await page.evaluate(() => {
    const el = document.querySelector('.panel-body')!
    return { height: el.clientHeight, scroll: el.scrollHeight }
  })
  assert.ok(layout.scroll <= layout.height + 4, JSON.stringify(layout))
  await page.close()
  console.log('Invitation, toggles, locked course selection and landscape flow passed.')
}

async function graphics() {
  const page = await app(660, 516, { touch: false, quality: 1 })
  await tap(page, 'start')
  await ready(page)
  await tick(page, 19, 85)
  assert.ok(
    await page.locator('#track canvas').evaluate((c: HTMLCanvasElement) => !!c.getContext('webgl2')),
  )
  await record(page, 'high')
  await page
    .locator('#track canvas')
    .evaluate((c: HTMLCanvasElement) =>
      c.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext(),
    )
  await page.waitForSelector('.panel.pause')
  await tap(page, 'resume')
  await page.waitForFunction(
    () =>
      !!document.querySelector<HTMLCanvasElement>('#track canvas')?.getContext('2d') &&
      document.querySelector<HTMLElement>('#overlay')?.hidden,
    undefined,
    { polling: 50, timeout: 6000 },
  )
  await tick(page, 33)
  const visible = await page.locator('#track canvas').evaluate((el: HTMLCanvasElement) => {
    const ctx = el.getContext('2d')!
    const sky = ctx.getImageData(10, 10, 1, 1).data
    const water = ctx.getImageData(10, el.height - 10, 1, 1).data
    return sky.some((c, i) => Math.abs(c - water[i]) > 20)
  })
  assert.equal(visible, true, 'A visible scene must be drawn on resume.')
  await record(page, 'recovered')
  await page.close()
  console.log('WebGL and loss-of-context fallback passed.')
}
async function marathon() {
  const page = await app(390, 844)
  await tap(page, 'levels')
  await record(page, 'endless-select')
  await tap(page, 'endless')
  await record(page, 'endless-intro')
  await tap(page, 'race-endless')
  await ready(page)
  const track = await follow(page, { mode: 'endless' })
  await tick(page, 18)
  track.advance(0.9)
  assert.equal(await page.locator('.race-label').textContent(), '第 2 浪')
  await record(page, 'endless-2')
  await tap(page, 'pause')
  await record(page, 'endless-pause')
  await tap(page, 'bank')
  const current = await save(page)
  assert.equal(current.endless.score, track.score)
  assert.equal(current.endless.metres, track.metres)
  assert.equal(current.coins, track.coins)
  assert.equal(current.current, 1)
  assert.equal((await events(page)).at(-1).name, 'bank')
  await record(page, 'endless-banked')
  await tap(page, 'retry')
  await ready(page)
  await tick(page, 1300)
  const fail = (await events(page)).at(-1)
  assert.equal(fail.name, 'fail')
  assert.equal(fail.hits, 3)
  assert.equal((await save(page)).endless.score, Math.max(current.endless.score, fail.score))
  assert.equal((await save(page)).coins, current.coins + fail.coins)
  await tap(page, 'share')
  await page.waitForSelector('.card-frame img')
  await record(page, 'endless-card')
  await page.close()
  console.log('Endless wave transition, bank, failure, best and poster passed.')
}

async function invited() {
  const page = await app(375, 667, { fragment: '#level=12&beat=1234', hosted: true })
  assert.equal(await title(page), '好友挑战')
  await record(page, 'friend')
  await tap(page, 'race-friend')
  await ready(page)
  assert.equal(await page.locator('#friend-goal').textContent(), '好友 1234 分')
  const run = await follow(page, { mode: 'level', level: 12 })
  const p = await save(page)
  assert.equal(p.current, 1)
  assert.equal(p.coins, run.coins)
  assert.equal(p.levels[11].stars, 0)
  assert.equal(await page.locator('button[data-action="next"]:visible').count(), 0)
  await record(page, 'friend-result')
  await tap(page, 'share')
  await page.waitForSelector('.card-frame img')
  await record(page, 'friend-poster')
  const pending = page.waitForEvent('download')
  await tap(page, 'save-poster')
  const out = dir + '/friend-score.png'
  await (await pending).saveAs(out)
  const data = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const qr = jsQR(new Uint8ClampedArray(data.data), data.info.width, data.info.height)
  assert.equal(qr?.data, 'https://play.example.org/duck/#level=12&beat=' + run.score)
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.panel.result').count(), 1)
  await page.close()
  console.log('Invited locked course, untouched progress and round-trip poster QR passed.')
}

async function trials() {
  const page = await app(390, 844, { fragment: '#trial=24' })
  assert.match((await title(page))!, /决战海王/)
  await record(page, 'trial-24')
  await tap(page, 'race-trial')
  await ready(page)
  await tick(page, 47)
  await record(page, 'red-target')
  await tap(page, 'pause')
  await tap(page, 'retry')
  await ready(page)
  const victory = await follow(page, { mode: 'level', level: 24 }, false, engine === 'chromium')
  const log = await events(page)
  assert.equal(
    log.find((e: { name: string }) => e.name === 'first_input').input,
    engine === 'chromium' ? 'touch' : 'keyboard',
  )
  assert.equal(log.filter((e: { name: string }) => e.name === 'strike').length, 5)
  assert.equal(log.filter((e: { name: string }) => e.name === 'ko').length, 1)
  assert.equal(log.at(-1).rings, 6)
  assert.equal(log.at(-1).stars, 3)
  assert.equal(log.at(-1).diamonds, 7)
  assert.equal(log.at(-1).bonus, 0)
  const p = await save(page)
  assert.equal(p.current, 1)
  assert.equal(p.tutored, false)
  assert.equal(p.coins, victory.coins)
  assert.deepEqual(p.levels[23], { stars: 0, gems: 0, score: 0 })
  await record(page, 'trial-result')
  await tap(page, 'try-another')
  assert.equal(await page.locator('.world-select h3').textContent(), '流星群岛')
  await tap(page, 'trial-23')
  assert.match((await title(page))!, /黄金风暴/)
  await tap(page, 'race-trial')
  await ready(page)
  await page.keyboard.press('ArrowLeft')
  await tick(page, 101)
  assert.ok((await events(page)).some((e: { name: string }) => e.name === 'fever'))
  await tap(page, 'pause')
  await tap(page, 'home')
  await tap(page, 'start')
  await ready(page)
  assert.equal(await page.locator('.race-label').textContent(), '第 1 关')
  await page.close()
  console.log(
    'Trial link, retry, six hoops, five strikes, a knockout, change course and guest rewards passed.',
  )
}

// Touch down, drag and lift using the same finger. In particular the
// last three stages here leave no spare heart or demand sustained steering.
async function precisionTouch() {
  assert.equal(engine, 'chromium', 'the touch replay uses Chromium touch events')
  for (const [level, width, height] of [
    [13, 390, 844],
    [15, 320, 568],
    [16, 360, 780],
    [21, 390, 844],
    [22, 780, 360],
  ]) {
    const page = await app(width, height, { quality: 2, fragment: '#trial=' + level })
    await tap(page, 'race-trial')
    await ready(page)
    const win = await follow(page, { mode: 'level', level }, false, true)
    const log = await events(page)
    assert.equal(log.find((e: { name: string }) => e.name === 'first_input').input, 'touch')
    const finish = log.at(-1)
    assert.equal(finish.hits, 0)
    assert.equal(finish.stars, 3)
    assert.equal(finish.diamonds, 7)
    assert.equal(finish.rings, win.course.items.filter((it) => it.kind === 'ring').length)
    const profile = await save(page)
    assert.equal(profile.current, 1)
    assert.equal(profile.levels[level - 1].stars, 0)
    console.log('Touch replay', level, width + 'x' + height, win.rings, 'rings, no hits, three stars.')
    await page.close()
  }
}

async function soak() {
  const n = Number(process.env.ROUNDS || 50)
  assert.ok(Number.isSafeInteger(n) && n > 0)
  const page = await app(320, 568, { quality: 2 })
  const cdp = await page.context().newCDPSession(page)
  const samples = []
  let balance = 0
  for (let attempt = 1; attempt <= n; attempt++) {
    await tap(page, attempt === 1 ? 'start' : 'retry')
    await ready(page)
    // Lose a round through real collisions, retry the same course. Check
    // profile and rendered HUD reset cleanly and coins settle exactly once.
    assert.equal(await page.locator('.hearts img.lost').count(), 0)
    assert.equal(await page.locator('#race-coins').textContent(), '0')
    assert.equal(await page.locator('#hitwash.ouch').count(), 0)
    if (attempt % 8 === 0) {
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      await tick(page, 14, 90)
    }
    await tick(page, 430, 100)
    const rows = await events(page)
    assert.equal(rows.at(-1).name, 'fail')
    assert.equal(rows.filter((e: { name: string }) => e.name === 'fail').length, attempt)
    balance += rows.at(-1).coins
    const p = await save(page)
    assert.equal(p.starts, attempt)
    assert.equal(p.coins, balance)
    if (attempt === 1 || attempt % 10 === 0 || attempt === n) {
      await cdp.send('HeapProfiler.collectGarbage')
      const { usedSize } = await cdp.send('Runtime.getHeapUsage')
      const { nodes, jsEventListeners } = await cdp.send('Memory.getDOMCounters')
      const live = await page.locator('canvas').count()
      samples.push({ attempt, usedKB: Math.round(usedSize / 1024), nodes, jsEventListeners, live })
      assert.equal(live, 1)
      console.log(samples.at(-1))
    }
  }
  const base = samples[1] || samples[0],
    last = samples.at(-1)!
  assert.ok(last.usedKB < base.usedKB + 2560)
  assert.ok(last.nodes < base.nodes + 100)
  assert.ok(last.jsEventListeners < base.jsEventListeners + 5)
  await tap(page, 'retry')
  await ready(page)
  const win = await follow(page, { mode: 'level', level: 1 })
  assert.equal((await save(page)).coins, balance + win.coins + COLLECTION_BONUS)
  assert.equal((await save(page)).current, 2)
  await page.close()
  console.log(n, 'repeated races followed by a full clear passed.')
}

async function journey() {
  const page = await app(352, 686)
  await tap(page, 'start')
  let bank = 0
  for (let level = 1; level <= 24; level++) {
    if (level !== 1) await tap(page, 'next')
    await ready(page)
    const win = await follow(page, { mode: 'level', level })
    assert.equal(win.stars, 3)
    assert.equal(win.gems, 7)
    bank += win.coins + COLLECTION_BONUS
    const p = await save(page)
    assert.equal(p.coins, bank)
    assert.equal(p.current, Math.min(24, level + 1))
    assert.equal(p.levels[level - 1].stars, 3)
    assert.equal(p.levels[level - 1].gems, 7)
    assert.equal(p.levels[level - 1].score, win.score)
    if (level % 6 === 0) {
      await record(page, 'world-' + level / 6)
      console.log('Completed levels 1–' + level, 'with', bank, 'coins.')
    }
  }
  assert.equal(await title(page), '全关制霸！')
  assert.equal(await page.locator('[data-action="next"]').count(), 0)
  assert.equal(await page.locator('[data-action="race-endless"]:visible').count(), 1)
  await tap(page, 'home')
  await tap(page, 'closet')
  for (let skin = 1; skin <= 5; skin++) {
    await tap(page, 'pick-' + skin)
    await tap(page, 'equip')
    assert.equal((await save(page)).skin, skin)
  }
  await record(page, 'wardrobe-complete')
  await tap(page, 'close')
  await page.reload()
  await page.waitForLoadState('networkidle')
  const complete = await save(page)
  assert.deepEqual(complete.owned, [0, 1, 2, 3, 4, 5])
  assert.ok(complete.levels.every((entry) => entry.gems === 7))
  assert.equal(
    complete.levels.reduce((sum, entry) => sum + entry.stars, 0),
    72,
  )
  assert.equal(complete.coins, bank - 2020)
  await tap(page, 'levels')
  assert.equal(await page.locator('[data-action^="replay-"]:enabled').count(), 6)
  await record(page, 'complete-map')
  await tap(page, 'replay-24')
  await ready(page)
  await tick(page, 42)
  await record(page, 'black-gold')
  await page.close()
  console.log('All 24 browser races, 72 stars, 72 diamonds and 6 skins survived a reload.')
}

try {
  browser =
    engine === 'webkit'
      ? await webkit.launch({ headless: true, executablePath: process.env.WEBKIT_PATH })
      : engine === 'firefox'
        ? await firefox.launch({ headless: true, executablePath: process.env.FIREFOX_PATH })
        : await chromium.launch({
            headless: true,
            executablePath:
              process.env.CHROMIUM_PATH ||
              (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
            args: ['--enable-unsafe-swiftshader'],
          })
  const only = process.env.ONLY
  if (only === 'jump' && engine === 'chromium') await overflight()
  if (!only || only === 'jump') await highStakes()
  if (!only || only === 'trials') await trials()
  if (only === 'precision') await precisionTouch()
  if (only === 'journey') await journey()
  if (only === 'soak') await soak()
  if (!only || only === 'progression') await progression()
  if (engine === 'chromium' && (!only || only === 'touch')) await touchAndFallback()
  if (!only || only === 'modes') await modes()
  if (!only || only === 'endless') await marathon()
  if (engine === 'chromium' && (!only || only === 'graphics')) await graphics()
  if (engine === 'chromium' && !offline && !url.startsWith('file:') && (!only || only === 'invite'))
    await invited()
  assert.deepEqual(errors, [])
  console.log('All browser checks passed on', engine, browser.version(), url)
} finally {
  if (errors.length) console.error(errors)
  await browser!?.close()
  await server?.close()
}
