import { KeyRound, Lock, Mail, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button, Field, Input } from '../components/ui'
import logoUrl from '../assets/logo.svg'
import { ALLOW_SIGNUP, supabase, translateAuthError } from '../lib/supabase'

type Mode = 'login' | 'signup' | 'reset'

export function LoginPage() {
  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [password2, setPassword2] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!supabase) return
    setError(null)
    setInfo(null)
    if (mode === 'signup' && password !== password2) {
      setError('De twee wachtwoorden zijn niet gelijk.')
      return
    }
    if (mode === 'signup' && password.length < 10) {
      setError('Kies een wachtwoord van minstens 10 tekens.')
      return
    }
    setBusy(true)
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (error) setError(translateAuthError(error.message))
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: window.location.origin },
        })
        if (error) setError(translateAuthError(error.message))
        else if (!data.session) setInfo('Account aangemaakt. Bevestig je e-mailadres via de link in je mailbox en meld je daarna aan.')
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}${import.meta.env.BASE_URL}?wachtwoord=nieuw`,
        })
        if (error) setError(translateAuthError(error.message))
        else setInfo('Als dit e-mailadres gekend is, ontvang je zo een e-mail om een nieuw wachtwoord in te stellen.')
      }
    } finally {
      setBusy(false)
    }
  }

  const titles: Record<Mode, string> = {
    login: 'Welkom terug',
    signup: 'Account aanmaken',
    reset: 'Wachtwoord vergeten',
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-gradient-to-br from-brand-50 via-white to-positive-50 p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <img src={logoUrl} alt="" className="mb-3 size-16 rounded-2xl shadow-lg shadow-brand-500/20" />
          <h1 className="text-3xl font-black tracking-tight text-slate-900">Mijn Klas</h1>
          <p className="mt-1 text-slate-500">Gedrag en groei van je leerlingen, eenvoudig opgevolgd.</p>
        </div>
        <form onSubmit={submit} className="card space-y-4 p-6 sm:p-7" noValidate>
          <h2 className="text-xl font-extrabold text-slate-900">{titles[mode]}</h2>
          <Field label="E-mailadres" htmlFor="email">
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <Input
                id="email"
                type="email"
                autoComplete="email"
                inputMode="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="pl-9"
              />
            </div>
          </Field>
          {mode !== 'reset' && (
            <Field label="Wachtwoord" htmlFor="password" hint={mode === 'signup' ? 'Minstens 10 tekens.' : undefined}>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <Input
                  id="password"
                  type="password"
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-9"
                />
              </div>
            </Field>
          )}
          {mode === 'signup' && (
            <Field label="Herhaal wachtwoord" htmlFor="password2">
              <Input
                id="password2"
                type="password"
                autoComplete="new-password"
                required
                value={password2}
                onChange={(e) => setPassword2(e.target.value)}
              />
            </Field>
          )}
          {error && (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700" role="alert">
              {error}
            </p>
          )}
          {info && (
            <p className="rounded-xl bg-positive-50 px-3 py-2 text-sm font-semibold text-positive-700" role="status">
              {info}
            </p>
          )}
          <Button type="submit" variant="primary" size="lg" block loading={busy} icon={mode === 'reset' ? KeyRound : undefined}>
            {mode === 'login' ? 'Aanmelden' : mode === 'signup' ? 'Account aanmaken' : 'Herstelmail versturen'}
          </Button>
          <div className="flex flex-wrap justify-between gap-2 text-sm">
            {mode === 'login' ? (
              <button type="button" className="font-semibold text-brand-700 hover:underline" onClick={() => setMode('reset')}>
                Wachtwoord vergeten?
              </button>
            ) : (
              <button type="button" className="font-semibold text-brand-700 hover:underline" onClick={() => setMode('login')}>
                Terug naar aanmelden
              </button>
            )}
            {ALLOW_SIGNUP && mode === 'login' && (
              <button type="button" className="font-semibold text-brand-700 hover:underline" onClick={() => setMode('signup')}>
                Nieuw account
              </button>
            )}
          </div>
        </form>
        <p className="mt-5 flex items-center justify-center gap-1.5 text-center text-xs text-slate-500">
          <ShieldCheck className="size-4" aria-hidden="true" />
          Beveiligde verbinding · enkel toegankelijk voor de leerkracht
        </p>
      </div>
    </div>
  )
}

/** Wordt getoond na het klikken op de herstellink in de e-mail. */
export function NewPasswordPanel({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!supabase) return
    if (password.length < 10) {
      setError('Kies een wachtwoord van minstens 10 tekens.')
      return
    }
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) setError(translateAuthError(error.message))
    else onDone()
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Nieuw wachtwoord" htmlFor="newpw" error={error}>
        <Input id="newpw" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <Button type="submit" variant="primary" loading={busy}>
        Wachtwoord opslaan
      </Button>
    </form>
  )
}
