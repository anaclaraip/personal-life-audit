import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, Pencil, Plus, Settings2, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { byOrder, usePreferences, useRows } from '@/data/hooks'
import { insert, transact, update } from '@/data/repo'
import type { Goal, Row, Transaction } from '@/data/schema'
import { addMonths, endOfMonth, formatDay, formatMonth, formatMonthShort, formatRelative, startOfMonth, today, type Day } from '@/lib/dates'
import { CURRENCIES, formatMoney, parseAmount } from '@/lib/money'
import { goalProgress } from '@/lib/progress'
import { describeRecurrence, nextOccurrence } from '@/lib/recurrence'
import { Button, Dot, Empty, IconButton, ProgressBar, Segmented } from '@/ui/basics'
import { BarList, TimeChart } from '@/ui/charts'
import { Dialog } from '@/ui/dialog'
import { AutoInput, DateInput, Field, NumberInput, QuickAdd, RecurrenceInput, Select } from '@/ui/fields'
import { removeWithUndo, toast } from '@/ui/toast'
import { useSheet } from './sheet'

type Recurring = Row<'recurring_payments'>

const sum = (list: Transaction[], type: Transaction['type']) => Math.round(list.filter((t) => t.type === type).reduce((s, t) => s + t.amount * 100, 0)) / 100

/** Amounts in different currencies are never added together; each has its own view. */
function useCurrency() {
  const { currency } = usePreferences()
  const transactions = useRows('transactions')
  const used = useMemo(() => [...new Set([currency, ...(transactions ?? []).map((t) => t.currency)])], [currency, transactions])
  const [picked, pick] = useState<string | null>(null)
  const active = picked && used.includes(picked) ? picked : currency
  const switcher = used.length > 1 ? <Select aria-label="Currency" value={active} onChange={(e) => pick(e.target.value)} className="w-auto!">{used.map((c) => <option key={c}>{c}</option>)}</Select> : null
  return { active, switcher, transactions: transactions?.filter((t) => t.currency === active) }
}

function MonthSwitch({ month, onChange }: { month: Day; onChange: (m: Day) => void }) {
  return <div className="flex items-center"><IconButton label="Previous month" icon={ChevronLeft} onClick={() => onChange(addMonths(month, -1))} /><span aria-live="polite" className="min-w-36 text-center font-medium">{formatMonth(month)}</span><IconButton label="Next month" icon={ChevronRight} onClick={() => onChange(addMonths(month, 1))} /></div>
}
const inMonth = (t: { date: Day }, m: Day) => t.date >= m && t.date <= endOfMonth(m)

function Figure({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0"><dt className="text-sm text-muted">{label}</dt><dd className="mt-0.5 text-2xl font-semibold wrap-anywhere">{value}</dd></div>
}

export function FinanceOverview() {
  const [month, setMonth] = useState(startOfMonth(today()))
  const { active, switcher, transactions = [] } = useCurrency()
  const categories = useRows('finance_categories', { archived: true }) ?? [], budgets = useRows('budgets') ?? []
  const money = (n: number) => formatMoney(n, active)
  const list = transactions.filter((t) => inMonth(t, month))
  const income = sum(list, 'income'), expenses = sum(list, 'expense')
  const plan = budgetTotal(budgets.filter((b) => b.month === month && b.currency === active))
  const months = Array.from({ length: 6 }, (_, i) => addMonths(month, i - 5))
  const by = new Map<string, number>()
  for (const t of list) if (t.type === 'expense') by.set(t.category_id ?? '', (by.get(t.category_id ?? '') ?? 0) + t.amount)
  const spending = [...by].sort((a, b) => b[1] - a[1]).map(([id, value]) => ({ key: id || 'none', name: categories.find((c) => c.id === id)?.name || 'No category', value }))
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-3"><MonthSwitch month={month} onChange={setMonth} />{switcher}</div>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 lg:grid-cols-4">
        <Figure label="Income" value={money(income)} /><Figure label="Expenses" value={money(expenses)} /><Figure label="Difference" value={money(income - expenses)} />
        <Figure label="Left in budget" value={plan === null ? 'No budget' : money(plan - expenses)} />
      </dl>
      {transactions.length ? (
        <div className="mt-8 grid gap-8 lg:grid-cols-2">
          <div><h3 className="mb-3 font-semibold">Last six months</h3><TimeChart title="Income and expenses by month" kind="bar" format={money} labels={months.map(formatMonthShort)} series={[
            { name: 'Income', color: 'var(--series-1)', values: months.map((m) => sum(transactions.filter((t) => inMonth(t, m)), 'income')) },
            { name: 'Expenses', color: 'var(--series-2)', values: months.map((m) => sum(transactions.filter((t) => inMonth(t, m)), 'expense')) },
          ]} /></div>
          <div><h3 className="mb-3 font-semibold">Spending by category</h3>{spending.length ? <BarList label="Spending by category" format={money} items={spending} /> : <p className="text-muted">No expenses in {formatMonth(month)}.</p>}</div>
        </div>
      ) : <p className="mt-6 text-muted">Once you add transactions, this shows how each month went.</p>}
    </div>
  )
}

