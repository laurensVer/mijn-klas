import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * Configuratie via omgevingsvariabelen (zie .env.example):
 *   VITE_SUPABASE_URL       – projectadres, bv. https://xyzcompany.supabase.co
 *   VITE_SUPABASE_ANON_KEY  – publieke "anon"/"publishable" sleutel
 *
 * Zonder deze variabelen draait de app in lokale modus: alle gegevens blijven
 * dan enkel in deze browser (handig om de app uit te proberen).
 */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const CLOUD_MODE = Boolean(url && anonKey)
export const ALLOW_SIGNUP = import.meta.env.VITE_ALLOW_SIGNUP === 'true'

export const supabase: SupabaseClient | null = CLOUD_MODE
  ? createClient(url!, anonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'mijn-klas-auth',
      },
    })
  : null

/** Vertaalt veelvoorkomende Supabase-foutmeldingen naar begrijpelijk Nederlands. */
export function translateAuthError(message: string | undefined | null): string {
  const m = (message ?? '').toLowerCase()
  if (m.includes('invalid login credentials')) return 'Het e-mailadres of wachtwoord is niet correct.'
  if (m.includes('email not confirmed')) return 'Bevestig eerst je e-mailadres via de link in je mailbox.'
  if (m.includes('user already registered')) return 'Er bestaat al een account met dit e-mailadres.'
  if (m.includes('password should be') || m.includes('password is too short'))
    return 'Het wachtwoord is te kort of te eenvoudig. Gebruik minstens 10 tekens.'
  if (m.includes('signups not allowed') || m.includes('signup is disabled'))
    return 'Nieuwe accounts aanmaken is uitgeschakeld.'
  if (m.includes('rate limit') || m.includes('too many'))
    return 'Te veel pogingen. Wacht even en probeer opnieuw.'
  if (m.includes('fetch') || m.includes('network'))
    return 'Geen verbinding met de server. Controleer je internetverbinding.'
  if (m.includes('same password')) return 'Kies een ander wachtwoord dan je huidige.'
  return message || 'Er ging iets mis. Probeer het opnieuw.'
}
