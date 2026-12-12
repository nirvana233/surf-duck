import { build } from 'esbuild'
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import sharp from 'sharp'

// One row per world, with left sway, right sway and impact poses.
const width = 384
const height = 256
async function checkFrames(webp) {
  const { data, info } = await sharp(webp)
    .extractChannel('alpha')
    .raw()
    .toBuffer({ resolveWithObject: true })
  if (info.width !== width * 3 || info.height !== height * 4)
    throw new Error('Unexpected boss atlas size')
  const counts = Array(12).fill(0)
  for (let i = 0; i < data.length; i++) {
    if (data[i] < 8) continue
    const x = i % info.width,
      y = Math.floor(i / info.width)
    const dx = x % width,
      dy = y % height
    const pose = Math.floor(y / height) * 3 + Math.floor(x / width)
    if (!dx || !dy || dx === width - 1 || dy === height - 1) throw new Error('Clipped boss pose ' + pose)
    counts[pose]++
  }
  if (counts.some((n) => n < width * height * 0.1)) throw new Error('Incomplete boss pose')
}

const out = await build({
  entryPoints: ['tools/kraken-scene.ts'],
  bundle: true,
  write: false,
  format: 'iife',
  target: 'es2020',
})
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.error(e))
  page.on('console', (msg) => {
    if (msg.type() !== 'warning') console.log(msg.text())
  })
  await page.addScriptTag({ content: out.outputFiles[0].text })
  const png = await page.evaluate(() => window.bakeKraken())
  const result = await sharp(Buffer.from(png, 'base64'))
    .resize(3 * width)
    .webp({ quality: 80, alphaQuality: 81, smartSubsample: true, effort: 5 })
    .toBuffer()
  await checkFrames(result)
  await writeFile('public/art/kraken.webp', result)
  console.log('kraken', Math.ceil(result.length / 1024) + ' KB')
} finally {
  await browser.close()
}
