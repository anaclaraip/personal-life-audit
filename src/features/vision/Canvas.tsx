import type Konva from 'konva'
import { BringToFront, Circle as CircleIcon, Copy, Maximize, Pencil, SendToBack, Square, Target, Trash2, ZoomIn, ZoomOut } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Circle, Ellipse, Group, Image as KonvaImage, Layer, Rect, Stage, Text, Transformer } from 'react-konva'
import { useFileUrl } from '@/data/hooks'
import { update } from '@/data/repo'
import type { Board, BoardElement } from '@/data/schema'
import { INK } from '@/lib/color'
import { hostOf, safeUrl } from '@/lib/url'
import { cx, IconButton } from '@/ui/basics'
import { removeWithUndo, toast } from '@/ui/toast'
import { useSheet, type SheetType } from '../sheet'
import { AddBar, addElement, duplicateElement, ElementDialog, useLinkedTitle, type NewElement } from './VisionBoard'

interface View { x: number; y: number; scale: number }
const clampScale = (s: number) => Math.min(3, Math.max(0.15, s))
const NAMES = { image: 'Image', text: 'Text', quote: 'Quote', shape: 'Shape', link: 'Link', item: 'Card' }

function useTheme() {
  const read = () => { const s = getComputedStyle(document.documentElement); return { ink: s.getPropertyValue('--ink').trim(), surface: s.getPropertyValue('--surface').trim(), muted: s.getPropertyValue('--muted').trim(), line: s.getPropertyValue('--line').trim() } }
  const [theme, set] = useState(read)
  useEffect(() => { const o = new MutationObserver(() => set(read())); o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); return () => o.disconnect() }, [])
  return theme
}

const imageSize = (file: File) => new Promise<{ width: number; height: number }>((resolve) => {
  const url = URL.createObjectURL(file), img = new Image()
  const done = (w: number, h: number) => { URL.revokeObjectURL(url); const k = Math.min(1, 320 / Math.max(w, h, 1)); resolve({ width: Math.max(40, w * k), height: Math.max(40, h * k) }) }
  img.onload = () => done(img.naturalWidth || 300, img.naturalHeight || 200)
  img.onerror = () => done(300, 200)
  img.src = url
})

