import { useSyncExternalStore } from 'react'

/** The bubble you choose grows until it becomes the place you are in. */
interface Travel { x: number; y: number; r: number; color: string; phase: 'grow' | 'fade' }
let travel: Travel | null = null
const watchers = new Set<() => void>()
const set = (t: Travel | null) => { travel = t; watchers.forEach((f) => f()) }

export function travelTo(from: { x: number; y: number; r: number }, color: string, arrive: () => void) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return arrive()
  set({ ...from, color, phase: 'grow' })
  setTimeout(() => { arrive(); set({ ...from, color, phase: 'fade' }) }, 380)
  setTimeout(() => set(null), 800)
}

export function TravelLayer() {
  const t = useSyncExternalStore((f) => { watchers.add(f); return () => void watchers.delete(f) }, () => travel)
  if (!t) return null
  const reach = Math.hypot(Math.max(t.x, innerWidth - t.x), Math.max(t.y, innerHeight - t.y)) + 20
  return (
    <div aria-hidden className="fixed inset-0 z-40 overflow-hidden transition-opacity duration-400" style={{ opacity: t.phase === 'fade' ? 0 : 1, pointerEvents: t.phase === 'fade' ? 'none' : 'auto' }}>
      <style>{`@keyframes travel { from { transform: scale(${t.r / reach}) } to { transform: scale(1) } }`}</style>
      <div className="absolute rounded-full" style={{ left: t.x - reach, top: t.y - reach, width: reach * 2, height: reach * 2, background: t.color, animation: 'travel 0.4s cubic-bezier(0.6, 0, 0.3, 1) both' }} />
    </div>
  )
}
