/**
 * Zachte kleurenpalet voor gedragingen, categorieën en avatars.
 * Elke kleur heeft een achtergrond (bg), een sterkere tint (fg) en een rand.
 */
export interface Swatch {
  key: string
  label: string
  bg: string
  fg: string
  ring: string
}

export const SWATCHES: Swatch[] = [
  { key: 'emerald', label: 'Groen', bg: '#d1fae5', fg: '#047857', ring: '#6ee7b7' },
  { key: 'teal', label: 'Blauwgroen', bg: '#ccfbf1', fg: '#0f766e', ring: '#5eead4' },
  { key: 'sky', label: 'Hemelsblauw', bg: '#e0f2fe', fg: '#0369a1', ring: '#7dd3fc' },
  { key: 'indigo', label: 'Indigo', bg: '#e0e7ff', fg: '#4338ca', ring: '#a5b4fc' },
  { key: 'violet', label: 'Paars', bg: '#ede9fe', fg: '#6d28d9', ring: '#c4b5fd' },
  { key: 'pink', label: 'Roze', bg: '#fce7f3', fg: '#be185d', ring: '#f9a8d4' },
  { key: 'amber', label: 'Oranjegeel', bg: '#fef3c7', fg: '#b45309', ring: '#fcd34d' },
  { key: 'orange', label: 'Oranje', bg: '#ffedd5', fg: '#c2410c', ring: '#fdba74' },
  { key: 'rose', label: 'Rood', bg: '#ffe4e6', fg: '#be123c', ring: '#fda4af' },
  { key: 'lime', label: 'Limoen', bg: '#ecfccb', fg: '#4d7c0f', ring: '#bef264' },
  { key: 'cyan', label: 'Cyaan', bg: '#cffafe', fg: '#0e7490', ring: '#67e8f9' },
  { key: 'slate', label: 'Grijs', bg: '#f1f5f9', fg: '#334155', ring: '#cbd5e1' },
]

const BY_KEY = new Map(SWATCHES.map((s) => [s.key, s]))

export function swatch(key: string | null | undefined, fallback = 'indigo'): Swatch {
  return BY_KEY.get(key ?? '') ?? BY_KEY.get(fallback)!
}

/** Kies een stabiele kleur op basis van een tekst (bv. de naam van een leerling). */
export function colorForText(text: string): string {
  const keys = ['emerald', 'teal', 'sky', 'indigo', 'violet', 'pink', 'amber', 'orange', 'lime', 'cyan']
  let h = 0
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return keys[h % keys.length]
}

export const AVATAR_EMOJIS = [
  '🦊', '🐼', '🐨', '🦁', '🐯', '🐸', '🐵', '🐰', '🐻', '🐶', '🐱', '🦄', '🐙', '🐢', '🦉', '🐧',
  '🦒', '🐘', '🦋', '🐝', '🐞', '🦖', '🐳', '🐬', '🦔', '🐿️', '🦩', '🐹', '🌻', '🍀', '🚀', '⚽',
]
