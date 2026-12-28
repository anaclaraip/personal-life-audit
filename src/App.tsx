import { useLiveQuery } from 'dexie-react-hooks'
import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { databaseHasContent, importFromDatabase } from '@/data/backup'
import { activeAccount, databaseName, db, setActiveAccount } from '@/data/db'
import { useRow, useSyncState } from '@/data/hooks'
import { backend } from '@/data/remote'
import { startSync, syncNow } from '@/data/remote/sync'
import { onLocalChange } from '@/data/repo'
import { PREFERENCES_ID } from '@/data/schema'
import { Button, Loading } from '@/ui/basics'
import { ConfirmDialog } from '@/ui/dialog'
import { toast, Toasts } from '@/ui/toast'
import Home from './features/pages/Home'
import { CalendarPage, DimensionPage, InboxPage, JournalPage, LifeBoardPage, SearchPage, TimelinePage, TimePage } from './features/pages/Spaces'
import UniversePage from './features/pages/UniversePage'
import { UpdateNotice } from './features/pwa'
import { startReminders } from './features/reminders'
import { Shell } from './features/Shell'
import { applyTheme } from './features/theme'
import { TravelLayer } from './features/transition'

const Onboarding = lazy(() => import('./features/pages/Onboarding')), Settings = lazy(() => import('./features/pages/Settings')), Welcome = lazy(() => import('./features/pages/Welcome'))

const account = activeAccount()
if (!backend && !account) setActiveAccount('local')

export function App() {
  return (
    <ErrorBoundary>
      <Suspense fallback={<Center><Loading /></Center>}>{backend ? <Session /> : <World />}</Suspense>
      <Toasts /><UpdateNotice />
    </ErrorBoundary>
  )
}
const Center = ({ children }: { children: ReactNode }) => <div className="grid min-h-dvh place-items-center p-6 text-center">{children}</div>

/** Decides whose database is open. Switching reloads the page, so accounts never share memory. */
function Session() {
  useEffect(() => backend!.auth.onChange((s) => {
    if (s && s.userId !== account) { setActiveAccount(s.userId); location.reload() }
  }), [])
  if (!account) return <Welcome />
  return account === 'local' ? <World /> : <Synced />
}

function Synced() {
  const sync = useSyncState()
  const synced = useLiveQuery(async () => !!(await db.meta.get('last-sync')), [])
  const [skip, setSkip] = useState(false), [bring, setBring] = useState(false)
  useEffect(() => startSync(backend!.store, onLocalChange), [])
  useEffect(() => { if (localStorage.getItem('plu:local-moved') !== '1') void databaseHasContent(databaseName('local')).then(setBring) }, [])
  // On a new device, wait for the account's data instead of offering to set everything up again.
  if (!synced && !skip) return <Center>{sync.status === 'error' || sync.status === 'offline'
    ? <div><p>{sync.status === 'offline' ? 'You are offline, and this device does not have your data yet.' : `Your data could not be fetched: ${sync.status === 'error' ? sync.message : ''}`}</p><div className="mt-4 flex justify-center gap-2"><Button look="solid" onClick={() => void syncNow()}>Try again</Button><Button onClick={() => setSkip(true)}>Continue anyway</Button></div></div>
    : <Loading label="Fetching your universe" />}</Center>
  return <><World />{bring && <ConfirmDialog title="Bring what is on this device?" body="Before signing in you made things on this device. They can be added to your account." confirm="Add them" onConfirm={async () => { const n = await importFromDatabase(databaseName('local')); localStorage.setItem('plu:local-moved', '1'); toast(`Added ${n} records to your account.`) }} onClose={() => { localStorage.setItem('plu:local-moved', '1'); setBring(false) }} />}</>
}

function World() {
  const preferences = useRow('preferences', PREFERENCES_ID)
  useEffect(() => { if (preferences) applyTheme(preferences.theme) }, [preferences?.theme]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(startReminders, [])
  if (preferences === undefined) return <Center><Loading /></Center>
  if (!preferences?.onboarded_at) return <Onboarding />
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<Home />} /><Route path="u/:id" element={<UniversePage />} />
          <Route path="calendar" element={<CalendarPage />} /><Route path="inbox" element={<InboxPage />} /><Route path="search" element={<SearchPage />} />
          <Route path="journal" element={<JournalPage />} /><Route path="timeline" element={<TimelinePage />} /><Route path="time" element={<TimePage />} />
          <Route path="vision" element={<LifeBoardPage />} /><Route path="space/:dimension" element={<DimensionPage />} />
          <Route path="settings" element={<Suspense fallback={<Center><Loading /></Center>}><Settings /></Suspense>} /><Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
      <TravelLayer />
    </BrowserRouter>
  )
}

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) { return { error } }
  render() {
    if (!this.state.error) return this.props.children
    return <Center><div><h1 className="font-display text-3xl">Something went wrong on this screen</h1><p className="mt-2 text-muted">Your data is safe. Reloading usually helps.</p><p className="mt-2 text-sm text-muted">{this.state.error.message}</p><Button className="mt-5" look="solid" onClick={() => location.assign('/')}>Back to the map</Button></div></Center>
  }
}