/** The overall figure if one is set, otherwise the categories added up. */
function budgetTotal(list: Row<'budgets'>[]): number | null {
  const overall = list.find((b) => !b.category_id)
  if (overall) return overall.amount
  return list.length ? list.reduce((s, b) => s + b.amount, 0) : null
}

export function Transactions() {
  const [month, setMonth] = useState(startOfMonth(today()))
  const [editing, setEditing] = useState<Transaction | 'new' | null>(null), [categoriesOpen, setCategoriesOpen] = useState(false)
  const [filter, setFilter] = useState('')
  const all = useRows('transactions'), categories = useRows('finance_categories', { archived: true }) ?? []
  const list = (all ?? []).filter((t) => inMonth(t, month) && (!filter || (filter === 'none' ? !t.category_id : t.category_id === filter))).sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at))
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <MonthSwitch month={month} onChange={setMonth} />
        {categories.length > 0 && <Select aria-label="Filter by category" value={filter} onChange={(e) => setFilter(e.target.value)} className="w-auto!"><option value="">All categories</option><option value="none">No category</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>}
        <span className="mr-auto" />
        <Button small icon={Settings2} onClick={() => setCategoriesOpen(true)}>Categories</Button>
        <Button small look="universe" icon={Plus} onClick={() => setEditing('new')}>Transaction</Button>
      </div>
      {all && !all.length && <Empty>Add income and expenses by hand, whenever it suits you. Nothing connects to your bank.</Empty>}
      {!!all?.length && !list.length && <p className="py-3 text-muted">Nothing in {formatMonth(month)}{filter && ' for this category'}.</p>}
      <ul className="divide-y divide-line">
        {list.map((t) => (
          <li key={t.id}><button type="button" onClick={() => setEditing(t)} className="flex min-h-14 w-full items-center gap-3 rounded-lg px-1 text-left hover:bg-sunken/60">
            {t.type === 'income' ? <ArrowDownLeft size={18} aria-label="Income" className="shrink-0" /> : <ArrowUpRight size={18} aria-label="Expense" className="shrink-0 text-muted" />}
            <span className="min-w-0 flex-1"><span className="block truncate">{t.description || categories.find((c) => c.id === t.category_id)?.name || 'No description'}</span><span className="block text-sm text-muted">{formatDay(t.date)}{t.description && t.category_id && `, ${categories.find((c) => c.id === t.category_id)?.name ?? ''}`}</span></span>
            <span className="shrink-0 font-medium tabular-nums">{t.type === 'income' ? '+' : ''}{formatMoney(t.amount, t.currency)}</span>
          </button></li>
        ))}
      </ul>
      {editing && <TransactionDialog transaction={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {categoriesOpen && <CategoriesDialog onClose={() => setCategoriesOpen(false)} />}
    </div>
  )
}

