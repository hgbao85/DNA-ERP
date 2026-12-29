import { beforeEach, describe, expect, it, vi } from 'vitest'
import { updateSystemConfig } from '../../../../services/system-config-api'
import { cutConfigView, setCutSource } from './mcFields'

const h = vi.hoisted(() => ({ put: vi.fn() }))
vi.mock('../../../../services/core/http', () => ({ http: h }))

beforeEach(() => { h.put.mockReset() })

const workshops = [{ code: 'PA' }, { code: 'TS' }]

describe('thu gọn phần thông số ERP tự tính', () => {
  it('chỉ thu gọn khi mọi xưởng đều nhập từ tool', () => {
    expect(cutConfigView(workshops, { PA: 'IMPORT', TS: 'IMPORT' }).importing).toBe(true)
    expect(cutConfigView(workshops, { PA: 'IMPORT', TS: 'SOLVER' }).importing).toBe(false)
  })

  it('xưởng chưa đặt gì là ERP tự tính', () => {
    expect(cutConfigView(workshops, { PA: 'IMPORT' }).importing).toBe(false)
    expect(cutConfigView(workshops, {}).importing).toBe(false)
    expect(cutConfigView(workshops, undefined).importing).toBe(false)
  })

  it('đang tải hoặc không tải được danh sách xưởng thì không thu gọn', () => {
    expect(cutConfigView([], { PA: 'IMPORT' }).importing).toBe(false)
  })

  it('mã xưởng đã ngừng còn sót trong cấu hình không ảnh hưởng', () => {
    expect(cutConfigView([{ code: 'PA' }], { PA: 'IMPORT', CU: 'SOLVER' }).importing).toBe(true)
  })
})

describe('đổi nơi lấy bảng cắt của 1 xưởng', () => {
  it('chọn "Nhập từ tool" thì ghi khoá của đúng xưởng đó', () => {
    expect(setCutSource({ TS: 'IMPORT' }, 'PA', 'IMPORT')).toEqual({ TS: 'IMPORT', PA: 'IMPORT' })
    expect(setCutSource(undefined, 'PA', 'IMPORT')).toEqual({ PA: 'IMPORT' })
  })

  it('chọn "ERP tự tính" thì bỏ khoá, không sửa thẳng vào cấu hình đang có', () => {
    const saved = { PA: 'IMPORT', TS: 'IMPORT' } as const
    expect(setCutSource(saved, 'PA', 'SOLVER')).toEqual({ TS: 'IMPORT' })
    expect(saved).toEqual({ PA: 'IMPORT', TS: 'IMPORT' })
  })

  it('lưu cấu hình có gửi nơi lấy bảng cắt, kể cả khi mọi xưởng về ERP tự tính', async () => {
    h.put.mockResolvedValue({})
    await updateSystemConfig({ cutPlanSourceByWorkshop: { PA: 'IMPORT' } })
    await updateSystemConfig({ cutPlanSourceByWorkshop: {} })
    expect(h.put.mock.calls.map((c) => c[1].cutPlanSourceByWorkshop)).toEqual([{ PA: 'IMPORT' }, {}])
  })
})
