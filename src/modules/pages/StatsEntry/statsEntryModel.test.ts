import { describe, expect, it } from 'vitest'
import type { BeEntryRecent, BeEntryWorkshop } from '../../../services/floor-entry-api'
import {
  buildConfirmation, canUseStatsEntry, changeSelection, defaultWorkshopId, EMPTY_SELECTION, filterWorkers, foldText,
  keepAfterSave, machineKindText, noWorkshopText, recentTime, savedText, stageChoices, summarizeRecent, userStageChoices, workshopChoices,
  type EntrySelection,
} from './statsEntryModel'

const ws = (id: string, name: string, on: boolean): BeEntryWorkshop => ({ id, code: `X${id}`, name, statsEntryEnabled: on })

describe('canUseStatsEntry / stageChoices', () => {
  it('chỉ tài khoản có statsStages hợp lệ mới có mục Nhập sản lượng', () => {
    expect(canUseStatsEntry(null)).toBe(false)
    expect(canUseStatsEntry({})).toBe(false)
    expect(canUseStatsEntry({ statsStages: [] })).toBe(false)
    expect(canUseStatsEntry({ statsStages: ['KCS'] })).toBe(false)
    expect(canUseStatsEntry({ statsStages: ['HAN'] })).toBe(true)
    expect(canUseStatsEntry({ role: 'ADMIN', statsStages: [] })).toBe(true)
    expect(canUseStatsEntry({ role: 'WAREHOUSE_STAFF', statsStages: [] })).toBe(false)
    expect(userStageChoices({ role: 'ADMIN' })).toEqual(['PHOI', 'HAN', 'SON'])
    expect(userStageChoices({ role: 'USER', statsStages: ['SON', 'HAN'] })).toEqual(['HAN', 'SON'])
  })

  it('tổ xếp Phôi, Hàn, Sơn; bỏ trùng và giá trị lạ', () => {
    expect(stageChoices(['SON', 'PHOI', 'PHOI', 'X'])).toEqual(['PHOI', 'SON'])
    expect(stageChoices(undefined)).toEqual([])
  })
})

describe('xưởng chọn được', () => {
  it('xưởng chưa bật hiện mờ kèm "chưa bật"', () => {
    const c = workshopChoices([ws('1', 'Xưởng A', true), ws('2', 'Xưởng B', false)])
    expect(c).toEqual([
      { id: '1', name: 'Xưởng A', enabled: true, note: null },
      { id: '2', name: 'Xưởng B', enabled: false, note: 'chưa bật' },
    ])
  })

  it('chỉ có đúng 1 xưởng bật thì chọn sẵn', () => {
    expect(defaultWorkshopId(workshopChoices([ws('1', 'A', true), ws('2', 'B', false)]))).toBe('1')
    expect(defaultWorkshopId(workshopChoices([ws('1', 'A', true), ws('2', 'B', true)]))).toBeNull()
    expect(defaultWorkshopId(workshopChoices([ws('2', 'B', false)]))).toBeNull()
  })

  it('không xưởng nào chọn được thì có câu hướng dẫn', () => {
    expect(noWorkshopText(workshopChoices([]))).toMatch(/chưa được gắn xưởng/)
    expect(noWorkshopText(workshopChoices([ws('2', 'B', false)]))).toMatch(/Chưa xưởng nào bật/)
    expect(noWorkshopText(workshopChoices([ws('1', 'A', true)]))).toBeNull()
  })
})

describe('máy / điểm', () => {
  it('chữ phụ theo loại máy', () => {
    expect(machineKindText({ kind: 'CUT', processStep: null })).toBe('Máy cắt')
    expect(machineKindText({ kind: 'STEP', processStep: 'UON' })).toBe('Công đoạn Uốn')
    expect(machineKindText({ kind: 'STEP', processStep: null })).toBe('Công đoạn phụ')
    expect(machineKindText({ kind: 'PIECE', processStep: null })).toBe('Mảnh')
  })
})

describe('tìm công nhân không dấu', () => {
  const list = [
    { id: '1', fullName: 'Nguyễn Văn An', username: 'an01' },
    { id: '2', fullName: 'Đặng Thị Bình', username: 'binh02' },
    { id: '3', fullName: 'Trần Văn Ân', username: 'tran03' },
  ]

  it('bỏ dấu, đ thành d', () => {
    expect(foldText('  Đặng  Thị Bình ')).toBe('dang thi binh')
    expect(foldText('Ân')).toBe('an')
  })

  it('gõ không dấu vẫn ra tên có dấu', () => {
    expect(filterWorkers(list, 'dang').map((w) => w.id)).toEqual(['2'])
    expect(filterWorkers(list, 'van an').map((w) => w.id)).toEqual(['1', '3'])
  })

  it('gõ có dấu cũng ra; tìm theo tên đăng nhập; không thấy thì rỗng', () => {
    expect(filterWorkers(list, 'Bình').map((w) => w.id)).toEqual(['2'])
    expect(filterWorkers(list, 'tran03').map((w) => w.id)).toEqual(['3'])
    expect(filterWorkers(list, 'xyz')).toEqual([])
  })

  it('ô trống giữ nguyên thứ tự của máy chủ', () => {
    expect(filterWorkers(list, '   ').map((w) => w.id)).toEqual(['1', '2', '3'])
  })
})

