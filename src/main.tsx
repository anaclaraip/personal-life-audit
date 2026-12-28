import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/young-serif/latin.css'
import '@fontsource/young-serif/latin-ext.css'
import '@fontsource-variable/hanken-grotesk'
import './index.css'
import { App } from './App'
import { toast } from './ui/toast'

// A save that fails must never fail silently.
window.addEventListener('unhandledrejection', (e) => {
  console.error(e.reason)
  toast(e.reason?.name === 'QuotaExceededError' ? 'This device is out of storage, so that was not saved.' : 'Something could not be saved. Please check it and try again.')
})

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
