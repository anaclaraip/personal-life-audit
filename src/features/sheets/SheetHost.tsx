import { lazy, Suspense, useEffect, useRef } from 'react'
import { useRow } from '@/data/hooks'
import { ENTITY_TABLE, type Achievement, type CalendarEvent, type Goal, type JournalEntry, type Metric, type Note, type Project, type Task, type TableName } from '@/data/schema'
import { Loading, UniverseScope } from '@/ui/basics'
import { Dialog } from '@/ui/dialog'
import { discardIfEmpty } from '../actions'
import { useSheet, type SheetType } from '../sheet'
import { EventSheet } from './EventSheet'
import { GoalSheet } from './GoalSheet'
import { MetricSheet } from './MetricSheet'
import { AchievementSheet, JournalSheet } from './MomentSheets'
import { ProjectSheet } from './ProjectSheet'
import { TaskSheet } from './TaskSheet'

const NoteSheet = lazy(() => import('./NoteSheet').then((m) => ({ default: m.NoteSheet })))
const NAMES: Record<SheetType, string> = { goal: 'Goal', project: 'Project', task: 'Task', note: 'Note', event: 'Event', achievement: 'Moment', journal: 'Journal entry', metric: 'Metric' }

/** Shows whichever item the address points at. */
export function SheetHost() {
  const { current, close } = useSheet()
  const previous = useRef(current)
  useEffect(() => {
    const p = previous.current
    if (p && p.id !== current?.id && p.type !== 'metric') void discardIfEmpty(p.type, p.id)
    previous.current = current
  }, [current?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!current) return null
  return <OpenSheet key={current.id} {...current} onClose={close} />
}

function OpenSheet({ type, id, onClose }: { type: SheetType; id: string; onClose: () => void }) {
  const table: TableName = type === 'metric' ? 'metrics' : ENTITY_TABLE[type]
  const row = useRow(table, id)
  const universe = useRow('universes', row && 'universe_id' in row ? row.universe_id : null)
  const body = () => {
    switch (type) {
      case 'goal': return <GoalSheet goal={row as Goal} onClose={onClose} />
      case 'project': return <ProjectSheet project={row as Project} onClose={onClose} />
      case 'task': return <TaskSheet task={row as Task} onClose={onClose} />
      case 'note': return <NoteSheet note={row as Note} onClose={onClose} />
      case 'event': return <EventSheet event={row as CalendarEvent} onClose={onClose} />
      case 'achievement': return <AchievementSheet item={row as Achievement} onClose={onClose} />
      case 'journal': return <JournalSheet entry={row as JournalEntry} onClose={onClose} />
      case 'metric': return <MetricSheet metric={row as Metric} onClose={onClose} />
    }
  }
  return (
    <Dialog side hideTitle wide={type === 'note' || type === 'journal'} title={NAMES[type]} onClose={onClose}>
      <UniverseScope color={universe?.color ?? '#A9A1DE'}>
        {row === undefined ? <Loading /> : row === null ? <p className="py-8 text-muted">This is no longer here. If you deleted it, you can bring it back from the trash in Settings.</p> : <Suspense fallback={<Loading />}>{body()}</Suspense>}
      </UniverseScope>
    </Dialog>
  )
}
