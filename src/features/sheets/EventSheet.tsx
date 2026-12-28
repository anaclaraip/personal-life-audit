import { update } from '@/data/repo'
import type { CalendarEvent } from '@/data/schema'
import { Segmented } from '@/ui/basics'
import { AutoTextarea, DateInput, Field, RecurrenceInput, TitleInput } from '@/ui/fields'
import { Attachments, Block, Connections, Placement, SheetFooter, Tags } from '../parts'

export function EventSheet({ event, onClose }: { event: CalendarEvent; onClose: () => void }) {
  const save = (patch: Partial<CalendarEvent>) => void update('events', event.id, patch)
  const entity = { type: 'event', id: event.id } as const
  return (
    <>
      <TitleInput value={event.title} onSave={(title) => save({ title })} placeholder="What is happening?" />
      <div className="mt-3"><Segmented label="Kind" value={event.kind} onChange={(kind) => save({ kind })} options={[{ value: 'event', label: 'Event' }, { value: 'deadline', label: 'Deadline' }, { value: 'reminder', label: 'Reminder' }]} /></div>
      <Block title="When">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Date">{(id) => <DateInput id={id} required value={event.start_date} onSave={(d) => { if (d) save({ start_date: d, ...(event.end_date && event.end_date < d ? { end_date: null } : {}) }) }} />}</Field>
          <Field label="Time (optional)">{(id) => <input id={id} type="time" className="control" value={event.start_time ?? ''} onChange={(e) => save({ start_time: e.target.value || null, ...(e.target.value ? {} : { end_time: null }) })} />}</Field>
          <Field label="Until date" error={event.end_date && event.end_date < event.start_date ? 'This is before the start.' : undefined}>{(id) => <DateInput id={id} value={event.end_date} onSave={(end_date) => save({ end_date })} />}</Field>
          <Field label="Until time">{(id) => <input id={id} type="time" className="control" disabled={!event.start_time} value={event.end_time ?? ''} onChange={(e) => save({ end_time: e.target.value || null })} />}</Field>
        </div>
        <div className="mt-4"><RecurrenceInput value={event.recurrence} onChange={(recurrence) => save({ recurrence })} /></div>
        {event.kind === 'reminder' && <p className="mt-3 text-sm text-muted">Reminders with a time can notify you while the app is open or in the background. Switch this on in Settings.</p>}
      </Block>
      <Block title="Details"><AutoTextarea label="Details" value={event.description} onSave={(description) => save({ description })} placeholder="Place, people, what to bring" /></Block>
      <Block title="Where it lives"><Placement table="events" row={event} onDimension={(dimension) => save({ dimension })} /><div className="mt-4"><Tags entity={entity} /></div></Block>
      <Connections entity={entity} />
      <Attachments entity={entity} />
      <SheetFooter entity={entity} what="Event" row={event} onClose={onClose} />
    </>
  )
}
