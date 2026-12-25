import { describe, expect, it } from 'vitest'
import { shellPollingEnabled } from './shellPolling'

// Rà màn 23/12: công nhân /floor không có chuông / số việc chờ mà app vẫn hỏi unread-count + work-queue định kỳ.
describe('shellPollingEnabled - trang nào hỏi số chưa đọc / số việc chờ', () => {
  it('trang chính của app (có chuông, menu số đỏ): có hỏi', () => {
    expect(shellPollingEnabled('/')).toBe(true)
  })

  it('công nhân, đăng nhập, hướng dẫn, trang demo: không hỏi', () => {
    for (const p of ['/floor', '/floor/', '/login', '/guide', '/demo-ton-kho']) {
      expect(shellPollingEnabled(p), p).toBe(false)
    }
  })

  it('chỉ chặn đúng đường dẫn, không chặn trang khác tên gần giống', () => {
    expect(shellPollingEnabled('/floorplan')).toBe(true)
    expect(shellPollingEnabled('/guidebook')).toBe(true)
  })

  it('chưa biết đường dẫn (ngoài router, test): giữ như cũ là có hỏi', () => {
    expect(shellPollingEnabled(null)).toBe(true)
    expect(shellPollingEnabled(undefined)).toBe(true)
  })
})
