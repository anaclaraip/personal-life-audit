import { Square, Timer } from 'lucide-react'
import { db } from '@/data/db'
import { useNow, useRows } from '@/data/hooks'
import { insert, transact, update } from '@/data/repo'
import { formatDuration } from '@/lib/dates'
import { Button } from '@/ui/basics'

type Target = { universe_id: string | null; project_id?: string | null; task_id?: string | null; description?: string }

/** Only one timer runs at a time; starting another closes the first. */
export const startTimer = (target: Target) => transact(async () => {
  await stopTimer()
  await insert('time_entries', { ...target, started_at: new Date().toISOString() })
})
export async function stopTimer() {
  for (const t of await db.rows('time_entries').toArray()) if (!t.ended_at && !t.deleted_at) await update('time_entries', t.id, { ended_at: new Date().toISOString() })
}
export const useRunningTimer = () => useRows('time_entries')?.find((t) => !t.ended_at)

export function Elapsed({ since }: { since: string }) {
  const s = Math.max(0, Math.floor((useNow(1000) - Date.parse(since)) / 1000))
  const pad = (n: number) => String(n).padStart(2, '0')
  return <span className="tabular-nums">{Math.floor(s / 3600)}:{pad(Math.floor(s / 60) % 60)}:{pad(s % 60)}</span>
}

export function TimerButton({ universe_id, project_id = null, task_id = null }: Target) {
  const running = useRunningTimer()
  const mine = running && (task_id ? running.task_id === task_id : project_id ? running.project_id === project_id : running.universe_id === universe_id)
  const total = (useRows('time_entries') ?? []).filter((t) => t.ended_at && task_id && t.task_id === task_id).reduce((s, t) => s + Date.parse(t.ended_at!) - Date.parse(t.started_at), 0)
  return (
    <div className="flex items-center gap-3">
      {mine ? <Button small look="solid" icon={Square} onClick={() => void stopTimer()}>Stop <Elapsed since={running.started_at} /></Button>
        : <Button small icon={Timer} onClick={() => void startTimer({ universe_id, project_id, task_id })}>Start timer</Button>}
      {total > 0 && <span className="text-sm text-muted">{formatDuration(total)} recorded</span>}
    </div>
  )
}
