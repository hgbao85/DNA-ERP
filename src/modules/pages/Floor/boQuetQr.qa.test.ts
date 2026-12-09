/**
 * QA 09/12/2026 - bỏ quét QR của công nhân (tầng model + adapter + soát mã nguồn, môi trường node).
 * AC20 (Sản lượng của tôi: tổng "mảnh" / "thùng"), AC21 (không xin số của người khác), AC30 (mật khẩu tối thiểu 8),
 * AC39 (đổi mật khẩu), AC41 (tab Công nhân hết chữ PIN), AC38 / AC56 (không còn màn đặt PIN trong mã FE).
 * Không có bản nền cho FE: kiểm theo AC. Không lặp lại các ca đã có ở myFgOutputModel.test.ts / qlsxWorkerModel.test.ts.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../../services/core/http', () => ({
  http: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn() },
}))

import { http } from '../../../services/core/http'
import { floorAdmin, getMyFgOutput, type BeMyFgOutputRow } from '../../../services/floor-api'
import {
  changePasswordError, fgDayTotal, fgQtyText, fgRangeError, fgTotalFor, FG_KIND_LABEL, groupFgRowsByDay,
} from './ckdg/myFgOutputModel'
import { createWorkerError, passwordState, workerPasswordError } from './qlsxWorkerModel'

const get = http.get as ReturnType<typeof vi.fn>
const post = http.post as ReturnType<typeof vi.fn>

beforeEach(() => {
  get.mockReset()
  post.mockReset()
  get.mockResolvedValue({ rows: [], totals: [] })
  post.mockResolvedValue({})
})

const row = (o: Partial<BeMyFgOutputRow> = {}): BeMyFgOutputRow => ({
  kind: 'PACKAGING', at: '2026-12-09T08:00:00', piCode: 'LSX-1', sku: 'SKU-S', pieceName: null, qty: 4, enteredByName: 'Thủ kho', ...o,
})

describe('AC20: Sản lượng của tôi - công nhân đóng gói', () => {
  it('2 lần 4 thùng: tổng ngày và tổng khoảng đều ghi "8 thùng" (chữ thùng, không phải mảnh)', () => {
    const rows = [row({ qty: 4, at: '2026-12-09T09:00:00' }), row({ qty: 4, at: '2026-12-09T08:00:00' })]
    const [[, day]] = groupFgRowsByDay(rows)
    expect(fgDayTotal(day)).toBe('8 thùng')
    expect(fgTotalFor([{ kind: 'PACKAGING', unit: 'thùng', qty: 8 }], 'PACKAGING')).toBe('8 thùng')
    expect(`${FG_KIND_LABEL.PACKAGING}: ${fgTotalFor([{ kind: 'PACKAGING', unit: 'thùng', qty: 8 }], 'PACKAGING')}`).toBe('Đóng gói: 8 thùng')
  })

  it('công nhân chuyền kiểm 3 + 5 mảnh: "Chuyền kiểm: 8 mảnh"', () => {
    const totals = [{ kind: 'TRANSFER_CHECK' as const, unit: 'mảnh' as const, qty: 8 }]
    expect(`${FG_KIND_LABEL.TRANSFER_CHECK}: ${fgTotalFor(totals, 'TRANSFER_CHECK')}`).toBe('Chuyền kiểm: 8 mảnh')
  })

  it('đơn vị lấy theo BE trả về khi có (BE là nguồn đúng), chỉ dùng mặc định khi BE chưa có loại đó', () => {
    expect(fgTotalFor([{ kind: 'PACKAGING', unit: 'thùng', qty: 2 }], 'PACKAGING')).toBe('2 thùng')
    expect(fgTotalFor([], 'TRANSFER_CHECK')).toBe('0 mảnh')
  })

  it('số lớn có dấu phân cách hàng nghìn kiểu Việt, số lẻ 0 vẫn hiện "0"', () => {
    expect(fgQtyText({ kind: 'PACKAGING', qty: 1234 })).toMatch(/^1[.  ]?234 thùng$/)
    expect(fgQtyText({ kind: 'TRANSFER_CHECK', qty: 0 })).toBe('0 mảnh')
  })

  it('một ngày có cả chuyền kiểm lẫn đóng gói (tài khoản lệch tổ): cộng riêng từng loại, không trộn mảnh với thùng', () => {
    const day = [row({ qty: 3 }), row({ kind: 'TRANSFER_CHECK', qty: 5 })]
    const txt = fgDayTotal(day)
    expect(txt).toContain('3 thùng')
    expect(txt).toContain('5 mảnh')
    expect(txt).not.toContain('8')
  })
})

describe('AC21: công nhân không xin được số của người khác', () => {
  it('gọi my-fg-output chỉ với from / to, KHÔNG có workerId / userId trong query', async () => {
    await getMyFgOutput('2026-12-03', '2026-12-09')
    expect(get).toHaveBeenCalledTimes(1)
    const url = get.mock.calls[0][0] as string
    expect(url).toBe('/floor/my-fg-output?from=2026-12-03&to=2026-12-09')
    expect(url).not.toMatch(/worker|user/i)
  })

  it('khoảng 90 ngày bị chặn ngay ở máy với đúng câu BE: "Chỉ xem tối đa 62 ngày"', () => {
    expect(fgRangeError('2026-09-10', '2026-12-09')).toBe('Chỉ xem tối đa 62 ngày')
  })
})

describe('AC30 / AC39: mật khẩu tối thiểu 8 ở mọi chỗ', () => {
  it('QLSX đặt mật khẩu: 7 ký tự bị chặn, 8 ký tự qua, trống bị chặn', () => {
    expect(workerPasswordError('1234567')).toBe('Mật khẩu tối thiểu 8 ký tự')
    expect(workerPasswordError('12345678')).toBeNull()
    expect(workerPasswordError('')).toBe('Nhập mật khẩu')
  })

  it('tạo công nhân Phôi / Chuyền kiểm bằng mật khẩu 7 ký tự: không gửi được', () => {
    const base = { firstName: 'Hoa', username: 'hoa.cn', password: '1234567', fgWarehouseCode: 'tp1' }
    expect(createWorkerError({ ...base, stage: 'PHOI' })).toBe('Mật khẩu tối thiểu 8 ký tự')
    expect(createWorkerError({ ...base, stage: 'CHUYEN_KIEM' })).toBe('Mật khẩu tối thiểu 8 ký tự')
    expect(createWorkerError({ ...base, password: '12345678', stage: 'CHUYEN_KIEM' })).toBeNull()
  })

  it('công nhân tự đổi mật khẩu: mới 7 ký tự bị chặn nêu số 8; đúng 8 ký tự qua', () => {
    expect(changePasswordError('matkhaucu1', '1234567', '1234567')).toBe('Mật khẩu mới tối thiểu 8 ký tự')
    expect(changePasswordError('matkhaucu1', '12345678', '12345678')).toBeNull()
  })

  it('QLSX tạo công nhân: thân POST mang password, đặt lại mật khẩu gửi { password } vào route reset-pin cũ', async () => {
    await floorAdmin.createWorker({ username: 'cn1', firstName: 'An', lastName: 'Nguyen', stage: 'DONG_GOI', password: 'MatKhau-123', fgWarehouseCode: 'tp1' })
    expect(post).toHaveBeenCalledWith('/floor/workers', {
      username: 'cn1', firstName: 'An', lastName: 'Nguyen', stage: 'DONG_GOI', password: 'MatKhau-123', fgWarehouseCode: 'tp1',
    })
    await floorAdmin.resetWorkerPassword('w-9', 'MatKhau-456')
    expect(post).toHaveBeenLastCalledWith('/floor/workers/w-9/reset-pin', { password: 'MatKhau-456' })
  })
})

describe('AC41: tab Công nhân hết chữ PIN', () => {
  const states = ['SET', 'ADMIN_SET', 'PENDING', 'EXPIRED'] as const

  it('mọi nhãn trạng thái mật khẩu không chứa "PIN" (không phân biệt hoa thường), không nhắc "tự đặt" / "hạn"', () => {
    for (const s of states) {
      const t = passwordState(s).text
      expect(t).not.toMatch(/pin/i)
      expect(t).not.toMatch(/tự đặt|hạn/i)
    }
  })

  it('chờ đặt / quá hạn cũ đều gộp thành "Chưa có mật khẩu"; còn lại là nhãn "có mật khẩu"', () => {
    expect(passwordState('PENDING').text).toBe('Chưa có mật khẩu')
    expect(passwordState('EXPIRED').text).toBe('Chưa có mật khẩu')
    for (const s of ['SET', 'ADMIN_SET'] as const) {
      expect(passwordState(s).text).toMatch(/^(Đã )?có mật khẩu$/i)
    }
  })

  // Lead 09/12: chữ trên màn là "Đã có mật khẩu" (spec AC41 sửa theo).
  it('AC41 nhãn đúng chữ: tài khoản đã có mật khẩu ghi "Đã có mật khẩu"', () => {
    expect(passwordState('SET').text).toBe('Đã có mật khẩu')
    expect(passwordState('ADMIN_SET').text).toBe('Đã có mật khẩu')
  })
})

describe('AC38 / AC56: mã FE không còn màn đặt PIN, chữ PIN không hiện cho người dùng', () => {
  const root = resolve(__dirname, '../../..')
  /** Bỏ dòng chú thích (// , *, /*) - chỉ soát phần mã / chữ hiển thị. */
  const code = (rel: string) =>
    readFileSync(resolve(root, rel), 'utf8')
      .split('\n')
      .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
      .join('\n')

  it('trang công nhân /floor và tab Công nhân của QLSX: không còn chữ PIN trong phần mã / chữ hiển thị', () => {
    expect(code('modules/pages/Floor/FloorScanApp.tsx')).not.toMatch(/\bPIN\b/)
    expect(code('modules/pages/Floor/QlsxSetup.tsx')).not.toMatch(/\bPIN\b/)
  })

  it('không còn gọi pin-status / pin-setup, không còn import PinLogin / usePinLogin ở các file chính', () => {
    for (const rel of [
      'modules/pages/Floor/FloorScanApp.tsx', 'modules/pages/Floor/QlsxSetup.tsx', 'services/floor-api.ts', 'context/AuthContext.tsx',
      'modules/LoginPage.tsx',
    ]) {
      expect(code(rel), rel).not.toMatch(/pin-status|pin-setup|PinLogin|usePinLogin/)
    }
  })
})
