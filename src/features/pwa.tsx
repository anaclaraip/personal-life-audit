import { useSyncExternalStore } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Button } from '@/ui/basics'

interface InstallEvent extends Event { prompt(): Promise<void> }
let prompt: InstallEvent | null = null
const watchers = new Set<() => void>()
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e as InstallEvent; watchers.forEach((f) => f()) })
window.addEventListener('appinstalled', () => { prompt = null; watchers.forEach((f) => f()) })

/** Null when the browser has not offered installation, or the app is already installed. */
export function useInstall() {
  const p = useSyncExternalStore((f) => { watchers.add(f); return () => void watchers.delete(f) }, () => prompt)
  return p ? () => void p.prompt() : null
}

export function UpdateNotice() {
  const { needRefresh: [ready, setReady], updateServiceWorker } = useRegisterSW({ onRegisteredSW: (_url, r) => { if (r) setInterval(() => { if (navigator.onLine) void r.update().catch(() => undefined) }, 3_600_000) } })
  if (!ready) return null
  return <div role="status" className="anim-pop fixed inset-x-4 top-4 z-40 mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-surface p-3 pl-5 shadow-lift"><span className="flex-1">A new version is ready.</span><Button small look="ghost" onClick={() => setReady(false)}>Later</Button><Button small look="solid" onClick={() => void updateServiceWorker(true)}>Update</Button></div>
}
