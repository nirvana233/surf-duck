import type { Run } from '../game/run'
import type { Renderer } from './view'
import { FlatRace } from './flat'

type Built = { renderer: Renderer; quality: number; fallback: boolean }
const host = document.getElementById('track')!
const glOptions: WebGLContextAttributes = {
  alpha: false,
  antialias: true,
  powerPreference: 'high-performance',
}
let current: Built | undefined
let queue: Promise<unknown> = Promise.resolve()
let lost = false

async function create(quality: number): Promise<Built> {
  if (quality !== 2 && !lost) {
    const canvas = document.createElement('canvas')
    let context: WebGL2RenderingContext | null = null
    try {
      context = canvas.getContext('webgl2', glOptions)
    } catch {
      /* Some WebViews throw when hardware acceleration is blocked. */
    }
    if (context) {
      const ext = context.getExtension('WEBGL_debug_renderer_info')
      const gpu = ext ? String(context.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : ''
      const software = /swiftshader|software|llvmpipe|softpipe|basic render driver/i.test(gpu)
      if (!software || quality === 1) {
        try {
          const { WebGLRace } = await import('./webgl')
          const renderer = new WebGLRace(canvas, context)
          canvas.addEventListener('webglcontextlost', (evt) => {
            evt.preventDefault()
            if (current?.renderer === renderer) {
              lost = true
              host.dispatchEvent(new Event('renderlost'))
            }
          })
          return { renderer, quality, fallback: false }
        } catch {
          /* A WebView may reject WebGL even after a context is provided. */
        }
      }
      context.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }
  return { renderer: new FlatRace(document.createElement('canvas')), quality, fallback: quality === 1 }
}
export function resizeRenderer(target: Renderer) {
  const rect = document.getElementById('app')!.getBoundingClientRect()
  target.resize(Math.max(1, Math.round(rect.width)), Math.max(1, Math.round(rect.height)))
}
// Menu warm-up, outfit changes, context loss and a fast press on Play can
// all request a renderer before its atlases or its JS chunk have loaded.
export function prepare(quality: number, skin: number, boss = false) {
  const request = queue.then(() => prepareNext(quality, skin, boss))
  queue = request.catch(() => undefined)
  return request
}
async function prepareNext(quality: number, skin: number, boss: boolean) {
  if (current && (quality !== current.quality || (lost && !(current.renderer instanceof FlatRace)))) {
    const old = current.renderer
    current = undefined
    old.dispose()
    old.element.remove()
  }
  if (!current) current = await create(quality)
  const bundle = current
  if (bundle.renderer instanceof FlatRace) await bundle.renderer.init(skin, boss)
  return bundle
}

export async function show(run: Run, quality: number, skin: number, reduced: boolean) {
  const bundle = await prepare(quality, skin, !!run.course.stage?.health)
  const { renderer } = bundle
  host.replaceChildren(renderer.element)
  host.hidden = false
  host.tabIndex = 0
  host.setAttribute('role', 'application')
  host.setAttribute('aria-label', '冲浪赛道。左右键移动，空格键跳跃，Esc 暂停。')
  resizeRenderer(renderer)
  renderer.reset(run, skin, reduced)
  renderer.draw(run, 0)
  host.focus({ preventScroll: true })
  return bundle
}
