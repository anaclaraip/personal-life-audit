import { Check } from 'lucide-react'
import { useState } from 'react'
import { insert, savePreferences, transact } from '@/data/repo'
import { PRESETS, SECTION_INFO, type UniversePreset } from '@/data/presets'
import type { SectionKind } from '@/data/schema'
import { inkOn } from '@/lib/color'
import { nameSize } from '@/lib/layout'
import { CURRENCIES } from '@/lib/money'
import { Button, Chip, cx, Segmented } from '@/ui/basics'
import { ColorPicker, Field, Select } from '@/ui/fields'
import { UniverseIcon } from '@/ui/icons'
import { BubbleArt } from '../bubble'
import { applyTheme } from '../theme'

interface Draft extends UniversePreset { chosen: SectionKind[] }
const FINANCE_ONLY: SectionKind[] = ['finance_overview', 'transactions', 'budget', 'savings', 'recurring']
const COMMON: SectionKind[] = ['overview', 'goals', 'projects', 'tasks', 'notes', 'calendar', 'metrics', 'vision', 'timeline', 'journal', 'resources', 'time']

export default function Onboarding() {
  const [step, setStep] = useState(0), [picked, setPicked] = useState<Draft[]>([]), [editing, setEditing] = useState(0), [own, setOwn] = useState(''), [saving, setSaving] = useState(false)
  const [prefs, setPrefs] = useState({ display_name: '', currency: 'EUR', theme: 'system' as 'system' | 'light' | 'dark', week_starts_on: 1 })
  const toggle = (p: UniversePreset) => setPicked((l) => (l.some((x) => x.key === p.key) ? l.filter((x) => x.key !== p.key) : [...l, { ...p, chosen: p.sections }]))
  const change = (key: string, patch: Partial<Draft>) => setPicked((l) => l.map((x) => (x.key === key ? { ...x, ...patch } : x)))
  const finish = async (withChoices: boolean) => {
    setSaving(true)
    await transact(async () => {
      if (withChoices) for (const [i, p] of picked.entries()) {
        const u = await insert('universes', { name: p.name.trim() || 'Untitled', preset: PRESETS.some((x) => x.key === p.key) ? p.key : null, color: p.color, icon: p.icon, sort_order: i, pattern: (['crescent', 'dots', 'rings'] as const)[i % 3] })
        for (const [n, kind] of p.chosen.entries()) {
          await insert('sections', { universe_id: u.id, kind, title: SECTION_INFO[kind].title, sort_order: n })
          if (kind === 'vision') await insert('boards', { universe_id: u.id, title: 'Vision board' })
        }
      }
      await savePreferences({ ...(withChoices ? prefs : {}), onboarded_at: new Date().toISOString() })
    })
  }
  const current = picked[Math.min(editing, picked.length - 1)]
  const names = <div className="flex flex-wrap gap-1.5">{picked.map((p, i) => <Chip key={p.key} active={current?.key === p.key} onClick={() => setEditing(i)}><span aria-hidden className="size-3 rounded-full" style={{ background: p.color }} />{p.name || 'Untitled'}</Chip>)}</div>

  const steps = [
    <div key="0" className="max-w-xl">
      <h1 className="font-display text-5xl leading-[1.08] sm:text-6xl">A map of your life, drawn by you</h1>
      <p className="mt-5 text-lg text-muted">Each part of your life gets its own small universe, with only what you want in it. There are no scores or streaks here, and nothing to keep up with.</p>
      <div className="mt-8 max-w-sm"><Field label="What should this place call you? (optional)">{(id) => <input id={id} value={prefs.display_name} maxLength={80} onChange={(e) => setPrefs({ ...prefs, display_name: e.target.value })} className="control" />}</Field></div>
    </div>,
    <div key="1">
      <h1 className="font-display text-4xl">Which parts of life belong on your map?</h1>
      <p className="mt-2 text-muted">Pick as few or as many as you like. You can change this at any time.</p>
      <div className="mt-7 flex flex-wrap justify-center gap-3 sm:justify-start">
        {[...PRESETS, ...picked.filter((p) => !PRESETS.some((x) => x.key === p.key))].map((p) => {
          const on = picked.find((x) => x.key === p.key)
          return (
            <button key={p.key} type="button" aria-pressed={!!on} onClick={() => toggle(p)} style={{ background: on ? p.color : 'transparent', color: on ? inkOn(p.color) : undefined, borderColor: on ? p.color : undefined }}
              className={cx('relative grid size-32 place-items-center overflow-hidden rounded-full border-2 p-3 text-center transition hover:scale-[1.04]', !on && 'border-line')}>
              {on && <BubbleArt pattern="crescent" />}
              <span className="relative grid justify-items-center gap-1.5">{on ? <Check size={22} aria-hidden /> : <UniverseIcon name={p.icon} size={22} />}<span className="font-display leading-tight wrap-break-word" style={{ fontSize: Math.min(15, nameSize(p.name, 58)) }}>{p.name}</span></span>
            </button>
          )
        })}
      </div>
      <form className="mt-6 flex max-w-sm gap-2" onSubmit={(e) => { e.preventDefault(); const name = own.trim().slice(0, 60); if (!name) return; setPicked([...picked, { key: `own-${name}-${picked.length}`, name, color: '#B5CC6A', icon: 'sparkles', sections: [], metrics: [], chosen: ['overview', 'goals', 'notes'] }]); setOwn('') }}>
        <input aria-label="Your own universe" placeholder="Or name your own" value={own} maxLength={60} onChange={(e) => setOwn(e.target.value)} className="control" /><Button type="submit">Add</Button>
      </form>
    </div>,
    <div key="2">
      <h1 className="font-display text-4xl">Make them yours</h1><p className="mt-2 mb-6 text-muted">Names, colours, and what each one holds.</p>
      {names}
      {current && (
        <div className="mt-6 grid gap-6 rounded-card bg-surface p-5 shadow-card sm:p-7">
          <Field label="Name">{(id) => <input id={id} value={current.name} maxLength={60} onChange={(e) => change(current.key, { name: e.target.value })} className="control max-w-sm" />}</Field>
          <div><p className="mb-2 text-sm font-medium">Colour</p><ColorPicker key={current.key} label="Colour" value={current.color} onChange={(c) => { if (c) change(current.key, { color: c }) }} /></div>
          <div><p className="mb-2 text-sm font-medium">Sections</p><div className="flex flex-wrap gap-1.5">{[...COMMON, ...(current.key === 'finance' ? FINANCE_ONLY : [])].map((k) => <Chip key={k} active={current.chosen.includes(k)} onClick={() => change(current.key, { chosen: current.chosen.includes(k) ? current.chosen.filter((x) => x !== k) : [...current.chosen, k] })}>{SECTION_INFO[k].title}</Chip>)}</div></div>
        </div>
      )}
    </div>,
    <div key="3" className="max-w-xl">
      <h1 className="font-display text-4xl">A few small preferences</h1>
      <div className="mt-7 grid gap-6">
        <div><p className="mb-2 text-sm font-medium">Appearance</p><Segmented label="Appearance" value={prefs.theme} onChange={(theme) => { setPrefs({ ...prefs, theme }); applyTheme(theme) }} options={[{ value: 'system', label: 'Match device' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} /></div>
        <Field label="Currency" className="max-w-xs">{(id) => <Select id={id} value={prefs.currency} onChange={(e) => setPrefs({ ...prefs, currency: e.target.value })}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</Select>}</Field>
        <Field label="Weeks start on" className="max-w-xs">{(id) => <Select id={id} value={prefs.week_starts_on} onChange={(e) => setPrefs({ ...prefs, week_starts_on: Number(e.target.value) })}><option value={1}>Monday</option><option value={0}>Sunday</option><option value={6}>Saturday</option></Select>}</Field>
      </div>
    </div>,
  ]
  const last = step === steps.length - 1
  return (
    <main className="mx-auto flex min-h-dvh max-w-4xl flex-col px-5 py-8 sm:px-10 sm:py-14">
      <div className="flex justify-end"><Button small look="ghost" disabled={saving} onClick={() => void finish(false)}>Skip and set up later</Button></div>
      <div key={step} className="anim-settle flex-1 py-8">{steps[step]}</div>
      <div className="flex items-center justify-between gap-4 border-t border-line pt-5">
        <span className="text-sm text-muted">Step {step + 1} of {steps.length}</span>
        <div className="flex gap-2">{step > 0 && <Button onClick={() => setStep(step === 3 && !picked.length ? 1 : step - 1)}>Back</Button>}<Button look="solid" disabled={saving} onClick={() => (last ? void finish(true) : setStep(step === 1 && !picked.length ? 3 : step + 1))}>{last ? 'Enter my universe' : 'Continue'}</Button></div>
      </div>
    </main>
  )
}
