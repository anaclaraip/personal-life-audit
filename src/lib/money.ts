export const CURRENCIES = ['EUR', 'USD', 'GBP', 'BRL', 'CHF', 'PLN', 'SEK', 'NOK', 'DKK', 'CZK', 'HUF', 'RON', 'TRY', 'CAD', 'AUD', 'NZD', 'JPY', 'CNY', 'INR', 'KRW', 'MXN', 'ARS', 'CLP', 'COP', 'ZAR', 'AED', 'SGD', 'HKD', 'THB', 'ILS']

export const formatMoney = (n: number, currency: string) => new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(n)

/**
 * Reads what a person types as an amount: 1234.5, 1.234,50, 1,234.50, 12,5.
 * A single separator followed by exactly three digits is a thousands separator.
 */
export function parseAmount(input: string): number | null {
  let s = input.replace(/[^\d.,-]/g, '')
  if (!/\d/.test(s)) return null
  const dot = s.lastIndexOf('.'), comma = s.lastIndexOf(',')
  if (dot >= 0 && comma >= 0) {
    const thousands = dot > comma ? ',' : '.'
    s = s.split(thousands).join('').replace(',', '.')
  } else if (dot >= 0 || comma >= 0) {
    const sep = dot >= 0 ? '.' : ','
    const parts = s.split(sep)
    const grouped = parts.length > 2 || (parts[1]!.length === 3 && /^-?[1-9]\d{0,2}$/.test(parts[0]!))
    s = parts.join(grouped ? '' : '.')
  }
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}
