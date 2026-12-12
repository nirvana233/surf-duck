/** The standalone HTML edition embeds this lookup. Static hosting uses relative URLs. */
export function art(name: string) {
  return (
    (window as Window & { duckFiles?: Record<string, string> }).duckFiles?.[name] ??
    './art/' + name + '.webp'
  )
}
export async function loadImage(name: string) {
  const img = new Image()
  img.src = art(name)
  await new Promise<void>((resolve, reject) => {
    if (img.complete && img.naturalWidth) return resolve()
    img.onload = () => resolve()
    img.onerror = () => reject(new Error('Unable to load ' + name))
  })
  if (img.decode) await img.decode().catch(() => undefined)
  return img
}
