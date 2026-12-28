import { X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Button, cx, IconButton } from './basics'
import { pushLayer, Toasts } from './toast'

/** Built on the native modal dialog, which handles focus trapping, Escape and inert background. */
export function Dialog({ title, onClose, children, side, wide, hideTitle, actions }: { title: string; onClose: () => void; children: ReactNode; side?: boolean; wide?: boolean; hideTitle?: boolean; actions?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const heading = useId()
  useEffect(() => {
    const el = ref.current!
    if (!el.open) el.showModal()
    document.documentElement.style.overflow = 'hidden'
    const popLayer = pushLayer(heading)
    return () => {
      popLayer()
      setTimeout(() => { if (!document.querySelector('dialog[open]')) document.documentElement.style.overflow = '' })
    }
  }, [heading])
  return (
    <dialog ref={ref} aria-labelledby={heading} onCancel={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); onClose() } }}
      onPointerDown={(e) => { if (e.target === e.currentTarget) onClose() }}
      className={cx('fixed bg-page shadow-lift', side
        ? cx('anim-sheet inset-y-0 right-0 left-auto m-0 h-dvh w-full', wide ? 'sm:max-w-3xl' : 'sm:max-w-xl', 'sm:rounded-l-[28px]')
        : cx('anim-pop m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-1.5rem)] rounded-[28px]', wide ? 'max-w-3xl' : 'max-w-lg'))}>
      <div className={cx('flex flex-col', side ? 'h-full' : 'max-h-[calc(100dvh-2rem)]')}>
        <div className="flex items-center gap-2 px-5 pt-4 pb-2 sm:px-7">
          <h2 id={heading} className={hideTitle ? 'sr-only' : 'font-display text-2xl'}>{title}</h2>
          <div className="ml-auto flex items-center gap-1">{actions}<IconButton label="Close" icon={X} onClick={onClose} /></div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-7 sm:px-7">{children}</div>
      </div>
      <Toasts layer={heading} />
    </dialog>
  )
}

export function ConfirmDialog({ title, body, confirm, onConfirm, onClose }: { title: string; body: ReactNode; confirm: string; onConfirm: () => unknown; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  return (
    <Dialog title={title} onClose={onClose}>
      <div className="text-muted">{body}</div>
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <Button onClick={onClose}>Cancel</Button>
        <Button look="solid" disabled={busy} onClick={async () => { setBusy(true); try { await onConfirm(); onClose() } finally { setBusy(false) } }}>{confirm}</Button>
      </div>
    </Dialog>
  )
}

/** A button that opens a small list of actions. */
export function Menu({ trigger, children, align = 'right' }: { trigger: (props: { onClick: () => void; 'aria-expanded': boolean; 'aria-haspopup': 'true' }) => ReactNode; children: ReactNode; align?: 'left' | 'right' }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); ref.current?.querySelector('button')?.focus() }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const items = [...(ref.current?.querySelectorAll<HTMLElement>('[data-menu] button, [data-menu] a') ?? [])]
        const i = items.indexOf(document.activeElement as HTMLElement)
        items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
      }
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', key, true)
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', key, true) }
  }, [open])
  return (
    <div ref={ref} className="relative">
      {trigger({ onClick: () => setOpen(!open), 'aria-expanded': open, 'aria-haspopup': 'true' })}
      {open && <div data-menu onClick={() => setOpen(false)} className={cx('anim-pop absolute z-20 mt-2 grid max-h-80 min-w-52 overflow-y-auto rounded-2xl border border-line bg-surface p-1.5 shadow-lift', align === 'right' ? 'right-0' : 'left-0')}>{children}</div>}
    </div>
  )
}
export function MenuItem({ onClick, children, danger }: { onClick: () => void; children: ReactNode; danger?: boolean }) {
  return <button type="button" onClick={onClick} className={cx('flex min-h-10 items-center gap-2.5 rounded-xl px-3 text-left hover:bg-sunken', danger && 'text-danger')}>{children}</button>
}
