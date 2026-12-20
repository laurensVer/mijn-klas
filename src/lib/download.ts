import { DEMO, demoDownload } from './demo'

/** Biedt een bestand aan om te downloaden in de browser. */
export function downloadBlob(blob: Blob, fileName: string): void {
  if (DEMO) {
    // In de demo (ingesloten pagina) blokkeert de browser gewone downloads.
    demoDownload(blob, fileName)
    return
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

/** Maakt een veilige bestandsnaam ("Klas 3B – juni" → "klas-3b-juni"). */
export function slug(text: string): string {
  return (
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'export'
  )
}
