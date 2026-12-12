import { build } from 'esbuild'
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import sharp from 'sharp'
const out = await build({
  entryPoints: ['tools/sculpt.ts'],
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
  await page.addScriptTag({ content: out.outputFiles[0].text })
  const widths = { islands: 1920, objects: 1350, wardrobe: 1080, icon: 512 }
  const requests = process.argv.slice(2)
  for (const asset of requests.length
    ? requests
    : [...Object.keys(widths), ...Array.from({ length: 6 }, (_, i) => 'skin' + i)]) {
    const png = await page.evaluate((id) => window.bake(id), asset)
    const raster = sharp(Buffer.from(png, 'base64')).resize(widths[asset] || 1200)
    const name = 'public/art/' + asset
    if (asset === 'icon') {
      await raster.png({ palette: true, quality: 92 }).toFile(name + '.png')
      await raster
        .clone()
        .resize(192)
        .png({ palette: true, quality: 90 })
        .toFile(name + '-192.png')
    } else {
      const size = await raster
        .webp({
          quality: asset === 'islands' ? 86 : 91,
          alphaQuality: 90,
          smartSubsample: true,
          effort: 5,
        })
        .toFile(name + '.webp')
      console.log(asset, Math.ceil(size.size / 1024) + ' KB')
    }
  }
} finally {
  await browser.close()
}
