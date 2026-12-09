/**
 * UF1 - model màn "Nhập sản lượng" (Gói 2: thống kê nhập thay công nhân). Test theo AC, hàm thuần, không DOM.
 * AC1 / AC6: xưởng chọn được + câu khi chưa xưởng nào bật, tổ theo statsStages; AC7: chữ loại máy; AC8 (+ Q10): tìm công nhân
 * không dấu; AC9: bảng xác nhận; AC35: giữ lựa chọn sau lưu + tóm tắt "Lần nhập gần đây".
 * Module chưa có (bản nền) thì nạp rỗng: ca đỏ vì "hàm chưa có".
 */
import { describe, expect, it } from 'vitest'

interface Workshop { id: string; code: string; name: string; statsEntryEnabled: boolean }
interface Choice { id: string; name: string; enabled: boolean; note: string | null }
interface Selection {
  workshopId: string | null
  stage: string | null
  workstationId: string | null
  workerId: string | null
  productionInvoiceId: string | null
  productionOrderId: string | null
}
interface Recent {
  floorReportId: string
  createdAt: string
  workerName: string | null
  enteredByName: string
  workstationName: string | null
  lsxCode: string | null
  skuCode: string | null
  summary: string
  qty: number
}
interface RecentView { key: string; time: string; worker: string; where: string; what: string; qty: number; enteredBy: string }

interface Model {
  canUseStatsEntry: (u: { statsStages?: readonly string[] | null } | null | undefined) => boolean
  stageChoices: (s: readonly string[] | null | undefined) => string[]
  workshopChoices: (w: readonly Workshop[] | null | undefined) => Choice[]
  defaultWorkshopId: (c: readonly Choice[]) => string | null
  noWorkshopText: (c: readonly Choice[]) => string | null
  machineKindText: (w: { kind: string; processStep: string | null }) => string
  filterWorkers: (w: { id: string; fullName: string; username: string }[], q: string) => { id: string }[]
  changeSelection: (s: Selection, field: keyof Selection, value: string | null) => Selection
  keepAfterSave: (s: Selection) => Selection
  buildConfirmation: (i: {
    workerName: string | null | undefined
    workstationName: string | null | undefined
    lsxCode: string | null | undefined
    skuCode: string | null | undefined
  }) => { context: string; lines: { label: string; value: string }[] }
  summarizeRecent: (r: readonly Recent[] | null | undefined) => RecentView[]
  recentTime: (iso: string) => string
  savedText: (summary: string, workerName: string | null | undefined, time: string) => string
}

const MODULE_PATH = './statsEntryModel'

async function loadModel(): Promise<Partial<Model>> {
  try {
    return (await import(/* @vite-ignore */ MODULE_PATH)) as Partial<Model>
  } catch {
    return {}
  }
}

function need<K extends keyof Model>(m: Partial<Model>, name: K): Model[K] {
  const f = m[name]
  if (typeof f !== 'function') throw new Error(`statsEntryModel.${String(name)} is not a function (hàm chưa có)`)
  return f as Model[K]
}

const WA: Workshop = { id: '1', code: 'WA', name: 'Xưởng A', statsEntryEnabled: true }
const WB: Workshop = { id: '2', code: 'WB', name: 'Xưởng B', statsEntryEnabled: false }

const FULL: Selection = {
  workshopId: '1', stage: 'PHOI', workstationId: '10', workerId: 'u-1', productionInvoiceId: '7', productionOrderId: '9',
}

describe('UF1 AC1 / AC6 - xưởng chọn được', () => {
  it('AC6: xưởng tắt vẫn hiện nhưng KHÔNG chọn được, kèm lý do; xưởng bật chọn được', async () => {
    const m = await loadModel()
    const c = need(m, 'workshopChoices')([WA, WB])
    expect(c.map((x) => [x.id, x.enabled])).toEqual([['1', true], ['2', false]])
    expect(c[0].note).toBeNull()
    expect(c[1].note).toMatch(/chưa bật/i)
  })

  it('AC6: chỉ có đúng 1 xưởng bật thì chọn sẵn; 2 xưởng bật hoặc không có xưởng bật thì không chọn sẵn', async () => {
    const m = await loadModel()
    const wc = need(m, 'workshopChoices')
    const def = need(m, 'defaultWorkshopId')
    expect(def(wc([WA, WB]))).toBe('1')
    expect(def(wc([WA, { ...WB, statsEntryEnabled: true }]))).toBeNull()
    expect(def(wc([WB]))).toBeNull()
    expect(def(wc([]))).toBeNull()
  })

  it('AC1: mọi xưởng tắt (mặc định sau migration) → có câu hướng dẫn, không có xưởng nào để chọn', async () => {
    const m = await loadModel()
    const wc = need(m, 'workshopChoices')
    const text = need(m, 'noWorkshopText')
    const msg = text(wc([WB, { ...WB, id: '3' }]))
    expect(msg).toMatch(/Chưa xưởng nào bật/)
    expect(text(wc([WA, WB]))).toBeNull()
  })

  it('AC1: BE trả null / rỗng không làm hỏng màn (không ném, có câu báo)', async () => {
    const m = await loadModel()
    const wc = need(m, 'workshopChoices')
    expect(wc(null)).toEqual([])
    expect(wc(undefined)).toEqual([])
    expect(need(m, 'noWorkshopText')([])).toEqual(expect.any(String))
  })
})

