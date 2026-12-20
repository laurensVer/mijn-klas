import type { Session } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { destroyDb, getDb, getMeta, openDb, setMeta } from '../lib/db'
import { setOutboxEnabled } from '../lib/repo'
import { CLOUD_MODE, supabase } from '../lib/supabase'
import { SyncEngine, type SyncStatus } from '../lib/sync'

/**
 * Sessiebeheer: aanmelden, de juiste lokale database openen en de
 * synchronisatie met Supabase starten en stoppen.
 */

export type Phase = 'loading' | 'signed-out' | 'initial-sync' | 'initial-sync-failed' | 'ready'

interface SessionValue {
  phase: Phase
  cloud: boolean
  userEmail: string | null
  userId: string | null
  sync: SyncStatus | null
  engine: SyncEngine | null
  /** Meldt af en wist alle lokale gegevens op dit toestel. */
  signOut: () => Promise<void>
  retryInitialSync: () => Promise<void>
  /** Na "alles verwijderen": lokale database leegmaken en opnieuw beginnen. */
  resetLocal: () => Promise<void>
}

const SessionContext = createContext<SessionValue | null>(null)

const LOCAL_SCOPE = 'lokaal'

export function SessionProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>('loading')
  const [session, setSession] = useState<Session | null>(null)
  const [sync, setSync] = useState<SyncStatus | null>(null)
  const [engine, setEngine] = useState<SyncEngine | null>(null)
  const engineRef = useRef<SyncEngine | null>(null)
  const userIdRef = useRef<string | null>(null)

  const stopEngine = useCallback(() => {
    engineRef.current?.stop()
    engineRef.current = null
    setEngine(null)
    setSync(null)
  }, [])

  const startForUser = useCallback(
    async (userId: string) => {
      if (userIdRef.current === userId && engineRef.current) return
      stopEngine()
      userIdRef.current = userId
      openDb(userId)
      setOutboxEnabled(true)
      const e = new SyncEngine(supabase!)
      engineRef.current = e
      setEngine(e)
      e.subscribe(setSync)
      e.start()
      const done = await getMeta<boolean>('initialSyncDone')
      if (done) {
        setPhase('ready')
        void e.syncNow()
        return
      }
      setPhase('initial-sync')
      const ok = await e.syncNow()
      if (ok) {
        await setMeta('initialSyncDone', true)
        setPhase('ready')
      } else {
        setPhase('initial-sync-failed')
      }
    },
    [stopEngine],
  )

  useEffect(() => {
    if (!CLOUD_MODE) {
      openDb(LOCAL_SCOPE)
      setOutboxEnabled(false)
      setPhase('ready')
      return
    }
    let cancelled = false
    void supabase!.auth.getSession().then(({ data }) => {
      if (cancelled) return
      setSession(data.session)
      if (data.session) void startForUser(data.session.user.id)
      else setPhase('signed-out')
    })
    const { data: sub } = supabase!.auth.onAuthStateChange((event, s) => {
      if (cancelled) return
      if (event === 'SIGNED_OUT') {
        setSession(null)
        stopEngine()
        userIdRef.current = null
        setPhase('signed-out')
        return
      }
      if (s) {
        setSession(s)
        // Uitgesteld: Supabase raadt aan geen andere auth-oproepen te doen in deze callback.
        setTimeout(() => void startForUser(s.user.id), 0)
      }
    })
    return () => {
      cancelled = true
      sub.subscription.unsubscribe()
      stopEngine()
    }
  }, [startForUser, stopEngine])

  const signOut = useCallback(async () => {
    const userId = userIdRef.current
    if (engineRef.current) {
      // Laatste poging om alles te bewaren vóór het afmelden.
      await engineRef.current.syncNow().catch(() => undefined)
    }
    stopEngine()
    userIdRef.current = null
    if (CLOUD_MODE) {
      await supabase!.auth.signOut({ scope: 'local' }).catch(() => undefined)
      if (userId) await destroyDb(userId)
      setSession(null)
      setPhase('signed-out')
    }
  }, [stopEngine])

  const retryInitialSync = useCallback(async () => {
    const e = engineRef.current
    if (!e) return
    setPhase('initial-sync')
    const ok = await e.syncNow()
    if (ok) {
      await setMeta('initialSyncDone', true)
      setPhase('ready')
    } else setPhase('initial-sync-failed')
  }, [])

  const resetLocal = useCallback(async () => {
    const db = getDb()
    const scope = db.name.replace(/^mijn-klas-/, '')
    stopEngine()
    await destroyDb(scope)
    if (CLOUD_MODE && userIdRef.current) {
      const uid = userIdRef.current
      userIdRef.current = null
      await startForUser(uid)
    } else {
      openDb(LOCAL_SCOPE)
      setPhase('loading')
      setTimeout(() => setPhase('ready'), 0)
    }
  }, [startForUser, stopEngine])

  const value = useMemo<SessionValue>(
    () => ({
      phase,
      cloud: CLOUD_MODE,
      userEmail: session?.user.email ?? null,
      userId: session?.user.id ?? null,
      sync,
      engine,
      signOut,
      retryInitialSync,
      resetLocal,
    }),
    [phase, session, sync, engine, signOut, retryInitialSync, resetLocal],
  )

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession(): SessionValue {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error('useSession moet binnen SessionProvider gebruikt worden')
  return ctx
}
