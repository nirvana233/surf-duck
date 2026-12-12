import { art } from './files'
import './ui/home.css'
import './ui/game.css'
import './ui/panels.css'
import { Sound } from './audio/sound'
import { SKINS } from './art/duck-palettes'
import { clamp, dayStamp, LEVELS, PER_WORLD, randomSource, WORLD_NAMES, type Race } from './game/course'
import { equip, lastOpen, persist, readProfile, settle, type Reward } from './game/profile'
import { report } from './game/events'
import { Run, gemCount } from './game/run'
import { stages } from './game/levels'
import { prepare, resizeRenderer, show } from './render/stage'
import type { Renderer } from './render/view'
import { icon, paintIcons } from './ui/icons'
import { countdown, hud, hudInput, hudStart, hudUpdate } from './ui/hud'
import * as panels from './ui/panels'
import { challenge, rivalScore, savePoster, shareCopy, shareRace, supportsImage } from './share'

type Mode = 'home' | 'loading' | 'race' | 'paused' | 'coast' | 'result'
const el = (id: string) => document.getElementById(id)!
const app = el('app'),
  home = el('home'),
  track = el('track'),
  mascot = el('mascot'),
  toast = el('toast')
const profile = readProfile(),
  sound = new Sound(),
  invite = challenge()
let mode: Mode = 'home'
let sheet: panels.Sheet | null = null
let trial = 0
function trialFromHash() {
  const s = new URLSearchParams(location.hash.slice(1)).get('trial') ?? ''
  const n = /^[1-9]\d?$/.test(s) ? Number(s) : 0
  if (n >= 1 && n <= LEVELS && mode === 'home') {
    trial = n
    world = Math.floor((n - 1) / PER_WORLD)
    selectPanel('trial')
  }
}
let renderer: Renderer | undefined
let run: Run
let reward: Reward
let world = 0,
  choice = profile.skin,
  toastTimer = 0,
  mascotTimer = 0,
  previousFrame = 0,
  frame = 0
let coast = 0,
  gameNumber = 0,
  firstInput = false
let resumeDelay = 0
let warned = false
let resumeAfterRecovery = false
let gesture: { id: number; x: number; origin: number } | null = null
let restore: HTMLElement | null = null
let poster: { file: File; src: string } | undefined
let posterRequest = 0
const hostDoc = document.documentElement

paintIcons(document)
const rng = randomSource(13451)
for (let i = 0; i < 32; i++) {
  const spark = document.createElement('span')
  spark.className = 'glint'
  spark.style.cssText = `left:${rng() * 100}%;top:${55 + 43 * rng()}%;animation-delay:${-rng() * 6}s;animation-duration:${2 + rng() * 4}s`
  el('sparkles').append(spark)
}

