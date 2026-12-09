/**
 * QA 09/12/2026 - thủ kho thành phẩm nhập thay công nhân chuyền kiểm / đóng gói, ghi tên (tầng model + adapter, môi trường node).
 * AC7 (danh sách công nhân), AC8 (bảng xác nhận chuyền kiểm), AC10 (bảng xác nhận đóng gói "4 thùng"), AC11 (nhập tách từng người),
 * AC15 (kho tắt vẫn gửi được người làm), AC18 (khối "Lần nhập gần đây"). Không viết lại các ca đã có ở fgEntryModel.test.ts.
 * Không có bản nền cho FE: kiểm theo AC, không theo cách cài.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../../../services/core/http', () => ({
  http: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn() },
}))
vi.mock('../../../../services/production-invoice-item', () => ({
  resolveProductionInvoiceRef: vi.fn(async () => ({ productionInvoiceId: '7', itemId: '20' })),
}))

import { http } from '../../../../services/core/http'
import { getFgEntryRecent, getFgWorkers } from '../../../../services/fg-entry-api'
import { recordPackaging } from '../../../../services/packaging-api'
import { recordTransferCheck } from '../../../../services/transfer-check-api'
import {
  buildConfirmRows, fgPickMode, fgWorkerBlockReason, fgWorkerIdToSend, filterFgWorkers, formatRecentTime, summarizeFgRecent,
  type RecentInput,
} from './fgEntryModel'

const get = http.get as ReturnType<typeof vi.fn>
const post = http.post as ReturnType<typeof vi.fn>

beforeEach(() => {
  get.mockReset()
  post.mockReset()
  get.mockResolvedValue([])
  post.mockResolvedValue({})
})

describe('AC7: danh sách công nhân của ô "Công nhân đã làm"', () => {
  const list = [
    { id: 'a', name: 'Nguyễn Thị Hoa', username: 'hoant' },
    { id: 'b', name: 'Trần Văn Đức', username: 'ductv' },
    { id: 'c', name: 'Lê Văn Đặng', username: 'danglv' },
  ]

  it('gõ "nguyen" (không dấu, thường) tìm ra tên có dấu "Nguyễn"; "duc" ra Đức nhưng không ra Đặng', () => {
    expect(filterFgWorkers(list, 'nguyen').map((w) => w.id)).toEqual(['a'])
    expect(filterFgWorkers(list, 'duc').map((w) => w.id)).toEqual(['b'])
  })

  it('chữ "đ" tìm được bằng "d" và ngược lại', () => {
    expect(filterFgWorkers(list, 'dang').map((w) => w.id)).toEqual(['c'])
    expect(filterFgWorkers(list, 'Đặng').map((w) => w.id)).toEqual(['c'])
  })

  it('gõ không khớp ai thì rỗng (ô chọn không bịa người), khoảng trắng thừa không làm hỏng', () => {
    expect(filterFgWorkers(list, 'khong-co-ai')).toEqual([])
    expect(filterFgWorkers(list, '  nguyen  ').map((w) => w.id)).toEqual(['a'])
  })

  it('công nhân chưa đổi mật khẩu vẫn nằm trong danh sách chọn được (BE gửi pinPending, FE không lọc bỏ)', () => {
    const withPending = [{ id: 'p', name: 'Phạm Chờ', username: 'cho', pinPending: true }]
    expect(filterFgWorkers(withPending, '').map((w) => w.id)).toEqual(['p'])
  })

  it('kho bật, chưa chọn công nhân: nút lưu bị chặn với đúng câu "Chọn công nhân đã làm"', () => {
    expect(fgWorkerBlockReason('pick', 'TRANSFER_CHECK', 3, '')).toBe('Chọn công nhân đã làm')
    expect(fgWorkerBlockReason('pick', 'TRANSFER_CHECK', 3, 'a')).toBeNull()
  })

  it('lúc đang tải danh sách mà kho chưa rõ bật hay tắt: KHÔNG coi là tắt (tránh lưu thiếu tên)', () => {
    expect(fgPickMode(null, true, null)).toBe('loading')
    expect(fgWorkerBlockReason('loading', 'PACKAGING', 0, '')).not.toBeNull()
    expect(fgWorkerIdToSend('loading', 'a')).toBeUndefined()
  })
})

describe('AC8: bảng xác nhận chuyền kiểm', () => {
  it('có đủ tên công nhân, lệnh, SKU, mảnh, số theo đúng thứ tự', () => {
    const rows = buildConfirmRows({
      workerName: 'Nguyễn Thị Hoa', piCode: 'LSX-101', sku: 'SKU-A', pieceName: 'Thân trên', qty: 3, unit: 'mảnh',
    })
    expect(rows).toEqual([
      { label: 'Công nhân', value: 'Nguyễn Thị Hoa' },
      { label: 'Lệnh', value: 'LSX-101' },
      { label: 'SKU', value: 'SKU-A' },
      { label: 'Mảnh', value: 'Thân trên' },
      { label: 'Số', value: '3 mảnh' },
    ])
  })

  it('thiếu mã lệnh / SKU thì hiện "—", không để ô trống hay chữ "undefined"', () => {
    const rows = buildConfirmRows({ workerName: 'Hoa', piCode: '', sku: '', qty: 1, unit: 'mảnh' })
    expect(rows.find((r) => r.label === 'Lệnh')?.value).toBe('—')
    expect(rows.find((r) => r.label === 'SKU')?.value).toBe('—')
    expect(JSON.stringify(rows)).not.toContain('undefined')
  })

  it('AC8 "và số dòng lỗi nếu có": bảng xác nhận nêu số dòng lỗi khi người nhập có gõ lỗi kèm', () => {
    // Hợp đồng AC8: bảng ghi "(và số dòng lỗi nếu có)". Truyền thêm số dòng lỗi qua trường lỏng để file biên dịch dù kiểu chưa có.
    const input = { workerName: 'Hoa', piCode: 'LSX-101', sku: 'SKU-A', pieceName: 'Chân', qty: 3, unit: 'mảnh', defectCount: 2 }
    const rows = buildConfirmRows(input)
    const defectRow = rows.find((r) => /lỗi/i.test(r.label))
    expect(defectRow, 'bảng xác nhận không có dòng nào nói về lỗi').toBeDefined()
    expect(defectRow?.value).toContain('2')
  })
})

describe('AC10 / AC11: bảng xác nhận đóng gói, nhập tách từng người', () => {
  it('đóng gói ghi "4 thùng", không có dòng Mảnh', () => {
    const rows = buildConfirmRows({ workerName: 'Lê Văn Đức', piCode: 'LSX-101', sku: 'SKU-S', qty: 4, unit: 'thùng' })
    expect(rows.map((r) => r.label)).toEqual(['Công nhân', 'Lệnh', 'SKU', 'Số'])
    expect(rows[3].value).toBe('4 thùng')
  })

  it('hai lần nhập cho 2 công nhân: mỗi lần chỉ gửi đúng 1 mã công nhân', () => {
    expect(fgWorkerIdToSend('pick', 'dg-a')).toBe('dg-a')
    expect(fgWorkerIdToSend('pick', 'dg-b')).toBe('dg-b')
  })
})

describe('AC15: kho tắt', () => {
  it('kho tắt: không bắt chọn, không gửi mã công nhân (form như cũ)', () => {
    const mode = fgPickMode({ enabled: false, workers: [] }, false, null)
    expect(mode).toBe('off')
    expect(fgWorkerBlockReason(mode, 'PACKAGING', 0, '')).toBeNull()
    expect(fgWorkerIdToSend(mode, 'dg-a')).toBeUndefined()
  })
})

describe('AC9 / AC10: gửi lên BE đúng đường dẫn và có mã người làm', () => {
  it('chuyền kiểm: POST …/transfer-check mang workerId + số + mảnh', async () => {
    await recordTransferCheck({} as never, { pieceId: '30', checkedQty: 3, workerId: 'ck-a' })
    expect(post).toHaveBeenCalledWith('/production-invoices/7/items/20/transfer-check', {
      pieceId: '30', checkedQty: 3, workerId: 'ck-a',
    })
  })

  it('đóng gói: POST …/packaging mang workerId + số thùng', async () => {
    await recordPackaging({} as never, { boxesPacked: 4, workerId: 'dg-a' })
    expect(post).toHaveBeenCalledWith('/production-invoices/7/items/20/packaging', { boxesPacked: 4, workerId: 'dg-a' })
  })

  it('kho tắt (không có workerId): thân gửi đi không có khoá workerId', async () => {
    await recordPackaging({} as never, { boxesPacked: 2, workerId: fgWorkerIdToSend('off', 'dg-a') })
    const body = post.mock.calls[0][1] as Record<string, unknown>
    expect(body.workerId).toBeUndefined()
    expect(JSON.parse(JSON.stringify(body))).toEqual({ boxesPacked: 2 })
  })

  it('lấy danh sách công nhân: kind nằm trong query, mã được mã hoá', async () => {
    await getFgWorkers('7', '20', 'TRANSFER_CHECK')
    expect(get).toHaveBeenCalledWith('/production-invoices/7/items/20/fg-workers?kind=TRANSFER_CHECK')
    await getFgWorkers('7', '20', 'PACKAGING')
    expect(get).toHaveBeenLastCalledWith('/production-invoices/7/items/20/fg-workers?kind=PACKAGING')
  })
})

describe('AC18: "Lần nhập gần đây"', () => {
  const row = (o: Partial<RecentInput> = {}): RecentInput => ({
    id: '1', at: '2026-12-09T08:05:00', piCode: 'LSX-1', sku: 'SKU-A', pieceName: 'Chân', qty: 5,
    workerName: 'Hoa', enteredByName: 'Thủ kho', ...o,
  })

  it('gọi đúng đường dẫn, mặc định 20 dòng', async () => {
    await getFgEntryRecent('PACKAGING')
    expect(get).toHaveBeenCalledWith('/production-invoices/fg-entry/recent?kind=PACKAGING&limit=20')
  })

  it('giữ nguyên thứ tự BE (mới nhất trước), không tự sắp lại', () => {
    const v = summarizeFgRecent([row({ id: 'm', at: '2026-12-09T09:00:00' }), row({ id: 'c', at: '2026-12-09T07:00:00' })])
    expect(v.map((r) => r.key)).toEqual(['m', 'c'])
  })

  it('dòng cũ chưa có người làm hoặc tên toàn khoảng trắng: "Chưa rõ người"; dòng có tên giữ tên', () => {
    const [a, b, c] = summarizeFgRecent([row({ workerName: null }), row({ id: '2', workerName: '   ' }), row({ id: '3', workerName: 'Hoa' })])
    expect(a.worker).toBe('Chưa rõ người')
    expect(b.worker).toBe('Chưa rõ người')
    expect(c.worker).toBe('Hoa')
  })

  it('người nhập luôn hiện; thiếu tên người nhập thì "—"', () => {
    const [a, b] = summarizeFgRecent([row(), row({ id: '2', enteredByName: '' })])
    expect(a.enteredBy).toBe('Thủ kho')
    expect(b.enteredBy).toBe('—')
  })

  it('số 0 vẫn hiện "0" (không bị coi là rỗng); đóng gói (mảnh null) không có chữ null', () => {
    const [v] = summarizeFgRecent([row({ qty: 0, pieceName: null })])
    expect(v.qty).toBe('0')
    expect(v.pieceName).toBe('')
  })

  it('giờ hiển thị dd/MM HH:mm, ngày một chữ số có số 0 đứng trước', () => {
    expect(formatRecentTime('2026-01-05T07:03:00')).toBe('05/01 07:03')
  })
})
