import { Trash2 } from 'lucide-react'
import { insert, update } from '@/data/repo'
import type { Achievement, JournalEntry } from '@/data/schema'
import { formatLong } from '@/lib/dates'
import { Button } from '@/ui/basics'
import { AutoTextarea, DateInput, Field, TitleInput } from '@/ui/fields'
import { toast } from '@/ui/toast'
import { textDoc } from '../actions'
import { Attachments, Block, Connections, Placement, SheetFooter, Tags } from '../parts'

export function AchievementSheet({ item, onClose }: { item: Achievement; onClose: () => void }) {
  const save = (patch: Partial<Achievement>) => void update('achievements', item.id, patch)
  const entity = { type: 'achievement', id: item.id } as const
  return (
    <>
      <TitleInput value={item.title} onSave={(title) => save({ title })} placeholder="What happened?" />
      <div className="mt-4 max-w-56"><Field label="Date">{(id) => <DateInput id={id} required value={item.date} onSave={(d) => { if (d) save({ date: d }) }} />}</Field></div>
      <Block title="The story"><AutoTextarea label="The story" minRows={4} value={item.description} onSave={(description) => save({ description })} placeholder="How it felt, who was there, what you want to remember" /></Block>
      <Attachments entity={entity} title="Photographs" />
      <Block title="Where it belongs"><Placement table="achievements" row={item} /><div className="mt-4"><Tags entity={entity} /></div></Block>
      <Connections entity={entity} />
      <SheetFooter entity={entity} what="Moment" row={item} onClose={onClose} />
    </>
  )
}

export function JournalSheet({ entry, onClose }: { entry: JournalEntry; onClose: () => void }) {
  const save = (patch: Partial<JournalEntry>) => void update('journal_entries', entry.id, patch)
  const entity = { type: 'journal', id: entry.id } as const
  const answer = (i: number, text: string) => save({ answers: entry.answers.map((a, k) => (k === i ? { ...a, answer: text } : a)) })
  const toNote = async (question: string, text: string) => {
    await insert('notes', { title: question, plain_text: text, content: textDoc(text), universe_id: entry.universe_id })
    toast('Copied into a new note.')
  }
  return (
    <>
      <p className="text-muted">{formatLong(entry.date)}</p>
      <TitleInput value={entry.title} onSave={(title) => save({ title })} placeholder={entry.kind === 'weekly' ? 'This week' : entry.kind === 'daily' ? 'Today' : 'A title, if you like'} />
      <div className="mt-6 grid gap-7">
        {entry.answers.map((a, i) => (
          <div key={i}>
            <div className="mb-2 flex items-end justify-between gap-3">
              <h3 className="font-display text-xl leading-snug">{a.question}</h3>
              <span className="flex">{a.answer.trim() ? <Button small look="ghost" onClick={() => void toNote(a.question, a.answer)}>Copy to note</Button> : <button type="button" aria-label={`Leave out: ${a.question}`} title="Leave this question out" className="grid size-9 place-items-center rounded-full text-muted hover:bg-sunken" onClick={() => save({ answers: entry.answers.filter((_, k) => k !== i) })}><Trash2 size={15} aria-hidden /></button>}</span>
            </div>
            <AutoTextarea label={a.question} minRows={2} value={a.answer} onSave={(t) => answer(i, t.slice(0, 50_000))} placeholder="Only if you feel like it" />
          </div>
        ))}
        <div>
          {entry.answers.length > 0 && <h3 className="mb-2 font-display text-xl">Anything else</h3>}
          <AutoTextarea label="Entry" minRows={entry.answers.length ? 3 : 10} value={entry.body} onSave={(body) => save({ body })} placeholder="Write freely" />
        </div>
      </div>
      <Block title="Details">
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Date">{(id) => <DateInput id={id} required value={entry.date} onSave={(d) => { if (d) save({ date: d }) }} />}</Field></div>
        <div className="mt-4"><Placement table="journal_entries" row={entry} /></div>
        <div className="mt-4"><Tags entity={entity} /></div>
      </Block>
      <Attachments entity={entity} />
      <SheetFooter entity={entity} what="Entry" row={entry} onClose={onClose} />
    </>
  )
}
