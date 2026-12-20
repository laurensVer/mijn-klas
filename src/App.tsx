import { lazy, Suspense, useEffect, useState } from 'react'
import { BrowserRouter, MemoryRouter, Navigate, Route, Routes } from 'react-router'
import { DemoNotice } from './components/DemoNotice'
import { DEMO } from './lib/demo'
import { AppShell } from './components/layout/AppShell'
import { Modal } from './components/Modal'
import { UpdatePrompt } from './components/UpdatePrompt'
import { Button, Spinner } from './components/ui'
import { ClassPage } from './pages/ClassPage'
import { DashboardPage } from './pages/DashboardPage'
import { LoginPage, NewPasswordPanel } from './pages/LoginPage'
import { OnboardingPage } from './pages/OnboardingPage'
import { RegistrationsPage } from './pages/RegistrationsPage'
import { RewardsPage } from './pages/RewardsPage'
import { StudentProfilePage } from './pages/StudentProfilePage'
import { StudentsPage } from './pages/StudentsPage'
import { ClassroomProvider, useClassroom } from './state/classroom'
import { FeedbackProvider, useFeedback } from './state/feedback'
import { SessionProvider, useSession } from './state/session'

// Rapporten en instellingen bevatten zwaardere bibliotheken (PDF, Excel) en
// worden pas geladen wanneer ze nodig zijn.
const ReportsPage = lazy(() => import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage })))
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })))

export default function App() {
  return (
    <FeedbackProvider>
      <SessionProvider>
        {DEMO ? (
          <MemoryRouter>
            <Gate />
            <DemoNotice />
          </MemoryRouter>
        ) : (
          <BrowserRouter basename={import.meta.env.BASE_URL}>
            <Gate />
          </BrowserRouter>
        )}
        {!DEMO && <UpdatePrompt />}
      </SessionProvider>
    </FeedbackProvider>
  )
}

function FullScreen({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">{children}</div>
}

function Gate() {
  const { phase, retryInitialSync, signOut } = useSession()
  if (phase === 'loading') return <FullScreen><Spinner label="Mijn Klas wordt geladen…" /></FullScreen>
  if (phase === 'signed-out') return <LoginPage />
  if (phase === 'initial-sync') return <FullScreen><Spinner label="Je gegevens worden veilig opgehaald…" /></FullScreen>
  if (phase === 'initial-sync-failed')
    return (
      <FullScreen>
        <p className="max-w-sm text-slate-600">
          Je gegevens konden niet opgehaald worden. Bij het eerste gebruik op een toestel is een internetverbinding nodig.
        </p>
        <div className="flex gap-2">
          <Button variant="primary" onClick={() => void retryInitialSync()}>Opnieuw proberen</Button>
          <Button variant="ghost" onClick={() => void signOut()}>Afmelden</Button>
        </div>
      </FullScreen>
    )
  return (
    <ClassroomProvider>
      <ClassroomGate />
    </ClassroomProvider>
  )
}

function ClassroomGate() {
  const { classroom, loading } = useClassroom()
  if (loading) return <FullScreen><Spinner /></FullScreen>
  if (!classroom) return <OnboardingPage />
  return (
    <AppShell>
      <PasswordRecovery />
      <Suspense fallback={<Spinner className="py-20" />}>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/klas" element={<ClassPage />} />
          <Route path="/registraties" element={<RegistrationsPage />} />
          <Route path="/beloningen" element={<RewardsPage />} />
          <Route path="/leerlingen" element={<StudentsPage />} />
          <Route path="/leerlingen/:id" element={<StudentProfilePage />} />
          <Route path="/rapporten" element={<ReportsPage />} />
          <Route path="/instellingen" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </AppShell>
  )
}

/** Na het klikken op een herstellink: meteen een nieuw wachtwoord laten kiezen. */
function PasswordRecovery() {
  const [open, setOpen] = useState(false)
  const { toast } = useFeedback()
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('wachtwoord') === 'nieuw') setOpen(true)
  }, [])
  const close = () => {
    setOpen(false)
    window.history.replaceState(null, '', window.location.pathname)
  }
  return (
    <Modal open={open} onClose={close} title="Kies een nieuw wachtwoord" size="sm">
      <NewPasswordPanel
        onDone={() => {
          close()
          toast({ title: 'Je wachtwoord is gewijzigd' })
        }}
      />
    </Modal>
  )
}
