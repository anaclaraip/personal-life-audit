import { z } from 'zod'

/**
 * Single source of truth for every record the app stores.
 *
 * Each schema mirrors one Postgres table in supabase/migrations. Field names are
 * identical on both sides, so nothing has to be mapped when syncing, and
 * tests/unit/database.test.ts fails if the two ever drift apart.
 */

const uuid = z.guid()
const ref = uuid.nullable().default(null)
const isoTime = z.iso.datetime({ offset: true })
const stamp = isoTime.nullable().default(null)
const day = z.iso.date()
const optionalDay = day.nullable().default(null)
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().default(null)
const title = z.string().trim().max(500).default('')
const text = z.string().max(200_000).default('')
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/)
const order = z.number().default(0)
const amount = z.number().finite()
const money = z.number().finite().min(0).max(999_999_999_999).transform((n) => Math.round(n * 100) / 100)
const currency = z.string().regex(/^[A-Z]{3}$/).default('EUR')

const base = {
  id: uuid,
  created_at: isoTime,
  updated_at: isoTime,
  archived_at: stamp,
  /** Soft delete. Rows deleted together share one timestamp, which is how undo finds them. */
  deleted_at: stamp,
  /** Set when emptied from the trash: contents are blanked, the tombstone still syncs. */
  purged_at: stamp,
}

export const DIMENSIONS = ['personal_growth', 'life_admin'] as const
export type Dimension = (typeof DIMENSIONS)[number]
const dimension = z.enum(DIMENSIONS).nullable().default(null)

export const recurrenceSchema = z.object({
  freq: z.enum(['daily', 'weekly', 'monthly', 'yearly']),
  interval: z.number().int().min(1).max(365).default(1),
  until: day.nullable().default(null),
})
export type Recurrence = z.infer<typeof recurrenceSchema>
const recurrence = recurrenceSchema.nullable().default(null)

export const ENTITY_TYPES = ['goal', 'project', 'task', 'note', 'milestone', 'achievement', 'universe', 'event', 'board_element', 'section', 'journal'] as const
export type EntityType = (typeof ENTITY_TYPES)[number]
const entityType = z.enum(ENTITY_TYPES)

export const SECTION_KINDS = [
  'overview', 'goals', 'projects', 'tasks', 'notes', 'calendar', 'metrics', 'vision', 'timeline', 'resources',
  'journal', 'time', 'finance_overview', 'budget', 'transactions', 'recurring', 'savings',
] as const
export type SectionKind = (typeof SECTION_KINDS)[number]

export const STATUSES = ['idea', 'active', 'paused', 'completed', 'released'] as const
export type Status = (typeof STATUSES)[number]

const question = z.string().trim().min(1).max(300)
export const DEFAULT_DAILY = ['What happened today?', 'What did I enjoy?', 'What did I work on?', 'Anything I want to remember?', 'Any thoughts or ideas?']
export const DEFAULT_WEEKLY = ['What happened this week?', 'What progress did I make?', 'What did I discover?', 'Which areas of my life occupied my attention?', 'What would I like to focus on next week?']

