// Renders public/favicon.svg to the PNG sizes the manifest needs, using the installed Chrome.
import { readFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const svg = readFileSync('public/favicon.svg', 'utf8')
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
// Maskable icons need their content inside the central 80%.
for (const [file, size, scale] of [['icon-192', 192, 0.76], ['icon-512', 512, 0.76], ['icon-maskable-512', 512, 0.6], ['apple-touch-icon', 180, 0.7]]) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(`<style>body{margin:0;height:100vh;display:grid;place-items:center;background:#F3F3F6}svg{width:${size * scale}px}</style>${svg}`)
  await page.screenshot({ path: `public/${file}.png` })
}
await browser.close()
