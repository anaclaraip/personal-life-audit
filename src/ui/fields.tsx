import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type SelectHTMLAttributes } from 'react'
import { useDraft, useUniverses } from '@/data/hooks'
import type { Recurrence } from '@/data/schema'
import { NOTE_COLORS, PALETTE } from '@/lib/color'
import { parseAmount } from '@/lib/money'
import { cx } from './basics'

export function Field({ label, hint, error, children, className }: { label: string; hint?: string; error?: string; children: (id: string) => ReactNode; className?: string }) {
  const id = useId()
  return (
    <div className={cx('min-w-0', className)}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
      {children(id)}
      {error ? <p role="alert" className="mt-1.5 text-sm text-danger">{error}</p> : hint && <p className="mt-1.5 text-sm text-muted">{hint}</p>}
    </div>
  )
}

/** Large editable heading. Saves itself. */
export function TitleInput({ value, onSave, placeholder = 'Untitled', label = 'Title', autoFocus }: { value: string; onSave: (v: string) => void; placeholder?: string; label?: string; autoFocus?: boolean }) {
  const { draft, change, flush } = useDraft(value, onSave)
  const ref = useAutoHeight(draft)
  return (
    <textarea ref={ref} rows={1} value={draft} aria-label={label} placeholder={placeholder} maxLength={500} autoFocus={autoFocus} onBlur={flush}
      onChange={(e) => change(e.target.value.replace(/\n/g, ' '))} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }}
      className="quiet resize-none overflow-hidden px-2 py-1 font-display text-3xl leading-tight -mx-2" />
  )
}