function say(text: string, ms = 1780) {
  clearTimeout(toastTimer)
  toast.hidden = false
  toast.textContent = text
  toastTimer = window.setTimeout(() => {
    toast.hidden = true
  }, ms)
}
function save() {
  if (!persist(profile) && !warned) {
    warned = true
    say('当前浏览器无法保存进度，仍可继续玩', 2700)
  }
}
function preference() {
  const silent = profile.muted || !(profile.music || profile.sound)
  sound.setSound(!silent && profile.sound)
  sound.setMusic(!silent && profile.music)
  hostDoc.classList.toggle('reduced', profile.reduced)
  el('mute').innerHTML = icon(silent ? 'silent' : 'sound')
  el('mute').setAttribute('aria-label', silent ? '打开声音' : '静音')
  el('mute').setAttribute('aria-pressed', String(silent))
}
function vibrate(duration: number) {
  if (profile.vibrate && navigator.vibrate && navigator.userActivation?.hasBeenActive) {
    try {
      navigator.vibrate(duration)
    } catch {
      /* optional */
    }
  }
}
function syncHome() {
  el('balance').textContent = String(profile.coins)
  el('current-level').textContent = '第 ' + profile.current + ' 关'
  const wardrobe = document.querySelector<HTMLElement>('.medallion.wardrobe')!
  wardrobe.classList.toggle(
    'has-new',
    SKINS.some(({ price }, n) => n && !profile.owned.includes(n) && profile.coins >= price),
  )
  const preview = wardrobe.querySelector('span')!
  if (profile.skin) {
    preview.innerHTML = `<i class="skin-art skin-${profile.skin}"></i>`
    wardrobe.setAttribute('aria-label', '装扮，已穿戴' + SKINS[profile.skin].name)
  } else {
    preview.innerHTML = '<img src="' + art('closet') + '" alt="">'
    wardrobe.setAttribute('aria-label', '装扮')
  }
}
function clearPoster() {
  posterRequest++
  if (poster) URL.revokeObjectURL(poster.src)
  poster = undefined
}
async function printPoster() {
  const request = posterRequest
  const { copy, url } = shareCopy(run)
  panels.posterPanel(!!url)
  try {
    const { makePoster } = await import('./ui/poster')
    if (request !== posterRequest) return
    const { file, hasCode } = await makePoster(run, url)
    if (request !== posterRequest) return
    const src = URL.createObjectURL(file)
    poster = { file, src }
    panels.showPoster(src, copy, supportsImage(file), hasCode)
  } catch {
    if (request !== posterRequest) return
    sheet = 'copy'
    panels.copyPanel([copy, url].filter(Boolean).join('\n'))
  }
}

function selectPanel(type: panels.Sheet) {
  clearPoster()
  if (!sheet) restore = document.activeElement as HTMLElement
  sheet = type
  home.inert = true
  hud.inert = true
  track.inert = true
  switch (type) {
    case 'closet':
      panels.wardrobe(profile, choice)
      break
    case 'levels':
      panels.map(profile, world)
      break
    case 'trial':
      panels.trial(profile, trial)
      break
    case 'settings':
      panels.settings(profile)
      break
    case 'help':
      panels.instructions()
      break
    case 'daily':
      panels.dailyChallenge(profile, rivalScore(invite, { mode: 'daily', day: dayStamp() }))
      break
    case 'endless':
      panels.endless(profile, rivalScore(invite, { mode: 'endless' }))
      break
    case 'invite':
      if (invite?.race.mode === 'level') panels.friendChallenge(profile, invite.race.level, invite.score)
      break
    case 'poster':
      void printPoster()
      break
    case 'pause':
      panels.pause(run, profile)
      break
    case 'result':
      panels.result(run, reward, rivalScore(invite, run.course.race))
      break
  }
}
function hidePanel(focus = true) {
  clearPoster()
  sheet = null
  panels.closePanel()
  home.inert = hud.inert = track.inert = false
  if (focus && restore?.isConnected) restore.focus({ preventScroll: true })
  restore = null
}
function close() {
  if (sheet === 'trial') selectPanel('levels')
  else if (sheet === 'help') selectPanel('settings')
  else if (sheet === 'pause') resume()
  else if (sheet === 'copy' || sheet === 'poster') selectPanel('result')
  else if (sheet === 'result') toHome()
  else hidePanel()
}

function toHome() {
  if (mode === 'paused') report('quit', run)
  gameNumber++
  cancelAnimationFrame(frame)
  gesture = null
  mode = 'home'
  sound.scene('home')
  hidePanel(false)
  app.classList.remove('playing', 'loading')
  home.hidden = false
  track.hidden = hud.hidden = true
  syncHome()
  el('play').focus({ preventScroll: true })
}
function pause() {
  if (mode !== 'race') return
  cancelAnimationFrame(frame)
  mode = 'paused'
  gesture = null
  sound.scene('pause')
  report('pause', run)
  selectPanel('pause')
}
function resume() {
  if (mode !== 'paused' || document.hidden) return
  if (!renderer) {
    resumeAfterRecovery = true
    say('正在恢复画面…')
    return
  }
  mode = 'race'
  hidePanel(false)
  track.focus({ preventScroll: true })
  sound.scene('play')
  sound.play('countdown')
  // Allow the player to see the obstacle and preselect a turn or jump.
  resumeDelay = 1
  countdown(resumeDelay)
  report('resume', run)
  previousFrame = 0
  frame = requestAnimationFrame(animate)
}

