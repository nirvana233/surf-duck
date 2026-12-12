import { icon } from './icons'
import { ENERGY, WAVE_BONUS, CHEST_COINS, gemCount, gemPoints, type Run } from '../game/run'
import { BOSS_NAMES, mission, tasks } from '../game/levels'
import { art } from '../files'
import { firstJumpWindow, instruction } from '../game/coach'

export const hud = document.getElementById('hud')!
hud.innerHTML = `
  <div id="speedlines"></div><div id="hitwash"></div><div id="celebrate"></div>
  <div class="safe">
    <div id="race-header">
      <div class="bank">
        <div class="wallet"><img src="${art('coin')}" alt="星币"><b id="race-coins">0</b></div>
        <div class="hearts" aria-label="生命值">${('<img src="' + art('heart') + '" alt="">').repeat(3)}</div>
        <div id="diamonds">${'<i class="pink-gem"></i>'.repeat(3)}</div>
      </div>
      <div id="route">
        <div class="race-label"></div>
        <div id="route-line" role="progressbar" aria-label="赛程">
          <div id="progress"><i></i></div><div id="last-stop" hidden>${icon('close')}${icon('check')}</div><div id="marker"></div><div id="flag"></div>
        </div>
        <div class="score-chip" aria-label="得分">0</div>
        <div id="objective"><i>${icon('star')}</i><span></span></div>
        <div id="boss-line"><div></div><span></span></div>
        <div id="friend-goal" hidden></div>
      </div>
      <button class="bubble" data-action="pause" aria-label="暂停游戏">${icon('pause')}</button>
    </div>
    <div id="combo" hidden></div>
    <div id="intro" hidden><b></b><small></small></div>
    <div id="meter" aria-label="冲刺能量"><div id="charge"><i></i></div><b></b>${icon('bolt')}</div>
    <div id="lesson"><i>${icon('hand')}</i><span></span></div>
    <div id="callout" hidden></div><div id="ready-num" hidden></div>
  </div>`
const get = (s: string) => hud.querySelector<HTMLElement>(s)!
const hearts = get('.hearts'),
  coins = get('#race-coins'),
  score = get('.score-chip'),
  goal = get('#route-line')
const segment = get('#progress i'),
  marker = get('#marker'),
  stop = get('#last-stop'),
  meter = get('#meter b'),
  charge = get('#charge i')
const callout = get('#callout'),
  label = get('.race-label'),
  combo = get('#combo'),
  lesson = get('#lesson')
const caption = get('#lesson span'),
  wash = get('#hitwash')
const count = get('#ready-num')
const friend = get('#friend-goal')
const diamonds = get('#diamonds'),
  objective = get('#objective'),
  task = get('#objective span'),
  boss = get('#boss-line'),
  bossBars = get('#boss-line div'),
  bossName = get('#boss-line span'),
  intro = get('#intro')
let gemMask = -1,
  hp = -1,
  priority = 0
let beat = 0
let retryMark = 0

function changeText(node: HTMLElement, t: string) {
  if (node.textContent !== t) node.textContent = t
}

let noticeEnd = -1,
  impactEnd = -1,
  first = false,
  recorded = -1,
  goalValue = -1
let keyboard = false
export function hudInput(input: string) {
  keyboard = input === 'keyboard'
}

export function hudStart(r: Run, tutorial: boolean, target = 0, previous = 0) {
  beat = target
  retryMark = previous
  stop.hidden = !retryMark
  stop.classList.remove('beaten')
  stop.style.left = 100 * retryMark + '%'
  goal.setAttribute(
    'aria-label',
    retryMark ? '赛程，上次翻船在 ' + Math.floor(100 * retryMark) + '%' : '赛程',
  )
  friend.hidden = !beat
  first = tutorial
  keyboard = matchMedia('(pointer:fine)').matches
  recorded = goalValue = noticeEnd = impactEnd = -1
  const { race } = r.course
  label.textContent =
    race.mode === 'endless' ? '第 1 浪' : race.mode === 'daily' ? '每日挑战' : '第 ' + race.level + ' 关'
  wash.classList.remove('ouch')
  callout.hidden = true
  hud.hidden = false
  hud.className = ''
  const stage = r.course.stage
  hearts.querySelectorAll('img').forEach((el, i) => {
    el.hidden = i >= r.maxLives
  })
  hud.classList.toggle('sudden', r.maxLives === 1)
  gemMask = hp = -1
  priority = 0
  hud.classList.toggle('campaign', !!stage)
  hud.classList.toggle('duel', !!beat)
  hud.classList.toggle('battle', !!stage?.health)
  diamonds.hidden = !stage
  boss.hidden = !stage?.health
  objective.hidden = !stage || !!stage.health
  intro.hidden = !stage || !!stage.health
  if (stage) {
    get('#intro b').textContent = stage.name
    get('#intro small').textContent = (r.maxLives === 1 ? '一命到底 · ' : '') + mission(stage)
    bossBars.innerHTML = '<i></i>'.repeat(stage.health ?? 0)
  }
  countdown(0)
  hudUpdate(r)
}
export function countdown(remaining: number) {
  hud.classList.toggle('waiting', remaining > 0)
  count.hidden = remaining <= 0
  if (!count.hidden) changeText(count, String(Math.ceil(remaining * 3)))
}
export function cheers(text: string, time: number, weight = 0) {
  if (!callout.hidden && time < noticeEnd - 0.12 && weight < priority) return
  priority = weight
  callout.hidden = false
  callout.textContent = text
  callout.style.animation = 'none'
  void callout.offsetHeight
  callout.style.animation = ''
  noticeEnd = time + 0.97
}

