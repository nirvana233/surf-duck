import type { Run } from './run'

type EventName =
  | 'ready'
  | 'start'
  | 'first_input'
  | 'burst'
  | 'strike'
  | 'ko'
  | 'gem'
  | 'fever'
  | 'wave'
  | 'pause'
  | 'resume'
  | 'clear'
  | 'fail'
  | 'bank'
  | 'quit'
  | 'share'
  | 'equip'
// Host apps may subscribe after their own consent checks. There is no tracker,
// network request, device identifier or user identity in this build.
export function report(name: EventName, run?: Run, fields?: Record<string, number | string | boolean>) {
  const info = run
    ? {
        mode: run.course.race.mode,
        stage:
          run.course.race.mode === 'level'
            ? run.course.race.level
            : run.course.race.mode === 'daily'
              ? run.course.race.day
              : run.wave,
        metres: run.metres,
        seconds: Math.round(run.age * 10) / 10,
        progress: Math.floor(100 * run.progress),
        hits: run.hits,
        coins: run.coins,
        score: run.score,
        stars: run.stars,
        chain: run.maxChain,
        diamonds: run.gems,
        rings: run.rings,
        bossLeft: run.bossHealth,
        smashes: run.smashes,
        lastHit: run.lastCrash ?? '',
      }
    : {}
  window.dispatchEvent(new CustomEvent('surfduck:event', { detail: { v: 1, name, ...info, ...fields } }))
}