export default function Canvas({ board, elements }: { board: Board; elements: BoardElement[] }) {
  const box = useRef<HTMLDivElement>(null), stage = useRef<Konva.Stage>(null), transformer = useRef<Konva.Transformer>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 1 })
  const [selected, setSelected] = useState<string | null>(null), [editing, setEditing] = useState(false)
  const { open } = useSheet()
  const theme = useTheme()
  const current = elements.find((e) => e.id === selected)

  useLayoutEffect(() => {
    const el = box.current!
    const o = new ResizeObserver(() => setSize({ width: el.clientWidth, height: el.clientHeight }))
    o.observe(el)
    return () => o.disconnect()
  }, [])

  const fit = useCallback(() => {
    if (!size.width) return
    if (!elements.length) return setView({ x: size.width / 2, y: size.height / 2, scale: 1 })
    const x1 = Math.min(...elements.map((e) => e.x)), y1 = Math.min(...elements.map((e) => e.y)), x2 = Math.max(...elements.map((e) => e.x + e.width)), y2 = Math.max(...elements.map((e) => e.y + e.height))
    const scale = Math.min(1, clampScale(Math.min((size.width - 60) / (x2 - x1), (size.height - 60) / (y2 - y1))))
    setView({ scale, x: size.width / 2 - ((x1 + x2) / 2) * scale, y: size.height / 2 - ((y1 + y2) / 2) * scale })
  }, [elements, size])
  const fitted = useRef(false)
  useEffect(() => { if (!fitted.current && size.width) { fitted.current = true; fit() } }, [size, fit])

  useEffect(() => {
    const node = selected ? stage.current?.findOne(`#${CSS.escape(`el-${selected}`)}`) : null
    transformer.current?.nodes(node ? [node] : [])
  }, [selected, elements])

  const zoom = (factor: number, at = { x: size.width / 2, y: size.height / 2 }) => setView((v) => {
    const scale = clampScale(v.scale * factor)
    return { scale, x: at.x - ((at.x - v.x) / v.scale) * scale, y: at.y - ((at.y - v.y) / v.scale) * scale }
  })

  const add = async (value: NewElement, file?: File) => {
    try {
      const dims = file ? await imageSize(file) : { width: value.width ?? 200, height: value.height ?? 150 }
      // New things land in the middle of what is visible, stepped so several do not stack exactly.
      const step = (elements.length % 6) * 22
      const id = await addElement(board, { ...value, ...dims, x: (size.width / 2 - view.x) / view.scale - dims.width / 2 + step, y: (size.height / 2 - view.y) / view.scale - dims.height / 2 + step }, file)
      setSelected(id)
      if (value.kind === 'text' || value.kind === 'quote') setEditing(true)
    } catch (e) { toast((e as Error).message) }
  }
  const save = (id: string, patch: Partial<BoardElement>) => void update('board_elements', id, patch)
  const discard = () => { if (current) { setSelected(null); void removeWithUndo('board_elements', current.id, NAMES[current.kind]) } }

  const pinch = useRef<{ d: number; x: number; y: number } | null>(null)

  return (
    <div>
      <div className="mb-2"><AddBar shapes onAdd={(v, f) => void add(v, f)} /></div>
      <div className="mb-2 flex min-h-11 flex-wrap items-center gap-1">
        <select aria-label="Selected element" value={selected ?? ''} onChange={(e) => setSelected(e.target.value || null)} className="control w-44!">
          <option value="">{elements.length ? 'Select an element' : 'Nothing here yet'}</option>
          {elements.map((e, i) => <option key={e.id} value={e.id}>{i + 1}. {NAMES[e.kind]}{e.text && `: ${e.text.slice(0, 30)}`}</option>)}
        </select>
        {current && (
          <>
            <IconButton label="Edit" icon={Pencil} onClick={() => setEditing(true)} />
            {current.kind === 'shape' && <IconButton label={current.shape === 'rect' ? 'Make it round' : 'Make it square'} icon={current.shape === 'rect' ? CircleIcon : Square} onClick={() => save(current.id, { shape: current.shape === 'rect' ? 'circle' : 'rect' })} />}
            {current.linked_id && <IconButton label="Open what this is connected to" icon={Target} onClick={() => open(current.linked_type as SheetType, current.linked_id!)} />}
            <IconButton label="Bring to front" icon={BringToFront} onClick={() => save(current.id, { sort_order: Math.max(...elements.map((e) => e.sort_order)) + 1 })} />
            <IconButton label="Send to back" icon={SendToBack} onClick={() => save(current.id, { sort_order: Math.min(...elements.map((e) => e.sort_order)) - 1 })} />
            <IconButton label="Duplicate" icon={Copy} onClick={async () => setSelected(await duplicateElement(current))} />
            <IconButton label="Delete" icon={Trash2} onClick={discard} />
          </>
        )}
        <span className="ml-auto flex"><IconButton label="Zoom out" icon={ZoomOut} onClick={() => zoom(0.8)} /><IconButton label="Zoom in" icon={ZoomIn} onClick={() => zoom(1.25)} /><IconButton label="Show everything" icon={Maximize} onClick={fit} /></span>
      </div>
      <div ref={box} tabIndex={0} role="application" aria-label="Vision board canvas. Choose an element from the list above, then move it with the arrow keys."
        className="relative h-[68dvh] min-h-96 touch-none overflow-hidden rounded-card border border-line bg-surface"
        onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); for (const f of e.dataTransfer.files) if (f.type.startsWith('image/')) void add({ kind: 'image' }, f) }}
        onKeyDown={(e) => {
          const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
          const n = e.shiftKey ? 40 : 8
          if (d) { e.preventDefault(); if (current) save(current.id, { x: current.x + d[0]! * n, y: current.y + d[1]! * n }); else setView((v) => ({ ...v, x: v.x - d[0]! * 40, y: v.y - d[1]! * 40 })) }
          if ((e.key === 'Delete' || e.key === 'Backspace') && current) { e.preventDefault(); discard() }
          if (e.key === 'Enter' && current) { e.preventDefault(); setEditing(true) }
          if (e.key === 'Escape') setSelected(null)
        }}>
        {size.width > 0 && (
          <Stage ref={stage} width={size.width} height={size.height} x={view.x} y={view.y} scaleX={view.scale} scaleY={view.scale} draggable
            onDragEnd={(e) => { if (e.target === stage.current) setView((v) => ({ ...v, x: e.target.x(), y: e.target.y() })) }}
            onPointerDown={(e) => { if (e.target === stage.current) setSelected(null) }}
            onWheel={(e) => { const w = e.evt; if (!w.ctrlKey && !w.metaKey) return; w.preventDefault(); const p = stage.current!.getPointerPosition(); if (p) zoom(w.deltaY > 0 ? 0.92 : 1.08, p) }}
            onTouchMove={(e) => {
              const [a, b] = [e.evt.touches[0], e.evt.touches[1]]
              if (!a || !b) return
              e.evt.preventDefault()
              stage.current?.stopDrag()
              const r = box.current!.getBoundingClientRect(), d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x = (a.clientX + b.clientX) / 2 - r.left, y = (a.clientY + b.clientY) / 2 - r.top
              if (pinch.current) { const p = pinch.current; zoom(d / p.d, { x, y }); setView((v) => ({ ...v, x: v.x + x - p.x, y: v.y + y - p.y })) }
              pinch.current = { d, x, y }
            }}
            onTouchEnd={() => { pinch.current = null }}>
            <Layer>
              {elements.map((e) => <Element key={e.id} element={e} theme={theme} onSelect={() => setSelected(e.id)} onEdit={() => { setSelected(e.id); setEditing(true) }} onChange={(p) => save(e.id, p)} />)}
              <Transformer ref={transformer} rotateEnabled keepRatio={current?.kind === 'image'} flipEnabled={false} anchorSize={14} anchorCornerRadius={7} borderStroke={theme.ink} anchorStroke={theme.ink} anchorFill={theme.surface} rotationSnaps={[0, 90, 180, 270]}
                boundBoxFunc={(a, b) => (Math.abs(b.width) < 24 || Math.abs(b.height) < 24 ? a : b)} />
            </Layer>
          </Stage>
        )}
        {!elements.length && <p className="pointer-events-none absolute inset-0 grid place-items-center p-8 text-center text-muted">Drop images here, or add words and shapes above.</p>}
      </div>
      <p className={cx('mt-2 text-sm text-muted')}>Drag the background to look around. Hold Ctrl and scroll, or pinch, to zoom. Double-click something to edit it.</p>
      {editing && current && <ElementDialog element={current} onClose={() => setEditing(false)} />}
    </div>
  )
}

