/**
 * UF3 - "bắt chọn công nhân khi xưởng bật" ở 3 màn nhập tay Phôi (pat / mảnh vật tư TP, chân nhôm, tồn chung).
 * AC24 / AC25 / AC26 / AC27: xưởng bật thì bắt chọn công nhân (nút Lưu khoá khi chưa chọn); AC28: xưởng tắt không bắt và
 * KHÔNG gửi workerId; D17 / Q14: Admin nhập thay được; tài khoản không có tổ thì bị chặn.
 * Model `Phoi/workerPickModel.ts` (Q13). Chưa có (bản nền) thì nạp rỗng: ca đỏ vì "hàm chưa có".
 */
import { describe, expect, it } from 'vitest'

interface Workshop { id: string; statsEntryEnabled?: boolean }
interface User { role?: string | null; statsStages?: readonly string[] | null }
type Mode = 'off' | 'pick' | 'blocked'
interface Worker { id: string; fullName: string; username: string }

interface Model {
  resolveWorkshopId: (id: string | null | undefined, ws: readonly Workshop[] | null | undefined) => string | null
  isStatsEntryOn: (ws: readonly Workshop[] | null | undefined, id: string | null | undefined) => boolean
  canEnterForStage: (u: User | null | undefined, stage: string) => boolean
  workerPickMode: (p: {
    workshops: readonly Workshop[] | null | undefined
    workshopId: string | null | undefined
    user: User | null | undefined
    stage: string
    forced?: boolean
  }) => Mode
  workerPickError: (mode: Mode, workerId: string) => string | null
  workerIdToSend: (mode: Mode, workerId: string) => string | undefined
  isWorkerRequiredError: (msg: string | null | undefined) => boolean
  filterWorkers: (w: readonly Worker[], q: string, selectedId?: string) => Worker[]
  workerLabel: (w: Worker) => string
}

const MODULE_PATH = './workerPickModel'

async function loadModel(): Promise<Partial<Model>> {
  try {
    return (await import(/* @vite-ignore */ MODULE_PATH)) as Partial<Model>
  } catch {
    return {}
  }
}

function need<K extends keyof Model>(m: Partial<Model>, name: K): Model[K] {
  const f = m[name]
  if (typeof f !== 'function') throw new Error(`workerPickModel.${String(name)} is not a function (hàm chưa có)`)
  return f as Model[K]
}

const WA: Workshop = { id: '1', statsEntryEnabled: true }
const WB: Workshop = { id: '2', statsEntryEnabled: false }
const workshops = [WA, WB]
const tkGop: User = { role: 'WAREHOUSE_STAFF', statsStages: ['PHOI', 'HAN'] }
const tkSon: User = { role: 'WAREHOUSE_STAFF', statsStages: ['SON'] }
const thuKho: User = { role: 'WAREHOUSE_STAFF', statsStages: [] }
const admin: User = { role: 'ADMIN' }