function useAutoHeight(value: string) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => { const el = ref.current; if (el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px` } }, [value])
  return ref
}

export function AutoTextarea({ value, onSave, placeholder, label, minRows = 2, className }: { value: string; onSave: (v: string) => void; placeholder?: string; label: string; minRows?: number; className?: string }) {
  const { draft, change, flush } = useDraft(value, onSave)
  const ref = useAutoHeight(draft)
  return <textarea ref={ref} rows={minRows} value={draft} aria-label={label} placeholder={placeholder} maxLength={200_000} onBlur={flush} onChange={(e) => change(e.target.value)} className={cx('control resize-none overflow-hidden', className)} />
}

export function AutoInput({ value, onSave, placeholder, id, label, maxLength = 500, className = 'control', required }: { value: string; onSave: (v: string) => void; placeholder?: string; id?: string; label?: string; maxLength?: number; className?: string; required?: boolean }) {
  const { draft, change, flush } = useDraft(value, (v) => { if (!required || v.trim()) onSave(v) })
  return <input id={id} value={draft} aria-label={label} placeholder={placeholder} maxLength={maxLength} onChange={(e) => change(e.target.value)} onBlur={() => { flush(); if (required && !draft.trim()) change(value) }} className={className} />
}

/** Accepts 1234.5 and 1.234,50 alike. Commits on blur or Enter; an unreadable value reverts. */
export function NumberInput({ value, onSave, id, label, placeholder, allowEmpty, min, className }: { value: number | null; onSave: (v: number | null) => void; id?: string; label?: string; placeholder?: string; allowEmpty?: boolean; min?: number; className?: string }) {
  const show = (v: number | null) => (v === null ? '' : String(v))
  const [text, setText] = useState(show(value))
  const latest = useRef(text)
  latest.current = text
  useEffect(() => setText(show(value)), [value])
  const commit = () => {
    if (!latest.current.trim() && allowEmpty) { if (value !== null) onSave(null); return }
    const n = parseAmount(latest.current)
    if (n === null || (min !== undefined && n < min)) setText(show(value))
    else if (n !== value) onSave(n)
  }
  return <input id={id} inputMode="decimal" aria-label={label} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit() }} className={cx('control', className)} />
}

export function DateInput({ value, onSave, id, label, required }: { value: string | null; onSave: (v: string | null) => void; id?: string; label?: string; required?: boolean }) {
  const [text, setText] = useState(value ?? '')
  useEffect(() => setText(value ?? ''), [value])
  return (
    <input type="date" id={id} aria-label={label} value={text} max="9999-12-31" className="control"
      onChange={(e) => {
        setText(e.target.value)
        // While a year is being typed the browser reports dates like 0002-01-01; wait for a real one.
        if (!e.target.value ? !required : e.target.value >= '1900') onSave(e.target.value || null)
      }}
      onBlur={() => { if (!text && required) setText(value ?? '') }} />
  )
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...rest} className={cx('control pr-8', className)}>{children}</select>
}

export function UniverseSelect({ value, onChange, id, label, none = 'Inbox (no universe)' }: { value: string | null; onChange: (v: string | null) => void; id?: string; label?: string; none?: string }) {
  const universes = useUniverses({ archived: true })
  return (
    <Select id={id} aria-label={label} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">{none}</option>
      {universes?.filter((u) => !u.archived_at || u.id === value).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
    </Select>
  )
}

const REPEATS = [['', 'Does not repeat'], ['daily:1', 'Every day'], ['weekly:1', 'Every week'], ['weekly:2', 'Every 2 weeks'], ['monthly:1', 'Every month'], ['monthly:3', 'Every 3 months'], ['monthly:6', 'Every 6 months'], ['yearly:1', 'Every year']] as const

export function RecurrenceInput({ value, onChange, required }: { value: Recurrence | null; onChange: (r: Recurrence | null) => void; required?: boolean }) {
  const key = value ? `${value.freq}:${value.interval}` : ''
  const known = REPEATS.some(([k]) => k === key)
  const [custom, setCustom] = useState(!known)
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Repeats">{(id) => (
        <Select id={id} value={custom ? 'custom' : key} onChange={(e) => {
          const v = e.target.value
          setCustom(v === 'custom')
          if (v === 'custom') return onChange(value ?? { freq: 'weekly', interval: 3, until: null })
          if (!v) return onChange(null)
          const [freq, n] = v.split(':')
          onChange({ freq: freq as Recurrence['freq'], interval: Number(n), until: value?.until ?? null })
        }}>
          {REPEATS.filter(([k]) => k || !required).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          <option value="custom">Custom…</option>
        </Select>
      )}</Field>
      {value && !required && <Field label="Until (optional)">{(id) => <DateInput id={id} value={value.until} onSave={(until) => onChange({ ...value, until })} />}</Field>}
      {custom && value && (
        <div className="flex items-center gap-2 sm:col-span-2">
          <span className="shrink-0">Every</span>
          <NumberInput label="Interval" value={value.interval} min={1} onSave={(n) => onChange({ ...value, interval: Math.min(365, Math.round(n ?? 1)) })} className="max-w-20" />
          <Select aria-label="Unit" value={value.freq} onChange={(e) => onChange({ ...value, freq: e.target.value as Recurrence['freq'] })}>
            <option value="daily">days</option><option value="weekly">weeks</option><option value="monthly">months</option><option value="yearly">years</option>
          </Select>
        </div>
      )}
    </div>
  )
}

export function ColorPicker({ value, onChange, soft, allowNone, label }: { value: string | null; onChange: (c: string | null) => void; soft?: boolean; allowNone?: boolean; label: string }) {
  const colors = soft ? NOTE_COLORS : PALETTE
  const isCustom = value !== null && !colors.includes(value)
  const { draft, change, flush } = useDraft(value ?? '#8FA8F0', (v) => onChange(v.toUpperCase()), 250)
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {allowNone && <button type="button" aria-label="No colour" title="No colour" aria-pressed={value === null} onClick={() => onChange(null)} className={cx('size-9 rounded-full border-2 bg-surface', value === null ? 'border-ink' : 'border-line')} />}
      {colors.map((c) => (
        <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={value === c} onClick={() => onChange(c)} style={{ background: c }}
          className={cx('size-9 rounded-full transition hover:scale-110', value === c && 'outline-2 outline-offset-2 outline-ink')} />
      ))}
      <label title="Any colour" className={cx('relative grid size-9 cursor-pointer place-items-center overflow-hidden rounded-full border-2 text-lg leading-none focus-within:outline-2 focus-within:outline-offset-2', isCustom ? 'border-ink' : 'border-dashed border-muted')} style={{ background: isCustom ? value : undefined }}>
        {!isCustom && '+'}
        <input type="color" aria-label="Any colour" value={draft} onChange={(e) => change(e.target.value)} onBlur={flush} className="absolute inset-0 cursor-pointer opacity-0" />
      </label>
    </div>
  )
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  const id = useId()
  return (
    <div className="flex items-start justify-between gap-6 py-3">
      <div><label htmlFor={id} className="font-medium">{label}</label>{hint && <p className="mt-0.5 max-w-[56ch] text-sm text-muted">{hint}</p>}</div>
      <button id={id} type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className={cx('relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition', checked ? 'bg-ink' : 'bg-line')}>
        <span className={cx('absolute left-1 top-1 size-5 rounded-full bg-surface transition-transform', checked && 'translate-x-5')} />
      </button>
    </div>
  )
}

/** One line to add something: type, press Enter, keep going. */
export function QuickAdd({ placeholder, onAdd, label }: { placeholder: string; onAdd: (text: string) => unknown; label?: string }) {
  const [text, setText] = useState('')
  return (
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const t = text.trim(); if (t) { onAdd(t); setText('') } }}>
      <input value={text} maxLength={500} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label={label ?? placeholder} className="control" />
      {text.trim() && <button className="min-h-11 shrink-0 rounded-xl bg-ink px-4 font-medium text-page">Add</button>}
    </form>
  )
}