async function start(race: Race, retry = false, practice = false) {
  if (mode === 'loading' || mode === 'race' || mode === 'coast') return
  const goal = rivalScore(invite, race)
  const retryMark =
    retry && race.mode === 'level' && run?.outcome === 'fail' && !run.bossEscaped ? run.progress : 0
  const guest = race.mode === 'level' && race.level > lastOpen(profile.levels)
  if (race.mode === 'level' && (!stages[race.level - 1] || (guest && !goal && !practice))) return
  if (mode === 'paused') report('quit', run, { retry })
  cancelAnimationFrame(frame)
  const tick = ++gameNumber
  mode = 'loading'
  resumeDelay = 0
  resumeAfterRecovery = false
  firstInput = false
  gesture = null
  toast.hidden = true
  hidePanel(false)
  app.classList.add('loading')
  const loading = window.setTimeout(() => say('正在准备赛道…', 15000), 320)
  try {
    run = new Run(race, guest)
    const bundle = await show(run, profile.quality, profile.skin, profile.reduced)
    if (tick !== gameNumber) return
    renderer = bundle.renderer
    clearTimeout(loading)
    toast.hidden = true
    if (bundle.fallback) say('已切换为流畅画质')
    home.hidden = true
    app.classList.remove('loading')
    app.classList.add('playing')
    hudStart(run, !profile.tutored, goal, retryMark)
    mode = 'race'
    profile.starts++
    if (race.mode === 'level' && !guest) profile.current = race.level
    save()
    sound.setIntensity(run.bossHealth ? 'boss' : 'normal')
    sound.scene('play')
    sound.play(run.bossHealth ? 'boss' : 'start')
    report('start', run, { retry, guest, invited: !!goal })
    if (document.hidden) {
      pause()
      sound.scene('hidden')
      return
    }
    previousFrame = 0
    frame = requestAnimationFrame(animate)
  } catch (e) {
    console.error(e)
    clearTimeout(loading)
    toHome()
    say('赛道加载失败，请检查网络后重试', 3200)
  }
}
function feedback() {
  for (const e of run.feedback) {
    switch (e.kind) {
      case 'coin':
        sound.play('coin', e.chain)
        break
      case 'gem':
        sound.play('gem', gemCount(run.gems))
        report('gem', run)
        vibrate(12)
        break
      case 'fever':
        sound.play('fever')
        report('fever', run)
        vibrate(22)
        break
      case 'strike':
        sound.play('strike', run.rings)
        report('strike', run)
        vibrate(18)
        break
      case 'double':
        sound.play('combo')
        vibrate(16)
        break
      case 'ko':
      case 'chest':
        if (e.kind === 'ko') report('ko', run)
        sound.play('jackpot')
        vibrate(29)
        break
      case 'rush':
        if (!run.inBurst) sound.play('boost')
        break
      case 'crash':
        if (run.lives) sound.play('hit')
        vibrate(45)
        break
      case 'smash':
        sound.play('break')
        vibrate(11)
        break
      case 'flung':
        break
      case 'wave':
        renderer?.reset(run, profile.skin, profile.reduced)
        sound.play('star', 1 + (run.wave % 3))
        report('wave', run)
        break
      case 'fail':
        sound.play('fail')
        break
      case 'clear':
        sound.play('finish')
        vibrate(23)
        break
      case 'boost':
        sound.play('boost')
        report('burst', run)
        vibrate(18)
        break
      default:
        sound.play(e.kind)
    }
  }
}
function resolve() {
  mode = 'coast'
  coast = 0
  gesture = null
  if (run.course.race.mode === 'level' && run.course.race.level === 1 && !run.guest)
    profile.tutored = true
  reward = settle(profile, run)
  save()
  sound.scene('result')
  report(run.outcome === 'banked' ? 'bank' : run.outcome === 'clear' ? 'clear' : 'fail', run, {
    bonus: reward.bonus,
  })
}
function finish() {
  cancelAnimationFrame(frame)
  mode = 'result'
  hud.hidden = true
  selectPanel('result')
  if (run.outcome === 'clear') {
    const raceNumber = gameNumber
    const goals = [true, !run.hits, run.goalMet]
    goals.forEach((ok, i) => {
      if (ok)
        window.setTimeout(
          () => {
            if (gameNumber === raceNumber && sheet === 'result') sound.play('star', i + 1)
          },
          206 + i * 134,
        )
    })
  }
}

