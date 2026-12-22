import { describe, expect, it } from 'vitest'
import { areaAriaLabel, areaStatusText, countText, filterChecksByArea, groupAreas, isFilterable } from './dataHealthMap'

// Kiểu cục bộ tối thiểu (khớp contract mục 4 của thiết kế); kiểu thật sẽ nằm ở services/data-health-api.
type Status = 'RED' | 'YELLOW' | 'GREEN' | 'GRAY'
type Reason = 'NO_CHECK' | 'NOT_RUN' | 'STALE' | null
interface Area {
  code: string
  label: string
  kind: 'FLOW' | 'BRANCH' | 'SUPPORT'
  status: Status
  reason: Reason
  checkCount: number
  openCount: number
  newCount: number
  failedCount: number
  notRunCount: number
  hasMore?: boolean
}

function area(over: Partial<Area> = {}): Area {
  return {
    code: 'DINH_MUC', label: 'Định mức SKU', kind: 'FLOW', status: 'GREEN', reason: null,
    checkCount: 2, openCount: 0, newCount: 0, failedCount: 0, notRunCount: 0, ...over,
  }
}

describe('AC11 groupAreas: chia 3 nhóm, đánh số luồng chính từ 1', () => {
  it('FLOW đánh số 1..n theo thứ tự; nhánh và dùng chung không đánh số', () => {
    const r = groupAreas([
      area({ code: 'A', label: 'A' }),
      area({ code: 'G', label: 'Gỗ / sofa', kind: 'BRANCH' }),
      area({ code: 'B', label: 'B' }),
      area({ code: 'N', label: 'Người và máy', kind: 'SUPPORT' }),
      area({ code: 'C', label: 'C' }),
    ] as never)
    expect(r.flow.map((a) => [a.code, a.no])).toEqual([['A', 1], ['B', 2], ['C', 3]])
    expect(r.branch.map((a) => a.code)).toEqual(['G'])
    expect(r.support.map((a) => a.code)).toEqual(['N'])
    expect(r.branch[0]).not.toHaveProperty('no')
    expect(r.support[0]).not.toHaveProperty('no')
  })
  it('danh sách rỗng thì 3 nhóm rỗng', () => {
    expect(groupAreas([] as never)).toEqual({ flow: [], branch: [], support: [] })
  })
})

describe('AC11 areaStatusText: chữ theo trạng thái', () => {
  it('RED: số dòng theo định dạng vi-VN (dấu chấm nghìn)', () => {
    const t = areaStatusText(area({ status: 'RED', openCount: 1234, checkCount: 3 }) as never)
    expect(t.text).toBe(`${(1234).toLocaleString('vi-VN')} dòng`)
    expect(t.text).toBe('1.234 dòng')
  })
  it('YELLOW có dòng: số dòng; không có dòng (chỉ do phép kiểm lỗi): "Phép kiểm bị lỗi"', () => {
    expect(areaStatusText(area({ status: 'YELLOW', openCount: 7 }) as never).text).toBe('7 dòng')
    expect(areaStatusText(area({ status: 'YELLOW', openCount: 0, failedCount: 1 }) as never).text).toBe('Phép kiểm bị lỗi')
  })
  it('GREEN: "Không thấy lỗi"', () => {
    expect(areaStatusText(area({ status: 'GREEN' }) as never).text).toBe('Không thấy lỗi')
  })
  it('GRAY NO_CHECK: "Chưa có phép kiểm", không có sub', () => {
    const t = areaStatusText(area({ status: 'GRAY', reason: 'NO_CHECK', checkCount: 0 }) as never)
    expect(t.text).toBe('Chưa có phép kiểm')
    expect(t.sub).toBeNull()
  })
  it('GRAY NOT_RUN: "x/y phép kiểm chưa chạy"', () => {
    const t = areaStatusText(area({ status: 'GRAY', reason: 'NOT_RUN', checkCount: 4, notRunCount: 3 }) as never)
    expect(t.text).toBe('3/4 phép kiểm chưa chạy')
  })
  it('GRAY STALE: "Số liệu cũ"', () => {
    expect(areaStatusText(area({ status: 'GRAY', reason: 'STALE' }) as never).text).toBe('Số liệu cũ')
  })
})