function CategorySelect({ id, type, value, onChange }: { id: string; type: 'income' | 'expense'; value: string | null; onChange: (id: string | null) => void }) {
  const categories = (useRows('finance_categories') ?? []).filter((c) => c.type === type || c.id === value).sort(byOrder)
  const [adding, setAdding] = useState(false)
  if (adding) return <QuickAdd placeholder="New category" onAdd={async (name) => { onChange((await insert('finance_categories', { name: name.slice(0, 60), type, sort_order: Date.now() })).id); setAdding(false) }} />
  return <Select id={id} value={value ?? ''} onChange={(e) => (e.target.value === '+' ? setAdding(true) : onChange(e.target.value || null))}><option value="">None</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}<option value="+">New category…</option></Select>
}

const TYPES = [{ value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }] as { value: 'income' | 'expense'; label: string }[]

function CurrencySelect({ id, value, onChange }: { id: string; value: string; onChange: (c: string) => void }) {
  return <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>{[...new Set([value, ...CURRENCIES])].map((c) => <option key={c}>{c}</option>)}</Select>
}

function TransactionDialog({ transaction: t, onClose }: { transaction: Transaction | null; onClose: () => void }) {
  const prefs = usePreferences()
  const [type, setType] = useState(t?.type ?? 'expense'), [amount, setAmount] = useState(t ? String(t.amount) : ''), [currency, setCurrency] = useState(t?.currency ?? prefs.currency)
  const [date, setDate] = useState(t?.date ?? today()), [description, setDescription] = useState(t?.description ?? ''), [category_id, setCategory] = useState(t?.category_id ?? null)
  const [error, setError] = useState('')
  const submit = async () => {
    const n = parseAmount(amount)
    if (n === null || n <= 0) return setError('Enter an amount above zero, for example 12.50.')
    if (n > 999_999_999_999) return setError('That amount is too large.')
    const row = { type, amount: n, currency, date, description: description.trim(), category_id }
    if (t) await update('transactions', t.id, row); else await insert('transactions', row)
    onClose()
  }
  return (
    <Dialog title={t ? 'Edit transaction' : 'New transaction'} onClose={onClose}>
      <div className="grid gap-4">
        <Segmented label="Type" value={type} onChange={(v) => { setType(v); setCategory(null) }} options={TYPES} />
        <form className="contents" onSubmit={(e) => { e.preventDefault(); void submit() }}>
          <div className="grid grid-cols-[1fr_7rem] gap-3">
            <Field label="Amount" error={error}>{(id) => <input id={id} autoFocus inputMode="decimal" value={amount} onChange={(e) => { setAmount(e.target.value); setError('') }} className="control text-xl" />}</Field>
            <Field label="Currency">{(id) => <CurrencySelect id={id} value={currency} onChange={setCurrency} />}</Field>
          </div>
          <Field label="Description">{(id) => <input id={id} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} className="control" />}</Field>
          <button type="submit" hidden />
        </form>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Date">{(id) => <DateInput id={id} required value={date} onSave={(d) => { if (d) setDate(d) }} />}</Field>
          <Field label="Category">{(id) => <CategorySelect id={id} type={type} value={category_id} onChange={setCategory} />}</Field>
        </div>
      </div>
      <div className="mt-6 flex justify-end gap-2">
        {t && <Button look="danger" icon={Trash2} className="mr-auto" onClick={() => { onClose(); void removeWithUndo('transactions', t.id, 'Transaction') }}>Delete</Button>}
        <Button look="solid" onClick={() => void submit()}>Save</Button>
      </div>
    </Dialog>
  )
}

