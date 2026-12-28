import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useAttachments, usePreferences, useRows, useUniverses } from '@/data/hooks'
import { isImage } from '@/data/files'
import { db } from '@/data/db'
import { insert } from '@/data/repo'
import { DEFAULT_DAILY, DEFAULT_WEEKLY, PREFERENCES_ID, type Achievement, type JournalEntry } from '@/data/schema'
import { formatLong, formatMonth, formatShort, addDays, startOfWeek, today } from '@/lib/dates'
import { Button, Dot, Empty } from '@/ui/basics'
import { StoredImage } from './parts'
import { useSheet } from './sheet'

/* ---------- Timeline ---------- */

export function Timeline({ universeId }: { universeId?: string }) {
  const { open } = useSheet()
  const all = useRows('achievements'), universes = useUniverses({ archived: true }) ?? []
  const list = (all ?? []).filter((a) => !universeId || a.universe_id === universeId).sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at))
  const years = [...new Set(list.map((a) => a.date.slice(0, 4)))]
  const add = async () => open('achievement', (await insert('achievements', { date: today(), universe_id: universeId ?? null })).id)
  return (
    <div>
      <Button small icon={Plus} onClick={() => void add()}>Moment</Button>
      {all && !list.length && <div className="mt-4"><Empty>A finished semester, a first day at work, a trip, something you made. Goals and milestones you reach can be added here too.</Empty></div>}
      {years.map((y) => (
        <section key={y} className="mt-8">
          <h3 className="font-display text-3xl">{y}</h3>
          <ol className="relative mt-4 ml-2 grid gap-6 border-l-2 border-line pb-2">
            {list.filter((a) => a.date.startsWith(y)).map((a) => {
              const u = universes.find((x) => x.id === a.universe_id)
              return <Moment key={a.id} item={a} color={u?.color ?? '#A5A1AF'} universe={universeId ? undefined : u?.name} onOpen={() => open('achievement', a.id)} />
            })}
          </ol>
        </section>
      ))}
    </div>
  )
}

function Moment({ item, color, universe, onOpen }: { item: Achievement; color: string; universe?: string; onOpen: () => void }) {
  const images = useAttachments(item.id)?.filter((f) => isImage(f.mime_type)) ?? []
  return (
    <li className="relative pl-7">
      <span aria-hidden className="absolute -left-[11px] top-5 size-5 rounded-full border-4 border-page" style={{ background: color }} />
      <button type="button" onClick={onOpen} className="card block w-full overflow-hidden text-left transition hover:shadow-lift">
        {images.length > 0 && <span className={`grid gap-0.5 ${images.length > 1 ? 'grid-cols-2' : ''}`}>{images.slice(0, 4).map((f) => <StoredImage key={f.id} id={f.id} alt="" className={`w-full object-cover ${images.length > 1 ? 'h-40' : 'max-h-96'}`} />)}</span>}
        <span className="block p-5">
          <span className="text-sm text-muted">{formatShort(item.date)}{universe && `, ${universe}`}</span>
          <span className="mt-1 block font-display text-2xl leading-snug wrap-anywhere">{item.title || 'Untitled'}</span>
          {item.description && <span className="mt-2 line-clamp-4 block max-w-[65ch] whitespace-pre-line">{item.description}</span>}
        </span>
      </button>
    </li>
  )
}

/* ---------- Journal ---------- */

export async function startEntry(kind: JournalEntry['kind'], universe_id: string | null = null): Promise<string> {
  const prefs = await db.rows('preferences').get(PREFERENCES_ID)
  const questions = kind === 'weekly' ? (prefs?.weekly_questions ?? DEFAULT_WEEKLY) : (prefs?.daily_questions ?? DEFAULT_DAILY)
  const date = kind === 'weekly' ? startOfWeek(today(), prefs?.week_starts_on ?? 1) : today()
  // Coming back to today's or this week's reflection continues it.
  if (kind !== 'free') {
    const existing = (await db.rows('journal_entries').toArray()).find((e) => !e.deleted_at && e.kind === kind && e.date === date && e.universe_id === universe_id)
    if (existing) return existing.id
  }
  return (await insert('journal_entries', { kind, date, universe_id, answers: kind === 'free' ? [] : questions.map((question) => ({ question, answer: '' })) })).id
}

export function Journal({ universeId }: { universeId?: string }) {
  const { open } = useSheet()
  const prefs = usePreferences()
  const [shown, setShown] = useState(30)
  const all = useRows('journal_entries'), universes = useUniverses({ archived: true }) ?? []
  const list = (all ?? []).filter((e) => !universeId || e.universe_id === universeId).sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at))
  const start = async (kind: JournalEntry['kind']) => open('journal', await startEntry(kind, universeId ?? null))
  const visible = list.slice(0, shown)
  const months = [...new Set(visible.map((e) => e.date.slice(0, 7)))]
  const text = (e: JournalEntry) => [e.body, ...e.answers.map((a) => a.answer)].filter((t) => t.trim()).join('\n')
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <Button small look="universe" onClick={() => void start('free')}>Write freely</Button>
        {prefs.features.reviews && <><Button small onClick={() => void start('daily')}>Look back on today</Button><Button small onClick={() => void start('weekly')}>Look back on this week</Button></>}
      </div>
      {all && !list.length && <div className="mt-4"><Empty>Write as often or as rarely as you like. There is nothing to keep up with.</Empty></div>}
      {months.map((m) => (
        <section key={m} className="mt-8">
          <h3 className="mb-3 font-display text-2xl">{formatMonth(`${m}-01`)}</h3>
          <ul className="grid gap-3">
            {visible.filter((e) => e.date.startsWith(m)).map((e) => {
              const u = universes.find((x) => x.id === e.universe_id)
              return (
                <li key={e.id}><button type="button" onClick={() => open('journal', e.id)} className="card block w-full p-5 text-left transition hover:shadow-lift">
                  <span className="flex flex-wrap items-center gap-2 text-sm text-muted">{e.kind === 'weekly' ? `Week of ${formatShort(e.date)} to ${formatShort(addDays(e.date, 6))}` : formatLong(e.date)}{u && !universeId && <><Dot color={u.color} />{u.name}</>}</span>
                  {e.title && <span className="mt-1 block font-display text-xl">{e.title}</span>}
                  <span className="mt-1.5 line-clamp-3 block max-w-[70ch] whitespace-pre-line">{text(e) || 'Nothing written yet'}</span>
                </button></li>
              )
            })}
          </ul>
        </section>
      ))}
      {list.length > shown && <Button small className="mt-4" onClick={() => setShown(shown + 30)}>Show earlier entries</Button>}
    </div>
  )
}
