import { zipSync, unzipSync } from 'fflate'
import { lstatSync, readFileSync, readdirSync, mkdirSync, writeFileSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { strict as assert } from 'node:assert'
import { posix } from 'node:path'

mkdirSync('release', { recursive: true })
function collect(path, destination, files) {
  const info = lstatSync(path)
  if (info.isSymbolicLink()) throw new Error('Refusing symlink in release: ' + path)
  if (info.isDirectory()) {
    for (const item of readdirSync(path).sort()) {
      if (['.git', 'node_modules', '.DS_Store', '__pycache__'].includes(item)) continue
      collect(posix.join(path, item), posix.join(destination, item), files)
    }
  } else if (info.isFile()) {
    files[destination] = readFileSync(path)
  }
}
function archive(name, files) {
  const file = 'release/' + name + '.zip'
  const bytes = zipSync(files, { level: 9, mtime: new Date(2026, 0, 1) })
  const restored = unzipSync(bytes)
  assert.equal(Object.keys(restored).length, Object.keys(files).length)
  for (const [key, value] of Object.entries(files)) {
    assert.ok(value.equals(restored[key]), 'ZIP mismatch: ' + key)
  }
  writeFileSync(file, bytes)
  console.log(file, bytes.length, 'bytes,', Object.keys(files).length, 'files')
}
const built = {},
  source = {}
collect('dist', '', built)
assert.ok(built['index.html'])
archive('SurfDuck-Web', built)
for (const file of [
  'README.md',
  '.gitignore',
  'docs',
  'src',
  'tools',
  'tests',
  'public',
  'index.html',
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'tsconfig.tools.json',
  'vite.config.ts',
])
  collect(file, 'surf-duck/' + file, source)
archive('SurfDuck-Source', source)
const manifest = ['SurfDuck-Web.zip', 'SurfDuck-Source.zip', 'SurfDuck.html']
  .map((name) => {
    const path = 'release/' + name
    assert.ok(statSync(path).size > 1e6)
    return createHash('sha256').update(readFileSync(path)).digest('hex') + '  ' + name
  })
  .join('\n')
writeFileSync('release/SHA256SUMS', manifest + '\n')
