import { SKINS } from '../art/duck-palettes'
import { art } from '../files'
import { dayStamp, LEVEL_NAMES, LEVELS, PER_WORLD, WORLD_NAMES } from '../game/course'
import { DAILY_BONUS, COLLECTION_BONUS, lastOpen, type Profile, type Reward } from '../game/profile'
import { ENERGY, WAVE_BONUS, gemCount, type Run } from '../game/run'
import { stages, mission, tasks, BOSS_NAMES, stageHearts } from '../game/levels'
import { rescueTip } from '../game/hazards'
import { icon, type Icon } from './icons'

export const overlay = document.getElementById('overlay')!
export type Sheet =
  | 'closet'
  | 'daily'
  | 'invite'
  | 'endless'
  | 'settings'
  | 'help'
  | 'levels'
  | 'trial'
  | 'pause'
  | 'result'
  | 'copy'
  | 'poster'
const pic = (name: string) => `<img src="${art(name)}" alt="">`
const count = (n: number) => `<span class="mini-coin">${pic('coin')}${n}</span>`
const pill = (action: string, text: string, ic?: Icon, extra = '', disabled = false) =>
  `<button class="pill ${extra || 'gold'}" data-action="${action}"${disabled ? ' disabled' : ''}>${ic ? icon(ic) : ''}<span>${text}</span></button>`
const auxiliary = (action: string, text: string, ic: Icon) =>
  `<button class="link-action" data-action="${action}">${icon(ic)}${text}</button>`
const nav = (dir: 'right' | 'left', text: string, action: string, disabled = false) =>
  `<button class="bubble arrow" data-action="${action}" aria-label="${text}" ${disabled ? 'disabled' : ''}>${icon(dir)}</button>`
const stars = (n: number) =>
  `<span class="small-stars" aria-label="${n} 星">${[0, 1, 2].map((i) => `<i class="${i < n ? 'won' : ''}">${icon('star')}</i>`).join('')}</span>`

function panel(type: Sheet, title: string, body: string, close = 'close') {
  const key = (document.activeElement as HTMLElement)?.dataset.action
  const wasOpen = !overlay.hidden
  if (!wasOpen) overlay.hidden = false
  overlay.innerHTML = `<section class="panel ${type}" role="dialog" aria-modal="true" aria-labelledby="dialog-title" tabindex="-1">
    <header><h2 id="dialog-title">${title}</h2>
      ${close ? `<button class="bubble close" data-action="${close}" aria-label="关闭">${icon('close')}</button>` : ''}
    </header>
    <div class="panel-body">${body}</div>
  </section>`
  const dialog = overlay.querySelector<HTMLElement>('.panel')!
  if (wasOpen) dialog.classList.add('updated')
  const focus =
    wasOpen && key
      ? Array.from(dialog.querySelectorAll<HTMLButtonElement>('button:enabled')).find(
          (b) => b.dataset.action === key,
        )
      : null
  ;(focus ?? dialog).focus({ preventScroll: true })
}
export function closePanel() {
  overlay.hidden = true
  overlay.replaceChildren()
}
export function wardrobe(profile: Profile, selected: number) {
  const chosen = SKINS[selected]
  const equipped = selected === profile.skin
  const owned = profile.owned.includes(selected)
  const short = chosen.price - profile.coins
  const body = `<div class="collection-count">
      <b>已拥有 ${profile.owned.length} / ${SKINS.length}</b>${count(profile.coins)}
    </div>
    <div class="skin-grid">
    ${SKINS.map(({ name, price, color }, i) => {
      const unlocked = profile.owned.includes(i)
      return `<button class="skin ${selected === i ? 'picked' : ''}" data-action="pick-${i}" aria-pressed="${selected === i}" style="--card:${color}">
        <span class="skin-art skin-${i}"></span>
        <span class="skin-name">${name}</span>
        <span class="skin-status">${unlocked ? (profile.skin === i ? '已穿戴' : '已拥有') : count(price)}</span>
        ${profile.skin === i ? `<i class="dressed">${icon('check')}</i>` : unlocked ? '' : `<i class="padlock">${icon('lock')}</i>`}
      </button>`
    }).join('')}
    </div>
    <div class="closet-footer">
      ${
        owned
          ? pill('equip', equipped ? '已穿戴' : '立即穿戴', 'check', equipped ? 'sky' : 'gold', equipped)
          : short > 0
            ? `<div class="need">还差 ${short} 枚星币</div>` + pill('start', '去冲浪', 'play')
            : pill('equip', '解锁并穿戴 ' + count(chosen.price))
      }
    </div>`
  panel('closet', '鸭鸭装扮', body)
}
const gemRow = (mask: number) =>
  `<span class="collection-row" aria-label="粉钻 ${gemCount(mask)} / 3">${[1, 2, 4].map((b) => `<i class="pink-gem ${mask & b ? 'found' : ''}"></i>`).join('')}</span>`
