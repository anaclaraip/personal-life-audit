export interface BubbleInput { id: string; size: number; x: number | null; y: number | null }
export interface Bubble { id: string; x: number; y: number; r: number }
export interface BubbleLayout { bubbles: Bubble[]; height: number }

/** Largest text size at which the longest word still fits across a circle, so names never break mid-word. */
export function nameSize(name: string, r: number): number {
  const longest = Math.max(...name.split(/\s+/).map((w) => w.length), 1)
  return Math.max(9, Math.min(21, r * 0.225, (r * 1.62) / (longest * 0.6)))
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5))
const GAP = 10

/**
 * Places bubbles in a width x height area. Saved positions are fractions of the
 * area, so an arrangement carries over between a phone and a desktop; the
 * relaxation pass then resolves any overlaps that creates. The area grows taller
 * when the bubbles would otherwise have to shrink below a comfortable tap size.
 */
export function layoutBubbles(items: BubbleInput[], width: number, minHeight: number): BubbleLayout {
  if (!items.length || width <= 0) return { bubbles: [], height: minHeight }

  const weight = items.reduce((s, i) => s + i.size ** 2, 0)
  const fill = 0.5
  const rMin = Math.min(58, width * 0.155)
  const rMax = 104
  const ideal = Math.sqrt((fill * width * minHeight) / (Math.PI * weight))
  const base = Math.max(rMin, Math.min(rMax, ideal))
  const height = Math.max(minHeight, (Math.PI * weight * base ** 2) / (fill * width))

  const maxR = width / 2 - 4
  const nodes = items.map((item, i) => {
    const r = Math.min(base * item.size, maxR)
    const spread = Math.sqrt((i + 0.5) / items.length)
    const x = item.x !== null ? item.x * width : width / 2 + Math.cos(i * GOLDEN) * spread * width * 0.4
    const y = item.y !== null ? item.y * height : height / 2 + Math.sin(i * GOLDEN) * spread * height * 0.4
    return { id: item.id, x, y, r, placed: item.x !== null }
  })

  for (let step = 0; step < 400; step++) {
    let moved = 0
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i]!, b = nodes[j]!
        let dx = b.x - a.x, dy = b.y - a.y
        let d = Math.hypot(dx, dy)
        if (d < 0.01) { dx = Math.cos(i + j); dy = Math.sin(i + j); d = 1 }
        const overlap = a.r + b.r + GAP - d
        if (overlap <= 0) continue
        moved = Math.max(moved, overlap)
        // Hand-placed bubbles hold their ground; automatic ones make room.
        const share = a.placed === b.placed ? 0.5 : a.placed ? 0.1 : 0.9
        a.x -= (dx / d) * overlap * share; a.y -= (dy / d) * overlap * share
        b.x += (dx / d) * overlap * (1 - share); b.y += (dy / d) * overlap * (1 - share)
      }
    }
    for (const n of nodes) {
      n.x = Math.max(n.r, Math.min(width - n.r, n.x))
      n.y = Math.max(n.r, Math.min(height - n.r, n.y))
    }
    if (moved < 0.5) break
  }
  return { bubbles: nodes.map(({ id, x, y, r }) => ({ id, x, y, r })), height }
}
