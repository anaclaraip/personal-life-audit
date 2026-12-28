import { Archive, ArchiveRestore, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { attachFile } from '@/data/files'
import { useUniverses } from '@/data/hooks'
import { DEFAULT_SECTIONS, PRESETS } from '@/data/presets'
import { archive, insert, unarchive, update } from '@/data/repo'
import type { Universe } from '@/data/schema'
import { inkOn, PALETTE } from '@/lib/color'
import { Button, Chip, cx } from '@/ui/basics'
import { Dialog } from '@/ui/dialog'
import { ColorPicker, Field, Toggle } from '@/ui/fields'
import { UNIVERSE_ICONS, UniverseIcon } from '@/ui/icons'
import { removeWithUndo, toast } from '@/ui/toast'
import { BubbleArt } from './bubble'
import { StoredImage } from './parts'
import { createSections } from './sections/Sections'

const PATTERNS = [['crescent', 'Crescent'], ['rings', 'Rings'], ['dots', 'Craters'], ['plain', 'Plain']] as const

export function UniverseEditor({ universe, onClose }: { universe?: Universe; onClose: () => void }) {
  const navigate = useNavigate()
  const existing = useUniverses({ archived: true }) ?? []
  const [form, setForm] = useState(() => ({
    name: universe?.name ?? '', description: universe?.description ?? '', color: universe?.color ?? PALETTE[existing.length % PALETTE.length]!, icon: universe?.icon ?? 'sparkles',
    pattern: universe?.pattern ?? ('crescent' as Universe['pattern']), size: universe?.size ?? 1, show_progress: universe?.show_progress ?? true, preset: universe?.preset ?? null, cover_attachment_id: universe?.cover_attachment_id ?? null,
  }))
  const [error, setError] = useState(''), [deleting, setDeleting] = useState(false)
  const cover = useRef<HTMLInputElement>(null)
  const set = (p: Partial<typeof form>) => setForm((f) => ({ ...f, ...p }))
  const unused = PRESETS.filter((p) => !existing.some((u) => u.preset === p.key))

  const save = async () => {
    if (!form.name.trim()) return setError('Give this universe a name.')
    if (universe) await update('universes', universe.id, form)
    else {
      const made = await insert('universes', { ...form, sort_order: Date.now() })
      await createSections(made.id, PRESETS.find((p) => p.key === form.preset)?.sections ?? DEFAULT_SECTIONS)
      navigate(`/u/${made.id}`)
    }
    onClose()
  }
  const remove = async (withContents: boolean) => { navigate('/'); onClose(); await removeWithUndo('universes', universe!.id, form.name, { withContents }) }

  if (deleting) return (
    <Dialog title={`Delete ${universe!.name}?`} onClose={() => setDeleting(false)}>
      <p className="text-muted">Its goals, notes, tasks and other items can wait in your Inbox, or go with it. Either way, the trash in Settings keeps what you delete until you empty it.</p>
      <div className="mt-6 grid gap-2"><Button look="solid" onClick={() => void remove(false)}>Delete it, keep its contents in the Inbox</Button><Button onClick={() => void remove(true)}>Delete it and everything inside</Button><Button look="ghost" onClick={() => setDeleting(false)}>Cancel</Button></div>
    </Dialog>
  )
  return (
    <Dialog title={universe ? 'Edit universe' : 'New universe'} onClose={onClose}>
      <form className="grid gap-6" onSubmit={(e) => { e.preventDefault(); void save() }}>
        <div className="relative mx-auto grid size-36 place-items-center overflow-hidden rounded-full p-4 text-center" style={{ background: form.color, color: inkOn(form.color) }}>
          <BubbleArt pattern={form.pattern} /><span className="relative grid justify-items-center gap-1"><UniverseIcon name={form.icon} size={30} /><span className="line-clamp-3 font-display leading-tight wrap-anywhere">{form.name || 'Name'}</span></span>
        </div>
        {!universe && unused.length > 0 && <div><p className="mb-2 text-sm font-medium">Start from a suggestion, or make your own</p><div className="flex flex-wrap gap-1.5">{unused.map((p) => <Chip key={p.key} active={form.preset === p.key} onClick={() => { setError(''); set(form.preset === p.key ? { preset: null } : { preset: p.key, name: p.name, color: p.color, icon: p.icon }) }}>{p.name}</Chip>)}</div></div>}
        <Field label="Name" error={error}>{(id) => <input id={id} maxLength={60} value={form.name} onChange={(e) => { set({ name: e.target.value }); setError('') }} className="control" />}</Field>
        <div><p className="mb-2 text-sm font-medium">Colour</p><ColorPicker label="Universe colour" value={form.color} onChange={(c) => { if (c) set({ color: c }) }} /></div>
        <div><p className="mb-2 text-sm font-medium">Symbol</p><div role="group" aria-label="Symbol" className="flex flex-wrap gap-1">{Object.keys(UNIVERSE_ICONS).map((i) => <button key={i} type="button" aria-label={i.replace(/-/g, ' ')} aria-pressed={form.icon === i} onClick={() => set({ icon: i })} className={cx('grid size-10 place-items-center rounded-full', form.icon === i ? 'bg-ink text-page' : 'hover:bg-sunken')}><UniverseIcon name={i} size={19} /></button>)}</div></div>
        <div><p className="mb-2 text-sm font-medium">Surface</p><div className="flex flex-wrap gap-1.5">{PATTERNS.map(([v, l]) => <Chip key={v} active={form.pattern === v} onClick={() => set({ pattern: v })}>{l}</Chip>)}</div></div>
        <Field label="Size on the map">{(id) => <input id={id} type="range" min={0.6} max={1.6} step={0.1} value={form.size} onChange={(e) => set({ size: Number(e.target.value) })} className="h-9 w-full accent-(--ink)" />}</Field>
        <Field label="Description (optional)">{(id) => <textarea id={id} rows={2} maxLength={1000} value={form.description} onChange={(e) => set({ description: e.target.value })} className="control" />}</Field>
        {universe && (
          <div><p className="mb-2 text-sm font-medium">Cover picture</p>
            {form.cover_attachment_id && <StoredImage id={form.cover_attachment_id} alt="Current cover" className="mb-2 h-28 w-full rounded-2xl object-cover" />}
            <Button small onClick={() => cover.current?.click()}>{form.cover_attachment_id ? 'Replace' : 'Choose a picture'}</Button>{form.cover_attachment_id && <Button small look="ghost" onClick={() => set({ cover_attachment_id: null })}>Remove</Button>}
            <input ref={cover} type="file" accept="image/*" hidden aria-label="Cover picture" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) try { set({ cover_attachment_id: (await attachFile(f, { type: 'universe', id: universe.id })).id }) } catch (x) { toast((x as Error).message) } }} />
          </div>
        )}
        <Toggle label="Show goal progress as a ring" hint="A quiet line around the bubble, only when it has goals." checked={form.show_progress} onChange={(show_progress) => set({ show_progress })} />
        <div className="flex flex-wrap justify-end gap-2">
          {universe && <span className="mr-auto flex"><Button look="ghost" icon={universe.archived_at ? ArchiveRestore : Archive} onClick={() => { void (universe.archived_at ? unarchive : archive)('universes', universe.id); onClose(); if (!universe.archived_at) { navigate('/'); toast(`${universe.name} archived. It is in Settings if you want it back.`, { label: 'Undo', run: () => unarchive('universes', universe.id) }) } }}>{universe.archived_at ? 'Unarchive' : 'Archive'}</Button><Button look="danger" icon={Trash2} onClick={() => setDeleting(true)}>Delete</Button></span>}
          <Button type="submit" look="solid">{universe ? 'Save' : 'Create'}</Button>
        </div>
      </form>
    </Dialog>
  )
}