export const schemas = {
  preferences: z.object({
    ...base,
    display_name: z.string().trim().max(80).default(''),
    currency,
    theme: z.enum(['system', 'light', 'dark']).default('system'),
    week_starts_on: z.number().int().min(0).max(6).default(1),
    onboarded_at: stamp,
    daily_questions: z.array(question).max(20).default(DEFAULT_DAILY),
    weekly_questions: z.array(question).max(20).default(DEFAULT_WEEKLY),
    /** Optional, app-wide spaces. Off unless the user turns them on. */
    features: z.object({
      personal_growth: z.boolean().default(false),
      life_admin: z.boolean().default(false),
      life_board: z.boolean().default(false),
      reviews: z.boolean().default(true),
      time_tracking: z.boolean().default(true),
      ai: z.boolean().default(true),
    }).prefault({}),
  }),
  universes: z.object({
    ...base,
    name: z.string().trim().min(1).max(60),
    preset: z.string().max(40).nullable().default(null),
    description: text,
    color: color.default('#8FA8F0'),
    icon: z.string().max(40).default('sparkles'),
    pattern: z.enum(['crescent', 'rings', 'dots', 'plain']).default('crescent'),
    cover_attachment_id: ref,
    sort_order: order,
    pos_x: z.number().min(0).max(1).nullable().default(null),
    pos_y: z.number().min(0).max(1).nullable().default(null),
    size: z.number().min(0.6).max(1.6).default(1),
    show_progress: z.boolean().default(true),
  }),
  sections: z.object({
    ...base,
    universe_id: uuid,
    kind: z.enum(SECTION_KINDS),
    title: z.string().trim().min(1).max(80),
    body: text,
    width: z.enum(['full', 'half']).default('full'),
    collapsed: z.boolean().default(false),
    sort_order: order,
  }),
  goals: z.object({
    ...base,
    universe_id: ref,
    title, description: text,
    dimension,
    role: z.enum(['savings', 'emergency_fund']).nullable().default(null),
    image_attachment_id: ref,
    status: z.enum(STATUSES).default('active'),
    start_date: optionalDay,
    target_date: optionalDay,
    progress_mode: z.enum(['manual', 'measurable']).default('manual'),
    progress: z.number().min(0).max(100).default(0),
    start_value: amount.default(0),
    current_value: amount.default(0),
    target_value: amount.nullable().default(null),
    unit: z.string().max(20).default(''),
    completed_at: stamp,
    sort_order: order,
  }),
  milestones: z.object({
    ...base,
    goal_id: uuid,
    title,
    due_date: optionalDay,
    completed_at: stamp,
    sort_order: order,
  }),
  projects: z.object({
    ...base,
    universe_id: ref,
    goal_id: ref,
    title, description: text,
    dimension,
    status: z.enum(STATUSES).default('active'),
    start_date: optionalDay,
    target_date: optionalDay,
    completed_at: stamp,
    sort_order: order,
  }),
  tasks: z.object({
    ...base,
    universe_id: ref,
    section_id: ref,
    project_id: ref,
    goal_id: ref,
    parent_task_id: ref,
    /** The completed occurrence this one follows, for recurring tasks. */
    previous_task_id: ref,
    title, description: text,
    dimension,
    due_date: optionalDay,
    priority: z.enum(['none', 'low', 'medium', 'high']).default('none'),
    recurrence,
    completed_at: stamp,
    sort_order: order,
  }),
  notes: z.object({
    ...base,
    universe_id: ref,
    section_id: ref,
    title,
    /** Rich text as a ProseMirror document, never raw HTML. */
    content: z.record(z.string(), z.unknown()).nullable().default(null),
    plain_text: text,
    kind: z.enum(['note', 'idea', 'checklist', 'link']).default('note'),
    url: z.string().max(4000).nullable().default(null),
    color: color.nullable().default(null),
    dimension,
    pinned: z.boolean().default(false),
    sort_order: order,
  }),
  tags: z.object({ ...base, name: z.string().trim().max(60).default('') }),
  taggings: z.object({ ...base, tag_id: uuid, entity_type: entityType, entity_id: uuid }),
  links: z.object({ ...base, from_type: entityType, from_id: uuid, to_type: entityType, to_id: uuid }),
  attachments: z.object({
    ...base,
    entity_type: entityType,
    entity_id: uuid,
    name: z.string().max(300).default(''),
    mime_type: z.string().max(200).default('application/octet-stream'),
    size_bytes: z.number().int().min(0).default(0),
    sort_order: order,
  }),
  boards: z.object({
    ...base,
    /** Null for the overall Life Vision Board. */
    universe_id: ref,
    title,
    mode: z.enum(['freeform', 'moodboard']).default('freeform'),
    sort_order: order,
  }),
  board_elements: z.object({
    ...base,
    board_id: uuid,
    mode: z.enum(['freeform', 'moodboard']).default('freeform'),
    kind: z.enum(['image', 'text', 'quote', 'shape', 'link', 'item']),
    x: z.number().default(0),
    y: z.number().default(0),
    width: z.number().positive().default(200),
    height: z.number().positive().default(150),
    rotation: z.number().default(0),
    sort_order: order,
    text,
    url: z.string().max(4000).nullable().default(null),
    color: color.nullable().default(null),
    shape: z.enum(['rect', 'circle']).default('rect'),
    attachment_id: ref,
    linked_type: entityType.nullable().default(null),
    linked_id: ref,
  }),
  metrics: z.object({
    ...base,
    universe_id: ref,
    name: z.string().trim().max(100).default(''),
    unit: z.string().max(20).default(''),
    dimension,
    /** How entries within a period combine. */
    aggregation: z.enum(['latest', 'sum', 'average']).default('latest'),
    target_value: amount.nullable().default(null),
    sort_order: order,
  }),
  metric_entries: z.object({ ...base, metric_id: uuid, date: day, value: amount.default(0), note: z.string().max(1000).default('') }),
  events: z.object({
    ...base,
    universe_id: ref,
    title, description: text,
    dimension,
    kind: z.enum(['event', 'deadline', 'reminder']).default('event'),
    /** Wall-clock dates and times, so repeating events do not shift with daylight saving. */
    start_date: day,
    start_time: clock,
    end_date: optionalDay,
    end_time: clock,
    recurrence,
  }),
  journal_entries: z.object({
    ...base,
    universe_id: ref,
    kind: z.enum(['daily', 'weekly', 'free']).default('free'),
    date: day,
    title,
    answers: z.array(z.object({ question: z.string().max(300), answer: z.string().max(50_000) })).default([]),
    body: text,
  }),
  achievements: z.object({
    ...base,
    universe_id: ref,
    title, description: text,
    date: day,
    source_type: entityType.nullable().default(null),
    source_id: ref,
  }),
  finance_categories: z.object({
    ...base,
    name: z.string().trim().max(60).default(''),
    type: z.enum(['income', 'expense']).default('expense'),
    sort_order: order,
  }),
  recurring_payments: z.object({
    ...base,
    name: z.string().trim().max(200).default(''),
    type: z.enum(['income', 'expense']).default('expense'),
    amount: money,
    currency,
    category_id: ref,
    recurrence: recurrenceSchema,
    next_date: day,
    is_subscription: z.boolean().default(false),
  }),
  transactions: z.object({
    ...base,
    type: z.enum(['income', 'expense']).default('expense'),
    amount: money,
    currency,
    date: day,
    description: z.string().max(500).default(''),
    category_id: ref,
    recurring_payment_id: ref,
  }),
  budgets: z.object({
    ...base,
    /** First day of the month the budget covers. */
    month: day,
    /** Null for the whole month's overall budget. */
    category_id: ref,
    amount: money,
    currency,
  }),
  time_entries: z.object({
    ...base,
    universe_id: ref,
    project_id: ref,
    task_id: ref,
    description: z.string().max(500).default(''),
    started_at: isoTime,
    /** Null while the timer is running. */
    ended_at: stamp,
  }),
} as const

