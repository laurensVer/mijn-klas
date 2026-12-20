import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'

async function start() {
  if (import.meta.env.VITE_DEMO === 'true') {
    // Demo: tijdelijke databank in het geheugen, met een voorbeeldklas.
    await import('fake-indexeddb/auto')
    const [{ openDb }, { setOutboxEnabled }, { createClassroom }, { initDemoDownloads }] = await Promise.all([
      import('./lib/db'),
      import('./lib/repo'),
      import('./lib/seed'),
      import('./lib/demo'),
    ])
    initDemoDownloads()
    openDb('lokaal')
    setOutboxEnabled(false)
    await createClassroom({ name: '4B – De Uilen', teacherName: 'juf Sara', withDemo: true })
  }
  const { default: App } = await import('./App')
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

void start()
