import { analyzeUrl, parseLink, type Report } from './analyze.ts'

export type QrResult = { destination: string; report: Report } | { destination?: never; report?: never }

export function analyzeQr(payload: string): QrResult {
  const value = payload.trim()
  const explicit = /^https?:\/\//i.test(value) || value.startsWith('//')
  const bare = /^(?:[\p{L}\d-]+\.)+[\p{L}\d-]{2,}(?::\d+)?(?:[/?#]|$)/iu.test(value)
  if (!explicit && !bare) return {}

  try {
    const url = parseLink(value)
    const report = analyzeUrl(value)
    url.username = ''
    url.password = ''
    return { destination: url.href, report }
  } catch {
    return {}
  }
}

export async function scanQr(file: File): Promise<QrResult | undefined> {
  const { default: jsQR } = await import('jsqr')
  const image = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 2000 / Math.max(image.width, image.height))
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Image pixels are unavailable.')
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height)
    const code = jsQR(pixels.data, pixels.width, pixels.height)
    return code ? analyzeQr(code.data) : undefined
  } finally {
    image.close()
  }
}
