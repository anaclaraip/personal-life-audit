import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { insert } from '@/data/repo'
import { today } from '@/lib/dates'
import { safeUrl } from '@/lib/url'
import { Button, Chip } from '@/ui/basics'
import { Dialog } from '@/ui/dialog'
import { DateInput, UniverseSelect } from '@/ui/fields'
import { toast } from '@/ui/toast'
import { checklistDoc, textDoc } from '../actions'
import { useSheet, type SheetType } from '../sheet'

const KINDS = [
  ['note', 'Note', 'Write it down…'], ['idea', 'Idea', 'What came to mind?'], ['task', 'Task', 'What would you like to remember to do?'], ['checklist', 'Checklist', 'One thing per line'],
  ['goal', 'Goal', 'What would you like to reach?'], ['journal', 'Journal', 'How are things?'], ['link', 'Link', 'Paste a web address'], ['reminder', 'Reminder', 'What should you be reminded of?'],
] as const
export type CaptureKind = (typeof KINDS)[number][0]

/** Capture first, organise later. Anything without a universe waits in the Inbox. */
export function Capture({ initial, universeId, onClose }: { initial: CaptureKind; universeId: string | null; onClose: () => void }) {
  const [kind, setKind] = useState<CaptureKind>(initial)
  const [text, setText] = useState(() => sessionStorage.getItem('plu:capture') ?? '')
  const [universe, setUniverse] = useState(universeId)
  const [date, setDate] = useState<string | null>(null), [time, setTime] = useState('')
  const [error, setError] = useState('')
  const area = useRef<HTMLTextAreaElement>(null)
  const { open } = useSheet()
  useEffect(() => area.current?.focus(), [kind])
  // An accidental close or refresh never loses a thought.
  useEffect(() => sessionStorage.setItem('plu:capture', text), [text])

  async function save(): Promise<{ type: SheetType; id: string } | null> {
    const value = text.trim()
    if (!value) { setError('Write something first.'); area.current?.focus(); return null }
    const [first = '', ...others] = value.split('\n')
    const rest = others.join('\n').trim()
    // A long first line is a paragraph, not a title.
    const titled = first.length <= 120 && rest ? { title: first, body: rest } : { title: '', body: value }
    const head = { title: first.slice(0, 500), description: first.length > 500 ? value : rest, universe_id: universe, sort_order: Date.now() }
    switch (kind) {
      case 'note': case 'idea': return { type: 'note', id: (await insert('notes', { kind, universe_id: universe, title: titled.title, plain_text: titled.body, content: textDoc(titled.body), sort_order: Date.now() })).id }
      case 'checklist': {
        const items = value.split('\n').map((l) => l.replace(/^\s*([-*•]|\[[ x]?\])\s*/i, '').trim()).filter(Boolean)
        return { type: 'note', id: (await insert('notes', { kind, universe_id: universe, plain_text: items.join('\n'), content: checklistDoc(items), sort_order: Date.now() })).id }
      }
      case 'link': {
        const url = safeUrl(first)
        if (!url) { setError('The first line should be a web address, for example example.com.'); return null }
        return { type: 'note', id: (await insert('notes', { kind, universe_id: universe, url, plain_text: rest, content: rest ? textDoc(rest) : null, sort_order: Date.now() })).id }
      }
      case 'task': return { type: 'task', id: (await insert('tasks', { ...head, due_date: date })).id }
      case 'goal': return { type: 'goal', id: (await insert('goals', head)).id }
      case 'journal': return { type: 'journal', id: (await insert('journal_entries', { kind: 'free', date: date ?? today(), body: value, universe_id: universe })).id }
      case 'reminder': return { type: 'event', id: (await insert('events', { kind: 'reminder', title: head.title, description: head.description, universe_id: universe, start_date: date ?? today(), start_time: time || null })).id }
    }
  }
  const finish = async (andOpen: boolean) => {
    const made = await save()
    if (!made) return
    sessionStorage.removeItem('plu:capture')
    setText('')
    onClose()
    if (andOpen) setTimeout(() => open(made.type, made.id))
    else toast(universe || kind === 'journal' ? 'Kept.' : 'Kept in your Inbox.', { label: 'Open', run: () => open(made.type, made.id) })
  }

  return (
    <Dialog title="Capture" onClose={onClose}>
      <div role="group" aria-label="Kind" className="flex flex-wrap gap-1.5">{KINDS.map(([k, l]) => <Chip key={k} active={kind === k} onClick={() => { setKind(k); setError('') }}>{l}</Chip>)}</div>
      <textarea ref={area} value={text} rows={5} aria-label={KINDS.find(([k]) => k === kind)![1]} placeholder={KINDS.find(([k]) => k === kind)![2]} aria-invalid={!!error}
        onChange={(e) => { setText(e.target.value); setError('') }} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void finish(false) } }}
        className="control mt-4 resize-y text-lg" />
      {error && <p role="alert" className="mt-1.5 text-sm text-danger">{error}</p>}
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <UniverseSelect label="Universe" value={universe} onChange={setUniverse} none="Decide later" />
        {(kind === 'task' || kind === 'reminder' || kind === 'journal') && <DateInput label="Date" value={date ?? (kind === 'task' ? null : today())} onSave={setDate} />}
        {kind === 'reminder' && <input type="time" aria-label="Time" value={time} onChange={(e) => setTime(e.target.value)} className="control" />}
      </div>
      <div className="mt-6 flex justify-end gap-2">
        <Button onClick={() => void finish(true)}>Save and open</Button>
        <Button look="solid" onClick={() => void finish(false)} title="Ctrl + Enter">Save</Button>
      </div>
    </Dialog>
  )
}

export function useCapture() {
  const [params, setParams] = useSearchParams()
  const asked = params.get('capture')
  const kind = asked === null ? null : (KINDS.find(([k]) => k === asked)?.[0] ?? 'note')
  return {
    kind,
    start: (k: CaptureKind = 'note') => setParams((p) => { p.set('capture', k); return p }),
    stop: () => setParams((p) => { p.delete('capture'); return p }, { replace: true }),
  }
}