describe('lựa chọn trên màn', () => {
  const full: EntrySelection = {
    workshopId: '1', stage: 'HAN', workstationId: '10', workerId: 'u1', productionInvoiceId: '7', productionOrderId: '9',
  }

  it('đổi xưởng hoặc tổ thì bỏ máy, công nhân, lệnh, SKU', () => {
    const empty = { workstationId: null, workerId: null, productionInvoiceId: null, productionOrderId: null }
    expect(changeSelection(full, 'workshopId', '2')).toEqual({ ...full, workshopId: '2', ...empty })
    expect(changeSelection(full, 'stage', 'SON')).toEqual({ ...full, stage: 'SON', ...empty })
  })

  it('đổi máy giữ công nhân, bỏ lệnh và SKU', () => {
    expect(changeSelection(full, 'workstationId', '11')).toEqual({
      ...full, workstationId: '11', productionInvoiceId: null, productionOrderId: null,
    })
  })

  it('đổi lệnh bỏ SKU; đổi công nhân / SKU giữ phần còn lại', () => {
    expect(changeSelection(full, 'productionInvoiceId', '8')).toEqual({ ...full, productionInvoiceId: '8', productionOrderId: null })
    expect(changeSelection(full, 'workerId', 'u2')).toEqual({ ...full, workerId: 'u2' })
    expect(changeSelection(full, 'productionOrderId', '12')).toEqual({ ...full, productionOrderId: '12' })
  })

  it('chọn lại đúng giá trị cũ thì không đổi gì (cùng đối tượng)', () => {
    expect(changeSelection(full, 'workerId', 'u1')).toBe(full)
  })

  it('AC35: lưu xong giữ xưởng, tổ, máy, công nhân, lệnh, SKU', () => {
    const after = keepAfterSave(full)
    expect(after).toEqual(full)
    expect(keepAfterSave(EMPTY_SELECTION)).toEqual(EMPTY_SELECTION)
  })
})

describe('bảng xác nhận', () => {
  it('có tên công nhân, máy, lệnh, sản phẩm', () => {
    const c = buildConfirmation({ workerName: 'Nguyễn Văn An', workstationName: 'Máy uốn 1', lsxCode: 'LSX-040', skuCode: 'GHE-J55' })
    expect(c.lines).toEqual([
      { label: 'Công nhân', value: 'Nguyễn Văn An' },
      { label: 'Máy', value: 'Máy uốn 1' },
      { label: 'Lệnh', value: 'LSX-040' },
      { label: 'Sản phẩm', value: 'GHE-J55' },
    ])
    expect(c.context).toBe('Công nhân Nguyễn Văn An · Máy Máy uốn 1 · LSX-040 · GHE-J55')
  })

  it('thiếu thông tin thì hiện gạch, không để chữ undefined', () => {
    const c = buildConfirmation({ workerName: null, workstationName: '  ', lsxCode: undefined, skuCode: 'S1' })
    expect(c.context).toBe('Công nhân — · Máy — · — · S1')
    expect(c.context).not.toMatch(/undefined|null/)
  })

  it('câu báo đã lưu có tên người làm', () => {
    expect(savedText('20 đoạn', 'Nguyễn Văn An', '09:05')).toBe('Đã lưu 20 đoạn cho Nguyễn Văn An · 09:05')
  })
})

describe('lần nhập gần đây', () => {
  const row = (over: Partial<BeEntryRecent> = {}): BeEntryRecent => ({
    floorReportId: '5',
    createdAt: new Date(2026, 11, 8, 9, 5).toISOString(),
    workerName: 'Nguyễn Văn An',
    enteredByName: 'Lê Thủ Kho',
    workstationName: 'Máy uốn 1',
    lsxCode: 'LSX-040',
    skuCode: 'GHE-J55',
    summary: 'Uốn: 450 mm × 20',
    qty: 20,
    ...over,
  })

  it('giờ dạng ngày/tháng giờ:phút', () => {
    expect(recentTime(row().createdAt)).toBe('08/12 09:05')
    expect(recentTime('hỏng')).toBe('—')
  })

  it('tóm tắt đủ người làm, máy · lệnh · sản phẩm, việc, người nhập', () => {
    const [v] = summarizeRecent([row()])
    expect(v).toEqual({
      key: '5', time: '08/12 09:05', worker: 'Nguyễn Văn An', where: 'Máy uốn 1 · LSX-040 · GHE-J55',
      what: 'Uốn: 450 mm × 20', qty: 20, enteredBy: 'nhập bởi Lê Thủ Kho',
    })
  })

  it('thiếu tên người làm / máy / lệnh thì vẫn có chữ', () => {
    const [v] = summarizeRecent([row({ workerName: null, workstationName: null, lsxCode: null, skuCode: null, summary: '' })])
    expect(v.worker).toBe('Chưa rõ người làm')
    expect(v.where).toBe('—')
    expect(v.what).toBe('20')
  })

  it('danh sách rỗng hoặc chưa tải', () => {
    expect(summarizeRecent([])).toEqual([])
    expect(summarizeRecent(null)).toEqual([])
  })
})
