import { describe, expect, it } from 'vitest'
import {
  accountStageOptions, createWorkerError, editWorkerError, fgCodeForStage, fgWarehouseLine, needsFgWarehouse, passwordState,
  workerPasswordError, workerWorkshopChangeMessage, workshopFieldRule, workshopForCreate,
} from './qlsxWorkerModel'

const base = { firstName: 'An', username: 'phoi.an', password: 'abcdefgh', stage: 'PHOI' as const, fgWarehouseCode: '', workshopId: 'x1' }

describe('ô Xưởng của form tạo công nhân', () => {
  it('QLSX gắn xưởng: chọn sẵn và khoá, không bắt chọn', () => {
    expect(workshopFieldRule('PHOI', 'x1')).toEqual({ locked: true, required: false })
    expect(createWorkerError({ ...base, workshopId: '', scopedWorkshopId: 'x1' })).toBeNull()
  })
  it('không gắn xưởng: bắt chọn với Phôi / Hàn / Sơn', () => {
    for (const s of ['PHOI', 'HAN', 'SON'] as const) {
      expect(workshopFieldRule(s, null)).toEqual({ locked: false, required: true })
      expect(createWorkerError({ ...base, stage: s, workshopId: '' })).toBe('Chọn xưởng của công nhân')
    }
  })
  it('không gắn xưởng: chuyền kiểm / đóng gói / KCS chuyền kiểm không bắt', () => {
    for (const s of ['CHUYEN_KIEM', 'DONG_GOI', 'KCS_CHUYEN_KIEM'] as const) {
      expect(workshopFieldRule(s, null).required).toBe(false)
    }
    expect(createWorkerError({ ...base, stage: 'KCS_CHUYEN_KIEM', workshopId: '' })).toBeNull()
  })
  it('chỉ gửi xưởng khi có chọn', () => {
    expect(workshopForCreate('x1')).toEqual({ workshopId: 'x1' })
    expect(workshopForCreate('')).toEqual({})
  })
  it('hộp hỏi đổi xưởng nhắc đăng xuất công nhân', () => {
    const t = workerWorkshopChangeMessage('An', null, 'Phú An')
    expect(t.message).toContain('chưa gắn xưởng → Phú An')
    expect(t.message).toContain('đăng xuất công nhân này trên mọi máy')
  })
})

describe('danh sách tổ', () => {
  it('không có Chuyền kiểm / Đóng gói, KCS chuyền kiểm chỉ khi bật công tắc quét', () => {
    expect(accountStageOptions(false)).toEqual(['PHOI', 'HAN', 'SON'])
    expect(accountStageOptions(true)).toEqual(['PHOI', 'HAN', 'SON', 'KCS_CHUYEN_KIEM'])
  })
  it('công nhân đang ở Chuyền kiểm / Đóng gói thì vẫn thấy đúng tổ hiện tại', () => {
    expect(accountStageOptions(false, 'CHUYEN_KIEM')).toEqual(['PHOI', 'HAN', 'SON', 'CHUYEN_KIEM'])
    expect(accountStageOptions(false, 'DONG_GOI')).toEqual(['PHOI', 'HAN', 'SON', 'DONG_GOI'])
    expect(accountStageOptions(false, 'HAN')).toEqual(['PHOI', 'HAN', 'SON'])
  })
  it('chỉ chuyền kiểm / đóng gói cần kho', () => {
    expect(needsFgWarehouse('CHUYEN_KIEM')).toBe(true)
    expect(needsFgWarehouse('DONG_GOI')).toBe(true)
    expect(needsFgWarehouse('PHOI')).toBe(false)
    expect(needsFgWarehouse('KCS_CHUYEN_KIEM')).toBe(false)
    expect(needsFgWarehouse(null)).toBe(false)
  })
})

describe('mật khẩu QLSX đặt', () => {
  it('bắt buộc, tối thiểu 8 ký tự', () => {
    expect(workerPasswordError('')).toBe('Nhập mật khẩu')
    expect(workerPasswordError('1234567')).toBe('Mật khẩu tối thiểu 8 ký tự')
    expect(workerPasswordError('12345678')).toBeNull()
  })
})

describe('form tạo công nhân', () => {
  it('đủ thông tin thì qua', () => expect(createWorkerError(base)).toBeNull())
  it('thiếu mật khẩu / mật khẩu ngắn thì chặn', () => {
    expect(createWorkerError({ ...base, password: '' })).toBe('Nhập mật khẩu')
    expect(createWorkerError({ ...base, password: 'abc' })).toBe('Mật khẩu tối thiểu 8 ký tự')
  })
  it('tổ chuyền kiểm / đóng gói bắt chọn kho', () => {
    expect(createWorkerError({ ...base, stage: 'DONG_GOI' })).toMatch(/Chọn kho thành phẩm/)
    expect(createWorkerError({ ...base, stage: 'CHUYEN_KIEM', fgWarehouseCode: 'KHO-TP1' })).toBeNull()
  })
  it('thiếu tên / tên đăng nhập ngắn thì chặn', () => {
    expect(createWorkerError({ ...base, firstName: ' ' })).toBe('Nhập tên công nhân')
    expect(createWorkerError({ ...base, username: 'ab' })).toMatch(/tối thiểu 3/)
  })
})

describe('sửa tổ / kho', () => {
  it('đổi sang đóng gói mà chưa chọn kho thì chặn', () => {
    expect(editWorkerError({ stage: 'DONG_GOI', fgWarehouseCode: '' })).toMatch(/Chọn kho/)
    expect(editWorkerError({ stage: 'HAN', fgWarehouseCode: '' })).toBeNull()
  })
  it('chỉ gửi mã kho cho tổ cần kho', () => {
    expect(fgCodeForStage('DONG_GOI', 'K1')).toEqual({ fgWarehouseCode: 'K1' })
    expect(fgCodeForStage('PHOI', 'K1')).toEqual({})
    expect(fgCodeForStage('DONG_GOI', '')).toEqual({})
  })
})

describe('hiển thị danh sách', () => {
  it('chưa đặt PIN cũ -> "Chưa có mật khẩu"', () => {
    expect(passwordState('PENDING').text).toBe('Chưa có mật khẩu')
    expect(passwordState('EXPIRED').text).toBe('Chưa có mật khẩu')
    expect(passwordState('SET').text).toBe('Đã có mật khẩu')
    expect(passwordState('ADMIN_SET').text).toBe('Đã có mật khẩu')
  })
  it('dòng kho thành phẩm', () => {
    expect(fgWarehouseLine({ stage: 'PHOI', fgWarehouseName: 'Kho A' })).toBeNull()
    expect(fgWarehouseLine({ stage: 'DONG_GOI', fgWarehouseCode: 'K1', fgWarehouseName: 'Kho A' })).toBe('Kho thành phẩm: Kho A')
    expect(fgWarehouseLine({ stage: 'DONG_GOI', fgWarehouseCode: 'K1' })).toBe('Kho thành phẩm: K1')
    expect(fgWarehouseLine({ stage: 'CHUYEN_KIEM' })).toBe('Chưa gắn kho thành phẩm')
  })
})