function animate(now: number) {
  if (!renderer || (mode !== 'race' && mode !== 'coast')) return
  let dt = previousFrame ? Math.max(0, Math.min(0.1, (now - previousFrame) * 0.001)) : 0
  previousFrame = now
  if (resumeDelay > 0) {
    const consumed = Math.min(resumeDelay, dt)
    resumeDelay -= consumed
    countdown(resumeDelay)
    if (resumeDelay > 0) {
      frame = requestAnimationFrame(animate)
      return
    }
    dt -= consumed
  }
  if (mode === 'race') {
    run.advance(dt)
    sound.setIntensity(run.giant ? 'fever' : run.bossHealth ? 'boss' : 'normal')
    sound.setMotion(run.speed / 22, run.inBurst)
    feedback()
    hudUpdate(run)
    if (run.outcome !== 'racing') resolve()
  } else {
    coast += dt
    run.age += dt
  }
  renderer.draw(run, dt)
  run.feedback.length = 0
  if (mode === 'coast' && coast > (run.outcome === 'clear' ? 0.94 : 0.38)) {
    finish()
    return
  }
  frame = requestAnimationFrame(animate)
}

async function perform(action: string) {
  if (mode === 'loading' || mode === 'coast') return
  sound.unlock()
  if (
    ![
      'start',
      'race-daily',
      'race-friend',
      'race-endless',
      'next',
      'retry',
      'quack',
      'mute',
      'resume',
      'equip',
    ].includes(action)
  )
    sound.play('tap')
  const index = Number(action.split('-').pop())
  switch (action) {
    case 'start':
      return start({ mode: 'level', level: profile.current })
    case 'race-daily':
      return start({ mode: 'daily', day: dayStamp() })
    case 'race-endless':
      return start({ mode: 'endless' })
    case 'bank':
      if (mode === 'paused' && run.bank()) {
        sound.play('finish')
        resolve()
        finish()
      }
      break
    case 'race-friend':
      if (invite?.race.mode === 'level') return start(invite.race)
      break
    case 'race-trial':
      return start({ mode: 'level', level: trial }, false, true)
    case 'next':
      if (run.course.race.mode === 'level')
        return start({ mode: 'level', level: Math.min(LEVELS, run.course.race.level + 1) })
      break
    case 'retry':
      return start(
        run.course.race.mode === 'daily' ? { mode: 'daily', day: dayStamp() } : run.course.race,
        true,
        run.guest,
      )
    case 'pause':
      pause()
      break
    case 'resume':
      resume()
      break
    case 'home':
      toHome()
      break
    case 'try-another':
      if (run.course.race.mode === 'level' && mode === 'result') {
        world = Math.floor((run.course.race.level - 1) / PER_WORLD)
        toHome()
        selectPanel('levels')
      }
      break
    case 'close':
      close()
      break
    case 'quack':
      clearTimeout(mascotTimer)
      mascot.classList.remove('hop')
      void mascot.offsetWidth
      mascot.classList.add('hop')
      sound.play('quack')
      mascotTimer = window.setTimeout(() => mascot.classList.remove('hop'), 566)
      break
    case 'mute':
      if (!(profile.music || profile.sound)) {
        profile.sound = true
        profile.muted = false
      } else profile.muted = !profile.muted
      preference()
      sound.play('tap')
      save()
      break
    case 'help':
    case 'settings':
    case 'daily':
    case 'endless':
      selectPanel(action)
      break
    case 'levels':
      world = Math.floor((profile.current - 1) / PER_WORLD)
      selectPanel('levels')
      break
    case 'prev-world':
      world = Math.max(0, world - 1)
      selectPanel('levels')
      break
    case 'next-world':
      world = Math.min(WORLD_NAMES.length - 1, world + 1)
      selectPanel('levels')
      break
    case 'closet':
      choice = profile.skin
      selectPanel('closet')
      break
    case 'equip': {
      const unlocked = profile.owned.includes(choice)
      if (!equip(profile, choice)) return
      sound.play(unlocked ? 'quack' : 'unlock')
      save()
      syncHome()
      selectPanel('closet')
      say('已穿戴「' + SKINS[choice].name + '」')
      report('equip', undefined, { skin: choice, purchased: !unlocked })
      break
    }
    case 'back-result':
      selectPanel('result')
      break
    case 'share':
      selectPanel('poster')
      break
    case 'save-poster': {
      if (!poster) break
      const request = posterRequest
      const method = await savePoster(poster.src, poster.file)
      if (request === posterRequest) report('share', run, { method })
      break
    }
    case 'send-text': {
      const request = posterRequest
      const shared = await shareRace(run)
      if (mode !== 'result' || request !== posterRequest) break
      if (shared.state === 'copied') say('成绩已复制，发给朋友一起玩吧')
      if (shared.state === 'manual') {
        sheet = 'copy'
        panels.copyPanel(shared.text)
      }
      report('share', run, { method: shared.state })
      break
    }
    default:
      if (action.startsWith('toggle-')) {
        const k = action.slice(7) as 'sound' | 'music' | 'vibrate' | 'reduced'
        if ((k === 'sound' || k === 'music') && profile.muted) {
          profile.music = false
          profile.sound = false
          profile.muted = false
        }
        profile[k] = !profile[k]
        preference()
        if (k === 'sound' && profile.sound) sound.play('tap')
        if (k === 'vibrate') vibrate(23)
        save()
        selectPanel(mode === 'paused' ? 'pause' : 'settings')
      } else if (action.startsWith('quality-')) {
        profile.quality = index
        save()
        selectPanel('settings')
      } else if (action.startsWith('pick-')) {
        choice = index
        selectPanel('closet')
      } else if (action.startsWith('replay-')) {
        return start({ mode: 'level', level: index })
      } else if (action.startsWith('trial-') && stages[index - 1]) {
        trial = index
        selectPanel('trial')
      }
  }
}

