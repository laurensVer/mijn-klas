import { RefreshCw } from 'lucide-react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Button } from './ui'

/** Meldt wanneer er een nieuwe versie van de app klaarstaat. */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // Elk uur controleren op een nieuwe versie.
      if (registration) setInterval(() => void registration.update(), 60 * 60 * 1000)
    },
  })
  if (!needRefresh) return null
  return (
    <div className="no-print fixed inset-x-0 top-3 z-[70] flex justify-center px-3">
      <div className="flex items-center gap-3 rounded-2xl bg-slate-900 py-2 pr-2 pl-4 text-sm text-white shadow-pop">
        <RefreshCw className="size-4 text-brand-300" aria-hidden="true" />
        <span className="font-semibold">Er is een nieuwe versie van Mijn Klas.</span>
        <Button size="sm" variant="primary" onClick={() => void updateServiceWorker(true)}>
          Vernieuwen
        </Button>
        <button type="button" className="px-2 text-slate-400 hover:text-white" onClick={() => setNeedRefresh(false)}>
          Later
        </button>
      </div>
    </div>
  )
}
