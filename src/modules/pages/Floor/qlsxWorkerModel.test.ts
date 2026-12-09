import { describe, expect, it } from 'vitest'
import {
  accountStageOptions, createWorkerError, editWorkerError, fgCodeForStage, fgWarehouseLine, needsFgWarehouse, passwordState,
  workerPasswordError,
} from './qlsxWorkerModel'

const base = { firstName: 'An', username: 'phoi.an', password: 'abcdefgh', stage: 'PHOI' as const, fgWarehouseCode: '' }

describe('danh sách tổ', () => {
  it('Chuyền kiểm / Đóng gói luôn có, KCS chuyền kiểm chỉ khi bật công tắc quét', () => {
    expect(accountStageOptions(false)).toEqual(['PHOI', 'HAN', 'SON', 'CHUYEN_KIEM', 'DONG_GOI'])
    expect(accountStageOptions(true)).toContain('KCS_CHUYEN_KIEM')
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
