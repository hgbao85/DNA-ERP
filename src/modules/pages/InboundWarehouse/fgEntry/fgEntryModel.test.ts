import { describe, expect, it } from 'vitest'
import {
  buildConfirmRows, emptyWorkersText, fgPickMode, fgWorkerBlockReason, fgWorkerIdToSend, filterFgWorkers,
  formatRecentTime, summarizeFgRecent,
} from './fgEntryModel'

const workers = [
  { id: 'a', name: 'Nguyễn Văn Đức', username: 'ducnv' },
  { id: 'b', name: 'Lê Thị Hoa', username: 'hoalt' },
]

describe('fgPickMode', () => {
  it('kho bật = pick, kho tắt = off', () => {
    expect(fgPickMode({ enabled: true, workers }, false, null)).toBe('pick')
    expect(fgPickMode({ enabled: false, workers: [] }, false, null)).toBe('off')
  })
  it('chưa có dữ liệu: loading / error', () => {
    expect(fgPickMode(null, true, null)).toBe('loading')
    expect(fgPickMode(null, false, 'lỗi')).toBe('error')
  })
})

describe('fgWorkerBlockReason', () => {
  it('kho tắt không chặn', () => {
    expect(fgWorkerBlockReason('off', 'PACKAGING', 0, '')).toBeNull()
  })
  it('kho bật chưa có công nhân nào', () => {
    expect(fgWorkerBlockReason('pick', 'PACKAGING', 0, '')).toBe('Kho này chưa có công nhân đóng gói - báo QLSX tạo tài khoản')
    expect(emptyWorkersText('TRANSFER_CHECK')).toBe('Kho này chưa có công nhân chuyền kiểm - báo QLSX tạo tài khoản')
  })
  it('kho bật chưa chọn / đã chọn', () => {
    expect(fgWorkerBlockReason('pick', 'TRANSFER_CHECK', 2, '')).toBe('Chọn công nhân đã làm')
    expect(fgWorkerBlockReason('pick', 'TRANSFER_CHECK', 2, 'a')).toBeNull()
  })
  it('đang tải / lỗi tải thì chặn', () => {
    expect(fgWorkerBlockReason('loading', 'PACKAGING', 0, '')).not.toBeNull()
    expect(fgWorkerBlockReason('error', 'PACKAGING', 0, '')).not.toBeNull()
  })
})

describe('fgWorkerIdToSend', () => {
  it('chỉ gửi khi kho bật và đã chọn', () => {
    expect(fgWorkerIdToSend('pick', 'a')).toBe('a')
    expect(fgWorkerIdToSend('pick', '')).toBeUndefined()
    expect(fgWorkerIdToSend('off', 'a')).toBeUndefined()
  })
})

describe('filterFgWorkers', () => {
  it('tìm không dấu theo tên và tên đăng nhập', () => {
    expect(filterFgWorkers(workers, 'Nguyễn').map((w) => w.id)).toEqual(['a'])
    expect(filterFgWorkers(workers, 'HOALT').map((w) => w.id)).toEqual(['b'])
    expect(filterFgWorkers(workers, '').length).toBe(2)
  })
  it('người đang chọn luôn còn trong danh sách', () => {
    expect(filterFgWorkers(workers, 'hoa', 'a').map((w) => w.id)).toEqual(['a', 'b'])
  })
})

describe('buildConfirmRows', () => {
  it('chuyền kiểm có mảnh', () => {
    const rows = buildConfirmRows({ workerName: 'Hoa', piCode: 'PI-1', sku: 'SKU1', pieceName: 'Chân', qty: 5, unit: 'mảnh' })
    expect(rows.map((r) => r.label)).toEqual(['Công nhân', 'Lệnh', 'SKU', 'Mảnh', 'Số'])
    expect(rows[4].value).toBe('5 mảnh')
  })
  it('đóng gói không có mảnh', () => {
    const rows = buildConfirmRows({ workerName: 'Hoa', piCode: 'PI-1', sku: 'SKU1', qty: 3, unit: 'thùng' })
    expect(rows.map((r) => r.label)).toEqual(['Công nhân', 'Lệnh', 'SKU', 'Số'])
    expect(rows[3].value).toBe('3 thùng')
  })
})

describe('summarizeFgRecent', () => {
  it('người làm null = Chưa rõ người', () => {
    const [v] = summarizeFgRecent([
      { id: '1', at: '2026-12-09T03:05:00', piCode: 'PI-1', sku: 'S', pieceName: null, qty: 4, workerName: null, enteredByName: 'Kho' },
    ])
    expect(v.worker).toBe('Chưa rõ người')
    expect(v.pieceName).toBe('')
    expect(v.qty).toBe('4')
  })
  it('rỗng / null', () => {
    expect(summarizeFgRecent(null)).toEqual([])
  })
  it('giờ sai định dạng', () => {
    expect(formatRecentTime('xx')).toBe('—')
    expect(formatRecentTime('2026-12-09T03:05:00')).toBe('09/12 03:05')
  })
})
