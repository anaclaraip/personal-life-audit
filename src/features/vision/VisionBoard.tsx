import { ArrowLeft, ArrowRight, ExternalLink, ImagePlus, Link2, Pencil, Quote, Shapes, Target, Type } from 'lucide-react'
import { lazy, Suspense, useRef, useState } from 'react'
import { db } from '@/data/db'
import { attachFile } from '@/data/files'
import { byOrder, useRow, useRows } from '@/data/hooks'
import { insert, transact, update } from '@/data/repo'
import { type Board, type BoardElement, type NewRow } from '@/data/schema'
import { INK } from '@/lib/color'
import { formatRelative } from '@/lib/dates'
import { goalProgress } from '@/lib/progress'
import { hostOf, safeUrl } from '@/lib/url'
import { Button, cx, Empty, IconButton, Loading, ProgressBar, Segmented } from '@/ui/basics'
import { Dialog } from '@/ui/dialog'
import { ColorPicker, Field } from '@/ui/fields'
import { removeWithUndo, toast } from '@/ui/toast'
import { ItemPicker, StoredImage, useLinkables } from '../parts'
import { useSheet, type SheetType } from '../sheet'

const Canvas = lazy(() => import('./Canvas'))

export function VisionBoard({ universeId }: { universeId: string | null }) {
  const boards = useRows('boards')
  const board = boards?.filter((b) => b.universe_id === universeId).sort(byOrder)[0]
  if (!boards) return <Loading />
  if (!board) return (
    <Empty action={<Button small look="universe" onClick={() => void insert('boards', { universe_id: universeId, title: universeId ? 'Vision board' : 'Life vision board' })}>Start a board</Button>}>
      Gather pictures, words and colours that show where you would like to go. Arrange them freely or as a tidy moodboard.
    </Empty>
  )
  return <BoardView key={board.id} board={board} />
}

export type NewElement = Omit<NewRow<'board_elements'>, 'board_id' | 'mode' | 'sort_order'>

export async function addElement(board: Board, value: NewElement, file?: File): Promise<string> {
  return transact(async () => {
    const el = await insert('board_elements', { ...value, board_id: board.id, mode: board.mode, sort_order: Date.now() })
    if (file) await update('board_elements', el.id, { attachment_id: (await attachFile(file, { type: 'board_element', id: el.id })).id })
    return el.id
  })
}

function BoardView({ board }: { board: Board }) {
  const elements = (useRows('board_elements') ?? []).filter((e) => e.board_id === board.id && e.mode === board.mode).sort(byOrder)
  return (
    <div>
      <div className="mb-3"><Segmented label="Board style" value={board.mode} onChange={(mode) => void update('boards', board.id, { mode })} options={[{ value: 'freeform', label: 'Free canvas' }, { value: 'moodboard', label: 'Moodboard' }]} /></div>
      {board.mode === 'freeform' ? <Suspense fallback={<Loading label="Opening the canvas" />}><Canvas board={board} elements={elements} /></Suspense> : <Moodboard board={board} elements={elements} />}
    </div>
  )
}

/** Buttons shared by both board styles. */
export function AddBar({ onAdd, shapes }: { onAdd: (value: NewElement, file?: File) => void; shapes?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const [linking, setLinking] = useState(false), [picking, setPicking] = useState(false)
  return (
    <div className="flex flex-wrap gap-1.5">
      <Button small icon={ImagePlus} onClick={() => input.current?.click()}>Images</Button>
      <input ref={input} type="file" accept="image/*" multiple hidden aria-label="Choose images" onChange={(e) => { for (const f of e.target.files ?? []) onAdd({ kind: 'image' }, f); e.target.value = '' }} />
      <Button small icon={Type} onClick={() => onAdd({ kind: 'text', text: '', width: 220, height: 90 })}>Text</Button>
      <Button small icon={Quote} onClick={() => onAdd({ kind: 'quote', text: '', width: 300, height: 130 })}>Quote</Button>
      {shapes && <Button small icon={Shapes} onClick={() => onAdd({ kind: 'shape', color: '#C79BE8', width: 160, height: 160 })}>Shape</Button>}
      <Button small icon={Link2} onClick={() => setLinking(true)}>Link</Button>
      <Button small icon={Target} onClick={() => setPicking(true)}>Goal, note or project</Button>
      {linking && <LinkForm onClose={() => setLinking(false)} onSave={(url, text) => onAdd({ kind: 'link', url, text, width: 240, height: 84 })} />}
      {picking && <ItemPicker title="Add to the board" onClose={() => setPicking(false)} onPick={(i) => { onAdd({ kind: 'item', linked_type: i.type, linked_id: i.id, width: 240, height: 96 }); setPicking(false) }} />}
    </div>
  )
}

function LinkForm({ onSave, onClose }: { onSave: (url: string, text: string) => void; onClose: () => void }) {
  const [url, setUrl] = useState(''), [text, setText] = useState(''), [error, setError] = useState('')
  return (
    <Dialog title="Add a link" onClose={onClose}>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const safe = safeUrl(url); if (!safe) return setError('That does not look like a web address.'); onSave(safe, text.trim()); onClose() }}>
        <Field label="Web address" error={error}>{(id) => <input id={id} autoFocus value={url} onChange={(e) => { setUrl(e.target.value); setError('') }} placeholder="example.com" className="control" />}</Field>
        <Field label="Label (optional)">{(id) => <input id={id} value={text} maxLength={200} onChange={(e) => setText(e.target.value)} className="control" />}</Field>
        <Button type="submit" look="solid" className="justify-self-end">Add</Button>
      </form>
    </Dialog>
  )
}