const seaKing = (world: number) =>
  `<i class="king" style="background-position:0 ${(world * 100) / 3}%" aria-hidden="true"></i>`
function levelPic(n: number) {
  if (n % PER_WORLD === 0) return seaKing(n / PER_WORLD - 1)
  const tile = [
    'puffer',
    'buoy',
    'ring',
    'gem',
    'blue',
    '',
    'buoy',
    'spinner',
    'coin',
    'ramp',
    'chest',
    '',
    'bar',
    'gem',
    'ramp',
    'blue',
    'coin',
    '',
    'arm',
    'spinner',
    'blue',
    'gem',
    'chest',
  ][n - 1]
  return `<i class="token tile-${tile}" aria-hidden="true"></i>`
}
export function map(profile: Profile, world: number) {
  const open = lastOpen(profile.levels)
  const cards = profile.levels.slice(world * PER_WORLD, (world + 1) * PER_WORLD)
  const total = cards.reduce((n, v) => n + v.stars, 0)
  const gems = cards.reduce((n, v) => n + gemCount(v.gems), 0)
  const body = `<div class="world-select">
      ${nav('left', '上一片海域', 'prev-world', world === 0)}
      <div><h3>${WORLD_NAMES[world]}</h3><small>${icon('star')} ${total} / ${PER_WORLD * 3}　<i class="pink-gem"></i> ${gems} / 18</small></div>
      ${nav('right', '下一片海域', 'next-world', world === WORLD_NAMES.length - 1)}
    </div>
    <div class="level-grid">
    ${cards
      .map((rec, i) => {
        const n = world * PER_WORLD + i + 1
        const locked = n > open
        const one = stageHearts(stages[n - 1]) === 1
        return `<button data-action="${locked ? 'trial' : 'replay'}-${n}" class="level ${locked ? 'locked' : ''} ${i === 5 ? 'king-stage' : i === 4 ? 'bonus-stage' : one ? 'one-heart' : ''} ${n === profile.current ? 'active' : ''}" aria-label="第 ${n} 关，${LEVEL_NAMES[n - 1]}，${one ? '一命到底，' : ''}${locked ? '试玩' : rec.stars + ' 星'}">
        <b>${n}</b>${one ? '<em>一命</em>' : ''}${levelPic(n)}<span>${LEVEL_NAMES[n - 1]}</span>${locked ? '<small>' + icon('lock') + ' 试玩</small>' : stars(rec.stars) + gemRow(rec.gems)}
      </button>`
      })
      .join('')}
    </div>
    <button class="infinite" data-action="endless">
      ${icon('infinity')}<span>无尽冲浪</span>
      <small>${profile.endless.score ? '最佳 ' + profile.endless.score + ' 分' : '挑战最远距离'}</small>${icon('right')}
    </button>
    ${world * PER_WORLD + PER_WORLD > open ? '<p class="caption">可提前试玩，正式通关后解锁下一关</p>' : ''}`
  panel('levels', '选择关卡', body)
}
export function trial(p: Profile, n: number) {
  const stage = stages[n - 1],
    world = Math.floor((n - 1) / PER_WORLD)
  const locked = n > lastOpen(p.levels)
  panel(
    'trial',
    '第 ' + n + ' 关　' + stage.name,
    `
    <div class="trial-art ${stage.health ? 'king-art' : ''}">${levelPic(n)}</div>
    <h3>${stage.health ? BOSS_NAMES[world] + '登场！' : WORLD_NAMES[world]}</h3>
    <p class="caption">${stage.tip}</p>
    <div class="mission">${stageHearts(stage) === 1 ? '仅 1 颗心，碰到障碍就重来' : `${stageHearts(stage)} 颗心 · ${stage.health ? `穿环 ${stage.health} 次击败首领` : '坚持到终点'}`}<br>
    <b>${icon('star')} 第三颗星　${mission(stage)}</b></div>
    ${locked ? '<p class="daily-best">试玩保留星币，不改变闯关进度</p>' : ''}
    ${pill('race-trial', locked ? '开始试玩' : '开始挑战', 'play')}`,
  )
}
type Switch = 'sound' | 'music' | 'vibrate' | 'reduced'
const toggle = (text: string, setting: Switch, enabled: boolean) => `
  <button data-action="toggle-${setting}" class="preference" role="switch" aria-checked="${enabled}">
    <span>${text}</span><i class="toggle"></i>
  </button>`