export function hudUpdate(run: Run) {
  const stage = run.course.stage
  if (stage) {
    if (run.age > 1.76 && !intro.hidden) intro.hidden = true
    if (gemMask !== run.gems) {
      gemMask = run.gems
      diamonds.setAttribute('aria-label', '粉钻 ' + gemCount(gemMask) + ' / 3')
      Array.from(diamonds.children).forEach((node, i) =>
        node.classList.toggle('found', !!(gemMask & (1 << i))),
      )
    }
    if (stage.health && hp !== run.bossHealth) {
      hp = run.bossHealth
      boss.classList.toggle('defeated', !hp)
      changeText(
        bossName,
        hp
          ? BOSS_NAMES[run.course.world] + '  ' + hp + '/' + stage.health
          : run.course.world === 3
            ? '击败海王！'
            : '击败' + BOSS_NAMES[run.course.world] + '！',
      )
      Array.from(bossBars.children).forEach((item, i) => item.classList.toggle('down', i >= hp))
    }
    if (!stage.health) {
      changeText(
        task,
        tasks[stage.goal] + ' ' + Math.min(run.goalValue, stage.target) + '/' + stage.target,
      )
      objective.classList.toggle('achieved', run.goalMet)
    }
  }
  for (const e of run.feedback) {
    switch (e.kind) {
      case 'wave':
        label.textContent = '第 ' + run.wave + ' 浪'
        cheers('换海域！ +' + WAVE_BONUS, run.age)
        hud.classList.add('changing')
        break
      case 'crash':
        wash.classList.add('ouch')
        impactEnd = run.age + 0.55
        cheers(run.lives === 1 ? '最后一颗心！' : run.lives ? '小心！ −1' : '翻船啦！', run.age, 4)
        break
      case 'gem':
        cheers(run.rainbow ? '集齐！星币得分 ×2' : '粉钻！ +' + gemPoints(gemCount(run.gems)), run.age, 3)
        break
      case 'chest':
        cheers('宝箱！ +' + CHEST_COINS + ' 星币', run.age, 3)
        break
      case 'fever':
        cheers('巨鸭暴走！', run.age, 3)
        break
      case 'strike':
        cheers('反击！ +300', run.age, 4)
        break
      case 'ko':
        cheers(run.course.world === 3 ? '击败海王！ +600' : '击败首领！ +600', run.age, 5)
        break
      case 'rush':
        cheers('加速水道！', run.age)
        break
      case 'boost':
        cheers('无敌冲刺！', run.age)
        break
      case 'smash':
        cheers(run.giant ? '撞飞 ×' + run.smashes : '撞飞啦！ +60', run.age, 1)
        break
      case 'ring':
        cheers('穿环！ +120', run.age, 2)
        break
      case 'perfect':
        cheers('完美跳跃！ +45', run.age)
        break
      case 'double':
        cheers('一跃双浪！共 +90', run.age, 2)
        break
      case 'clear':
        hud.classList.add('crossed')
        cheers('冲线！', run.age, 5)
        break
    }
  }
  if (run.age > impactEnd && impactEnd >= 0) {
    wash.classList.remove('ouch')
    impactEnd = -1
  }
  if (!callout.hidden && run.age > noticeEnd) callout.hidden = true
  if (callout.hidden) hud.classList.remove('changing')
  const urgent = firstJumpWindow(run)
  const hint = instruction(run, first, keyboard, urgent)
  lesson.classList.toggle('now', urgent || /浪来了|红圈危险|横杆来了|空中向|漏踩/.test(hint))
  hud.classList.toggle('teaching', !!hint)
  lesson.hidden = !hint
  if (hint) changeText(caption, hint)
  changeText(coins, String(run.coins))
  changeText(score, String(run.score))
  if (beat) {
    const leading = run.score > beat
    changeText(friend, leading ? '已超越好友' : '好友 ' + beat + ' 分')
    friend.classList.toggle('leading', leading)
  }
  if (recorded !== run.lives) {
    recorded = run.lives
    hearts.setAttribute('aria-label', '剩余 ' + recorded + ' 颗爱心')
    Array.from(hearts.children).forEach((el, i) =>
      el.classList.toggle('lost', i < run.maxLives && i >= recorded),
    )
  }
  const progress = Math.round(run.progress * 1000)
  if (progress !== goalValue) {
    segment.style.transform = 'scaleX(' + run.progress + ')'
    marker.style.left = progress / 10 + '%'
    goal.setAttribute('aria-valuenow', String(Math.floor(progress / 10)))
    goalValue = progress
  }
  if (retryMark && run.progress > retryMark && run.outcome === 'racing') {
    retryMark = 0
    stop.classList.add('beaten')
    goal.setAttribute('aria-label', '赛程，已超过上次位置')
    if (callout.hidden && run.age > 1.9) cheers('超过上次啦！', run.age)
  }
  hud.classList.toggle('burst', run.inBurst)
  hud.classList.toggle('power', run.giant)
  hud.classList.toggle('rainbow', run.rainbow)
  hud.classList.toggle('rush', run.rushing)
  const energy = run.inBurst ? run.boost / run.boostTime : run.charge / ENERGY
  charge.style.transform = 'scaleX(' + energy + ')'
  changeText(meter, run.giant ? '巨鸭暴走' : run.inBurst ? '无敌冲刺' : run.charge + ' / ' + ENERGY)
  combo.hidden = run.chain < 5
  if (!combo.hidden) changeText(combo, run.chain + ' 连击')
}
