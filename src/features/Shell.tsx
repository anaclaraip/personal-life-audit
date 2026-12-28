import { BookHeart, CalendarDays, Clock, Ellipsis, FileHeart, Inbox, Milestone, Orbit, Plus, Search, Settings, Sprout, WandSparkles, type LucideIcon } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation, useMatch, useNavigate } from 'react-router'
import { usePreferences, useSyncState } from '@/data/hooks'
import { cx, Dot } from '@/ui/basics'
import { Menu, MenuItem } from '@/ui/dialog'
import { Capture, useCapture } from './capture/Capture'
import { useInbox } from './pages/Spaces'
import { SheetHost } from './sheets/SheetHost'
import { Elapsed, useRunningTimer } from './timer'

export function Shell() {
  const capture = useCapture(), navigate = useNavigate(), location = useLocation()
  const universe = useMatch('/u/:id')?.params.id ?? null
  useEffect(() => { window.scrollTo(0, 0) }, [location.pathname])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); navigate('/search'); return }
      const typing = (e.target as HTMLElement).closest('input, textarea, select, [contenteditable]') || document.querySelector('dialog[open]')
      if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'c') { e.preventDefault(); capture.start() }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [capture, navigate])
  return (
    <>
      <Outlet />
      <Dock onCapture={() => capture.start()} />
      <SheetHost />
      {capture.kind && <Capture initial={capture.kind} universeId={universe} onClose={capture.stop} />}
    </>
  )
}

function Dock({ onCapture }: { onCapture: () => void }) {
  const inbox = useInbox()?.length ?? 0, timer = useRunningTimer(), sync = useSyncState(), { features } = usePreferences(), navigate = useNavigate()
  const go = (to: string, label: string, Icon: LucideIcon, extra?: ReactNode) => <MenuItem onClick={() => navigate(to)}><Icon size={18} aria-hidden />{label}{extra}</MenuItem>
  return (
    <nav aria-label="Main" className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-30 -translate-x-1/2">
      {timer && <button type="button" onClick={() => navigate('/time')} className="mx-auto mb-2 flex min-h-9 items-center gap-2 rounded-full bg-surface px-4 text-sm font-medium shadow-lift"><Dot color="#E98A8A" size={8} /><span className="sr-only">Timer running</span><Elapsed since={timer.started_at} /></button>}
      <div className="flex items-center gap-0.5 rounded-full border border-line bg-surface p-1.5 shadow-lift sm:gap-1">
        <DockLink to="/" label="Home" icon={Orbit} /><DockLink to="/calendar" label="Calendar" icon={CalendarDays} />
        <button type="button" onClick={onCapture} aria-label="Capture something" title="Capture (C)" className="mx-1 grid size-13 place-items-center rounded-full bg-ink text-page transition hover:scale-105"><Plus size={24} aria-hidden /></button>
        <DockLink to="/search" label="Search" icon={Search} />
        <div className="[&_[data-menu]]:bottom-full [&_[data-menu]]:mb-3 [&_[data-menu]]:max-h-[70dvh]">
          <Menu trigger={(p) => <button type="button" {...p} aria-label={inbox ? `More, ${inbox} in the Inbox` : 'More'} title="More" className="relative grid size-12 place-items-center rounded-full hover:bg-sunken"><Ellipsis size={21} aria-hidden />{(inbox > 0 || sync.status === 'error') && <span aria-hidden className="absolute top-2.5 right-2.5 size-2 rounded-full bg-ink" />}</button>}>
            {go('/inbox', 'Inbox', Inbox, inbox > 0 && <span className="ml-auto text-sm text-muted">{inbox}</span>)}
            {go('/journal', 'Journal', BookHeart)}{go('/timeline', 'Timeline', Milestone)}
            {features.time_tracking && go('/time', 'Time', Clock)}
            {features.life_board && go('/vision', 'Life vision board', WandSparkles)}
            {features.personal_growth && go('/space/growth', 'Personal growth', Sprout)}
            {features.life_admin && go('/space/admin', 'Life admin', FileHeart)}
            {go('/settings', 'Settings', Settings, sync.status === 'error' && <span className="ml-auto text-sm text-danger">Sync problem</span>)}
          </Menu>
        </div>
      </div>
    </nav>
  )
}

function DockLink({ to, label, icon: Icon }: { to: string; label: string; icon: LucideIcon }) {
  return <NavLink to={to} end aria-label={label} title={label} className={({ isActive }) => cx('grid size-12 place-items-center rounded-full transition hover:bg-sunken', isActive && 'bg-sunken')}><Icon size={21} aria-hidden /></NavLink>
}
