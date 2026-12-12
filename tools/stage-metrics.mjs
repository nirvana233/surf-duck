// Offline only. The input can be an unsorted, consented host export.
// Keep the player's current attempt and the last result awaiting a follow-up.
import { DatabaseSync } from 'node:sqlite'
import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { parseEvent, ratio } from './metrics.mjs'

const watch = new Set(['start', 'first_input', 'clear', 'fail', 'quit'])
const hazards = new Set(['bar', 'puffer', 'vortex', 'breaker', 'tentacle', 'bumper', 'spinner'])
const windowMs = 60_000
const createRow = (stage) => ({
  stage,
  trial_starts: 0,
  starts: 0,
  played: 0,
  clears: 0,
  failures: 0,
  quits: 0,
  three_stars: 0,
  all_gems: 0,
  eligible_fails: 0,
  retries: 0,
  eligible_clears: 0,
  continued: 0,
  causes: new Map(),
})

export async function stageReport(lines) {
  let read = 0,
    duplicates = 0,
    end = 0
  const table = new Map()
  const db = new DatabaseSync('')
  try {
    db.exec(`CREATE TABLE stream(
      id TEXT PRIMARY KEY, player TEXT, at_ms INTEGER, seq INTEGER, name TEXT,
      stage INTEGER, guest INTEGER, perfect INTEGER, complete INTEGER, cause TEXT
    ) WITHOUT ROWID; BEGIN;`)
    const insert = db.prepare('INSERT OR IGNORE INTO stream VALUES(?,?,?,?,?,?,?,?,?,?)')
    for await (const line of lines) {
      read++
      if (!line.trim()) continue
      const e = parseEvent(line, read)
      end = Math.max(end, e.at)
      if (!watch.has(e.name)) continue
      // A daily or endless start also breaks the "immediately next race" sequence.
      if (e.mode !== 'level' && e.name !== 'start') continue
      const stage = e.mode === 'level' ? e.stage : 0
      if (e.mode === 'level' && (!Number.isSafeInteger(stage) || stage < 1 || stage > 24))
        throw new Error('Invalid level at line ' + read)
      const escaped = e.progress === 100 && e.hits < 3 && e.bossLeft > 0
      const cause = escaped ? 'boss' : hazards.has(e.lastHit) ? e.lastHit : 'unknown'
      const { changes } = insert.run(
        e.id,
        e.player,
        e.at,
        read,
        e.name,
        stage,
        Number(e.guest === true),
        Number(e.stars === 3),
        Number(e.diamonds === 7),
        cause,
      )
      if (!changes) duplicates++
    }
    db.exec('COMMIT; CREATE INDEX ordered ON stream(player,at_ms,seq);')
    let player, current, last
    for (const event of db.prepare('SELECT * FROM stream ORDER BY player,at_ms,seq').iterate()) {
      if (event.player !== player) {
        current = last = null
        player = event.player
      }
      if (event.name === 'start') {
        current = null
        if (event.stage) {
          if (!table.has(event.stage)) table.set(event.stage, createRow(event.stage))
          const row = table.get(event.stage)
          if (event.guest) row.trial_starts++
          else {
            row.starts++
            current = { row, active: false, previous: last }
          }
        }
        last = null
        continue
      }
      if (!current || current.row.stage !== event.stage) continue
      const { row, previous } = current
      if (event.name === 'first_input') {
        if (current.active) continue
        current.active = true
        row.played++
        if (previous && event.at_ms - previous.at <= windowMs) {
          if (!previous.won && previous.row === row) previous.row.retries++
          if (previous.won && previous.row.stage + 1 === row.stage) previous.row.continued++
        }
        continue
      }
      if (current.active) {
        if (event.name === 'quit') row.quits++
        else {
          const won = event.name === 'clear'
          if (won) {
            row.clears++
            row.three_stars += event.perfect
            row.all_gems += event.complete
          } else {
            row.failures++
            row.causes.set(event.cause, 1 + (row.causes.get(event.cause) || 0))
          }
          if (event.at_ms + windowMs <= end && (!won || row.stage < 24)) {
            if (won) row.eligible_clears++
            else row.eligible_fails++
            last = { won, at: event.at_ms, row }
          }
        }
      }
      current = null
    }
    const report = Array.from(table.values())
      .sort((a, b) => a.stage - b.stage)
      .map(({ causes, ...r }) => {
        const top = Array.from(causes.entries()).sort(([k, a], [l, b]) => b - a || k.localeCompare(l))[0]
        return {
          ...r,
          missing_result: r.played - r.clears - r.failures - r.quits,
          top_failure: top?.[0] ?? '',
          top_count: top?.[1] ?? 0,
          clear_rate: ratio(r.clears, r.played),
          three_star_rate: ratio(r.three_stars, r.played),
          retry_60s: ratio(r.retries, r.eligible_fails),
          next_60s: ratio(r.continued, r.eligible_clears),
        }
      })
    return { report, read, duplicates }
  } finally {
    db.close()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const file = process.argv[2]
  if (!file) throw new Error('Usage: npm run metrics:levels -- events.ndjson')
  const input = file === '-' ? process.stdin : createReadStream(file, { encoding: 'utf8' })
  const { report, read, duplicates } = await stageReport(createInterface({ input, crlfDelay: Infinity }))
  console.error({ lines: read, duplicates })
  if (report.length) console.log(Object.keys(report[0]).join(','))
  for (const row of report) console.log(Object.values(row).join(','))
}
