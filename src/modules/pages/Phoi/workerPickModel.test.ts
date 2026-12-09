import { describe, expect, it } from 'vitest'
import {
  NO_STATS_STAGE_TEXT, WORKER_REQUIRED_TEXT, canEnterForStage, filterWorkers, isStatsEntryOn, isWorkerRequiredError,
  normalizeVi, resolveWorkshopId, workerIdToSend, workerPickError, workerPickMode, workerLabel,
} from './workerPickModel'

const workshops = [
  { id: '1', statsEntryEnabled: false },
  { id: '2', statsEntryEnabled: true },
]
const phoiUser = { role: 'WAREHOUSE_STAFF', statsStages: ['PHOI', 'HAN'] }

describe('workerPickModel - xưởng nào bắt chọn công nhân', () => {
  it('xưởng của lệnh; PI chưa có xưởng thì xưởng đầu danh sách', () => {
    expect(resolveWorkshopId('2', workshops)).toBe('2')
    expect(resolveWorkshopId(null, workshops)).toBe('1')
    expect(resolveWorkshopId(undefined, [])).toBeNull()
  })

  it('xưởng bật / tắt; xưởng lạ hoặc BE cũ chưa trả công tắc = tắt', () => {
    expect(isStatsEntryOn(workshops, '2')).toBe(true)
    expect(isStatsEntryOn(workshops, '1')).toBe(false)
    expect(isStatsEntryOn(workshops, '9')).toBe(false)
    expect(isStatsEntryOn([{ id: '2' }], '2')).toBe(false)
    expect(isStatsEntryOn(null, '2')).toBe(false)
    expect(isStatsEntryOn(workshops, null)).toBe(false)
  })

  it('Admin hoặc tài khoản có tổ Phôi thì nhập thay được', () => {
    expect(canEnterForStage({ role: 'ADMIN' }, 'PHOI')).toBe(true)
    expect(canEnterForStage(phoiUser, 'PHOI')).toBe(true)
    expect(canEnterForStage({ role: 'WAREHOUSE_STAFF', statsStages: ['HAN'] }, 'PHOI')).toBe(false)
    expect(canEnterForStage({ role: 'WAREHOUSE_STAFF' }, 'PHOI')).toBe(false)
    expect(canEnterForStage(null, 'PHOI')).toBe(false)
  })

  it('xưởng tắt: không hiện ô chọn, như hôm nay', () => {
    expect(workerPickMode({ workshops, workshopId: '1', user: phoiUser, stage: 'PHOI' })).toBe('off')
    expect(workerPickMode({ workshops, workshopId: '1', user: null, stage: 'PHOI' })).toBe('off')
  })

  it('xưởng bật: tài khoản có tổ Phôi thì phải chọn công nhân', () => {
    expect(workerPickMode({ workshops, workshopId: '2', user: phoiUser, stage: 'PHOI' })).toBe('pick')
  })

  it('xưởng bật mà tài khoản không có tổ nhập thay: chặn', () => {
    expect(workerPickMode({ workshops, workshopId: '2', user: { role: 'WAREHOUSE_STAFF', statsStages: [] }, stage: 'PHOI' })).toBe('blocked')
  })

  it('BE đã báo thiếu công nhân thì mở ô chọn dù màn chưa biết xưởng bật', () => {
    expect(workerPickMode({ workshops, workshopId: '1', user: phoiUser, stage: 'PHOI', forced: true })).toBe('pick')
    expect(workerPickMode({ workshops: [], workshopId: null, user: phoiUser, stage: 'PHOI', forced: true })).toBe('pick')
  })
})

describe('workerPickModel - chặn trước khi gửi và body', () => {
  it('chế độ chọn mà chưa chọn người: câu "Chọn công nhân đã làm"', () => {
    expect(workerPickError('pick', '')).toBe(WORKER_REQUIRED_TEXT)
    expect(workerPickError('pick', '5')).toBeNull()
  })
  it('chế độ chặn: câu báo Admin; chế độ tắt: không chặn', () => {
    expect(workerPickError('blocked', '')).toBe(NO_STATS_STAGE_TEXT)
    expect(workerPickError('off', '')).toBeNull()
  })
  it('chỉ gửi workerId khi đang chế độ chọn và đã chọn', () => {
    expect(workerIdToSend('pick', '5')).toBe('5')
    expect(workerIdToSend('pick', '')).toBeUndefined()
    expect(workerIdToSend('off', '5')).toBeUndefined()
    expect(workerIdToSend('blocked', '5')).toBeUndefined()
  })
  it('nhận ra câu BE "Chọn công nhân đã làm"', () => {
    expect(isWorkerRequiredError('Chọn công nhân đã làm')).toBe(true)
    expect(isWorkerRequiredError('Không lưu được')).toBe(false)
    expect(isWorkerRequiredError(null)).toBe(false)
  })
})

describe('workerPickModel - tìm công nhân không dấu', () => {
  const list = [
    { id: '1', fullName: 'Nguyễn Văn Đạt', username: 'dat.phoi' },
    { id: '2', fullName: 'Trần Thị Lệ', username: 'le.phoi' },
    { id: '3', fullName: 'Lê Hoàng', username: 'hoang' },
  ]
  it('bỏ dấu, đ -> d, không phân biệt hoa thường', () => {
    expect(normalizeVi('  Nguyễn Văn Đạt ')).toBe('nguyen van dat')
    expect(normalizeVi('ĐẶNG')).toBe('dang')
  })
  it('gõ không dấu vẫn ra tên có dấu; ô rỗng ra cả danh sách', () => {
    expect(filterWorkers(list, 'nguyen').map((w) => w.id)).toEqual(['1'])
    expect(filterWorkers(list, 'DAT').map((w) => w.id)).toEqual(['1'])
    expect(filterWorkers(list, 'le').map((w) => w.id)).toEqual(['2', '3'])
    expect(filterWorkers(list, '')).toHaveLength(3)
    expect(filterWorkers(list, 'zzz')).toHaveLength(0)
  })
  it('theo tên đăng nhập; người đang chọn không bị lọc mất', () => {
    expect(filterWorkers(list, 'hoang').map((w) => w.id)).toEqual(['3'])
    expect(filterWorkers(list, 'zzz', '2').map((w) => w.id)).toEqual(['2'])
  })
  it('nhãn: tên đầy đủ, thiếu thì tên đăng nhập', () => {
    expect(workerLabel(list[0])).toBe('Nguyễn Văn Đạt')
    expect(workerLabel({ id: '9', fullName: '', username: 'abc' })).toBe('abc')
  })
})
