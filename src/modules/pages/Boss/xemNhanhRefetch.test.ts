import { describe, expect, it } from 'vitest'
import { queueRefetchStep } from './bossModel'

// Rà màn 23/12: mở Xem nhanh luôn tải 2 lần (mỗi lần BE ~1.500 truy vấn) vì mốc số việc chờ khởi tạo bằng 0, tới khi
// /me/work-queue về (vd 1) thì coi là "đổi" và tải lại. Chỉ được tải lại khi số việc chờ ĐỔI sau lần đã biết.
describe('queueRefetchStep - Xem nhanh tải lại khi số việc chờ đổi', () => {
  it('số việc chờ chưa về: không tải lại, chưa lấy mốc', () => {
    expect(queueRefetchStep(null, false, 0)).toEqual({ prev: null, refetch: false })
  })

  it('số việc chờ về lần đầu (1): chỉ lấy mốc, KHÔNG tải lại', () => {
    expect(queueRefetchStep(null, true, 1)).toEqual({ prev: 1, refetch: false })
  })

  it('đã có mốc 1, vừa duyệt xong còn 0: tải lại', () => {
    expect(queueRefetchStep(1, true, 0)).toEqual({ prev: 0, refetch: true })
  })

  it('đã có mốc, số không đổi: không tải lại', () => {
    expect(queueRefetchStep(2, true, 2)).toEqual({ prev: 2, refetch: false })
  })

  it('cả lượt mở màn: chưa về → về 1 → vẫn 1 → còn 0 = đúng 1 lần tải lại', () => {
    let prev: number | null = null
    let refetches = 0
    for (const [loaded, total] of [[false, 0], [true, 1], [true, 1], [true, 0]] as const) {
      const s = queueRefetchStep(prev, loaded, total)
      prev = s.prev
      if (s.refetch) refetches += 1
    }
    expect(refetches).toBe(1)
  })
})
