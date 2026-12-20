/**
 * Verkleint een foto op het toestel tot een vierkante miniatuur (JPEG), zodat
 * er nooit grote originele foto's opgeslagen of verstuurd worden. EXIF-gegevens
 * (zoals locatie) verdwijnen hierbij automatisch.
 */
export async function photoToThumbnail(file: File, size = 256, quality = 0.82): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Kies een afbeelding (jpg, png, heic…).')
  const bitmap = await loadImage(file)
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Afbeelding verwerken lukt niet in deze browser.')
  const w = 'width' in bitmap ? bitmap.width : 0
  const h = 'height' in bitmap ? bitmap.height : 0
  const side = Math.min(w, h)
  const sx = (w - side) / 2
  const sy = (h - side) / 2
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, size, size)
  ctx.drawImage(bitmap as CanvasImageSource, sx, sy, side, side, 0, 0, size, size)
  if ('close' in bitmap && typeof bitmap.close === 'function') bitmap.close()
  let data = canvas.toDataURL('image/jpeg', quality)
  // Veiligheidsgrens van de database (200 000 tekens).
  if (data.length > 190_000) data = canvas.toDataURL('image/jpeg', 0.6)
  return data
}

async function loadImage(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' })
    } catch {
      /* val terug op <img> */
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    return img
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}
