import { useEffect } from 'react'
import { DEMO_DOWNLOAD_EVENT } from '../lib/demo'
import { useFeedback } from '../state/feedback'

/** Meldt in de demo dat een export gemaakt werd maar niet gedownload kan worden. */
export function DemoNotice() {
  const { toast } = useFeedback()
  useEffect(() => {
    const onDownload = (e: Event) => {
      const { fileName } = (e as CustomEvent<{ fileName: string }>).detail
      toast({
        title: 'Bestand klaar, maar downloaden kan niet in de demo',
        description: `In de echte app krijg je nu ${fileName}.`,
      })
    }
    window.addEventListener(DEMO_DOWNLOAD_EVENT, onDownload)
    return () => window.removeEventListener(DEMO_DOWNLOAD_EVENT, onDownload)
  }, [toast])
  return null
}
