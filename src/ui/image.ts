/** Prepares pictures for local storage. Everything happens on the device. */

/** Large enough to read a photographed table, small enough to keep backups manageable. */
const MAX_EDGE = 1600
const KEEP_BYTES = 450_000

export async function prepareImage(blob: Blob): Promise<string> {
  const bmp = await createImageBitmap(blob)
  const scale = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height))
  if (scale === 1 && blob.size <= KEEP_BYTES && /^image\/(jpeg|png|webp|gif)$/.test(blob.type)) {
    bmp.close()
    return readDataUrl(blob)
  }
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bmp.width * scale))
  canvas.height = Math.max(1, Math.round(bmp.height * scale))
  const g = canvas.getContext('2d')!
  // JPEG has no transparency; without this, transparent areas turn black.
  g.fillStyle = '#fff'
  g.fillRect(0, 0, canvas.width, canvas.height)
  g.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close()
  return canvas.toDataURL('image/jpeg', 0.88)
}

export function readDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as string)
    r.onerror = () => reject(r.error ?? new Error('Could not read the picture.'))
    r.readAsDataURL(blob)
  })
}

export function dataUrlToBlob(url: string): Blob {
  const comma = url.indexOf(',')
  const type = url.slice(5, url.indexOf(';'))
  const bin = atob(url.slice(comma + 1))
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type })
}
