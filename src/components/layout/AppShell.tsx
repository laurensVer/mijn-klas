import {
  ChartColumn,
  ClipboardList,
  Cloud,
  CloudOff,
  Ellipsis,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  RefreshCw,
  School,
  Settings,
  Star,
  TriangleAlert,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router'
import { fmt } from '../../lib/dates'
import { useClassroom } from '../../state/classroom'
import { useFeedback } from '../../state/feedback'
import { useSession } from '../../state/session'
import { Modal } from '../Modal'
import { DEMO } from '../../lib/demo'
import logoUrl from '../../assets/logo.svg'
import { cx } from '../ui'

interface NavItem {
  to: string
  label: string
  short: string
  icon: LucideIcon
  end?: boolean
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', short: 'Start', icon: LayoutDashboard, end: true },
  { to: '/klas', label: 'Mijn klas', short: 'Klas', icon: School },
  { to: '/registraties', label: 'Gedragsregistraties', short: 'Historiek', icon: ClipboardList },
  { to: '/beloningen', label: 'Klasbeloningen', short: 'Sterren', icon: Star },
  { to: '/leerlingen', label: 'Leerlingprofielen', short: 'Leerlingen', icon: UserRound },
  { to: '/rapporten', label: 'Rapporten en statistieken', short: 'Rapporten', icon: ChartColumn },
  { to: '/instellingen', label: 'Instellingen', short: 'Instellingen', icon: Settings },
]

const MOBILE_MAIN = ['/', '/klas', '/registraties', '/beloningen']

export function AppShell({ children }: { children: ReactNode }) {
  const [moreOpen, setMoreOpen] = useState(false)
  const location = useLocation()
  const moreActive = !MOBILE_MAIN.some((p) => (p === '/' ? location.pathname === '/' : location.pathname.startsWith(p)))

  return (
    <div className="min-h-dvh lg:pl-72">
      <Sidebar />
      <MobileTopBar />
      <main className="mx-auto w-full max-w-[1400px] px-4 pt-4 pb-[calc(96px+env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:pt-8 lg:pb-12">
        {children}
      </main>

      {/* Navigatie onderaan voor smartphone en tablet */}
      <nav
        aria-label="Hoofdnavigatie"
        className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 bg-white/95 backdrop-blur safe-bottom lg:hidden"
      >
        <div className="mx-auto grid max-w-2xl grid-cols-5">
          {NAV_ITEMS.filter((n) => MOBILE_MAIN.includes(n.to)).map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                cx(
                  'flex h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-bold transition',
                  isActive ? 'text-brand-600' : 'text-slate-500',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span className={cx('grid h-8 w-14 place-items-center rounded-full transition', isActive && 'bg-brand-100')}>
                    <n.icon className="size-[22px]" aria-hidden="true" />
                  </span>
                  {n.short}
                </>
              )}
            </NavLink>
          ))}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={cx(
              'flex h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-bold',
              moreActive ? 'text-brand-600' : 'text-slate-500',
            )}
          >
            <span className={cx('grid h-8 w-14 place-items-center rounded-full', moreActive && 'bg-brand-100')}>
              <Ellipsis className="size-[22px]" aria-hidden="true" />
            </span>
            Meer
          </button>
        </div>
      </nav>

      <Modal open={moreOpen} onClose={() => setMoreOpen(false)} title="Meer" size="sm">
        <div className="grid gap-1.5">
          {NAV_ITEMS.filter((n) => !MOBILE_MAIN.includes(n.to)).map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              onClick={() => setMoreOpen(false)}
              className={({ isActive }) =>
                cx(
                  'flex h-14 items-center gap-3 rounded-2xl px-4 font-bold transition',
                  isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-700 hover:bg-slate-50',
                )
              }
            >
              <n.icon className="size-5" aria-hidden="true" />
              {n.label}
            </NavLink>
          ))}
          <div className="mt-2 border-t border-slate-100 pt-3">
            <AccountBlock onDone={() => setMoreOpen(false)} />
          </div>
        </div>
      </Modal>
    </div>
  )
}

function Brand() {
  const { classroom } = useClassroom()
  return (
    <div className="flex items-center gap-3">
      <img src={logoUrl} alt="" className="size-10 rounded-xl shadow-sm" />
      <div className="min-w-0">
        <p className="text-[17px] leading-tight font-extrabold text-slate-900">Mijn Klas</p>
        <p className="truncate text-xs font-semibold text-slate-500">{classroom?.name ?? '—'}</p>
      </div>
    </div>
  )
}

