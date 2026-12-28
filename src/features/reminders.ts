import { db } from '@/data/db'
import { today } from '@/lib/dates'
import { occurrences } from '@/lib/recurrence'

const KEY = 'plu:notified'
export const remindersOn = () => localStorage.getItem('plu:reminders') === '1' && 'Notification' in window && Notification.permission === 'granted'

export async function enableReminders(): Promise<boolean> {
  if (!('Notification' in window) || (await Notification.requestPermission()) !== 'granted') return false
  localStorage.setItem('plu:reminders', '1')
  return true
}
export const disableReminders = () => localStorage.removeItem('plu:reminders')

/** Shows reminders that came due in the last hour. Runs while the app is open; browsers do not let a closed web app wake itself without a push server. */
async function check() {
  if (!remindersOn()) return
  const now = new Date(), day = today(), minutes = now.getHours() * 60 + now.getMinutes()
  const seen = new Set<string>((JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]).filter((k) => k.endsWith(day)))
  for (const e of await db.rows('events').toArray()) {
    if (e.kind !== 'reminder' || !e.start_time || e.deleted_at || e.archived_at || !occurrences(e.start_date, e.recurrence, day, day).length) continue
    const [h, m] = e.start_time.split(':').map(Number), at = h! * 60 + m!, key = `${e.id}:${e.start_time}:${day}`
    if (at > minutes || minutes - at > 60 || seen.has(key)) continue
    seen.add(key)
    const options = { body: e.description || undefined, icon: '/icon-192.png', tag: key }
    const worker = await navigator.serviceWorker?.getRegistration()
    if (worker) await worker.showNotification(e.title || 'Reminder', options)
    else new Notification(e.title || 'Reminder', options)
  }
  localStorage.setItem(KEY, JSON.stringify([...seen]))
}
export function startReminders() {
  const run = () => void check().catch((e) => console.error('Reminder check failed', e))
  run()
  const t = setInterval(run, 30_000)
  return () => clearInterval(t)
}