const soundControls = (p: Profile) =>
  toggle('音效', 'sound', p.sound && !p.muted) + toggle('音乐', 'music', p.music && !p.muted)
export function settings(p: Profile) {
  const gfx = ['自动', '高清', '流畅']
  panel(
    'settings',
    '游戏设置',
    `
    <div class="pref-list">
      ${soundControls(p)}
      ${toggle('振动反馈', 'vibrate', p.vibrate)}
      ${toggle('减少动效', 'reduced', p.reduced)}
      <div class="quality"><span>画质</span><div>${gfx.map((text, i) => `<button data-action="quality-${i}" aria-pressed="${p.quality === i}">${text}</button>`).join('')}</div></div>
    </div>
    <div class="pref-bottom">${pill('help', '玩法说明', 'play', 'sky')}</div>
    <p class="fine">进度仅保存在此浏览器中</p>`,
  )
}
export function instructions() {
  const rules = [
    ['hand', '左右滑动，松手跳跃', '也可按 ← → 移动，按空格跳跃。空中能转向，紧挨的双浪只跳一次。'],
    ['heart', '跳过横杆，躲开触手和红浮标', '前两关 3 颗心，之后 2 颗心。标着“一命”的关卡不能受伤。'],
    ['coin', '顺着星币走', '攒满 ' + ENERGY + ' 点能量会自动冲刺，吸取星币并撞开障碍。'],
    ['bolt', '绿板起跳，蓝板变大', '每 6 关迎战一位首领。穿环反击，击败首领再冲线。'],
    [
      'star',
      '通关、无伤、达标各一星',
      '单局集齐粉钻，后续星币得分翻倍。通关可累计粉钻，每关首次集齐奖 ' + COLLECTION_BONUS + ' 星币。',
    ],
  ]
  panel(
    'help',
    '怎么玩',
    `<div class="rules">${rules
      .map(
        ([ic, title, detail]) => `<div>
    <i>${ic === 'heart' || ic === 'coin' ? pic(ic) : icon(ic as Icon)}</i>
    <div><strong>${title}</strong><p>${detail}</p></div>
  </div>`,
      )
      .join('')}</div>${pill('settings', '知道了', 'check')}`,
    'settings',
  )
}