function Element({ element: e, theme, onSelect, onEdit, onChange }: { element: BoardElement; theme: ReturnType<typeof useTheme>; onSelect: () => void; onEdit: () => void; onChange: (p: Partial<BoardElement>) => void }) {
  const linked = useLinkedTitle(e)
  const [live, setLive] = useState<{ width: number; height: number } | null>(null)
  const { width, height } = live ?? e
  useEffect(() => setLive(null), [e.width, e.height])
  const ink = e.color ? INK : theme.ink
  const card = e.kind === 'link' || e.kind === 'item'
  const url = safeUrl(e.url)
  const words = e.kind === 'quote' ? `“${e.text || 'A quote'}”` : e.kind === 'text' ? e.text || 'Text' : e.kind === 'item' ? (linked ?? '') : e.text || (url ? hostOf(url) : '')
  return (
    <Group id={`el-${e.id}`} x={e.x} y={e.y} rotation={e.rotation} width={width} height={height} draggable onPointerDown={onSelect} onDblClick={onEdit} onDblTap={onEdit}
      onDragEnd={(ev) => { ev.cancelBubble = true; onChange({ x: ev.target.x(), y: ev.target.y() }) }}
      onTransform={(ev) => { const n = ev.target; const next = { width: Math.max(24, width * n.scaleX()), height: Math.max(24, height * n.scaleY()) }; n.scale({ x: 1, y: 1 }); setLive(next) }}
      onTransformEnd={(ev) => onChange({ x: ev.target.x(), y: ev.target.y(), rotation: ev.target.rotation(), width, height })}>
      {e.kind === 'image' ? <Picture element={e} width={width} height={height} fallback={theme.line} />
        : e.kind === 'shape' ? (e.shape === 'circle' ? <Ellipse x={width / 2} y={height / 2} radiusX={width / 2} radiusY={height / 2} fill={e.color ?? theme.line} /> : <Rect width={width} height={height} cornerRadius={14} fill={e.color ?? theme.line} />)
        : <Rect width={width} height={height} cornerRadius={14} fill={e.color ?? (card ? theme.surface : 'transparent')} stroke={card && !e.color ? theme.line : undefined} />}
      {e.kind !== 'image' && (e.kind !== 'shape' || e.text) && (
        <Text text={words} width={width} height={height} padding={14} fill={e.kind === 'shape' ? INK : ink} align={e.kind === 'shape' ? 'center' : 'left'} verticalAlign={e.kind === 'shape' || card ? 'middle' : 'top'} ellipsis lineHeight={1.3}
          fontFamily={e.kind === 'quote' || e.kind === 'item' ? "'Young Serif', Georgia, serif" : "'Hanken Grotesk Variable', sans-serif"} fontSize={e.kind === 'quote' ? 24 : 18} textDecoration={e.kind === 'link' ? 'underline' : ''} />
      )}
      {linked && e.kind !== 'item' && <Group x={width - 14} y={14} listening={false}><Circle radius={10} fill={theme.surface} stroke={theme.ink} strokeWidth={1.5} /><Circle radius={4} fill={theme.ink} /></Group>}
    </Group>
  )
}

function Picture({ element: e, width, height, fallback }: { element: BoardElement; width: number; height: number; fallback: string }) {
  const url = useFileUrl(e.attachment_id)
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  useEffect(() => {
    if (!url) return
    const i = new Image()
    let live = true
    i.onload = () => { if (live) setImg(i) }
    i.src = url
    return () => { live = false }
  }, [url])
  if (!img) return <Rect width={width} height={height} cornerRadius={10} fill={fallback} />
  // Cover rather than stretch when the frame has another shape.
  const k = Math.max(width / img.naturalWidth, height / img.naturalHeight), cw = width / k, ch = height / k
  return <KonvaImage image={img} width={width} height={height} cornerRadius={10} crop={{ x: (img.naturalWidth - cw) / 2, y: (img.naturalHeight - ch) / 2, width: cw, height: ch }} />
}