export function useLinkedTitle(e: BoardElement) {
  const items = useLinkables()
  return e.linked_id ? (items.find((i) => i.id === e.linked_id)?.title ?? 'No longer here') : null
}

/* ---------- Moodboard ---------- */

function Moodboard({ board, elements }: { board: Board; elements: BoardElement[] }) {
  const [editing, setEditing] = useState<string | null>(null)
  const current = elements.find((e) => e.id === editing)
  const add = async (value: NewElement, file?: File) => {
    try { const id = await addElement(board, value, file); if (value.kind === 'text' || value.kind === 'quote') setEditing(id) } catch (e) { toast((e as Error).message) }
  }
  const swap = async (i: number, d: number) => {
    const a = elements[i]!, b = elements[i + d]
    if (b) await transact(async () => { await update('board_elements', a.id, { sort_order: b.sort_order }); await update('board_elements', b.id, { sort_order: a.sort_order }) })
  }
  return (
    <div>
      <AddBar onAdd={(v, f) => void add(v, f)} />
      {!elements.length && <p className="mt-5 text-muted">Add an image, a few words or one of your goals to begin.</p>}
      <ul className="mt-5 columns-1 gap-4 min-[480px]:columns-2 lg:columns-3">
        {elements.map((e, i) => (
          <li key={e.id} className="group relative mb-4 break-inside-avoid">
            <MoodCard element={e} />
            <div className="mt-1 flex justify-end sm:absolute sm:right-2 sm:top-2 sm:mt-0 sm:rounded-full sm:bg-surface sm:opacity-0 sm:shadow-card sm:transition sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
              <IconButton label="Move earlier" icon={ArrowLeft} size={16} disabled={i === 0} onClick={() => void swap(i, -1)} />
              <IconButton label="Move later" icon={ArrowRight} size={16} disabled={i === elements.length - 1} onClick={() => void swap(i, 1)} />
              <IconButton label="Edit card" icon={Pencil} size={16} onClick={() => setEditing(e.id)} />
            </div>
          </li>
        ))}
      </ul>
      {current && <ElementDialog element={current} onClose={() => setEditing(null)} />}
    </div>
  )
}

function MoodCard({ element: e }: { element: BoardElement }) {
  const { open } = useSheet()
  const title = useLinkedTitle(e)
  const paint = e.color ? { background: e.color, color: INK } : undefined
  const linked = e.kind !== 'item' && title && <button type="button" onClick={() => open(e.linked_type as SheetType, e.linked_id!)} className="mt-3 inline-flex min-h-9 items-center gap-2 text-sm font-medium underline underline-offset-4"><Target size={15} aria-hidden />{title}</button>
  if (e.kind === 'image') return <figure className="card overflow-hidden" style={paint}>{e.attachment_id && <StoredImage id={e.attachment_id} alt={e.text} className="w-full" />}{(e.text || linked) && <figcaption className="px-4 py-3">{e.text}{linked && <div>{linked}</div>}</figcaption>}</figure>
  if (e.kind === 'item') return <div className="card p-5" style={paint}><ItemCard element={e} title={title} /></div>
  if (e.kind === 'link') { const url = safeUrl(e.url); return <div className="card p-5" style={paint}>{url && <a href={url} target="_blank" rel="noopener noreferrer" className="flex items-start gap-3 font-medium underline underline-offset-4"><ExternalLink size={18} aria-hidden className="mt-1 shrink-0" /><span className="min-w-0 wrap-anywhere">{e.text || hostOf(url)}</span></a>}{linked}</div> }
  return <div className={cx('card p-6', e.kind === 'quote' && 'font-display text-2xl leading-snug')} style={paint}><p className="whitespace-pre-line wrap-anywhere">{e.kind === 'quote' && e.text ? `“${e.text}”` : e.text || <span className="opacity-60">Empty card</span>}</p>{linked && <div className="font-sans">{linked}</div>}</div>
}

