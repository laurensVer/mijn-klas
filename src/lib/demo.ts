/**
 * Demoversie (`npm run build:demo`): draait zonder cloud, met fictieve leerlingen
 * in een tijdelijke databank in het geheugen. Niets wordt bewaard.
 */
export const DEMO = import.meta.env.VITE_DEMO === 'true'

export const DEMO_DOWNLOAD_EVENT = 'mijn-klas:demo-download'

interface HostDownloads {
  save(req: { filename: string; data: Blob }): Promise<unknown>
}

let hostDownloads: HostDownloads | null = null

/**
 * Wanneer de demo als ingesloten pagina op claude.ai draait, mag de pagina zelf
 * niet downloaden; de omgeving biedt dan een eigen opslagfunctie aan.
 */
export function initDemoDownloads(): void {
  const host = (globalThis as { claude?: { use?: (name: string) => Promise<unknown> } }).claude
  void host?.use?.('downloads').then(
    (ns) => {
      hostDownloads = (ns as HostDownloads | null) ?? null
    },
    () => {},
  )
}

/** Biedt het bestand aan via de omgeving; meldt anders dat downloaden hier niet kan. */
export function demoDownload(blob: Blob, fileName: string): void {
  const notify = () => {
    window.dispatchEvent(new CustomEvent(DEMO_DOWNLOAD_EVENT, { detail: { fileName, size: blob.size } }))
  }
  if (!hostDownloads) return notify()
  hostDownloads.save({ filename: fileName, data: blob }).catch((err: { code?: string }) => {
    if (err?.code !== 'declined' && err?.code !== 'rate_limited') notify()
  })
}