describe('G3 areaStatusText: chạm trần 500 dòng thì có dấu "+"', () => {
  it('hasMore: "N+ dòng" (RED lẫn YELLOW, số theo vi-VN)', () => {
    expect(areaStatusText(area({ status: 'YELLOW', openCount: 500, hasMore: true }) as never).text).toBe('500+ dòng')
    expect(areaStatusText(area({ status: 'RED', openCount: 1234, hasMore: true }) as never).text).toBe('1.234+ dòng')
  })
  it('hasMore false hoặc thiếu: không có dấu +', () => {
    expect(areaStatusText(area({ status: 'YELLOW', openCount: 7, hasMore: false }) as never).text).toBe('7 dòng')
    expect(areaStatusText(area({ status: 'RED', openCount: 3 }) as never).text).toBe('3 dòng')
  })
  it('0 dòng do phép kiểm lỗi dù hasMore: vẫn "Phép kiểm bị lỗi"', () => {
    expect(areaStatusText(area({ status: 'YELLOW', openCount: 0, failedCount: 1, hasMore: true }) as never).text).toBe(
      'Phép kiểm bị lỗi',
    )
  })
})

describe('G3 countText: số dòng của một phép kiểm (chip thẻ + bảng chi tiết)', () => {
  const chk = (n: number, truncated?: boolean) => ({
    findings: Array.from({ length: n }, (_, i) => ({ id: `f${i}` })),
    truncated,
  })
  it('không chạm trần: "N dòng"', () => {
    expect(countText(chk(7, false) as never)).toBe('7 dòng')
    expect(countText(chk(0, false) as never)).toBe('0 dòng')
  })
  it('chạm trần: "N+ dòng" (N = số dòng đã lưu, không viết cứng 500)', () => {
    expect(countText(chk(500, true) as never)).toBe('500+ dòng')
    expect(countText(chk(1234, true) as never)).toBe('1.234+ dòng')
  })
  it('thiếu truncated (BE cũ): coi như không chạm trần', () => {
    expect(countText(chk(3) as never)).toBe('3 dòng')
  })
})

describe('AC11 areaStatusText: huy hiệu và dòng phụ', () => {
  it('badge "+k mới" khi có dòng mới, null khi 0', () => {
    expect(areaStatusText(area({ status: 'YELLOW', openCount: 5, newCount: 2 }) as never).badge).toBe('+2 mới')
    expect(areaStatusText(area({ status: 'YELLOW', openCount: 5, newCount: 0 }) as never).badge).toBeNull()
  })
  it('sub "N phép kiểm" khi có phép kiểm, null khi 0', () => {
    expect(areaStatusText(area({ checkCount: 3 }) as never).sub).toBe('3 phép kiểm')
    expect(areaStatusText(area({ checkCount: 0, status: 'GRAY', reason: 'NO_CHECK' }) as never).sub).toBeNull()
  })
})

describe('AC11 areaAriaLabel', () => {
  it('RED có mới và phép kiểm: đủ các phần', () => {
    const a = area({ status: 'RED', openCount: 1234, newCount: 2, checkCount: 3, label: 'Mua hàng' })
    expect(areaAriaLabel(a as never)).toBe('Mua hàng: có lỗi mức Cao, 1.234 dòng, 2 mới, 3 phép kiểm')
  })
  it('YELLOW không có mới: bỏ phần "mới"', () => {
    const a = area({ status: 'YELLOW', openCount: 5, checkCount: 2, label: 'Cắt sắt' })
    expect(areaAriaLabel(a as never)).toBe('Cắt sắt: có vấn đề cần xem, 5 dòng, 2 phép kiểm')
  })
  it('GREEN: "không thấy lỗi"', () => {
    const a = area({ status: 'GREEN', checkCount: 2, label: 'KCS' })
    expect(areaAriaLabel(a as never)).toBe('KCS: không thấy lỗi, 2 phép kiểm')
  })
  it('GRAY không phép kiểm: bỏ phần số phép kiểm', () => {
    const a = area({ status: 'GRAY', reason: 'NO_CHECK', checkCount: 0, label: 'Phú Tài' })
    expect(areaAriaLabel(a as never)).toBe('Phú Tài: chưa kiểm được, Chưa có phép kiểm')
  })
})

describe('AC11 filterChecksByArea và isFilterable', () => {
  const checks = [
    { code: 'X1', area: 'MUA_HANG' },
    { code: 'X2', area: 'KCS' },
    { code: 'X3', area: 'MUA_HANG' },
  ]
  it('null thì trả nguyên mảng', () => {
    expect(filterChecksByArea(checks as never, null)).toEqual(checks)
  })
  it('có mã thì chỉ giữ phép kiểm của bước đó', () => {
    expect((filterChecksByArea(checks as never, 'MUA_HANG') as unknown as typeof checks).map((c) => c.code)).toEqual(['X1', 'X3'])
  })
  it('mã không có phép kiểm nào thì rỗng', () => {
    expect(filterChecksByArea(checks as never, 'GO_SOFA')).toEqual([])
  })
  it('isFilterable chỉ khi checkCount > 0', () => {
    expect(isFilterable(area({ checkCount: 1 }) as never)).toBe(true)
    expect(isFilterable(area({ checkCount: 0, status: 'GRAY', reason: 'NO_CHECK' }) as never)).toBe(false)
  })
})
