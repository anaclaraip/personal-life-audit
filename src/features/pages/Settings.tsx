import { ArrowDown, ArrowUp, Download, RefreshCw, Trash2, Upload } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useLocation } from 'react-router'
import { exportBackup, importBackup } from '@/data/backup'
import { activeAccount, db, setActiveAccount } from '@/data/db'
import { usePreferences, useSyncState, useUniverses } from '@/data/hooks'
import { listTrash, purgeBatch, restoreBatch, savePreferences, transact, unarchive, update, type TrashItem } from '@/data/repo'
import { backend } from '@/data/remote'
import { syncNow } from '@/data/remote/sync'
import { DEFAULT_DAILY, DEFAULT_WEEKLY, type TableName, type Universe } from '@/data/schema'
import { today } from '@/lib/dates'
import { CURRENCIES } from '@/lib/money'
import { Button, Dot, IconButton, Page, PageHeader, Segmented } from '@/ui/basics'
import { ConfirmDialog } from '@/ui/dialog'
import { AutoInput, Field, QuickAdd, Select, Toggle } from '@/ui/fields'
import { toast } from '@/ui/toast'
import { useInstall } from '../pwa'
import { disableReminders, enableReminders, remindersOn } from '../reminders'
import { applyTheme } from '../theme'

function Panel({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return <section id={id} className="mb-10 scroll-mt-6"><h2 className="mb-3 font-display text-2xl">{title}</h2><div className="card p-5 sm:p-6">{children}</div></section>
}

export default function Settings() {
  const p = usePreferences(), { hash } = useLocation(), install = useInstall()
  const [reminders, setReminders] = useState(remindersOn)
  useEffect(() => { if (hash) document.querySelector(hash)?.scrollIntoView() }, [hash])
  const feature = (k: keyof typeof p.features) => (v: boolean) => void savePreferences({ features: { ...p.features, [k]: v } })
  return (
    <Page>
      <PageHeader title="Settings" />
      <Panel title="Your data"><Account /></Panel>
      <Panel title="Preferences">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Your name">{(id) => <AutoInput id={id} maxLength={80} value={p.display_name} onSave={(display_name) => void savePreferences({ display_name })} />}</Field>
          <Field label="Currency for new entries">{(id) => <Select id={id} value={p.currency} onChange={(e) => void savePreferences({ currency: e.target.value })}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</Select>}</Field>
          <Field label="Weeks start on">{(id) => <Select id={id} value={p.week_starts_on} onChange={(e) => void savePreferences({ week_starts_on: Number(e.target.value) })}><option value={1}>Monday</option><option value={0}>Sunday</option><option value={6}>Saturday</option></Select>}</Field>
          <div><p className="mb-1.5 text-sm font-medium">Appearance</p><Segmented label="Appearance" value={p.theme} onChange={(theme) => { applyTheme(theme); void savePreferences({ theme }) }} options={[{ value: 'system', label: 'Device' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} /></div>
        </div>
        <div className="mt-4"><Toggle label="Notify me about reminders on this device" hint="Works while the app is open, including in the background. A closed web app cannot notify you." checked={reminders} onChange={async (on) => { if (!on) { disableReminders(); return setReminders(false) } const ok = await enableReminders(); setReminders(ok); if (!ok) toast('Your browser is blocking notifications for this site.') }} /></div>
        {install && <div className="mt-3 border-t border-line pt-5"><Button icon={Download} onClick={install}>Install as an app</Button></div>}
      </Panel>
      <Panel title="Optional spaces">
        <div className="divide-y divide-line">
          <Toggle label="Personal growth" hint="Gathers learning, reading and courses from any universe." checked={p.features.personal_growth} onChange={feature('personal_growth')} />
          <Toggle label="Life admin" hint="Gathers appointments, paperwork, errands and renewals from any universe." checked={p.features.life_admin} onChange={feature('life_admin')} />
          <Toggle label="Life vision board" hint="One board for the whole picture. Universes can also have their own." checked={p.features.life_board} onChange={feature('life_board')} />
          <Toggle label="Daily and weekly reflections" hint="Optional questions in the journal. You will never be reminded of ones you skipped." checked={p.features.reviews} onChange={feature('reviews')} />
          <Toggle label="Time tracking" checked={p.features.time_tracking} onChange={feature('time_tracking')} />
          <Toggle label="AI assistant" hint="Suggests how to organise notes and goals. It reads only the text you ask about, plus the names of your universes, tags, goals and projects." checked={p.features.ai} onChange={feature('ai')} />
        </div>
        {p.features.ai && <AiStatus />}
      </Panel>
      {p.features.reviews && <Panel title="Reflection questions"><div className="grid gap-8 md:grid-cols-2"><Questions title="Daily" list={p.daily_questions} defaults={DEFAULT_DAILY} onChange={(daily_questions) => void savePreferences({ daily_questions })} /><Questions title="Weekly" list={p.weekly_questions} defaults={DEFAULT_WEEKLY} onChange={(weekly_questions) => void savePreferences({ weekly_questions })} /></div></Panel>}
      <Panel title="Universes"><UniverseOrder /></Panel>
      <Panel id="trash" title="Trash"><Trash /></Panel>
    </Page>
  )
}

function Account() {
  const sync = useSyncState(), waiting = useLiveQuery(() => db.dirty.count(), []) ?? 0
  const [email, setEmail] = useState(''), [leaving, setLeaving] = useState(false), [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const signedIn = backend && activeAccount() !== 'local'
  useEffect(() => { void backend?.auth.session().then((s) => setEmail(s?.email ?? '')) }, [])
  const save = async () => {
    setBusy(true)
    try {
      const url = URL.createObjectURL(await exportBackup())
      Object.assign(document.createElement('a'), { href: url, download: `life-universe-${today()}.json` }).click()
      setTimeout(() => URL.revokeObjectURL(url), 30_000)
    } finally { setBusy(false) }
  }
  const leave = async (erase: boolean) => {
    await backend!.auth.signOut()
    if (erase) await db.delete()
    setActiveAccount(null)
    location.assign('/')
  }
  return (
    <div className="grid gap-5">
      {signedIn ? (
        <div className="flex flex-wrap items-center gap-3">
          <div className="mr-auto min-w-0"><p className="font-medium wrap-anywhere">{email || 'Your session has ended'}</p>
            <p className="text-sm text-muted" role="status">{sync.status === 'syncing' ? 'Syncing…' : sync.status === 'offline' ? 'Offline. Changes are kept here and will sync when you reconnect.' : sync.status === 'error' ? `Could not sync: ${sync.message}` : 'at' in sync && sync.at ? `Synced at ${new Date(sync.at).toLocaleTimeString(undefined, { timeStyle: 'short' })}` : 'Not synced yet'}{waiting > 0 && sync.status !== 'syncing' && ` ${waiting} ${waiting === 1 ? 'change' : 'changes'} waiting.`}</p></div>
          <Button small icon={RefreshCw} disabled={sync.status === 'syncing'} onClick={() => void syncNow()}>Sync now</Button>
          {email ? <Button small look="ghost" onClick={() => setLeaving(true)}>Sign out</Button> : <Button small look="solid" onClick={() => { setActiveAccount(null); location.assign('/') }}>Sign in</Button>}
        </div>
      ) : (
        <div>
          <p className="font-medium">Everything is stored on this device only</p>
          <p className="mt-1 max-w-[60ch] text-muted">{backend ? 'Sign in to keep a copy in your account and use it on other devices. What you have here can come with you.' : 'It survives closing and restarting, but clearing this browser’s data would erase it, so save a backup now and then. The README explains how to connect Supabase for sync between devices.'}</p>
          {backend && <Button className="mt-3" onClick={() => { setActiveAccount(null); location.assign('/') }}>Sign in or create an account</Button>}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-5">
        <Button small icon={Download} disabled={busy} onClick={() => void save()}>Save a backup</Button>
        <Button small icon={Upload} onClick={() => file.current?.click()}>Restore from a backup</Button>
        <input ref={file} type="file" accept="application/json,.json" hidden aria-label="Backup file" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { const n = await importBackup(f); toast(n ? `Restored ${n} records.` : 'Everything in that backup is already here.') } catch (x) { toast((x as Error).message) } }} />
        <p className="basis-full text-sm text-muted">One file with all your records and the images and documents on this device. Restoring adds to what is here and keeps the newer version of anything found in both.</p>
      </div>
      {leaving && <ConfirmDialog title="Sign out?" body={<><p>Your account keeps everything that has synced.</p>{waiting > 0 && <p className="mt-2 text-danger">{waiting} {waiting === 1 ? 'change has' : 'changes have'} not synced yet and would be lost if you erase this copy.</p>}<div className="mt-4"><Button onClick={() => void leave(true)}>Sign out and erase the copy on this device</Button></div></>} confirm="Sign out, keep the copy here" onConfirm={() => leave(false)} onClose={() => setLeaving(false)} />}
    </div>
  )
}

function AiStatus() {
  const [text, setText] = useState('Checking the assistant…')
  useEffect(() => {
    if (!backend) return setText('The assistant needs Supabase and an AI provider key on the server. The README explains the setup. Everything else works without it.')
    if (activeAccount() === 'local') return setText('Sign in to use the assistant.')
    backend.ai.invoke({ action: 'status' }).then((s) => { const v = s as { configured?: boolean; model?: string }; setText(v.configured ? `Ready, using ${v.model}.` : 'The server is reachable, but no AI provider key is set there yet. The README explains how.') }, (e: Error) => setText(e.message))
  }, [])
  return <p className="mt-3 text-sm text-muted" role="status">{text}</p>
}

function Questions({ title, list, defaults, onChange }: { title: string; list: string[]; defaults: string[]; onChange: (l: string[]) => void }) {
  return (
    <div>
      <h3 className="mb-2 font-semibold">{title}</h3>
      <ul className="mb-2 grid gap-1">{list.map((q, i) => <li key={`${i}-${list.length}`} className="flex items-center"><AutoInput required label={`${title} question ${i + 1}`} maxLength={300} value={q} onSave={(v) => onChange(list.map((x, k) => (k === i ? v : x)))} className="quiet px-2 py-2" /><IconButton label={`Remove question ${i + 1}`} icon={Trash2} size={16} onClick={() => onChange(list.filter((_, k) => k !== i))} /></li>)}</ul>
      {list.length < 20 && <QuickAdd placeholder="Add a question" onAdd={(q) => onChange([...list, q.slice(0, 300)])} />}
      {JSON.stringify(list) !== JSON.stringify(defaults) && <Button small look="ghost" className="mt-2" onClick={() => onChange(defaults)}>Use the original questions</Button>}
    </div>
  )
}

function UniverseOrder() {
  const all = useUniverses({ archived: true }) ?? []
  const active = all.filter((u) => !u.archived_at), archived = all.filter((u) => u.archived_at)
  const move = (i: number, d: number) => { const l = [...active]; const [x] = l.splice(i, 1); l.splice(i + d, 0, x!); void transact(async () => { for (const [n, u] of l.entries()) await update('universes', u.id, { sort_order: n }) }) }
  const row = (u: Universe, actions: ReactNode) => <li key={u.id} className="flex items-center gap-3 py-1"><Dot color={u.color} size={16} /><span className="min-w-0 flex-1 truncate">{u.name}</span>{actions}</li>
  return (
    <div>
      {!all.length && <p className="text-muted">You have no universes yet. Create one from the map.</p>}
      <ul>{active.map((u, i) => row(u, <><IconButton label={`Move ${u.name} up`} icon={ArrowUp} size={16} disabled={!i} onClick={() => move(i, -1)} /><IconButton label={`Move ${u.name} down`} icon={ArrowDown} size={16} disabled={i === active.length - 1} onClick={() => move(i, 1)} /></>))}</ul>
      {active.some((u) => u.pos_x !== null) && <Button small className="mt-3" onClick={() => void transact(async () => { for (const u of active) await update('universes', u.id, { pos_x: null, pos_y: null }) }).then(() => toast('The map has its original arrangement again.'))}>Reset the arrangement of the map</Button>}
      {archived.length > 0 && <><h3 className="mt-6 mb-1 font-semibold">Archived</h3><ul>{archived.map((u) => row(u, <Button small onClick={() => void unarchive('universes', u.id)}>Bring back</Button>))}</ul></>}
    </div>
  )
}

const WHAT: Partial<Record<TableName, string>> = { universes: 'Universe', sections: 'Section', goals: 'Goal', milestones: 'Milestone', projects: 'Project', tasks: 'Task', notes: 'Note', attachments: 'File', links: 'Connection', taggings: 'Tag', boards: 'Board', board_elements: 'Board element', metrics: 'Metric', metric_entries: 'Metric value', events: 'Event', journal_entries: 'Journal entry', achievements: 'Moment', transactions: 'Transaction', recurring_payments: 'Recurring payment', budgets: 'Budget', finance_categories: 'Category', time_entries: 'Time entry' }
/** Small bookkeeping rows that would only be noise in the list. */
const HIDDEN: TableName[] = ['links', 'taggings']

function Trash() {
  const items = useLiveQuery(listTrash, [])
  const [emptying, setEmptying] = useState<TrashItem[] | null>(null), [shown, setShown] = useState(15)
  const list = items?.filter((i) => !HIDDEN.includes(i.table)) ?? []
  if (!list.length) return <p className="text-muted">The trash is empty. Things you delete stay here until you remove them for good.</p>
  return (
    <div>
      <ul className="divide-y divide-line">{list.slice(0, shown).map((i) => <li key={i.batch} className="flex flex-wrap items-center gap-2 py-2"><span className="min-w-40 flex-1"><span className="block truncate">{i.label}</span><span className="text-sm text-muted">{WHAT[i.table]}{i.count > 1 && ` and ${i.count - 1} more`}, {new Date(i.batch).toLocaleDateString(undefined, { dateStyle: 'medium' })}</span></span><Button small onClick={() => void restoreBatch(i.batch).then(() => toast('Restored.'))}>Restore</Button><IconButton label={`Delete ${i.label} for good`} icon={Trash2} size={16} onClick={() => setEmptying([i])} /></li>)}</ul>
      <div className="mt-4 flex gap-2">{list.length > shown && <Button small onClick={() => setShown(shown + 50)}>Show more</Button>}<Button small look="danger" onClick={() => setEmptying(items!)}>Empty the trash</Button></div>
      {emptying && <ConfirmDialog title={emptying.length === 1 ? 'Delete this for good?' : 'Empty the trash?'} body="This cannot be undone, and it applies to all your devices." confirm="Delete for good" onConfirm={async () => { for (const i of emptying) await purgeBatch(i.batch) }} onClose={() => setEmptying(null)} />}
    </div>
  )
}
