import { describe, expect, it } from 'vitest'
import { accountStageOptions } from './qlsxWorkerModel'

// M21: tổ KCS chuyền kiểm phải chọn được kể cả khi cờ CK_DG_QR_ENABLED tắt (bản chính mặc định tắt).
// Dev có thể giữ tham số cờ đứng đầu (cũ) hoặc bỏ đi (accountStageOptions(currentStage?)): hàm bọc chọn cách gọi theo số tham số.
type Stage = Parameters<typeof accountStageOptions>[1]
const call = (currentStage?: Stage): unknown => {
  const fn = accountStageOptions as unknown as (...a: unknown[]) => unknown
  // chữ ký cũ có 2 tham số (cờ, tổ hiện tại); chữ ký mới chỉ 1 tham số (tổ hiện tại)
  return fn.length >= 2 ? fn(false, currentStage) : fn(currentStage)
}

describe('M21 tổ KCS chuyền kiểm luôn chọn được dù cờ quét tắt', () => {
  it('không có tổ hiện tại: Phôi, Hàn, Sơn rồi KCS chuyền kiểm', () => {
    expect(call()).toEqual(['PHOI', 'HAN', 'SON', 'KCS_CHUYEN_KIEM'])
  })
  it('đang ở tổ Chuyền kiểm: giữ tổ đó trước KCS chuyền kiểm', () => {
    expect(call('CHUYEN_KIEM')).toEqual(['PHOI', 'HAN', 'SON', 'CHUYEN_KIEM', 'KCS_CHUYEN_KIEM'])
  })
  it('đang ở tổ Hàn: không thêm tổ lạ, KCS chuyền kiểm vẫn ở cuối', () => {
    expect(call('HAN')).toEqual(['PHOI', 'HAN', 'SON', 'KCS_CHUYEN_KIEM'])
  })
})
