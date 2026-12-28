import { expect, test } from 'vitest'
import { addMonths, startOfWeek } from '@/lib/dates'
import { nextOccurrence, occurrences } from '@/lib/recurrence'
import { layoutBubbles } from '@/lib/layout'
import { parseAmount } from '@/lib/money'
import { goalProgress } from '@/lib/progress'
import { safeUrl } from '@/lib/url'
import { contrast, inkOn, PALETTE } from '@/lib/color'
import { buckets, combine, comparison } from '@/lib/metrics'
import type { MetricEntry } from '@/data/schema'

const rule = (freq: 'daily' | 'weekly' | 'monthly' | 'yearly', interval = 1, until: string | null = null) => ({ freq, interval, until })

test('months clamp instead of spilling over', () => {
  expect(addMonths('2026-01-31', 1)).toBe('2026-02-28')
  expect(addMonths('2024-02-29', 12)).toBe('2025-02-28')
  expect(startOfWeek('2026-12-27', 1)).toBe('2026-12-21')
  expect(startOfWeek('2026-12-27', 0)).toBe('2026-12-27')
})

test('recurrence', () => {
  expect(occurrences('2026-01-31', rule('monthly'), '2026-02-01', '2026-04-30')).toEqual(['2026-02-28', '2026-03-31', '2026-04-30'])
  expect(occurrences('2020-01-06', rule('weekly', 2), '2026-12-01', '2026-12-31').length).toBeGreaterThan(1)
  expect(occurrences('2026-01-01', rule('daily', 1, '2026-01-03'), '2026-01-01', '2026-02-01')).toHaveLength(3)
  expect(occurrences('2026-05-05', null, '2026-05-01', '2026-05-31')).toEqual(['2026-05-05'])
  expect(nextOccurrence('2026-01-31', rule('monthly'), '2026-01-31')).toBe('2026-02-28')
  expect(nextOccurrence('2026-01-31', rule('monthly'), '2026-02-28')).toBe('2026-03-31')
  expect(nextOccurrence('2026-01-01', rule('weekly', 1, '2026-01-05'), '2026-01-01')).toBeNull()
  expect(nextOccurrence('2000-01-15', rule('yearly'), '2026-01-15')).toBe('2027-01-15')
})

test('bubbles never overlap or leave the area, on phone and desktop', () => {
  for (const [w, h] of [[360, 560], [820, 700], [1400, 760]] as const) {
    for (const count of [1, 5, 11, 20]) {
      const items = Array.from({ length: count }, (_, i) => ({ id: String(i), size: 1 + (i % 3) * 0.2, x: i % 4 === 0 ? 0.5 : null, y: i % 4 === 0 ? 0.5 : null }))
      const { bubbles, height } = layoutBubbles(items, w, h)
      for (const b of bubbles) {
        expect(b.x - b.r).toBeGreaterThanOrEqual(-1); expect(b.x + b.r).toBeLessThanOrEqual(w + 1)
        expect(b.y - b.r).toBeGreaterThanOrEqual(-1); expect(b.y + b.r).toBeLessThanOrEqual(height + 1)
        for (const c of bubbles) if (c.id > b.id) expect(Math.hypot(b.x - c.x, b.y - c.y), `${w} ${count}`).toBeGreaterThan(b.r + c.r - 1)
      }
    }
  }
})

test('amounts as people type them', () => {
  expect(['12,5', '1.234,50', '1,234.50', '1.234', '0.125', '€ 9.99', '1,234,567', '-5'].map(parseAmount)).toEqual([12.5, 1234.5, 1234.5, 1234, 0.125, 9.99, 1234567, -5])
  expect(parseAmount('abc')).toBeNull()
})

test('goal progress', () => {
  const g = (o: object) => goalProgress({ status: 'active', progress_mode: 'measurable', progress: 0, start_value: 0, current_value: 0, target_value: null, ...o })
  expect(g({ start_value: 80, current_value: 75, target_value: 70 })).toBe(50)
  expect(g({ start_value: 500, current_value: 2000, target_value: 5000 })).toBeCloseTo(33.33, 1)
  expect(g({ current_value: 2000, target_value: 5000 })).toBe(40)
  expect(g({ current_value: 9, target_value: 5 })).toBe(100)
  expect(g({})).toBe(0)
})

test('links', () => {
  expect(safeUrl('example.com/a')).toBe('https://example.com/a')
  expect(safeUrl('javascript:alert(1)')).toBeNull()
  expect(safeUrl('data:text/html,x')).toBeNull()
  expect(safeUrl('hello')).toBeNull()
})

test('text on every palette colour is readable', () => {
  for (const c of PALETTE) expect(contrast(c, inkOn(c)), c).toBeGreaterThan(4.5)
})

test('metric aggregation', () => {
  const e = (date: string, value: number) => ({ date, value, updated_at: date }) as MetricEntry
  const all = [e('2026-03-01', 10), e('2026-03-10', 20), e('2026-02-15', 5)]
  expect([combine(all, 'latest'), combine(all, 'sum'), combine([], 'sum')]).toEqual([20, 35, null])
  expect(buckets(all, 'sum', 'year', 1, '2026-03-15').slice(-2).map((b) => b.value)).toEqual([5, 30])
  expect(comparison(all, 'sum', 'month', '2026-03-15')).toEqual({ current: 30, previous: 5 })
})