function CategoriesDialog({ onClose }: { onClose: () => void }) {
  const categories = (useRows('finance_categories') ?? []).sort(byOrder)
  return (
    <Dialog title="Categories" onClose={onClose}>
      {TYPES.map(({ value, label }) => (
        <section key={value} className="mb-6">
          <h3 className="mb-2 font-semibold">{label}</h3>
          <ul className="mb-2 grid gap-1">{categories.filter((c) => c.type === value).map((c) => <li key={c.id} className="flex items-center rounded-xl bg-surface"><AutoInput required label="Category name" maxLength={60} value={c.name} onSave={(name) => update('finance_categories', c.id, { name })} className="quiet px-3 py-2" /><IconButton label={`Delete ${c.name}`} icon={Trash2} size={16} onClick={() => void removeWithUndo('finance_categories', c.id, 'Category')} /></li>)}</ul>
          <QuickAdd placeholder={value === 'expense' ? 'Add one, such as Groceries' : 'Add one, such as Salary'} onAdd={(name) => insert('finance_categories', { name: name.slice(0, 60), type: value, sort_order: Date.now() })} />
        </section>
      ))}
    </Dialog>
  )
}

export function Budget() {
  const [month, setMonth] = useState(startOfMonth(today()))
  const { active, switcher, transactions = [] } = useCurrency()
  const categories = (useRows('finance_categories') ?? []).filter((c) => c.type === 'expense').sort(byOrder)
  const all = (useRows('budgets') ?? []).filter((b) => b.currency === active)
  const mine = all.filter((b) => b.month === month), before = all.filter((b) => b.month === addMonths(month, -1))
  const spent = transactions.filter((t) => t.type === 'expense' && inMonth(t, month))
  const money = (n: number) => formatMoney(n, active)
  const setBudget = async (category_id: string | null, amount: number | null) => {
    const existing = mine.find((b) => b.category_id === category_id)
    if (existing) { if (amount === null) await removeWithUndo('budgets', existing.id, 'Budget'); else await update('budgets', existing.id, { amount }) }
    else if (amount !== null) await insert('budgets', { month, category_id, amount, currency: active })
  }
  const line = (id: string | null, name: string, used: number) => {
    const b = mine.find((x) => x.category_id === id)
    return (
      <li key={id ?? 'all'} className="grid grid-cols-[1fr_7.5rem] items-center gap-x-4 gap-y-1.5 py-2.5">
        <span className="min-w-0"><span className="block truncate font-medium">{name}</span><span className="text-sm text-muted">{money(used)} spent{b && `, ${b.amount >= used ? `${money(b.amount - used)} left` : `${money(used - b.amount)} above plan`}`}</span></span>
        <NumberInput label={`Budget for ${name}`} allowEmpty min={0} placeholder="No budget" value={b?.amount ?? null} onSave={(v) => void setBudget(id, v)} />
        {b && b.amount > 0 && <span className="col-span-2"><ProgressBar label={`${name}: part of budget used`} value={Math.min(100, (used / b.amount) * 100)} /></span>}
      </li>
    )
  }
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3"><MonthSwitch month={month} onChange={setMonth} />{switcher}
        {!mine.length && before.length > 0 && <Button small onClick={() => void transact(async () => { for (const b of before) await insert('budgets', { month, category_id: b.category_id, amount: b.amount, currency: b.currency }) })}>Copy from {formatMonth(addMonths(month, -1))}</Button>}
      </div>
      <ul className="divide-y divide-line">
        {line(null, 'Whole month', sum(spent, 'expense'))}
        {categories.map((c) => line(c.id, c.name, sum(spent.filter((t) => t.category_id === c.id), 'expense')))}
      </ul>
      <div className="mt-4 max-w-sm"><QuickAdd placeholder="Add a spending category" onAdd={(name) => insert('finance_categories', { name: name.slice(0, 60), type: 'expense', sort_order: Date.now() })} /></div>
    </div>
  )
}

/** How many times a year something is paid, for comparing subscriptions fairly. */
const perYear = (r: Recurring) => ({ daily: 365.25, weekly: 52.18, monthly: 12, yearly: 1 })[r.recurrence.freq] / r.recurrence.interval

