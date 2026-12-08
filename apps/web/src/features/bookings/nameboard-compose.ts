/**
 * Builds a printable nameboard from a logo and the passenger's name: the logo
 * on top, the name in large letters below, on a white landscape sheet. The
 * result is an ordinary image file, uploaded exactly like a pre-made nameboard.
 */
export const BOARD_WIDTH = 1754
export const BOARD_HEIGHT = 1240

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

/** Where the logo goes (contained, centred in the upper half) and the width the name may take. */
export function boardLayout(logoWidth: number, logoHeight: number): { logo: Box; textCenterY: number; textMaxWidth: number } {
  const area = { width: BOARD_WIDTH * 0.8, height: BOARD_HEIGHT * 0.45 }
  const scale = Math.min(area.width / logoWidth, area.height / logoHeight)
  const width = Math.round(logoWidth * scale)
  const height = Math.round(logoHeight * scale)
  const top = BOARD_HEIGHT * 0.08
  return {
    logo: { x: Math.round((BOARD_WIDTH - width) / 2), y: Math.round(top + (area.height - height) / 2), width, height },
    textCenterY: Math.round(BOARD_HEIGHT * 0.74),
    textMaxWidth: Math.round(BOARD_WIDTH * 0.9),
  }
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('This image cannot be read.'))
    }
    image.src = url
  })
}

export async function composeNameboardFile(logo: File, passengerName: string): Promise<File> {
  const image = await loadImage(logo)
  const canvas = document.createElement('canvas')
  canvas.width = BOARD_WIDTH
  canvas.height = BOARD_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('This browser cannot draw the nameboard.')

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT)

  const layout = boardLayout(image.naturalWidth || image.width, image.naturalHeight || image.height)
  ctx.drawImage(image, layout.logo.x, layout.logo.y, layout.logo.width, layout.logo.height)

  const name = passengerName.trim()
  ctx.fillStyle = '#111111'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  let size = 220
  ctx.font = `700 ${size}px Helvetica, Arial, sans-serif`
  while (size > 40 && ctx.measureText(name).width > layout.textMaxWidth) {
    size -= 8
    ctx.font = `700 ${size}px Helvetica, Arial, sans-serif`
  }
  ctx.fillText(name, BOARD_WIDTH / 2, layout.textCenterY)

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('The nameboard could not be created.')
  const slug = name.replace(/[^\w-]+/g, '_').slice(0, 40) || 'nameboard'
  return new File([blob], `nameboard-${slug}.png`, { type: 'image/png' })
}
