import { dayStamp, LEVELS, type Race } from './game/course'
import type { Run } from './game/run'

export type Invitation = { race: Race; score: number; expired: boolean }
type Address = Pick<Location, 'hostname' | 'protocol' | 'origin' | 'pathname'>

export function challenge(hash = location.hash, today = dayStamp()): Invitation | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  const day = params.get('daily')
  const level = params.get('level') ?? ''
  const raw = params.get('beat') ?? ''
  if (!day && !level && params.get('endless') === '1' && /^\d{1,9}$/.test(raw) && +raw > 0) {
    return { race: { mode: 'endless' }, expired: false, score: +raw }
  }
  const score = /^[0-9]{1,6}$/.test(raw) ? Number(raw) : 0
  if (day && /^\d{8}$/.test(day)) return { race: { mode: 'daily', day }, expired: day !== today, score }
  if (!day && /^\d{1,2}$/.test(level) && +level > 0 && +level <= LEVELS && score > 0) {
    return { race: { mode: 'level', level: +level }, expired: false, score }
  }
  return null
}

export function rivalScore(invite: Invitation | null, race: Race) {
  if (!invite) return 0
  const goal = invite.race
  if (goal.mode === 'endless' && race.mode === 'endless') return invite.score
  if (goal.mode === 'level' && race.mode === 'level' && goal.level === race.level) return invite.score
  if (goal.mode === 'daily' && race.mode === 'daily' && goal.day === race.day) return invite.score
  return 0
}

export function publicBase(address: Address) {
  // Never include local paths, preview portals, query parameters, credentials,
  // tracking IDs or previously shared fragments in a generated invitation.
  if (!/^https?:$/.test(address.protocol)) return ''
  const host = address.hostname.replace(/\.$/, '')
  if (
    !host.includes('.') ||
    /(^|\.)(localhost|local|internal|preview\.chatgpt\.site)$/i.test(host) ||
    /^(127|10|0|192\.168|172\.(1[6-9]|2\d|3[01])|169\.254)\./.test(host)
  )
    return ''
  return address.origin + address.pathname
}

export function shareCopy(run: Run, address: Address = location) {
  const { race } = run.course
  const nickname =
    race.mode === 'endless' ? '无尽模式' : race.mode === 'daily' ? '每日挑战' : '第 ' + race.level + ' 关'
  const achievement =
    race.mode === 'endless'
      ? '冲了 ' + run.metres + ' 米'
      : run.outcome === 'clear'
        ? run.stars + ' 星通关'
        : run.bossEscaped
          ? '还差 ' + run.bossHealth + ' 次反击'
          : '冲过 ' + Math.floor(run.progress * 100) + '%'
  const copy = `我在《冲浪鸭》${nickname}${achievement}，拿了 ${run.score} 分。你能超过我吗？`
  const base = publicBase(address)
  const key =
    race.mode === 'endless'
      ? 'endless=1'
      : race.mode === 'daily'
        ? 'daily=' + race.day
        : 'level=' + race.level
  const url = base ? `${base}#${key}&beat=${run.score}` : ''
  return { copy, url }
}

export async function shareRace(run: Run) {
  const { copy, url } = shareCopy(run)
  const text = [copy, url].filter(Boolean).join('\n')
  if (navigator.share) {
    try {
      await navigator.share({ title: '冲浪鸭', text: copy, ...(url ? { url } : {}) })
      return { state: 'sent', text }
    } catch (e) {
      if ((e as Error).name === 'AbortError') return { state: 'cancelled', text }
    }
  }
  try {
    await navigator.clipboard.writeText(text)
    return { state: 'copied', text }
  } catch {
    return { state: 'manual', text }
  }
}

export function supportsImage(file: File) {
  try {
    return !!navigator.canShare?.({ files: [file] })
  } catch {
    return false
  }
}
export async function savePoster(url: string, file: File) {
  if (supportsImage(file)) {
    try {
      await navigator.share({ title: '冲浪鸭', files: [file] })
      return 'image_sent'
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled'
    }
  }
  const link = document.createElement('a')
  link.download = file.name
  link.href = url
  document.body.append(link)
  link.click()
  link.remove()
  return 'image_download'
}
