import { useCallback } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { ENTITY_TYPES, type EntityType } from '@/data/schema'

export type SheetType = Extract<EntityType, 'goal' | 'project' | 'task' | 'note' | 'event' | 'achievement' | 'journal'> | 'metric'

/** The open item lives in the address (?open=goal:id), so Back closes it and a refresh keeps it. */
export function useSheet() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const [type, id] = (params.get('open') ?? '').split(':')
  const known = type === 'metric' || (ENTITY_TYPES as readonly string[]).includes(type ?? '')
  const current = known && id ? { type: type as SheetType, id } : null

  const open = useCallback((t: SheetType, itemId: string) => {
    const next = new URLSearchParams(location.search)
    next.delete('capture')
    next.set('open', `${t}:${itemId}`)
    navigate({ pathname: location.pathname, search: next.toString() }, { state: { sheets: ((location.state as { sheets?: number } | null)?.sheets ?? 0) + 1 } })
  }, [location, navigate])

  const close = useCallback(() => {
    if ((location.state as { sheets?: number } | null)?.sheets) return navigate(-1)
    const next = new URLSearchParams(location.search)
    next.delete('open')
    navigate({ pathname: location.pathname, search: next.toString() }, { replace: true })
  }, [location, navigate])

  return { current, open, close }
}
