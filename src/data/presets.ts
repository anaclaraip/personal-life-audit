import { type SectionKind } from './schema'

/** Names and descriptions of every section the user can add. */
export const SECTION_INFO: Record<SectionKind, { title: string; about: string }> = {
  overview: { title: 'Overview', about: 'A few words about this area, with what is coming up and how your goals look.' },
  goals: { title: 'Goals', about: 'Things you would like to reach, at whatever pace suits you.' },
  projects: { title: 'Projects', about: 'Larger things you are making or working through.' },
  tasks: { title: 'To-do list', about: 'Small things to remember. Add several lists if you like.' },
  notes: { title: 'Notes', about: 'Thoughts, documents and checklists. Add several collections if you like.' },
  calendar: { title: 'Calendar', about: 'Events, deadlines and dates from this universe.' },
  metrics: { title: 'Metrics', about: 'Numbers you choose to follow over time.' },
  vision: { title: 'Vision board', about: 'Images, words and colours that inspire you.' },
  timeline: { title: 'Timeline', about: 'Moments and achievements worth keeping.' },
  resources: { title: 'Resources', about: 'Files and links to keep close at hand.' },
  journal: { title: 'Journal', about: 'Longer reflections about this part of your life.' },
  time: { title: 'Time', about: 'Where your hours went, if you choose to record them.' },
  finance_overview: { title: 'Money overview', about: 'Income, expenses and trends for each month.' },
  budget: { title: 'Budget', about: 'What you plan to spend each month, by category.' },
  transactions: { title: 'Transactions', about: 'Income and expenses you enter yourself.' },
  recurring: { title: 'Subscriptions and recurring', about: 'Regular payments and when they come round.' },
  savings: { title: 'Savings', about: 'Savings goals and your emergency fund.' },
}

export interface MetricIdea { name: string; unit: string; aggregation: 'latest' | 'sum' | 'average' }
export interface UniversePreset { key: string; name: string; color: string; icon: string; sections: SectionKind[]; metrics: MetricIdea[] }

const m = (name: string, unit: string, aggregation: MetricIdea['aggregation']): MetricIdea => ({ name, unit, aggregation })

/** Suggestions only: nothing here is created unless the user picks it. */
export const PRESETS: UniversePreset[] = [
  { key: 'university', name: 'University', color: '#8FA8F0', icon: 'graduation-cap', sections: ['overview', 'goals', 'tasks', 'notes', 'calendar', 'metrics'], metrics: [m('Average grade', '', 'latest'), m('Credits completed', 'ECTS', 'latest'), m('Study time', 'h', 'sum')] },
  { key: 'health', name: 'Health', color: '#7CC9A2', icon: 'leaf', sections: ['overview', 'goals', 'metrics', 'notes'], metrics: [m('Weight', 'kg', 'latest'), m('Workouts', '', 'sum'), m('Sleep', 'h', 'average'), m('Water', 'l', 'average')] },
  { key: 'projects', name: 'Personal Projects', color: '#F5A973', icon: 'hammer', sections: ['projects', 'notes', 'tasks'], metrics: [m('Projects finished', '', 'sum'), m('Time invested', 'h', 'sum')] },
  { key: 'career', name: 'Career', color: '#E98A8A', icon: 'briefcase', sections: ['overview', 'goals', 'tasks', 'notes', 'timeline'], metrics: [m('Applications sent', '', 'sum'), m('Interviews', '', 'sum'), m('Skills acquired', '', 'sum')] },
  { key: 'social', name: 'Social', color: '#F3C94F', icon: 'party-popper', sections: ['notes', 'calendar', 'timeline'], metrics: [m('Get-togethers', '', 'sum')] },
  { key: 'hobbies', name: 'Hobbies', color: '#C79BE8', icon: 'palette', sections: ['notes', 'projects'], metrics: [m('Projects completed', '', 'sum'), m('Time invested', 'h', 'sum')] },
  { key: 'finance', name: 'Finance', color: '#6FC3C9', icon: 'coins', sections: ['finance_overview', 'transactions', 'budget', 'savings', 'recurring'], metrics: [m('Current balance', 'EUR', 'latest'), m('Net worth', 'EUR', 'latest')] },
  { key: 'travel', name: 'Travel & Experiences', color: '#6DB3F2', icon: 'plane', sections: ['goals', 'timeline', 'notes'], metrics: [m('Places visited', '', 'sum'), m('Experiences collected', '', 'sum')] },
  { key: 'home', name: 'Home & Environment', color: '#C9B28A', icon: 'home', sections: ['tasks', 'projects', 'notes'], metrics: [m('Plants', '', 'latest')] },
  { key: 'relationships', name: 'Relationships', color: '#F29BBE', icon: 'heart', sections: ['notes', 'calendar', 'timeline'], metrics: [m('Calls with family', '', 'sum')] },
  { key: 'spirituality', name: 'Spirituality', color: '#A9A1DE', icon: 'moon', sections: ['journal', 'notes'], metrics: [m('Meditation', 'min', 'sum')] },
]
export const presetByKey = (key: string | null) => PRESETS.find((p) => p.key === key)
export const DEFAULT_SECTIONS: SectionKind[] = ['overview', 'goals', 'notes']
