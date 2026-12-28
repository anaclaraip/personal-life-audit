import type { Goal } from '../data/schema'

/** 0-100. Works for targets above or below the starting value (saving up, or paying down). */
export function goalProgress(g: Pick<Goal, 'progress_mode' | 'progress' | 'start_value' | 'current_value' | 'target_value' | 'status'>): number {
  if (g.status === 'completed') return 100
  if (g.progress_mode === 'manual') return g.progress
  if (g.target_value === null) return 0
  const span = g.target_value - g.start_value
  if (span === 0) return g.current_value === g.target_value ? 100 : 0
  return Math.max(0, Math.min(100, ((g.current_value - g.start_value) / span) * 100))
}

/** Average of the goals in motion, or null when there is nothing to show. */
export function universeProgress(goals: Goal[]): number | null {
  const counted = goals.filter((g) => g.status === 'active' || g.status === 'completed')
  return counted.length ? counted.reduce((s, g) => s + goalProgress(g), 0) / counted.length : null
}