describe('UF3 AC24-27 - xưởng bật thì bắt chọn công nhân', () => {
  it('AC24: xưởng WA bật, TK gộp (tổ Phôi) → chế độ chọn; Lưu bị chặn bằng câu "Chọn công nhân đã làm" khi chưa chọn', async () => {
    const m = await loadModel()
    const mode = need(m, 'workerPickMode')({ workshops, workshopId: '1', user: tkGop, stage: 'PHOI' })
    expect(mode).toBe('pick')
    expect(need(m, 'workerPickError')(mode, '')).toBe('Chọn công nhân đã làm')
    expect(need(m, 'workerPickError')(mode, 'u-1')).toBeNull()
  })

  it('AC28: xưởng WB tắt → không hiện ô, không chặn Lưu, KHÔNG gửi workerId dù trước đó đã lỡ chọn', async () => {
    const m = await loadModel()
    const mode = need(m, 'workerPickMode')({ workshops, workshopId: '2', user: tkGop, stage: 'PHOI' })
    expect(mode).toBe('off')
    expect(need(m, 'workerPickError')(mode, '')).toBeNull()
    expect(need(m, 'workerIdToSend')(mode, 'u-1')).toBeUndefined()
  })

  it('AC24: chế độ chọn gửi đúng workerId; chọn rồi nhưng rỗng thì không gửi', async () => {
    const m = await loadModel()
    expect(need(m, 'workerIdToSend')('pick', 'u-1')).toBe('u-1')
    expect(need(m, 'workerIdToSend')('pick', '')).toBeUndefined()
  })

  it('AC26: tài khoản có tổ khác (Sơn) / thủ kho không statsStages ở xưởng bật → bị chặn, có câu riêng, không gửi', async () => {
    const m = await loadModel()
    const mk = need(m, 'workerPickMode')
    for (const user of [tkSon, thuKho, null]) {
      const mode = mk({ workshops, workshopId: '1', user, stage: 'PHOI' })
      expect(mode).toBe('blocked')
      expect(need(m, 'workerPickError')(mode, 'u-1')).toEqual(expect.any(String))
      expect(need(m, 'workerPickError')(mode, 'u-1')).not.toBe('')
      expect(need(m, 'workerIdToSend')(mode, 'u-1')).toBeUndefined()
    }
  })

  it('Q14: Admin nhập thay được ở xưởng bật (kể cả không có statsStages)', async () => {
    const m = await loadModel()
    expect(need(m, 'workerPickMode')({ workshops, workshopId: '1', user: admin, stage: 'PHOI' })).toBe('pick')
    expect(need(m, 'canEnterForStage')(admin, 'SON')).toBe(true)
    expect(need(m, 'canEnterForStage')(tkGop, 'SON')).toBe(false)
  })

  it('AC27: lệnh chưa có xưởng → lấy xưởng đầu danh sách (xưởng mặc định); danh sách rỗng → null', async () => {
    const m = await loadModel()
    const r = need(m, 'resolveWorkshopId')
    expect(r('2', workshops)).toBe('2')
    expect(r(null, workshops)).toBe('1')
    expect(r(undefined, [])).toBeNull()
    expect(r(null, null)).toBeNull()
  })

  it('AC27: công tắc không rõ (BE cũ chưa trả cờ, xưởng lạ, chưa có xưởng) = tắt, không bắt chọn', async () => {
    const m = await loadModel()
    const on = need(m, 'isStatsEntryOn')
    expect(on(workshops, '1')).toBe(true)
    expect(on([{ id: '1' }], '1')).toBe(false)
    expect(on(workshops, '99')).toBe(false)
    expect(on(workshops, null)).toBe(false)
    expect(on(null, '1')).toBe(false)
  })

  it('AC24: BE trả "Chọn công nhân đã làm" khi màn chưa biết xưởng bật → mở ô chọn (forced) dù danh sách xưởng chưa tải', async () => {
    const m = await loadModel()
    expect(need(m, 'isWorkerRequiredError')('Chọn công nhân đã làm')).toBe(true)
    expect(need(m, 'isWorkerRequiredError')('Lỗi: Chọn công nhân đã làm (xưởng bật)')).toBe(true)
    expect(need(m, 'isWorkerRequiredError')('Không đủ số')).toBe(false)
    expect(need(m, 'isWorkerRequiredError')(null)).toBe(false)
    expect(need(m, 'workerPickMode')({ workshops: null, workshopId: null, user: tkGop, stage: 'PHOI', forced: true })).toBe('pick')
    expect(need(m, 'workerPickMode')({ workshops: null, workshopId: null, user: tkGop, stage: 'PHOI' })).toBe('off')
  })
})

describe('UF3 AC8 - ô chọn công nhân', () => {
  const workers: Worker[] = [
    { id: 'a', fullName: 'Nguyễn Văn An', username: 'an01' },
    { id: 'b', fullName: 'Đặng Thị Bình', username: 'binh02' },
  ]

  it('AC8: tìm không dấu theo tên hoặc tên đăng nhập; ô trống = cả danh sách', async () => {
    const m = await loadModel()
    const f = need(m, 'filterWorkers')
    expect(f(workers, 'nguyen').map((w) => w.id)).toEqual(['a'])
    expect(f(workers, 'dang').map((w) => w.id)).toEqual(['b'])
    expect(f(workers, 'binh02').map((w) => w.id)).toEqual(['b'])
    expect(f(workers, '').map((w) => w.id)).toEqual(['a', 'b'])
    expect(f(workers, 'zzz')).toEqual([])
  })

  it('AC8: người đang chọn không biến mất khi gõ ô tìm khác', async () => {
    const m = await loadModel()
    expect(need(m, 'filterWorkers')(workers, 'binh', 'a').map((w) => w.id)).toEqual(['a', 'b'])
  })

  it('nhãn công nhân: tên đầy đủ, thiếu thì tên đăng nhập', async () => {
    const m = await loadModel()
    expect(need(m, 'workerLabel')(workers[0])).toBe('Nguyễn Văn An')
    expect(need(m, 'workerLabel')({ id: 'x', fullName: '', username: 'x01' })).toBe('x01')
  })
})
