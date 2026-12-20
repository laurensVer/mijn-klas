import { School, Sparkles, UserPlus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button, Field, Input, cx } from '../components/ui'
import { schoolYearLabel } from '../lib/dates'
import { createClassroom } from '../lib/seed'
import { useClassroom } from '../state/classroom'
import { useFeedback } from '../state/feedback'

/** Eerste gebruik: klas aanmaken, met of zonder voorbeeldgegevens. */
export function OnboardingPage() {
  const { setActiveClassroom } = useClassroom()
  const { toast } = useFeedback()
  const [name, setName] = useState('')
  const [teacher, setTeacher] = useState('')
  const [year, setYear] = useState(schoolYearLabel())
  const [withDemo, setWithDemo] = useState(false)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      const c = await createClassroom({
        name: name || 'Mijn klas',
        schoolYear: year,
        teacherName: teacher.trim() || undefined,
        withDemo,
      })
      setActiveClassroom(c.id)
      toast({ title: 'Je klas is klaar', description: withDemo ? 'Met voorbeeldleerlingen om te verkennen' : undefined })
    } catch (err) {
      toast({ tone: 'error', title: 'Aanmaken mislukt', description: String((err as Error).message ?? err) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-gradient-to-br from-brand-50 via-white to-star-100/40 p-4">
      <form onSubmit={submit} className="card w-full max-w-lg space-y-5 p-6 sm:p-8">
        <div>
          <span className="mb-3 grid size-12 place-items-center rounded-2xl bg-brand-100 text-brand-600">
            <School className="size-6" aria-hidden="true" />
          </span>
          <h1 className="text-2xl font-black text-slate-900">Welkom bij Mijn Klas</h1>
          <p className="mt-1 text-slate-500">
            Stel je klas in. De standaardgedragingen en klasbeloningen worden meteen klaargezet; je kan ze later
            volledig aanpassen.
          </p>
        </div>
        <Field label="Naam van de klas" htmlFor="cname">
          <Input id="cname" value={name} onChange={(e) => setName(e.target.value)} placeholder="Bv. 3B – De Uilen" maxLength={80} data-autofocus />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Schooljaar" htmlFor="cyear">
            <Input id="cyear" value={year} onChange={(e) => setYear(e.target.value)} maxLength={20} />
          </Field>
          <Field label="Jouw naam (voor rapporten)" htmlFor="cteacher">
            <Input id="cteacher" value={teacher} onChange={(e) => setTeacher(e.target.value)} placeholder="Bv. juf Sarah" maxLength={80} />
          </Field>
        </div>
        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-sm font-semibold text-slate-700">Hoe wil je starten?</legend>
          {[
            {
              v: false,
              icon: UserPlus,
              title: 'Met een lege klas',
              text: 'Je voegt meteen je eigen leerlingen toe of importeert ze uit Excel.',
            },
            {
              v: true,
              icon: Sparkles,
              title: 'Met voorbeeldleerlingen',
              text: 'Om de app eerst te verkennen. Je verwijdert ze later met één klik in de instellingen.',
            },
          ].map((o) => (
            <label
              key={String(o.v)}
              className={cx(
                'flex cursor-pointer items-start gap-3 rounded-2xl p-3.5 ring-1 transition',
                withDemo === o.v ? 'bg-brand-50 ring-2 ring-brand-500' : 'ring-slate-200 hover:ring-slate-300',
              )}
            >
              <input type="radio" name="start" className="sr-only" checked={withDemo === o.v} onChange={() => setWithDemo(o.v)} />
              <o.icon className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden="true" />
              <span>
                <span className="block font-bold text-slate-800">{o.title}</span>
                <span className="block text-sm text-slate-500">{o.text}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <Button type="submit" variant="primary" size="lg" block loading={busy}>
          Klas aanmaken
        </Button>
      </form>
    </div>
  )
}
