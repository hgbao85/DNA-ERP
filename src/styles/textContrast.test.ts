import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const css = readFileSync(resolve(__dirname, '../app/globals.css'), 'utf8')
const block = (selector: string) => {
  const start = css.indexOf(`${selector} {`)
  return css.slice(start, css.indexOf('}', start))
}
const token = (scope: string, name: string) => {
  const m = scope.match(new RegExp(`--${name}: (#[0-9a-fA-F]{6})`))
  if (!m) throw new Error(`Không thấy --${name}`)
  return m[1]!
}
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi! + 0.05) / (lo! + 0.05)
}

describe('chữ phụ đủ đậm trên mọi nền chung (WCAG AA 4,5:1)', () => {
  for (const [ten, selector] of [['sáng', ':root'], ['tối', ':root[data-theme="dark"]']] as const) {
    const scope = block(selector)
    for (const chu of ['text2', 'text3']) for (const nen of ['bg', 'surface', 'surface2']) {
      it(`giao diện ${ten}: --${chu} trên --${nen}`, () => {
        expect(contrast(token(scope, chu), token(scope, nen))).toBeGreaterThanOrEqual(4.5)
      })
    }
  }
})