describe('UF1 AC6 - tổ theo statsStages', () => {
  it('AC6: TK gộp [PHOI,HAN] thấy Phôi, Hàn (đúng thứ tự), không thấy Sơn', async () => {
    const m = await loadModel()
    expect(need(m, 'stageChoices')(['HAN', 'PHOI'])).toEqual(['PHOI', 'HAN'])
  })

  it('AC6: TK Sơn chỉ thấy Sơn; trùng và giá trị lạ bị bỏ; rỗng / null = không tổ nào', async () => {
    const m = await loadModel()
    const sc = need(m, 'stageChoices')
    expect(sc(['SON'])).toEqual(['SON'])
    expect(sc(['SON', 'SON', 'KHO', ''])).toEqual(['SON'])
    expect(sc([])).toEqual([])
    expect(sc(null)).toEqual([])
    expect(sc(undefined)).toEqual([])
  })

  it('AC30: menu "Nhập sản lượng" chỉ có khi statsStages khác rỗng (thủ kho thường không có)', async () => {
    const m = await loadModel()
    const can = need(m, 'canUseStatsEntry')
    expect(can({ statsStages: ['PHOI'] })).toBe(true)
    expect(can({ statsStages: [] })).toBe(false)
    expect(can({})).toBe(false)
    expect(can(null)).toBe(false)
  })
})

describe('UF1 AC7 - chữ loại máy / điểm', () => {
  it('AC7: máy cắt, công đoạn phụ (có / không có tên bước), mảnh', async () => {
    const m = await loadModel()
    const k = need(m, 'machineKindText')
    expect(k({ kind: 'CUT', processStep: null })).toBe('Máy cắt')
    expect(k({ kind: 'STEP', processStep: 'UON' })).toContain('Uốn')
    expect(k({ kind: 'STEP', processStep: null })).toMatch(/phụ/)
    expect(k({ kind: 'PIECE', processStep: null })).toBe('Mảnh')
  })
})

describe('UF1 AC8 / Q10 - tìm công nhân', () => {
  const workers = [
    { id: 'a', fullName: 'Nguyễn Văn An', username: 'an01' },
    { id: 'b', fullName: 'Đặng Thị Bình', username: 'binh02' },
    { id: 'c', fullName: 'Trần Văn Cường', username: 'cuong03' },
  ]

  it('AC8: gõ một phần tên lọc được, có dấu hay không dấu đều ra; Đ khớp d', async () => {
    const m = await loadModel()
    const f = need(m, 'filterWorkers')
    expect(f(workers, 'nguyen').map((w) => w.id)).toEqual(['a'])
    expect(f(workers, 'Nguyễn').map((w) => w.id)).toEqual(['a'])
    expect(f(workers, 'dang').map((w) => w.id)).toEqual(['b'])
    expect(f(workers, 'ĐẶNG THỊ').map((w) => w.id)).toEqual(['b'])
  })

  it('AC8: gõ nhiều từ — mọi từ phải khớp; "van" ra cả hai người Văn, giữ thứ tự BE', async () => {
    const m = await loadModel()
    const f = need(m, 'filterWorkers')
    expect(f(workers, 'van').map((w) => w.id)).toEqual(['a', 'c'])
    expect(f(workers, 'van cuong').map((w) => w.id)).toEqual(['c'])
  })

  it('AC8: tên đăng nhập cũng tìm được; ô trống = cả danh sách; không khớp = rỗng', async () => {
    const m = await loadModel()
    const f = need(m, 'filterWorkers')
    expect(f(workers, 'binh02').map((w) => w.id)).toEqual(['b'])
    expect(f(workers, '   ').map((w) => w.id)).toEqual(['a', 'b', 'c'])
    expect(f(workers, 'zzz')).toEqual([])
  })
})

describe('UF1 AC9 - bảng xác nhận', () => {
  it('AC9: có tên công nhân, máy, lệnh, sản phẩm', async () => {
    const m = await loadModel()
    const c = need(m, 'buildConfirmation')({
      workerName: 'Nguyễn Văn An', workstationName: 'Máy cắt L1', lsxCode: 'LSX-001', skuCode: 'SKU-9',
    })
    const text = c.lines.map((l) => l.value).join('|')
    for (const part of ['Nguyễn Văn An', 'Máy cắt L1', 'LSX-001', 'SKU-9']) expect(text).toContain(part)
    for (const part of ['Nguyễn Văn An', 'Máy cắt L1', 'LSX-001', 'SKU-9']) expect(c.context).toContain(part)
  })

  it('AC9: thiếu thông tin thì hiện gạch, không in chữ null / undefined', async () => {
    const m = await loadModel()
    const c = need(m, 'buildConfirmation')({ workerName: null, workstationName: undefined, lsxCode: '  ', skuCode: 'S' })
    const all = `${c.context} ${c.lines.map((l) => l.value).join(' ')}`
    expect(all).not.toMatch(/null|undefined/)
    expect(c.lines).toHaveLength(4)
  })
})

