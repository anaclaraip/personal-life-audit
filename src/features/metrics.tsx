import { useState } from 'react'
import { usePreferences } from '@/data/hooks'
import type { Metric, MetricEntry } from '@/data/schema'
import { buckets, comparison, formatNumber, type Period } from '@/lib/metrics'
import { Segmented } from '@/ui/basics'
import { TimeChart } from '@/ui/charts'

const BEFORE: Record<Period, string> = { week: 'the 7 days before', month: 'the month before', year: 'the year before' }

export function MetricChart({ metric, entries }: { metric: Metric; entries: MetricEntry[] }) {
  const [period, setPeriod] = useState<Period>('month')
  const { week_starts_on } = usePreferences()
  const format = (n: number) => `${formatNumber(n)}${metric.unit ? ` ${metric.unit}` : ''}`
  const data = buckets(entries, metric.aggregation, period, week_starts_on)
  const { current, previous } = comparison(entries, metric.aggregation, period)
  const diff = current !== null && previous !== null ? current - previous : null
  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-3xl font-semibold">{current === null ? 'No values yet' : format(current)}</p>
          <p className="mt-0.5 text-sm text-muted">
            {diff !== null ? (diff === 0 ? `Same as ${BEFORE[period]}` : `${format(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than ${BEFORE[period]}`) : current !== null && { latest: 'Latest value', sum: 'Total', average: 'Average' }[metric.aggregation]}
            {metric.target_value !== null && `${current !== null ? '. ' : ''}Reference: ${format(metric.target_value)}`}
          </p>
        </div>
        <Segmented label="Period" value={period} onChange={setPeriod} options={[{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'year', label: 'Year' }]} />
      </div>
      {data.some((d) => d.value !== null)
        ? <div className="mt-4"><TimeChart title={metric.name || 'Metric'} labels={data.map((d) => d.label)} series={[{ name: metric.name || 'Value', color: 'var(--u-strong)', values: data.map((d) => d.value) }]} kind={metric.aggregation === 'sum' ? 'bar' : 'line'} format={format} /></div>
        : entries.length > 0 && <p className="mt-4 text-muted">Nothing recorded in this period.</p>}
    </div>
  )
}