export function dailyChallenge(profile: Profile, beat = 0) {
  const day = dayStamp()
  const best = profile.daily.day === day ? profile.daily.score : 0
  const claimed = profile.daily.day === day && profile.daily.claimed
  panel(
    'daily',
    '每日挑战',
    `
    <div class="cup-art">${pic('cup')}</div>
    <h3>${+day.slice(4, 6)} 月 ${+day.slice(6)} 日赛道</h3>
    <p class="caption">每天零点换赛道，所有人路线相同</p>
    <div class="daily-stats">
      <div>${beat ? '好友目标' : '今日最佳'}<b>${beat || best}</b></div>
      <div>${pic('gift')} 首次冲线 ${claimed ? '<b>已领取</b>' : count(DAILY_BONUS)}</div>
    </div>
    ${beat ? `<div class="daily-best">我的最佳成绩　${best} 分</div>` : ''}
    ${pill('race-daily', beat ? '接受挑战' : '开始挑战', 'play')}
  `,
  )
}
export function friendChallenge(profile: Profile, level: number, beat: number) {
  const guest = level > lastOpen(profile.levels)
  panel(
    'invite',
    '好友挑战',
    `
    <div class="cup-art">${pic('cup')}</div>
    <h3>第 ${level} 关　${LEVEL_NAMES[level - 1]}</h3>
    <p class="caption">和朋友在同一条赛道比分数</p>
    <div class="daily-stats">
      <div>好友目标<b>${beat}</b></div>
      <div>我的最佳<b>${profile.levels[level - 1].score || '—'}</b></div>
    </div>
    ${guest ? '<div class="daily-best">可提前试玩，保留星币，不改变闯关进度</div>' : ''}
    ${pill('race-friend', '接受挑战', 'play')}
  `,
  )
}
export function endless(profile: Profile, beat = 0) {
  panel(
    'endless',
    '无尽冲浪',
    `
    <div class="cup-art">${pic('cup')}</div>
    <h3>三颗爱心，能冲多远？</h3>
    <p class="caption">每过一浪加 ${WAVE_BONUS} 分，换片海域继续加速</p>
    <div class="daily-stats">
      <div>${beat ? '好友目标' : '我的最佳'}<b>${beat || profile.endless.score} 分</b></div>
      <div>最远距离<b>${profile.endless.metres} 米</b></div>
    </div>
    <div class="daily-best">爱心用完自动结算，暂停时也可提前结算</div>
    ${pill('race-endless', beat ? '接受挑战' : '出发', 'play')}
  `,
  )
}
export function pause(run: Run, p: Profile) {
  const { race, target, stage } = run.course
  const long = race.mode === 'endless'
  const caption = long
    ? '无尽冲浪　第 ' + run.wave + ' 浪'
    : race.mode === 'level'
      ? '第 ' + race.level + ' 关　' + LEVEL_NAMES[race.level - 1]
      : '每日挑战'
  panel(
    'pause',
    '休息一下',
    `
    <h3>${caption}</h3>
    <div class="race-stats"><b>${long ? run.metres + ' 米' : '进度　' + Math.floor(run.progress * 100) + '%'}</b><b>${stage ? tasks[stage.goal] + ' ' + run.goalValue + ' / ' + run.goalTarget : count(run.coins) + (long ? '' : ' / ' + target)}</b></div>
    <div class="pref-list">${soundControls(p)}</div>
    <p class="caption">${stage?.health ? '击败' + BOSS_NAMES[run.course.world] + '需穿环 ' + stage.health + ' 次' : (stage?.tip ?? '左右滑动，松手跳跃')}</p>
    ${pill('resume', '继续冲浪', 'play')}
    <div class="extra-actions">${long && run.score ? auxiliary('bank', '提前结算', 'check') : auxiliary('home', '回首页', 'home')}${auxiliary('retry', '重新开始', 'redo')}</div>`,
    'resume',
  )
}

