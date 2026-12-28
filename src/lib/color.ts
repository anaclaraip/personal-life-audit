export const PALETTE = [
  '#8FA8F0', '#6DB3F2', '#6FC3C9', '#7CC9A2', '#B5CC6A', '#F3C94F', '#F5A973', '#E98A8A', '#F29BBE', '#C79BE8', '#A9A1DE', '#C9B28A',
]
export const NOTE_COLORS = ['#F7E3A1', '#F9CDB0', '#F5C3CF', '#DDCDF3', '#C6D6F7', '#BDE3DF', '#CBE5C3', '#E4DFD3']

export const INK = '#23222B'

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}
/** Whichever of ink or white reads better on a colour the user picked. */
export const inkOn = (bg: string) => (contrast(bg, INK) >= contrast(bg, '#FFFFFF') ? INK : '#FFFFFF')