/** A living card: shows the goal, milestone, project or note as it is now. */
function ItemCard({ element: e, title }: { element: BoardElement; title: string | null }) {
  const { open } = useSheet()
  const goal = useRow('goals', e.linked_type === 'goal' ? e.linked_id : null)
  const next = (useRows('milestones') ?? []).filter((m) => m.goal_id === goal?.id && !m.completed_at).sort(byOrder)[0]
  return (
    <button type="button" className="block w-full text-left" onClick={() => open(e.linked_type as SheetType, e.linked_id!)}>
      <span className="block font-display text-xl leading-snug hover:underline">{title}</span>
      {goal && <span className="mt-3 block"><ProgressBar value={goalProgress(goal)} label="Progress" /></span>}
      {next && <span className="mt-2 block text-sm opacity-80">Next milestone: {next.title}{next.due_date && `, ${formatRelative(next.due_date)}`}</span>}
    </button>
  )
}

export function ElementDialog({ element: e, onClose }: { element: BoardElement; onClose: () => void }) {
  const [text, setText] = useState(e.text), [picking, setPicking] = useState(false)
  const title = useLinkedTitle(e)
  const save = async () => { if (text !== e.text) await update('board_elements', e.id, { text }) }
  const close = async () => { await save(); onClose() }
  return (
    <Dialog title={{ image: 'Image', text: 'Text', quote: 'Quote', shape: 'Shape', link: 'Link', item: 'Card' }[e.kind]} onClose={() => void close()}>
      <div className="grid gap-5">
        {e.kind !== 'item' && <Field label={e.kind === 'image' ? 'Caption and description' : e.kind === 'link' ? 'Label' : 'Words'}>{(id) => <textarea id={id} autoFocus rows={e.kind === 'image' || e.kind === 'link' ? 2 : 5} value={text} onChange={(x) => setText(x.target.value)} className="control" />}</Field>}
        <div><p className="mb-2 text-sm font-medium">Colour</p><ColorPicker label="Colour" allowNone={e.kind !== 'shape'} value={e.color} onChange={(color) => void update('board_elements', e.id, { color })} /></div>
        {e.kind !== 'item' && (
          <div>
            <p className="mb-2 text-sm font-medium">Connected to</p>
            {title ? <div className="flex items-center gap-2"><span className="min-w-0 flex-1 truncate">{title}</span><Button small onClick={() => void update('board_elements', e.id, { linked_type: null, linked_id: null })}>Disconnect</Button></div>
              : <Button small icon={Target} onClick={() => setPicking(true)}>Connect to a goal, project or note</Button>}
          </div>
        )}
      </div>
      <div className="mt-7 flex justify-between"><Button look="danger" onClick={() => { onClose(); void removeWithUndo('board_elements', e.id, 'Card') }}>Delete</Button><Button look="solid" onClick={() => void close()}>Done</Button></div>
      {picking && <ItemPicker onClose={() => setPicking(false)} onPick={(i) => { void update('board_elements', e.id, { linked_type: i.type, linked_id: i.id }); setPicking(false) }} />}
    </Dialog>
  )
}

/** Same element again, slightly offset, with its own copy of any image. */
export async function duplicateElement(e: BoardElement) {
  const { id, created_at, updated_at, attachment_id, ...rest } = e
  void created_at; void updated_at
  const copy = await insert('board_elements', { ...rest, x: e.x + 24, y: e.y + 24, sort_order: Date.now() })
  const source = attachment_id ? await db.rows('attachments').get(attachment_id) : undefined
  const blob = attachment_id ? await db.blobs.get(attachment_id) : undefined
  if (source && blob) {
    const a = await attachFile(new File([blob.blob], source.name, { type: source.mime_type }), { type: 'board_element', id: copy.id })
    await update('board_elements', copy.id, { attachment_id: a.id })
  }
  void id
  return copy.id
}