export function RecurringPayments() {
  const [editing, setEditing] = useState<Recurring | 'new' | null>(null)
  const rows = useRows('recurring_payments')
  const { active, switcher } = useCurrency()
  const list = [...(rows ?? [])].sort((a, b) => a.next_date.localeCompare(b.next_date))
  const subs = list.filter((r) => r.is_subscription && r.type === 'expense' && r.currency === active)
  const monthly = subs.reduce((s, r) => s + (r.amount * perYear(r)) / 12, 0)
  const record = async (r: Recurring) => {
    await transact(async () => {
      await insert('transactions', { type: r.type, amount: r.amount, currency: r.currency, date: r.next_date, description: r.name, category_id: r.category_id, recurring_payment_id: r.id })
      const next = nextOccurrence(r.next_date, r.recurrence, r.next_date)
      if (next) await update('recurring_payments', r.id, { next_date: next })
    })
    toast(`${r.name} added to your transactions.`)
  }
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <p className="mr-auto">{subs.length > 0 && <>Subscriptions come to about <strong>{formatMoney(monthly, active)}</strong> a month.</>}</p>{switcher}
        <Button small look="universe" icon={Plus} onClick={() => setEditing('new')}>Recurring payment</Button>
      </div>
      {rows && !rows.length && <Empty>Keep rent, salary and subscriptions here. When one comes round, add it to your transactions with a click.</Empty>}
      <ul className="divide-y divide-line">
        {list.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
            <span className="min-w-40 flex-1"><span className="block font-medium wrap-anywhere">{r.name}</span><span className="text-sm text-muted">{describeRecurrence(r.recurrence)}, next {formatRelative(r.next_date).replace(/^(Today|Tomorrow|Yesterday)$/, (w) => w.toLowerCase())}{r.is_subscription && ', subscription'}</span></span>
            <span className="font-medium tabular-nums">{r.type === 'income' ? '+' : ''}{formatMoney(r.amount, r.currency)}</span>
            <Button small onClick={() => void record(r)}>Record</Button>
            <IconButton label={`Edit ${r.name}`} icon={Pencil} size={16} onClick={() => setEditing(r)} />
          </li>
        ))}
      </ul>
      {editing && <RecurringDialog payment={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function RecurringDialog({ payment: r, onClose }: { payment: Recurring | null; onClose: () => void }) {
  const prefs = usePreferences()
  const [form, setForm] = useState({
    name: r?.name ?? '', type: r?.type ?? 'expense' as 'expense' | 'income', currency: r?.currency ?? prefs.currency, category_id: r?.category_id ?? null,
    recurrence: r?.recurrence ?? { freq: 'monthly' as const, interval: 1, until: null } as Recurring['recurrence'], next_date: r?.next_date ?? today(), is_subscription: r?.is_subscription ?? true,
  })
  const [amount, setAmount] = useState(r ? String(r.amount) : ''), [error, setError] = useState<{ name?: string; amount?: string }>({})
  const set = (p: Partial<typeof form>) => setForm({ ...form, ...p })
  const submit = async () => {
    const n = parseAmount(amount)
    const problems = { name: form.name.trim() ? undefined : 'Give it a name.', amount: n === null || n <= 0 || n > 999_999_999_999 ? 'Enter an amount above zero.' : undefined }
    if (problems.name || problems.amount) return setError(problems)
    const row = { ...form, name: form.name.trim(), amount: n!, is_subscription: form.type === 'expense' && form.is_subscription }
    if (r) await update('recurring_payments', r.id, row); else await insert('recurring_payments', row)
    onClose()
  }
  return (
    <Dialog title={r ? 'Edit recurring payment' : 'New recurring payment'} onClose={onClose}>
      <div className="grid gap-4">
        <Segmented label="Type" value={form.type} onChange={(type) => set({ type, category_id: null })} options={TYPES} />
        <Field label="Name" error={error.name}>{(id) => <input id={id} autoFocus maxLength={200} value={form.name} onChange={(e) => set({ name: e.target.value })} className="control" />}</Field>
        <div className="grid grid-cols-[1fr_7rem] gap-3">
          <Field label="Amount" error={error.amount}>{(id) => <input id={id} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="control" />}</Field>
          <Field label="Currency">{(id) => <CurrencySelect id={id} value={form.currency} onChange={(currency) => set({ currency })} />}</Field>
        </div>
        <RecurrenceInput required value={form.recurrence} onChange={(v) => { if (v) set({ recurrence: v }) }} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Next date">{(id) => <DateInput id={id} required value={form.next_date} onSave={(d) => { if (d) set({ next_date: d }) }} />}</Field>
          <Field label="Category">{(id) => <CategorySelect id={id} type={form.type} value={form.category_id} onChange={(category_id) => set({ category_id })} />}</Field>
        </div>
        {form.type === 'expense' && <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={form.is_subscription} onChange={(e) => set({ is_subscription: e.target.checked })} className="size-5 accent-(--ink)" />This is a subscription</label>}
      </div>
      <div className="mt-6 flex justify-end gap-2">
        {r && <Button look="danger" icon={Trash2} className="mr-auto" onClick={() => { onClose(); void removeWithUndo('recurring_payments', r.id, 'Recurring payment') }}>Delete</Button>}
        <Button look="solid" onClick={() => void submit()}>Save</Button>
      </div>
    </Dialog>
  )
}

export function Savings({ universeId }: { universeId: string }) {
  const { currency } = usePreferences()
  const { open } = useSheet()
  const goals = (useRows('goals') ?? []).filter((g) => g.role).sort((a, b) => Number(b.role === 'emergency_fund') - Number(a.role === 'emergency_fund') || byOrder(a, b))
  const create = async (role: 'savings' | 'emergency_fund') => open('goal', (await insert('goals', { title: role === 'emergency_fund' ? 'Emergency fund' : '', role, universe_id: universeId, progress_mode: 'measurable', unit: currency, sort_order: Date.now() })).id)
  return (
    <div>
      {!goals.length && <Empty>Set an amount you would like to put aside, and update it whenever you add to it.</Empty>}
      <ul className="grid gap-3 sm:grid-cols-2">{goals.map((g) => <SavingsCard key={g.id} goal={g} />)}</ul>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button small icon={Plus} onClick={() => void create('savings')}>Savings goal</Button>
        {!goals.some((g) => g.role === 'emergency_fund') && <Button small icon={Plus} onClick={() => void create('emergency_fund')}>Emergency fund</Button>}
      </div>
    </div>
  )
}

function SavingsCard({ goal: g }: { goal: Goal }) {
  const { open } = useSheet()
  const show = (n: number) => (/^[A-Z]{3}$/.test(g.unit) ? formatMoney(n, g.unit) : `${n} ${g.unit}`)
  return (
    <li className="rounded-2xl bg-page p-4">
      <button type="button" onClick={() => open('goal', g.id)} className="flex w-full items-center gap-2 text-left font-medium hover:underline"><Dot color="var(--u)" />{g.title || 'Untitled'}</button>
      <p className="mt-2 mb-2 text-2xl font-semibold">{show(g.current_value)}{g.target_value !== null && <span className="text-base font-normal text-muted"> of {show(g.target_value)}</span>}</p>
      <ProgressBar value={goalProgress(g)} label={`Progress on ${g.title}`} />
      <div className="mt-3"><AddAmount onAdd={(n) => update('goals', g.id, { current_value: Math.round((g.current_value + n) * 100) / 100 })} /></div>
    </li>
  )
}

function AddAmount({ onAdd }: { onAdd: (n: number) => unknown }) {
  const [text, setText] = useState(''), [bad, setBad] = useState(false)
  return (
    <form onSubmit={(e) => { e.preventDefault(); const n = parseAmount(text); if (n === null) return setBad(true); void onAdd(n); setText('') }}>
      <div className="flex gap-2"><input inputMode="decimal" aria-label="Amount to add; use a minus sign to take out" placeholder="Add, or -50 to take out" value={text} onChange={(e) => { setText(e.target.value); setBad(false) }} className="control" /><Button type="submit" small>Add</Button></div>
      {bad && <p role="alert" className="mt-1 text-sm text-danger">Enter a number.</p>}
    </form>
  )
}