export function result(run: Run, reward: Reward, beat = 0) {
  const { previous, bonus, earned, record } = reward
  const { race, target, stage } = run.course
  const clear = run.outcome === 'clear'
  const isDaily = race.mode === 'daily'
  const duel =
    run.score === beat
      ? '打成平手！'
      : run.score > beat
        ? '超过好友 ' + (run.score - beat) + ' 分！'
        : '还差 ' + (beat - run.score + 1) + ' 分超越好友'
  const verdict = beat
    ? duel
    : record && previous
      ? '刷新纪录！'
      : run.guest
        ? '试玩成绩'
        : '本机最佳　' + Math.max(previous, run.score)
  if (race.mode === 'endless') {
    panel(
      'result',
      record && previous ? '刷新纪录！' : '无尽战绩',
      `
      <p class="stage-title">第 ${run.wave} 浪　${WORLD_NAMES[run.course.world]}</p>
      <div class="almost marathon"><div class="marathon-art">${icon('infinity')}</div><p>冲过 <b>${run.metres} 米</b><br><small>最高 ${run.maxChain} 连击</small></p></div>
      <div class="result-score"><b>${run.score}</b><p>${verdict}</p></div>
      <div class="earnings"><span>本局获得</span><b>+ ${count(earned)}</b></div>
      ${pill('retry', '再冲一次', 'redo')}
      <div class="extra-actions">${auxiliary('home', '回首页', 'home')}${auxiliary('share', '分享成绩', 'share')}</div>`,
      '',
    )
    return
  }
  const final = !isDaily && race.level === LEVELS
  const title = clear
    ? final && !run.guest
      ? '全关制霸！'
      : run.stars === 3
        ? '完美冲线！'
        : '顺利冲线！'
    : run.bossEscaped
      ? final
        ? '海王逃走啦！'
        : '首领逃走啦！'
      : '翻船啦！'
  const sub = isDaily ? '每日挑战' : `第 ${race.level} 关　${LEVEL_NAMES[race.level - 1]}`
  const next = clear && !isDaily && !final && !run.guest
  const allClear = clear && final && !run.guest
  const stats = [
    ['顺利冲线', true],
    ['全程无伤', !run.hits],
    [
      stage
        ? tasks[stage.goal] + ' ' + Math.min(run.goalValue, run.goalTarget) + '/' + run.goalTarget
        : run.coins + ' / ' + target + ' 枚',
      run.goalMet,
    ],
  ]
  const missing = 7 ^ (reward.collection | run.gems)
  const hints = missing
    ? [0, 1, 2]
        .filter((i) => missing & (1 << i))
        .map((i) => i + 1)
        .join('、')
    : ''
  const treasure = stage
    ? `<div class="level-loot">${gemRow(clear && !run.guest ? reward.collection : run.gems)}<span>${run.guest ? '试玩不保存粉钻' : !clear ? '通关后保存粉钻' : bonus ? '本关粉钻首次集齐！' : !missing ? '本关粉钻已集齐' : `还缺第 ${hints} 颗粉钻`}</span></div>`
    : ''
  const nextTitle = next
    ? `下一关 <small>${LEVEL_NAMES[race.level]}</small>${levelPic(race.level + 1)}`
    : ''
  panel(
    'result',
    title,
    `
    <p class="stage-title">${sub}${run.guest ? '　试玩' : ''}</p>
    ${
      clear
        ? `<div class="big-stars">
       ${stats.map(([text, lit], i) => `<div class="${lit ? 'lit' : ''}" style="--i:${i}">${icon('star')}<span>${text}</span></div>`).join('')}
      </div>`
        : `<div class="almost">${run.bossEscaped ? seaKing(run.course.world) : '<div class="puffer-portrait"></div>'}<p>${run.bossEscaped ? '还差 <b>' + run.bossHealth + '</b> 次反击' : run.progress > 0.8 ? '距终点只差 <b>' + Math.ceil(run.course.length - run.distance) + '</b> 米' : '已经冲过 <b>' + Math.floor(run.progress * 100) + '%</b>'}<br><small>${run.bossEscaped ? '踩绿色跳台，穿金环反击' : rescueTip(run.lastCrash, run.lastMistake)}</small></p></div>`
    }
    ${treasure}
    <div class="result-score"><b>${run.score}</b><p>${verdict}</p></div>
    <div class="earnings"><span>本局获得</span><b>+ ${count(earned)}</b>${bonus ? ' <small>含' + (isDaily ? '首胜' : '集齐') + '奖励 +' + bonus + '</small>' : ''}</div>
    ${allClear ? pill('race-endless', '无尽冲浪', 'infinity') : pill(next ? 'next' : 'retry', next ? nextTitle : clear ? '再玩一次' : '再试一次', next ? 'play' : 'redo')}
    <div class="extra-actions">
      ${auxiliary('home', '回首页', 'home')}
      ${next || allClear ? auxiliary('retry', '再玩一次', 'redo') : run.guest ? auxiliary('try-another', '换一关', 'flag') : ''}
      ${auxiliary('share', '分享成绩', 'share')}
    </div>`,
    '',
  )
}
export function copyPanel(text: string) {
  panel(
    'copy',
    '分享成绩',
    `<p class="caption">复制下方内容，发给朋友一起玩</p>
    <textarea readonly aria-label="分享内容"></textarea>${pill('back-result', '返回', 'left', 'sky')}`,
    'back-result',
  )
  const content = overlay.querySelector('textarea')!
  content.value = text
  content.focus()
  content.select()
}
export function posterPanel(hasLink: boolean) {
  panel(
    'poster',
    '分享成绩',
    `
    <div class="card-frame" aria-live="polite"><span>正在绘制战绩…</span></div>
    <div class="poster-actions">
      <p class="caption">${hasLink ? '朋友扫码就能挑战这条赛道' : '长按图片或保存海报，晒晒你的成绩'}</p>
      ${pill('save-poster', '保存海报', 'star', 'gold', true)}
      ${auxiliary('send-text', hasLink ? '分享挑战链接' : '分享文字成绩', 'share')}
    </div>`,
    'back-result',
  )
}
export function showPoster(src: string, description: string, native: boolean, hasCode: boolean) {
  const img = document.createElement('img')
  img.alt = description
  img.src = src
  overlay.querySelector('.card-frame')!.replaceChildren(img)
  if (!hasCode)
    overlay.querySelector('.poster-actions .caption')!.textContent = '长按图片或保存海报，晒晒你的成绩'
  const button = overlay.querySelector<HTMLButtonElement>('[data-action="save-poster"]')!
  button.disabled = false
  if (native) button.querySelector('span')!.textContent = '分享海报'
}
