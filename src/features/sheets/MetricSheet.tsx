import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useRows } from '@/data/hooks'
import { archive, insert, unarchive, update } from '@/data/repo'
import type { Metric } from '@/data/schema'
import { formatDay, today } from '@/lib/dates'
import { parseAmount } from '@/lib/money'
import { Button, IconButton } from '@/ui/basics'
import { AutoInput, DateInput, Field, NumberInput, Select, TitleInput } from '@/ui/fields'
import { removeWithUndo } from '@/ui/toast'
import { MetricChart } from '../metrics'
import { Block, Placement } from '../parts'

export function MetricSheet({ metric, onClose }: { metric: Metric; onClose: () => void }) {
  const entries = (useRows('metric_entries') ?? []).filter((e) => e.metric_id === metric.id).sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at))
  const [shown, setShown] = useState(20)
  const save = (patch: Partial<Metric>) => void update('metrics', metric.id, patch)
  return (
    <>
      <TitleInput label="Name" value={metric.name} onSave={(name) => save({ name })} placeholder="What are you following?" />
      <div className="card mt-4 p-5"><MetricChart metric={metric} entries={entries} /></div>
      <Block title="Record a value"><EntryForm metric={metric} /></Block>
      <Block title="History">
        {!entries.length && <p className="text-muted">Values you record will be listed here, and you can correct them at any time.</p>}
        <ul className="grid gap-1">
          {entries.slice(0, shown).map((e) => (
            <li key={e.id} className="grid grid-cols-[auto_6.5rem_1fr_auto] items-center gap-2 rounded-xl bg-surface px-2 py-1">
              <span className="px-1 text-sm text-muted">{formatDay(e.date)}</span>
              <NumberInput label={`Value on ${formatDay(e.date)}`} value={e.value} onSave={(v) => update('metric_entries', e.id, { value: v ?? 0 })} className="py-1" />
              <AutoInput label="Note" placeholder="Note" value={e.note} onSave={(note) => update('metric_entries', e.id, { note })} className="quiet px-2 py-1.5" />
              <IconButton label="Delete value" icon={Trash2} size={16} onClick={() => void removeWithUndo('metric_entries', e.id, 'Value')} />
            </li>
          ))}
        </ul>
        {entries.length > shown && <Button small className="mt-3" onClick={() => setShown(shown + 50)}>Show more</Button>}
      </Block>
      <Block title="Settings">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Unit">{(id) => <AutoInput id={id} maxLength={20} value={metric.unit} onSave={(unit) => save({ unit })} placeholder="kg, h, km" />}</Field>
          <Field label="Reference value (optional)">{(id) => <NumberInput id={id} allowEmpty value={metric.target_value} onSave={(target_value) => save({ target_value })} />}</Field>
          <Field label="For each period, show" className="sm:col-span-2">{(id) => (
            <Select id={id} value={metric.aggregation} onChange={(e) => save({ aggregation: e.target.value as Metric['aggregation'] })}>
              <option value="latest">The latest value (weight, balance, grade)</option><option value="sum">The total (workouts, kilometres, hours)</option><option value="average">The average (sleep, mood)</option>
            </Select>
          )}</Field>
        </div>
        <div className="mt-4"><Placement table="metrics" row={metric} onDimension={(dimension) => save({ dimension })} /></div>
      </Block>
      <footer className="mt-9 flex justify-end gap-2 border-t border-line pt-4">
        <Button small look="ghost" onClick={() => { void (metric.archived_at ? unarchive : archive)('metrics', metric.id); onClose() }}>{metric.archived_at ? 'Unarchive' : 'Archive'}</Button>
        <Button small look="danger" icon={Trash2} onClick={() => { onClose(); void removeWithUndo('metrics', metric.id, 'Metric') }}>Delete</Button>
      </footer>
    </>
  )
}

export function EntryForm({ metric }: { metric: Metric }) {
  const [value, setValue] = useState(''), [date, setDate] = useState(today()), [error, setError] = useState('')
  return (
    <form className="flex flex-wrap items-start gap-2" onSubmit={async (e) => {
      e.preventDefault()
      const n = parseAmount(value)
      if (n === null) return setError('Enter a number, for example 7.5.')
      await insert('metric_entries', { metric_id: metric.id, value: n, date })
      setValue(''); setError('')
    }}>
      <div className="min-w-28 flex-1"><input inputMode="decimal" aria-label={`Value${metric.unit ? ` in ${metric.unit}` : ''}`} placeholder={metric.unit || 'Value'} value={value} onChange={(e) => { setValue(e.target.value); setError('') }} className="control" />{error && <p role="alert" className="mt-1 text-sm text-danger">{error}</p>}</div>
      <div className="w-40"><DateInput label="Date" required value={date} onSave={(d) => setDate(d ?? today())} /></div>
      <Button type="submit" look="solid">Record</Button>
    </form>
  )
}