describe('UF1 AC35 - giữ lựa chọn sau lưu', () => {
  it('AC35: lưu xong giữ xưởng, tổ, máy, công nhân, lệnh, SKU (bản chép mới, không đổi giá trị)', async () => {
    const m = await loadModel()
    const kept = need(m, 'keepAfterSave')(FULL)
    expect(kept).toEqual(FULL)
    expect(kept).not.toBe(FULL)
  })

  it('đổi máy: bỏ lệnh + SKU, GIỮ công nhân (nhập tiếp cùng người ở máy khác)', async () => {
    const m = await loadModel()
    const next = need(m, 'changeSelection')(FULL, 'workstationId', '11')
    expect(next).toMatchObject({ workstationId: '11', workerId: 'u-1', productionInvoiceId: null, productionOrderId: null })
  })

  it('đổi xưởng hoặc đổi tổ: bỏ máy, công nhân, lệnh, SKU (không còn đúng)', async () => {
    const m = await loadModel()
    const ch = need(m, 'changeSelection')
    for (const [field, v] of [['workshopId', '2'], ['stage', 'HAN']] as const) {
      expect(ch(FULL, field, v)).toMatchObject({
        [field]: v, workstationId: null, workerId: null, productionInvoiceId: null, productionOrderId: null,
      })
    }
  })

  it('đổi lệnh: bỏ SKU; đổi công nhân: giữ hết; chọn lại đúng giá trị cũ: không đổi gì', async () => {
    const m = await loadModel()
    const ch = need(m, 'changeSelection')
    expect(ch(FULL, 'productionInvoiceId', '8')).toMatchObject({ productionInvoiceId: '8', productionOrderId: null, workerId: 'u-1' })
    expect(ch(FULL, 'workerId', 'u-2')).toEqual({ ...FULL, workerId: 'u-2' })
    expect(ch(FULL, 'workstationId', '10')).toEqual(FULL)
  })
})

describe('UF1 AC35 - tóm tắt "Lần nhập gần đây"', () => {
  const row = (over: Partial<Recent>): Recent => ({
    floorReportId: '1', createdAt: new Date(2026, 11, 8, 9, 5).toISOString(), workerName: 'Nguyễn Văn An', enteredByName: 'TK gộp',
    workstationName: 'Máy cắt L1', lsxCode: 'LSX-001', skuCode: 'SKU-9', summary: 'Cắt: 450 mm × 20', qty: 20, ...over,
  })

  it('AC35: giữ thứ tự BE (lần vừa lưu trên cùng); ghi người làm, "nhập bởi", việc, giờ', async () => {
    const m = await loadModel()
    const v = need(m, 'summarizeRecent')([row({ floorReportId: 'moi' }), row({ floorReportId: 'cu', workerName: 'Đặng Thị Bình' })])
    expect(v.map((x) => x.key)).toEqual(['moi', 'cu'])
    expect(v[0].worker).toBe('Nguyễn Văn An')
    expect(v[0].enteredBy).toBe('nhập bởi TK gộp')
    expect(v[0].what).toBe('Cắt: 450 mm × 20')
    expect(v[0].where).toContain('Máy cắt L1')
    expect(v[0].time).toBe('08/12 09:05')
  })

  it('AC35: thiếu tên người làm / thiếu việc thì có chữ thay, không in null', async () => {
    const m = await loadModel()
    const [v] = need(m, 'summarizeRecent')([row({ workerName: null, summary: ' ', workstationName: null, lsxCode: null, skuCode: null })])
    expect(v.worker).toBe('Chưa rõ người làm')
    expect(v.what).toBe('20')
    expect(JSON.stringify(v)).not.toContain('null')
    expect(v.where).not.toBe('')
  })

  it('AC35: danh sách null / rỗng = rỗng; giờ hỏng = gạch', async () => {
    const m = await loadModel()
    expect(need(m, 'summarizeRecent')(null)).toEqual([])
    expect(need(m, 'summarizeRecent')([])).toEqual([])
    expect(need(m, 'recentTime')('khong-phai-gio')).toBe('—')
  })

  it('AC35: dòng "Đã lưu" có tóm tắt, tên công nhân, giờ; thiếu tên thì gạch', async () => {
    const m = await loadModel()
    const s = need(m, 'savedText')
    const text = s('20 đoạn', 'Nguyễn Văn An', '09:05')
    for (const part of ['Đã lưu', '20 đoạn', 'Nguyễn Văn An', '09:05']) expect(text).toContain(part)
    expect(s('20 đoạn', null, '09:05')).toContain('—')
  })
})