function Sidebar() {
  return (
    <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-72 flex-col border-r border-slate-200/70 bg-white lg:flex">
      <div className="px-5 pt-6 pb-5">
        <Brand />
      </div>
      <nav aria-label="Hoofdnavigatie" className="flex-1 space-y-1 overflow-y-auto px-3">
        {NAV_ITEMS.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            className={({ isActive }) =>
              cx(
                'flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-bold transition',
                isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900',
              )
            }
          >
            <n.icon className="size-5" aria-hidden="true" />
            {n.label}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-slate-100 p-3">
        <AccountBlock />
      </div>
    </aside>
  )
}

function MobileTopBar() {
  return (
    <header className="no-print sticky top-0 z-30 flex items-center justify-between border-b border-slate-200/70 bg-white/90 px-4 py-2.5 backdrop-blur safe-top lg:hidden">
      <Brand />
      <SyncBadge compact />
    </header>
  )
}

export function SyncBadge({ compact = false }: { compact?: boolean }) {
  const { cloud, sync, engine } = useSession()
  if (!cloud) {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700 ring-1 ring-amber-200"
        title={DEMO ? 'Demoversie met fictieve leerlingen: niets wordt bewaard' : 'Lokale modus: gegevens staan enkel op dit toestel'}
      >
        <CloudOff className="size-3.5" aria-hidden="true" /> {DEMO ? 'Demo' : 'Lokaal'}
      </span>
    )
  }
  const state = sync?.state ?? 'idle'
  const pending = sync?.pending ?? 0
  const failures = sync?.failures ?? 0
  let icon = <Cloud className="size-3.5" aria-hidden="true" />
  let label = 'Opgeslagen'
  let cls = 'bg-positive-50 text-positive-700 ring-positive-100'
  if (state === 'syncing') {
    icon = <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
    label = 'Synchroniseren…'
    cls = 'bg-brand-50 text-brand-700 ring-brand-100'
  } else if (state === 'offline') {
    icon = <CloudOff className="size-3.5" aria-hidden="true" />
    label = pending ? `Offline · ${pending} te versturen` : 'Offline'
    cls = 'bg-amber-50 text-amber-700 ring-amber-200'
  } else if (state === 'error' || failures > 0) {
    icon = <TriangleAlert className="size-3.5" aria-hidden="true" />
    label = failures > 0 ? `${failures} niet opgeslagen` : 'Synchronisatiefout'
    cls = 'bg-rose-50 text-rose-700 ring-rose-200'
  } else if (pending > 0) {
    icon = <RefreshCw className="size-3.5" aria-hidden="true" />
    label = `${pending} te versturen`
    cls = 'bg-amber-50 text-amber-700 ring-amber-200'
  }
  const title = sync?.lastSyncedAt ? `Laatst gesynchroniseerd: ${fmt.dateTime(sync.lastSyncedAt)}` : 'Nog niet gesynchroniseerd'
  return (
    <button
      type="button"
      onClick={() => void engine?.syncNow()}
      title={`${title} – klik om nu te synchroniseren`}
      data-testid="sync-badge"
      data-state={state}
      data-pending={pending}
      className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ring-1', cls)}
    >
      {icon}
      {compact && state === 'idle' && pending === 0 && failures === 0 ? <span className="sr-only">{label}</span> : label}
    </button>
  )
}

function AccountBlock({ onDone }: { onDone?: () => void }) {
  const { cloud, userEmail, signOut, sync } = useSession()
  const { confirm } = useFeedback()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)

  const doSignOut = async () => {
    const pending = sync?.pending ?? 0
    const ok = await confirm({
      title: 'Afmelden?',
      message:
        pending > 0
          ? `Er zijn nog ${pending} wijziging(en) die niet naar de server verstuurd zijn. Bij het afmelden worden alle gegevens van dit toestel gewist. Maak eerst verbinding met het internet om niets te verliezen.`
          : 'Je gegevens blijven veilig bewaard in je account. Om je privacy te beschermen worden ze wel van dit toestel gewist tot je opnieuw aanmeldt.',
      confirmLabel: pending > 0 ? 'Toch afmelden' : 'Afmelden',
      danger: pending > 0,
    })
    if (!ok) return
    setBusy(true)
    onDone?.()
    await signOut()
    navigate('/')
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 px-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-slate-700">{cloud ? (userEmail ?? 'Aangemeld') : DEMO ? 'Demoversie' : 'Lokale modus'}</p>
          <p className="text-xs text-slate-400">{cloud ? 'Leerkrachtaccount' : DEMO ? 'Fictieve leerlingen, niets wordt bewaard' : 'Enkel op dit toestel'}</p>
        </div>
        <SyncBadge compact />
      </div>
      {cloud && (
        <button
          type="button"
          onClick={doSignOut}
          disabled={busy}
          className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-bold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
        >
          <LogOut className="size-5" aria-hidden="true" /> Afmelden
        </button>
      )}
    </div>
  )
}
