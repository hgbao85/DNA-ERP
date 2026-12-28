import { describe, expect, it } from 'vitest'
import { isStaleBuildError } from './screenErrorModel'

describe('isStaleBuildError', () => {
  it('lỗi nạp file JS của bản cũ -> phải tải lại trang', () => {
    expect(isStaleBuildError({ name: 'ChunkLoadError', message: 'x' })).toBe(true)
    expect(isStaleBuildError({ message: 'Loading chunk 123 failed.' })).toBe(true)
    expect(isStaleBuildError({ message: 'Loading CSS chunk 12 failed.' })).toBe(true)
    expect(isStaleBuildError({ message: 'Failed to load chunk /_next/static/chunks/a.js from module 1' })).toBe(true)
    expect(isStaleBuildError({ message: 'Failed to fetch dynamically imported module: http://x/a.js' })).toBe(true)
  })

  it('lỗi thường / không có lỗi -> cho thử lại', () => {
    expect(isStaleBuildError({ name: 'TypeError', message: "Cannot read properties of undefined (reading 'map')" })).toBe(false)
    expect(isStaleBuildError(new Error('Không tải được dữ liệu'))).toBe(false)
    expect(isStaleBuildError(null)).toBe(false)
  })
})