function acted(input: string) {
  hudInput(input)
  if (firstInput) return
  firstInput = true
  report('first_input', run, { input })
}

app.addEventListener('click', (e) => {
  const el = e.target as HTMLElement
  const button = el.closest<HTMLButtonElement>('button[data-action]')
  if (button && !button.disabled) void perform(button.dataset.action!)
  else if (el === panels.overlay && mode === 'home') close()
})
document.addEventListener('pointerdown', () => sound.unlock(), { passive: true })
track.addEventListener('pointerdown', (e) => {
  if (mode !== 'race' || gesture || !e.isPrimary || e.button !== 0) return
  e.preventDefault()
  acted(e.pointerType)
  gesture = { x: e.clientX, id: e.pointerId, origin: run.targetX }
  track.setPointerCapture(e.pointerId)
})
track.addEventListener('pointermove', (e) => {
  if (mode !== 'race' || gesture?.id !== e.pointerId) return
  const sensitivity = 8 / Math.max(120, Math.min(app.clientWidth * 0.71, app.clientHeight * 0.773))
  const next = gesture.origin + (e.clientX - gesture.x) * sensitivity
  run.aim(next)
  // If the finger overshoots the lane, the first pixel back still turns.
  if (next !== run.targetX) {
    gesture.origin = run.targetX
    gesture.x = e.clientX
  }
})
track.addEventListener('pointerup', (e) => {
  if (mode !== 'race' || gesture?.id !== e.pointerId) return
  gesture = null
  run.jump()
})
function cancelDrag(e: PointerEvent) {
  if (e.pointerId === gesture?.id) gesture = null
}
track.addEventListener('pointercancel', cancelDrag)
track.addEventListener('lostpointercapture', cancelDrag)
track.addEventListener('contextmenu', (e) => e.preventDefault())
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return
  sound.unlock()
  const k = e.code
  if (k === 'Tab' && sheet) {
    const nodes = Array.from(panels.overlay.querySelectorAll<HTMLElement>('button:enabled,textarea'))
    const i = nodes.indexOf(document.activeElement as HTMLElement)
    const n = e.shiftKey ? (i <= 0 ? nodes.length - 1 : i - 1) : (i + 1) % nodes.length
    nodes[n]?.focus()
    e.preventDefault()
    return
  }
  if (e.repeat) return
  if (k === 'Escape') {
    if (sheet) close()
    else if (mode === 'race') pause()
    return
  }
  if (sheet) {
    if (
      sheet === 'result' &&
      run.outcome === 'fail' &&
      (k === 'Space' || k === 'Enter') &&
      !(e.target instanceof HTMLButtonElement)
    ) {
      e.preventDefault()
      void perform('retry')
      return
    }
    if (
      sheet === 'pause' &&
      (k === 'KeyP' || k === 'Space') &&
      !(e.target instanceof HTMLButtonElement)
    ) {
      e.preventDefault()
      resume()
    }
    return
  }
  if (mode === 'home' && (k === 'Space' || k === 'Enter') && !(e.target instanceof HTMLButtonElement)) {
    e.preventDefault()
    void perform('start')
    return
  }
  if (mode !== 'race') return
  if (k === 'KeyP') {
    pause()
    return
  }
  if (e.target instanceof HTMLButtonElement && (k === 'Space' || k === 'Enter')) return
  if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(k)) {
    e.preventDefault()
    acted('keyboard')
    const direction = k === 'ArrowLeft' || k === 'KeyA' ? -1 : 1
    run.aim(2.88 * clamp(Math.round(run.targetX / 2.88) + direction, -1, 1))
  } else if (['Space', 'ArrowUp', 'KeyW'].includes(k)) {
    e.preventDefault()
    acted('keyboard')
    run.jump()
  }
})

