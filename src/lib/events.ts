/** Kleine gebeurtenissenbus voor visuele feedback (bv. "+2" boven een leerlingkaart). */
export interface RegisteredEvent {
  studentIds: string[]
  points: number
  polarity: 'positive' | 'negative'
}

type Fn = (e: RegisteredEvent) => void
const subs = new Set<Fn>()

export function emitRegistered(e: RegisteredEvent): void {
  for (const fn of subs) fn(e)
}

export function onRegistered(fn: Fn): () => void {
  subs.add(fn)
  return () => subs.delete(fn)
}
