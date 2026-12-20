import { Archive, ArchiveRestore, ChevronRight, FileUp, Pencil, Search, Trash2, UserPlus, Users } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ImportStudentsDialog } from '../components/ImportStudentsDialog'
import { StudentAvatar, fullName } from '../components/StudentAvatar'
import { StudentFormDialog } from '../components/StudentForm'
import { Badge, Button, EmptyState, IconButton, Input, PageHeader, Segmented, Spinner } from '../components/ui'
import { fmt } from '../lib/dates'
import { useRegistrations, useStudents } from '../lib/hooks'
import { deleteStudentsCompletely, update } from '../lib/repo'
import { plural, summarizeByStudent } from '../lib/stats'
import type { Student } from '../lib/types'
import { useActiveClassroom } from '../state/classroom'
import { useFeedback } from '../state/feedback'

type Show = 'active' | 'archived'

export function StudentsPage() {
  const { classroom } = useActiveClassroom()
  const all = useStudents(classroom.id, { includeArchived: true })
  const regs = useRegistrations(classroom.id, null)
  const { toast, confirm } = useFeedback()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [show, setShow] = useState<Show>('active')
  const [editing, setEditing] = useState<Student | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)

  useEffect(() => {
    if (params.get('nieuw') === '1') {
      setEditing(null)
      setFormOpen(true)
      setParams({}, { replace: true })
    }
    if (params.get('import') === '1') {
      setImportOpen(true)
      setParams({}, { replace: true })
    }
  }, [params, setParams])

  const totals = useMemo(() => summarizeByStudent(regs ?? []), [regs])
  const counts = useMemo(
    () => ({
      active: (all ?? []).filter((s) => s.status === 'active').length,
      archived: (all ?? []).filter((s) => s.status === 'archived').length,
    }),
    [all],
  )
  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (all ?? []).filter(
      (s) => s.status === show && (!q || fullName(s).toLowerCase().includes(q)),
    )
  }, [all, query, show])

  const toggleArchive = async (s: Student) => {
    const next = s.status === 'active' ? 'archived' : 'active'
    await update('students', s.id, { status: next })
    toast({
      tone: 'info',
      title: next === 'archived' ? `${s.first_name} is gearchiveerd` : `${s.first_name} is terug actief`,
      description: next === 'archived' ? 'De historiek blijft bewaard.' : undefined,
      undo: () => update('students', s.id, { status: s.status }),
    })
  }

  const remove = async (s: Student) => {
    const ok = await confirm({
      title: `${s.first_name} definitief verwijderen?`,
      message: (
        <>
          Alle gegevens van <strong>{fullName(s)}</strong> worden gewist: profiel, registraties en observaties. Dit kan
          niet ongedaan gemaakt worden. Wil je de leerling enkel tijdelijk verbergen? Kies dan voor archiveren.
        </>
      ),
      confirmLabel: 'Definitief verwijderen',
      danger: true,
    })
    if (!ok) return
    await deleteStudentsCompletely([s.id])
    toast({ tone: 'info', title: `${s.first_name} is verwijderd` })
  }

  if (!all) return <Spinner className="py-20" />

  return (
    <div>
      <PageHeader
        title="Leerlingprofielen"
        subtitle={`${counts.active} actieve leerlingen${counts.archived ? ` · ${counts.archived} gearchiveerd` : ''}`}
        actions={
          <>
            <Button icon={FileUp} onClick={() => setImportOpen(true)}>
              Importeren
            </Button>
            <Button
              variant="primary"
              icon={UserPlus}
              onClick={() => {
                setEditing(null)
                setFormOpen(true)
              }}
            >
              Leerling toevoegen
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Zoek op naam"
            aria-label="Zoek op naam"
            className="pl-9"
          />
        </div>
        <Segmented<Show>
          value={show}
          onChange={setShow}
          options={[
            { value: 'active', label: `Actief (${counts.active})` },
            { value: 'archived', label: `Gearchiveerd (${counts.archived})`, icon: Archive },
          ]}
        />
      </div>

      <div className="card overflow-hidden">
        {list.length === 0 ? (
          <EmptyState
            icon={show === 'archived' ? Archive : Users}
            title={query ? 'Geen leerlingen gevonden' : show === 'archived' ? 'Geen gearchiveerde leerlingen' : 'Nog geen leerlingen'}
            action={
              !query && show === 'active' ? (
                <div className="flex flex-wrap justify-center gap-2">
                  <Button variant="primary" icon={UserPlus} onClick={() => setFormOpen(true)}>
                    Leerling toevoegen
                  </Button>
                  <Button icon={FileUp} onClick={() => setImportOpen(true)}>
                    Importeren uit Excel of CSV
                  </Button>
                </div>
              ) : undefined
            }
          >
            {show === 'archived'
              ? 'Gearchiveerde leerlingen verdwijnen uit het klasoverzicht, maar hun historiek blijft bewaard.'
              : !query && 'Voeg je leerlingen één voor één toe, of importeer in één keer een lijst.'}
          </EmptyState>
        ) : (
          <ul className="divide-y divide-slate-100">
            {list.map((s) => {
              const t = totals.get(s.id)
              return (
                <li key={s.id} className="flex items-center gap-3 px-4 py-3 transition hover:bg-slate-50/70">
                  <Link to={`/leerlingen/${s.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                    <StudentAvatar student={s} size="md" />
                    <div className="min-w-0">
                      <p className="truncate font-bold text-slate-800">{fullName(s)}</p>
                      <p className="truncate text-xs text-slate-500">
                        {t ? plural(t.total, 'registratie', 'registraties') : 'Nog geen registraties'}
                        {s.start_date && ` · in de klas sinds ${fmt.date(s.start_date)}`}
                      </p>
                    </div>
                  </Link>
                  {s.status === 'archived' && <Badge>Gearchiveerd</Badge>}
                  <div className="hidden items-center gap-1 sm:flex">
                    <IconButton icon={Pencil} label="Aanpassen" size="sm" onClick={() => { setEditing(s); setFormOpen(true) }} />
                    <IconButton
                      icon={s.status === 'active' ? Archive : ArchiveRestore}
                      label={s.status === 'active' ? 'Archiveren' : 'Terug actief maken'}
                      size="sm"
                      onClick={() => void toggleArchive(s)}
                    />
                    <IconButton icon={Trash2} label="Definitief verwijderen" size="sm" className="hover:bg-rose-50 hover:text-rose-600" onClick={() => void remove(s)} />
                  </div>
                  <Link to={`/leerlingen/${s.id}`} aria-label={`Profiel van ${s.first_name}`} className="text-slate-300">
                    <ChevronRight className="size-5" aria-hidden="true" />
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <StudentFormDialog open={formOpen} student={editing} onClose={() => setFormOpen(false)} />
      <ImportStudentsDialog open={importOpen} onClose={() => setImportOpen(false)} />
    </div>
  )
}
