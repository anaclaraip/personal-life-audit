import { Plus } from 'lucide-react'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { usePreferences, useRows, useUniverses } from '@/data/hooks'
import { transact, update } from '@/data/repo'
import type { Universe } from '@/data/schema'
import { inkOn } from '@/lib/color'
import { layoutBubbles, nameSize, type Bubble } from '@/lib/layout'
import { universeProgress } from '@/lib/progress'
import { Button, cx } from '@/ui/basics'
import { UniverseIcon } from '@/ui/icons'
import { BubbleArt, ProgressRing } from '../bubble'
import { travelTo } from '../transition'
import { UniverseEditor } from '../UniverseEditor'

export default function Home() {
  const universes = useUniverses(), goals = useRows('goals'), { display_name } = usePreferences()
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 }), [creating, setCreating] = useState(false)
  useLayoutEffect(() => {
    const measure = () => { const el = box.current; if (el) setSize({ width: el.clientWidth, height: Math.max(420, innerHeight - el.getBoundingClientRect().top - scrollY - 118) }) }
    measure()
    const o = new ResizeObserver(measure)
    o.observe(box.current!)
    window.addEventListener('resize', measure)
    return () => { o.disconnect(); window.removeEventListener('resize', measure) }
  }, [])
  const layout = useMemo(() => layoutBubbles((universes ?? []).map((u) => ({ id: u.id, size: u.size, x: u.pos_x, y: u.pos_y })), size.width, size.height), [universes, size])

  /** Keeps the whole arrangement as it looks now, so moving one bubble never reshuffles the others. */
  const place = (id: string, x: number, y: number) => void transact(async () => {
    const clamp = (n: number) => Math.min(1, Math.max(0, n))
    for (const b of layout.bubbles) {
      const at = b.id === id ? { x, y } : b
      await update('universes', b.id, { pos_x: clamp(at.x / size.width), pos_y: clamp(at.y / layout.height) })
    }
  })

  return (
    <main className="mx-auto w-full max-w-6xl px-3 pb-28 sm:px-8">
      <header className="flex items-center justify-between gap-4 px-1 pt-6 pb-3 sm:pt-9">
        <h1 className="font-display text-3xl sm:text-4xl">{display_name ? `${display_name}’s universe` : 'My universe'}</h1>
        <Button small look="ghost" icon={Plus} onClick={() => setCreating(true)}>New universe</Button>
      </header>
      <div ref={box} className="relative" style={{ height: universes?.length ? layout.height : size.height }}>
        {universes && size.width > 0 && layout.bubbles.map((b, i) => {
          const u = universes.find((x) => x.id === b.id)
          return u && <UniverseBubble key={u.id} universe={u} bubble={b} index={i} progress={u.show_progress && goals ? universeProgress(goals.filter((g) => g.universe_id === u.id)) : null} onPlace={(x, y) => place(u.id, x, y)} />
        })}
        {universes?.length === 0 && (
          <div className="grid h-full place-items-center">
            <button type="button" onClick={() => setCreating(true)} className="grid size-64 place-items-center rounded-full border-2 border-dashed border-muted p-10 text-center transition hover:border-ink"><span><Plus className="mx-auto mb-2" aria-hidden /><span className="font-display text-2xl">Create your first universe</span></span></button>
          </div>
        )}
      </div>
      {creating && <UniverseEditor onClose={() => setCreating(false)} />}
    </main>
  )
}

const HOLD_MS = 280

function UniverseBubble({ universe: u, bubble: b, index, progress, onPlace }: { universe: Universe; bubble: Bubble; index: number; progress: number | null; onPlace: (x: number, y: number) => void }) {
  const navigate = useNavigate()
  const ref = useRef<HTMLAnchorElement>(null)
  const [offset, setOffset] = useState<{ x: number; y: number } | null>(null)
  const drag = useRef<{ id: number; x: number; y: number; ready: boolean; moved: boolean; timer?: ReturnType<typeof setTimeout> } | null>(null)
  const suppressClick = useRef(false)
  const ink = inkOn(u.color)

  // On touch screens a short hold picks the bubble up; a quick swipe still scrolls the page.
  useLayoutEffect(() => {
    const el = ref.current!
    const block = (e: TouchEvent) => { if (drag.current?.ready) e.preventDefault() }
    el.addEventListener('touchmove', block, { passive: false })
    return () => el.removeEventListener('touchmove', block)
  }, [])

  const end = (commit: boolean) => {
    const d = drag.current
    if (!d) return
    clearTimeout(d.timer)
    drag.current = null
    if (d.moved) { suppressClick.current = true; setTimeout(() => { suppressClick.current = false }, 50) }
    if (commit && d.moved && offset) onPlace(b.x + offset.x, b.y + offset.y)
    setOffset(null)
  }
  return (
    <a ref={ref} href={`/u/${u.id}`} draggable={false} style={{ left: b.x - b.r, top: b.y - b.r, width: b.r * 2, height: b.r * 2, background: u.color, color: ink, transform: offset ? `translate(${offset.x}px, ${offset.y}px) scale(1.05)` : undefined, zIndex: offset ? 10 : undefined, animationDelay: `${index * 45}ms`, WebkitTouchCallout: 'none' }}
      className={cx('bubble anim-bubble absolute grid select-none place-items-center rounded-full text-center focus-visible:outline-3', offset ? 'cursor-grabbing shadow-lift' : 'transition-[left,top,width,height,transform,box-shadow] duration-300 ease-out hover:scale-[1.045] hover:shadow-lift')}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        const d = { id: e.pointerId, x: e.clientX, y: e.clientY, ready: e.pointerType === 'mouse', moved: false } as NonNullable<typeof drag.current>
        if (!d.ready) d.timer = setTimeout(() => { d.ready = true; setOffset({ x: 0, y: 0 }); navigator.vibrate?.(8) }, HOLD_MS)
        drag.current = d
      }}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d || d.id !== e.pointerId) return
        const x = e.clientX - d.x, y = e.clientY - d.y
        if (!d.ready) { if (Math.hypot(x, y) > 8) end(false); return }
        if (!d.moved && Math.hypot(x, y) < 6) return
        if (!d.moved) { d.moved = true; e.currentTarget.setPointerCapture(e.pointerId) }
        setOffset({ x, y })
      }}
      onPointerUp={() => end(true)} onPointerCancel={() => end(false)} onContextMenu={(e) => { if (drag.current?.ready && !drag.current.moved) e.preventDefault() }}
      onKeyDown={(e) => {
        const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
        if (d && e.altKey) { e.preventDefault(); onPlace(b.x + d[0]! * 30, b.y + d[1]! * 30) }
      }}
      onClick={(e) => {
        if (suppressClick.current) return e.preventDefault()
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return
        e.preventDefault()
        const r = e.currentTarget.getBoundingClientRect()
        travelTo({ x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }, u.color, () => navigate(`/u/${u.id}`))
      }}>
      <span className="absolute inset-0 overflow-hidden rounded-full"><BubbleArt pattern={u.pattern} /></span>
      {progress !== null && <ProgressRing value={progress} r={b.r} ink={ink} />}
      <span className="relative flex w-full flex-col items-center px-[9%]">
        <UniverseIcon name={u.icon} size={Math.max(20, b.r * 0.32)} />
        <span className="mt-1.5 line-clamp-3 max-w-full font-display leading-[1.12] wrap-break-word" style={{ fontSize: nameSize(u.name, b.r) }}>{u.name}</span>
        {progress !== null && <span className="sr-only">Goals {Math.round(progress)}% of the way</span>}
      </span>
    </a>
  )
}
