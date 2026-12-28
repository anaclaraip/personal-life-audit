import { useState } from 'react'
import { setActiveAccount } from '@/data/db'
import { backend } from '@/data/remote'
import { Button } from '@/ui/basics'
import { Field } from '@/ui/fields'

/** Shown when a backend is configured and nobody has chosen how to use the app on this device. */
export default function Welcome() {
  const [mode, setMode] = useState<'in' | 'up'>('in'), [email, setEmail] = useState(''), [password, setPassword] = useState(''), [error, setError] = useState(''), [notice, setNotice] = useState(''), [busy, setBusy] = useState(false)
  const run = async (fn: () => Promise<void>) => { setBusy(true); setError(''); setNotice(''); try { await fn() } catch (e) { setError(e instanceof Error ? e.message : 'That did not work. Please try again.') } finally { setBusy(false) } }
  const submit = () => run(async () => {
    if (mode === 'in') return backend!.auth.signIn(email.trim(), password)
    if (password.length < 8) throw new Error('Choose a password with at least 8 characters.')
    if (await backend!.auth.signUp(email.trim(), password)) setNotice('Check your email to confirm your address, then sign in here.')
  })
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center px-5 py-10">
      <h1 className="font-display text-5xl leading-[1.08]">Personal Life Universe</h1>
      <p className="mt-3 text-muted">{mode === 'in' ? 'Sign in to pick up where you left off.' : 'Create an account to keep your map safe and use it on every device.'}</p>
      <form className="mt-8 grid gap-4" onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <Field label="Email">{(id) => <input id={id} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="control" />}</Field>
        <Field label="Password">{(id) => <input id={id} type="password" required autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} className="control" />}</Field>
        {error && <p role="alert" className="text-danger">{error}</p>}{notice && <p role="status">{notice}</p>}
        <Button type="submit" look="solid" disabled={busy}>{mode === 'in' ? 'Sign in' : 'Create account'}</Button>
      </form>
      <div className="mt-3 grid gap-1">
        {mode === 'in' && <Button look="ghost" disabled={busy} onClick={() => run(async () => { if (!email.includes('@')) throw new Error('Enter your email first, then ask for a link.'); await backend!.auth.sendLink(email.trim()); setNotice('A sign-in link is on its way to your email.') })}>Email me a sign-in link</Button>}
        <Button look="ghost" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setError('') }}>{mode === 'in' ? 'Create an account' : 'I already have an account'}</Button>
        <Button look="ghost" onClick={() => { setActiveAccount('local'); location.reload() }}>Use on this device without an account</Button>
      </div>
    </main>
  )
}
