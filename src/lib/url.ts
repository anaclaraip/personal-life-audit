/** Accepts "example.com" as well as full addresses. Anything but http(s) and mailto is refused. */
export function safeUrl(input: string | null | undefined): string | null {
  const s = input?.trim()
  if (!s) return null
  const candidate = /^[a-z][a-z\d+.-]*:/i.test(s) && !/^[^/]+:\d+(\/|$)/.test(s) ? s : `https://${s}`
  try {
    const url = new URL(candidate)
    if (!['http:', 'https:', 'mailto:'].includes(url.protocol)) return null
    if (url.protocol !== 'mailto:' && !url.hostname.includes('.') && url.hostname !== 'localhost') return null
    return url.href
  } catch { return null }
}
export const hostOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, '') } catch { return url } }
