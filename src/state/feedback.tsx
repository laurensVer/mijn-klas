import { CircleAlert, CircleCheck, Info, Undo2, X } from 'lucide-react'
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Modal } from '../components/Modal'
import { Button, cx } from '../components/ui'

/**
 * Meldingen ("toasts") met optionele ongedaan-maken-knop, en een
 * bevestigingsvenster dat als belofte (Promise) gebruikt kan worden.
 */

type ToastTone = 'success' | 'error' | 'info' | 'positive' | 'negative' | 'star'

export interface ToastOptions {
  title: string
  description?: string
  tone?: ToastTone
  /** Toont een knop "Ongedaan maken" die deze functie uitvoert. */
  undo?: () => void | Promise<void>
  duration?: number
}

interface ToastItem extends ToastOptions {
  id: number
}

interface ConfirmOptions {
  title: string
  message?: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
}

interface FeedbackValue {
  toast: (opts: ToastOptions) => void
  confirm: (opts: ConfirmOptions) => Promise<boolean>
}

const FeedbackContext = createContext<FeedbackValue | null>(null)

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const [confirmState, setConfirmState] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null)
  const counter = useRef(0)
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>())

  const dismiss = useCallback((id: number) => {
    setToasts((t) => t.filter((x) => x.id !== id))
    const timer = timers.current.get(id)
    if (timer) clearTimeout(timer)
    timers.current.delete(id)
  }, [])

  const toast = useCallback(
    (opts: ToastOptions) => {
      const id = ++counter.current
      setToasts((t) => [...t.slice(-2), { ...opts, id }])
      const duration = opts.duration ?? (opts.undo ? 6000 : 3500)
      timers.current.set(
        id,
        setTimeout(() => dismiss(id), duration),
      )
    },
    [dismiss],
  )

  const confirm = useCallback(
    (opts: ConfirmOptions) => new Promise<boolean>((resolve) => setConfirmState({ ...opts, resolve })),
    [],
  )

  const closeConfirm = (value: boolean) => {
    confirmState?.resolve(value)
    setConfirmState(null)
  }

  const value = useMemo(() => ({ toast, confirm }), [toast, confirm])

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      {createPortal(
        <div
          className="pointer-events-none fixed inset-x-0 bottom-[calc(76px+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-3 lg:bottom-6"
          aria-live="polite"
        >
          {toasts.map((t) => (
            <ToastView key={t.id} item={t} onClose={() => dismiss(t.id)} />
          ))}
        </div>,
        document.body,
      )}
      <Modal
        open={!!confirmState}
        onClose={() => closeConfirm(false)}
        title={confirmState?.title ?? ''}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => closeConfirm(false)}>
              {confirmState?.cancelLabel ?? 'Annuleren'}
            </Button>
            <Button
              data-autofocus
              variant={confirmState?.danger ? 'danger' : 'primary'}
              onClick={() => closeConfirm(true)}
            >
              {confirmState?.confirmLabel ?? 'Bevestigen'}
            </Button>
          </>
        }
      >
        {confirmState?.message && <div className="text-[15px] leading-relaxed text-slate-600">{confirmState.message}</div>}
      </Modal>
    </FeedbackContext.Provider>
  )
}

function ToastView({ item, onClose }: { item: ToastItem; onClose: () => void }) {
  const tone = item.tone ?? 'success'
  const styles: Record<ToastTone, { icon: typeof Info; cls: string }> = {
    success: { icon: CircleCheck, cls: 'text-positive-500' },
    positive: { icon: CircleCheck, cls: 'text-positive-500' },
    negative: { icon: Info, cls: 'text-negative-500' },
    error: { icon: CircleAlert, cls: 'text-rose-500' },
    info: { icon: Info, cls: 'text-brand-500' },
    star: { icon: CircleCheck, cls: 'text-star-400' },
  }
  const { icon: Icon, cls } = styles[tone]
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className="pointer-events-auto flex w-full max-w-md animate-slide-up items-center gap-3 rounded-2xl bg-slate-900 py-2.5 pr-2 pl-4 text-white shadow-pop"
    >
      <Icon className={cx('size-5 shrink-0', cls)} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold">{item.title}</p>
        {item.description && <p className="truncate text-xs text-slate-300">{item.description}</p>}
      </div>
      {item.undo && (
        <button
          type="button"
          onClick={async () => {
            onClose()
            await item.undo?.()
          }}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-white/10 px-3 text-sm font-bold text-white transition hover:bg-white/20"
        >
          <Undo2 className="size-4" aria-hidden="true" />
          Ongedaan maken
        </button>
      )}
      <button
        type="button"
        onClick={onClose}
        aria-label="Melding sluiten"
        className="grid size-9 shrink-0 place-items-center rounded-xl text-slate-400 hover:bg-white/10 hover:text-white"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  )
}

export function useFeedback(): FeedbackValue {
  const ctx = useContext(FeedbackContext)
  if (!ctx) throw new Error('useFeedback moet binnen FeedbackProvider gebruikt worden')
  return ctx
}
