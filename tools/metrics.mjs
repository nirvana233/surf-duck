/**
 * Optional, offline aggregation of a host's already-consented NDJSON export.
 * Never imported by the game. No client identifiers or network calls here.
 */
import { DatabaseSync } from 'node:sqlite'
import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const days = 86400000
const zone = 8 * 3600000
const token = /^[a-zA-Z0-9_-]{1,128}$/
const known = new Set([
  'ready',
  'start',
  'first_input',
  'clear',
  'fail',
  'bank',
  'pause',
  'resume',
  'quit',
  'wave',
  'burst',
  'strike',
  'ko',
  'fever',
  'gem',
  'share',
  'equip',
])
const relevant = new Set(['ready', 'start', 'first_input', 'clear', 'share'])
const dayString = (d) => new Date(d * days).toISOString().slice(0, 10)
export const ratio = (a, b) => (a == null || !b ? null : Math.round((a * 10000) / b) / 10000)

export function parseEvent(line, read) {
  let e
  try {
    e = JSON.parse(line)
  } catch {
    throw new Error('Invalid JSON at line ' + read)
  }
  if (
    !e ||
    typeof e.player !== 'string' ||
    !token.test(e.player) ||
    typeof e.id !== 'string' ||
    !token.test(e.id) ||
    !Number.isSafeInteger(e.at) ||
    e.at < 0 ||
    e.at > 8640000000000000 - zone ||
    !known.has(e.name)
  ) {
    throw new Error('Invalid event schema at line ' + read)
  }
  return e
}

export async function aggregate(lines, { through } = {}) {
  let cutoff = Infinity
  if (through !== undefined) {
    cutoff = Date.parse(through + 'T00:00:00Z') / days
    if (!Number.isInteger(cutoff) || dayString(cutoff) !== through)
      throw new Error('Expected final complete day as YYYY-MM-DD')
  }
  // An unnamed SQLite database is private to this process, backed by a
  // temporary file when needed and discarded on close. Store no raw payloads.
  const db = new DatabaseSync('')
  let read = 0,
    duplicates = 0,
    excluded = 0
  try {
    db.exec(`
      PRAGMA cache_size=-65536;
      CREATE TABLE events(
        id TEXT PRIMARY KEY,d INTEGER NOT NULL,player TEXT NOT NULL,
        kind TEXT NOT NULL,invited INTEGER NOT NULL
      ) WITHOUT ROWID;
      BEGIN;
    `)
    const insert = db.prepare('INSERT OR IGNORE INTO events VALUES (?,?,?,?,?)')
    for await (const line of lines) {
      read++
      if (!line.trim()) continue
      const e = parseEvent(line, read)
      const day = Math.floor((e.at + zone) / days)
      // Clipboard, native share and image download have different semantics.
      // Do not count a displayed prompt or a cancellation as an action.
      if (
        day > cutoff ||
        !relevant.has(e.name) ||
        (e.name === 'share' && !['copied', 'sent', 'image_sent', 'image_download'].includes(e.method))
      ) {
        excluded++
        continue
      }
      const { changes } = insert.run(
        e.id,
        day,
        e.player,
        e.name,
        Number(e.name === 'start' && e.invited === true),
      )
      if (!changes) duplicates++
    }
    db.exec(`
      COMMIT;
      CREATE TABLE users(
        d INTEGER,player TEXT,opened INTEGER,started INTEGER,inputs INTEGER,
        cleared INTEGER,shared INTEGER,invited INTEGER,
        PRIMARY KEY (d,player)
      ) WITHOUT ROWID;
      INSERT INTO users SELECT d,player, MAX(kind='ready'),MAX(kind='start'),
        SUM(kind='first_input'),MAX(kind='clear'),MAX(kind='share'),MAX(invited)
        FROM events GROUP BY d,player;
      CREATE TABLE first_seen(player TEXT PRIMARY KEY,first_day INTEGER) WITHOUT ROWID;
      INSERT INTO first_seen SELECT player,MIN(d) FROM users WHERE inputs>0 GROUP BY player;
    `)
    const rows = db
      .prepare(
        `
      SELECT u.d,
        SUM(u.opened) AS opens, SUM(u.started) AS players_started,
        SUM(u.inputs>0) AS dau, SUM(u.inputs>=2) AS repeat_players,
        SUM(u.cleared) AS players_cleared, SUM(u.shared) AS share_actions_uv,
        SUM(u.invited) AS invited_starts_uv,
        COUNT(f.player) AS new_active,
        SUM(COALESCE(next1.inputs>0,0)) AS returned_d1,
        SUM(COALESCE(next7.inputs>0,0)) AS returned_d7
      FROM users u
      LEFT JOIN first_seen f ON f.player=u.player AND f.first_day=u.d
      LEFT JOIN users next1 ON next1.d=u.d+1 AND next1.player=f.player
      LEFT JOIN users next7 ON next7.d=u.d+7 AND next7.player=f.player
      GROUP BY u.d ORDER BY u.d
    `,
      )
      .all()
    const observed = new Set(rows.map((row) => row.d))
    const report = rows.map(({ d, returned_d1, returned_d7, ...values }) => ({
      date: dayString(d),
      ...values,
      repeat_rate: ratio(values.repeat_players, values.dau),
      d1: observed.has(d + 1) ? ratio(returned_d1, values.new_active) : null,
      d7: observed.has(d + 7) ? ratio(returned_d7, values.new_active) : null,
    }))
    return { report, read, duplicates, excluded }
  } finally {
    db.close()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const filename = process.argv[2]
  if (!filename) throw new Error('Usage: npm run metrics -- events.ndjson [YYYY-MM-DD]')
  const input = filename === '-' ? process.stdin : createReadStream(filename, { encoding: 'utf8' })
  const { report, read, duplicates, excluded } = await aggregate(
    createInterface({ input, crlfDelay: Infinity }),
    { through: process.argv[3] },
  )
  console.error({ lines: read, duplicates, excluded })
  if (report.length) {
    console.log(Object.keys(report[0]).join(','))
    for (const row of report) console.log(Object.values(row).join(','))
  }
}
