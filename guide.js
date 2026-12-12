import { levels, trials } from './stage-samples.js'
const get = (id) => document.getElementById(id)
const pct = (n) => Math.round((100 * n) / trials) + '%'
const icons = [
  'surfer',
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
  '',
]
let selected = Math.max(1, Math.min(24, Number(new URLSearchParams(location.search).get('level')) || 24))
if (!Number.isInteger(selected)) selected = 24
let perfect = new URLSearchParams(location.search).get('goal') === 'stars'
const buttons = []
for (const [area, name] of [...new Set(levels.map((s) => s.world))].entries()) {
  const box = document.createElement('div')
  box.className = 'group'
  for (const s of levels.filter((s) => s.area === area)) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'bar ' + (s.boss ? 'boss' : s.bonus ? 'bonus' : s.hearts === 1 ? 'sudden' : '')
    button.innerHTML = '<i></i><strong>' + s.id + '</strong>'
    button.addEventListener('click', () => {
      selected = s.id
      draw()
    })
    button.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return
      e.preventDefault()
      selected = Math.min(24, Math.max(1, s.id + (e.key === 'ArrowLeft' ? -1 : 1)))
      buttons[selected - 1].focus()
      draw()
    })
    box.append(button)
    buttons.push(button)
  }
  const label = document.createElement('b')
  label.textContent = name
  box.append(label)
  get('chart').append(box)
}
function draw() {
  const stage = levels[selected - 1]
  const tries = perfect ? 'perfect' : 'won'
  get('featured').className = 'area' + stage.area
  get('location').textContent =
    stage.world +
    '　/　第 ' +
    stage.id +
    ' 关' +
    (stage.boss ? '　首领战' : stage.bonus ? '　奖励关' : stage.hearts === 1 ? '　一命到底' : '') +
    '　' +
    stage.hearts +
    ' 颗心'
  get('name').textContent = stage.name
  get('tip').textContent = stage.tip
  get('facts').textContent = stage.distance + ' 米　约 ' + stage.seconds + ' 秒'
  get('task').textContent = '第三星　' + stage.task
  get('play').href = './#trial=' + stage.id
  get('play').querySelector('strong').textContent = '挑战第 ' + stage.id + ' 关'
  let toy = get('toy')
  toy.className = 'show-' + (stage.boss ? 'king' : icons[stage.id - 1])
  toy.style.backgroundPosition = stage.boss ? '0 ' + (stage.area * 100) / 3 + '%' : ''
  get('normal').setAttribute('aria-pressed', String(!perfect))
  get('perfect').setAttribute('aria-pressed', String(perfect))
  const note = perfect ? '未获三星' : '未通关'
  get('meaning').textContent = '模拟' + note + '比例，点击柱子选关'
  const ceiling = Math.max(...levels.map((s) => 1 - s[tries] / trials)) > 0.5 ? 1 : 0.5
  levels.forEach((s, i) => {
    const missed = trials - s[tries]
    buttons[i].style.setProperty('--h', (missed / trials / ceiling) * 100 + '%')
    buttons[i].firstChild.dataset.rate = pct(missed)
    buttons[i].setAttribute('aria-pressed', String(s.id === selected))
    const t = '第 ' + s.id + ' 关 ' + s.name + '，' + pct(missed) + note
    buttons[i].title = t
    buttons[i].setAttribute('aria-label', t)
  })
  get('summary').innerHTML =
    '<strong>第 ' +
    selected +
    ' 关</strong>　模拟 ' +
    trials +
    ' 次，' +
    (perfect ? '有 ' + stage.perfect + ' 次拿到三星' : '有 ' + stage.won + ' 次通关') +
    '　<b>' +
    pct(trials - stage[tries]) +
    ' ' +
    note +
    '</b>'
  const url = new URL(location.href)
  url.searchParams.set('level', String(selected))
  if (perfect) url.searchParams.set('goal', 'stars')
  else url.searchParams.delete('goal')
  if (url.href !== location.href) history.replaceState(null, '', url.href)
}
get('normal').addEventListener('click', () => {
  perfect = false
  draw()
})
get('perfect').addEventListener('click', () => {
  perfect = true
  draw()
})
draw()