function background() {
  resumeAfterRecovery = false
  if (mode === 'race') pause()
  if (mode === 'coast') finish()
  if (document.hidden) sound.scene('hidden')
}
window.addEventListener('blur', background)
window.addEventListener('pagehide', background)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return background()
  sound.scene(mode === 'paused' ? 'pause' : mode === 'home' ? 'home' : 'result')
})
track.addEventListener('renderlost', async () => {
  if (!renderer || !['race', 'paused', 'coast'].includes(mode)) return
  background()
  const tick = gameNumber
  renderer = undefined
  try {
    const recovered = await prepare(profile.quality, profile.skin, !!run.course.stage?.health)
    if (tick !== gameNumber) return
    renderer = recovered.renderer
    track.replaceChildren(renderer.element)
    resizeRenderer(renderer)
    renderer.reset(run, profile.skin, profile.reduced)
    renderer.draw(run, 0)
    if (resumeAfterRecovery) resume()
    say('已切换为流畅画质')
  } catch {
    if (tick !== gameNumber) return
    toHome()
    say('暂时无法恢复画面，请检查网络后重试', 3200)
  }
})
window.addEventListener('resize', () => {
  if (!renderer || track.hidden) return
  gesture = null
  resizeRenderer(renderer)
  if (mode === 'paused' || mode === 'result') renderer.draw(run, 0)
})
preference()
syncHome()
if (invite) {
  selectPanel(invite.race.mode === 'level' ? 'invite' : invite.race.mode)
  if (invite.expired) say('旧赛道已结束，来试试今天的吧')
} else trialFromHash()
window.addEventListener('hashchange', trialFromHash)
report('ready')
window.addEventListener('load', () => {
  // Warm up only the selected renderer after the playable menu has painted.
  window.setTimeout(() => {
    if (mode === 'home' && !document.hidden) void prepare(profile.quality, profile.skin).catch(() => {})
  }, 270)
})
