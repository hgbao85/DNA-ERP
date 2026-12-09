/**
 * UF4 - thẻ đợt KCS khi thống kê nhập thay (kcsReviewModel.ts, Q13).
 * AC17 / AC32: thẻ đợt cả tổ ghi "Cả tổ" (không lấy tên tài khoản nhập); từng lần nhập ghi người làm + "nhập bởi …"
 * (chỉ khi người nhập khác người làm); AC18 / D7b: chốt nhóm công đoạn phụ cả tổ gửi `isTeam: true`, KHÔNG gửi workerId.
 *
 * TÊN HÀM do dev-fe #2 chốt; kế hoạch chưa nêu tên nên tạm gọi theo bảng NAMES dưới đây - đổi 1 chỗ này khi Dev nộp.
 * Hàm chưa có thì ca đỏ vì "hàm chưa có", không vì lỗi biên dịch.
 */
import { describe, expect, it } from 'vitest'
import * as kcsReviewModel from './kcsReviewModel'

const NAMES = {
  ownerName: 'reviewOwnerName',
  workerName: 'reportWorkerName',
  enteredBy: 'reportEnteredByText',
  closeStepBody: 'closeStepGroupBody',
} as const

interface Owner { isTeam?: boolean | null; ownerName?: string | null; openedByName?: string | null; workerName?: string | null }
interface Report { reportedByName?: string | null; workerName?: string | null; enteredByName?: string | null }
interface StepGroup { isTeam?: boolean | null; workerId: string | null; material: { materialId: string }; step: string }

type Fn = (...a: never[]) => unknown
const model = kcsReviewModel as unknown as Record<string, Fn | undefined>

function need<T>(key: keyof typeof NAMES): T {
  const name = NAMES[key]
  const f = model[name]
  if (typeof f !== 'function') throw new Error(`kcsReviewModel.${name} is not a function (hàm chưa có)`)
  return f as unknown as T
}

describe('UF4 AC17 / AC32 - nhãn chủ đợt', () => {
  it('AC17: đợt cả tổ → "Cả tổ", dù BE không trả ownerName hay trả tên tài khoản nhập', () => {
    const owner = need<(g: Owner) => string>('ownerName')
    expect(owner({ isTeam: true, ownerName: 'Cả tổ' })).toBe('Cả tổ')
    expect(owner({ isTeam: true, ownerName: null, openedByName: 'TK gộp' })).toBe('Cả tổ')
    expect(owner({ isTeam: true, openedByName: 'TK gộp' })).toBe('Cả tổ')
  })

  it('AC21: đợt riêng cũ giữ tên người mở / người làm như hôm nay; thiếu hết thì gạch (không "null")', () => {
    const owner = need<(g: Owner) => string>('ownerName')
    expect(owner({ isTeam: false, openedByName: 'Nguyễn Văn An' })).toBe('Nguyễn Văn An')
    expect(owner({ workerName: 'Đặng Thị Bình' })).toBe('Đặng Thị Bình')
    expect(owner({})).not.toMatch(/null|undefined/)
    expect(owner({}).trim()).not.toBe('')
  })
})

describe('UF4 AC32 - từng lần nhập: người làm + "nhập bởi"', () => {
  it('AC32: người làm = workerName (không phải tài khoản nhập); thiếu thì lấy reportedByName (BE cũ)', () => {
    const w = need<(r: Report) => string>('workerName')
    expect(w({ workerName: 'Nguyễn Văn An', reportedByName: 'Nguyễn Văn An', enteredByName: 'TK gộp' })).toBe('Nguyễn Văn An')
    expect(w({ reportedByName: 'Đặng Thị Bình' })).toBe('Đặng Thị Bình')
    expect(w({}).trim()).not.toBe('')
  })

  it('AC32: TK gộp nhập thay → "nhập bởi TK gộp"', () => {
    const by = need<(r: Report) => string | null>('enteredBy')
    expect(by({ workerName: 'Nguyễn Văn An', enteredByName: 'TK gộp' })).toBe('nhập bởi TK gộp')
  })

  it('AC32: công nhân tự báo (người nhập = người làm) hoặc BE cũ không trả người nhập → không ghi "nhập bởi"', () => {
    const by = need<(r: Report) => string | null>('enteredBy')
    expect(by({ workerName: 'Nguyễn Văn An', enteredByName: 'nguyễn văn an' })).toBeNull()
    expect(by({ workerName: 'Nguyễn Văn An' })).toBeNull()
    expect(by({ workerName: 'Nguyễn Văn An', enteredByName: '  ' })).toBeNull()
  })
})

describe('UF4 AC18 / D7b - chốt nhóm công đoạn phụ cả tổ', () => {
  const group: StepGroup = { isTeam: true, workerId: null, material: { materialId: '5' }, step: 'UON' }

  it('AC18: nhóm cả tổ → body có isTeam=true và KHÔNG có workerId (BE gom đủ mọi lần)', () => {
    const body = need<(g: StepGroup) => Record<string, unknown>>('closeStepBody')(group)
    expect(body.isTeam).toBe(true)
    expect('workerId' in body && body.workerId != null).toBe(false)
  })

  it('AC21: nhóm riêng của một công nhân vẫn gửi workerId, không gửi isTeam=true', () => {
    const body = need<(g: StepGroup) => Record<string, unknown>>('closeStepBody')({ ...group, isTeam: false, workerId: 'u-1' })
    expect(body.workerId).toBe('u-1')
    expect(body.isTeam).not.toBe(true)
  })
})
