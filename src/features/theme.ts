import type { Preferences } from '@/data/schema'

const dark = () => matchMedia('(prefers-color-scheme: dark)')
let stop: (() => void) | undefined

export function applyTheme(theme: Preferences['theme']) {
  const paint = () => {
    const on = theme === 'dark' || (theme === 'system' && dark().matches)
    if (on) document.documentElement.dataset.theme = 'dark'
    else delete document.documentElement.dataset.theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', on ? '#18171D' : '#F3F3F6')
  }
  stop?.()
  const query = dark()
  query.addEventListener('change', paint)
  stop = () => query.removeEventListener('change', paint)
  localStorage.setItem('plu:theme', theme)
  paint()
}
