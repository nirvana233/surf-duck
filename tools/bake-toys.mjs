/** Rebuild with node tools/bake-toys.mjs from the project root. */
import { existsSync } from 'node:fs'
import { build } from 'esbuild'
import { chromium } from 'playwright'
import sharp from 'sharp'

const output = await build({
  entryPoints: ['tools/toys-scene.ts'],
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
  const size = 320
  await page.addScriptTag({ content: output.outputFiles[0].text })
  const png = await page.evaluate((cell) => window.bakeToys(cell), size * 2)
  const info = await sharp(Buffer.from(png, 'base64'))
    .resize(size * 3)
    .webp({ quality: 91, alphaQuality: 93, smartSubsample: true, effort: 5 })
    .toFile('public/art/toys.webp')
  console.log('toys', info.width, info.height, Math.ceil(info.size / 1024) + ' KB')
} finally {
  await browser.close()
}