export type TableName = keyof typeof schemas
export type Row<T extends TableName> = z.output<(typeof schemas)[T]>
/** What a caller supplies when creating a row: defaults and bookkeeping fields are optional. */
export type NewRow<T extends TableName> = Omit<z.input<(typeof schemas)[T]>, 'id' | 'created_at' | 'updated_at'> & { id?: string }

/** Parents come before children, so pushing in this order never violates a foreign key. */
export const TABLES = [
  'preferences', 'universes', 'sections', 'goals', 'milestones', 'projects', 'tasks', 'notes', 'tags', 'taggings', 'links',
  'attachments', 'boards', 'board_elements', 'metrics', 'metric_entries', 'events', 'journal_entries', 'achievements',
  'finance_categories', 'recurring_payments', 'transactions', 'budgets', 'time_entries',
] as const satisfies readonly TableName[]

export const PREFERENCES_ID = '00000000-0000-4000-8000-000000000001'

export type Universe = Row<'universes'>
export type Section = Row<'sections'>
export type Goal = Row<'goals'>
export type Milestone = Row<'milestones'>
export type Project = Row<'projects'>
export type Task = Row<'tasks'>
export type Note = Row<'notes'>
export type Attachment = Row<'attachments'>
export type Board = Row<'boards'>
export type BoardElement = Row<'board_elements'>
export type Metric = Row<'metrics'>
export type MetricEntry = Row<'metric_entries'>
export type CalendarEvent = Row<'events'>
export type JournalEntry = Row<'journal_entries'>
export type Achievement = Row<'achievements'>
export type Transaction = Row<'transactions'>
export type Preferences = Row<'preferences'>
export type TimeEntry = Row<'time_entries'>

/** Which table holds each kind of thing that can be tagged, linked or attached to. */
export const ENTITY_TABLE = {
  goal: 'goals', project: 'projects', task: 'tasks', note: 'notes', milestone: 'milestones', achievement: 'achievements',
  universe: 'universes', event: 'events', board_element: 'board_elements', section: 'sections', journal: 'journal_entries',
} as const satisfies Record<EntityType, TableName>
