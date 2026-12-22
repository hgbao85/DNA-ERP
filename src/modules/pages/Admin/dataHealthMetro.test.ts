import { afterEach, describe, expect, it } from 'vitest'
import {
  METRO_DESKTOP,
  METRO_MOBILE,
  callList,
  checksOfArea,
  nextRunText,
  pillText,
  pillWidth,
  placeAreas,
  sparkGaps,
  sparkPoints,
  stationNo,
  trendSummary,
} from './dataHealthMetro'

// F1 (thiết kế A3 mục 3 + 4): logic thuần của bản đồ luồng. KHÔNG khẳng định toạ độ pixel cụ thể (do mẫu quyết định).

type Status = 'RED' | 'YELLOW' | 'GREEN' | 'GRAY'
type Reason = 'NO_CHECK' | 'NOT_RUN' | 'STALE' | null
type Kind = 'FLOW' | 'BRANCH' | 'SUPPORT'
interface Area {
  code: string
  label: string
  kind: Kind
  status: Status
  reason: Reason
  checkCount: number
  openCount: number
  newCount: number
  failedCount: number
  notRunCount: number
  trend?: (number | null)[]
  hasMore?: boolean
}

function area(over: Partial<Area> = {}): Area {
  return {
    code: 'DINH_MUC', label: 'Định mức SKU', kind: 'FLOW', status: 'GREEN', reason: null,
    checkCount: 2, openCount: 0, newCount: 0, failedCount: 0, notRunCount: 0, ...over,
  }
}

// 14 bước đúng thứ tự BE (thiết kế mục 1.1).
const CODES: [string, Kind][] = [
  ['DINH_MUC', 'FLOW'], ['DON_LENH', 'FLOW'], ['CAT_SAT', 'FLOW'], ['SEP_DUYET', 'FLOW'],
  ['MUA_HANG', 'FLOW'], ['TON_KHO', 'FLOW'], ['PHIEU_KHO', 'FLOW'], ['PHOI_HAN_SON', 'FLOW'],
  ['KCS', 'FLOW'], ['DONG_GOI_GIAO', 'FLOW'], ['GO_SOFA', 'BRANCH'], ['PHU_TAI', 'BRANCH'],
  ['NGUOI_MAY', 'SUPPORT'], ['VIEC_NEN', 'SUPPORT'],
]
const all14 = () => CODES.map(([code, kind]) => area({ code, kind, label: code }))

describe('F1 placeAreas: đặt 14 bước lên bản đồ', () => {
  const layouts: [string, typeof METRO_DESKTOP, number, number][] = [
    ['desktop 760x468', METRO_DESKTOP, 760, 468],
    ['mobile 343x770', METRO_MOBILE, 343, 770],
  ]
  for (const [name, layout, W, H] of layouts) {
    it(`${name}: cả 14 mã đã biết đều được đặt, không có bước nào vào unplaced`, () => {
      const r = placeAreas(all14() as never, layout)
      expect(r.unplaced).toEqual([])
      expect(r.placed.map((p) => p.area.code)).toEqual(CODES.map(([c]) => c))
    })
    it(`${name}: toạ độ ga và nhãn nằm trong viewBox, anchor hợp lệ`, () => {
      const r = placeAreas(all14() as never, layout)
      for (const p of r.placed) {
        expect(p.x).toBeGreaterThanOrEqual(0)
        expect(p.x).toBeLessThanOrEqual(W)
        expect(p.y).toBeGreaterThanOrEqual(0)
        expect(p.y).toBeLessThanOrEqual(H)
        expect(p.label.x).toBeGreaterThanOrEqual(0)
        expect(p.label.x).toBeLessThanOrEqual(W)
        expect(p.label.y).toBeGreaterThanOrEqual(0)
        expect(p.label.y).toBeLessThanOrEqual(H)
        expect(['start', 'middle', 'end']).toContain(p.label.anchor)
      }
    })
    it(`${name}: không có 2 ga trùng toạ độ`, () => {
      const r = placeAreas(all14() as never, layout)
      const keys = r.placed.map((p) => `${p.x},${p.y}`)
      expect(new Set(keys).size).toBe(keys.length)
    })
  }

  it('mã lạ (BE thêm bước mới) vào unplaced, bước đã biết vẫn được đặt', () => {
    const r = placeAreas([area({ code: 'KCS' }), area({ code: 'BUOC_MOI_LA', label: 'Bước lạ' })] as never, METRO_DESKTOP)
    expect(r.placed.map((p) => p.area.code)).toEqual(['KCS'])
    expect(r.unplaced.map((a) => a.code)).toEqual(['BUOC_MOI_LA'])
  })
  it('danh sách rỗng thì cả hai rỗng', () => {
    expect(placeAreas([] as never, METRO_MOBILE)).toEqual({ placed: [], unplaced: [] })
  })
})

describe('F1 stationNo: đánh số ga theo FLOW', () => {
  it('10 bước FLOW được đánh 1..10 theo thứ tự trong mảng', () => {
    const m = stationNo(all14() as never)
    expect([...m.entries()].filter(([, n]) => n > 0).map(([c, n]) => [c, n])).toEqual(
      CODES.filter(([, k]) => k === 'FLOW').map(([c], i) => [c, i + 1]),
    )
    expect(m.get('CAT_SAT')).toBe(3)
    expect(m.get('SEP_DUYET')).toBe(4)
    expect(m.get('DONG_GOI_GIAO')).toBe(10)
  })
  it('nhánh và dùng chung không có số', () => {
    const m = stationNo(all14() as never)
    for (const c of ['GO_SOFA', 'PHU_TAI', 'NGUOI_MAY', 'VIEC_NEN']) expect(m.has(c)).toBe(false)
    expect(m.size).toBe(10)
  })
  it('rỗng thì Map rỗng', () => {
    expect(stationNo([] as never).size).toBe(0)
  })
})

describe('F1 pillText: chữ viên trạng thái, đủ 7 dạng', () => {
  it('GREEN', () => expect(pillText(area({ status: 'GREEN' }) as never)).toBe('✓ Ổn'))
  it('GRAY NO_CHECK', () =>
    expect(pillText(area({ status: 'GRAY', reason: 'NO_CHECK', checkCount: 0 }) as never)).toBe('◌ Chưa có phép kiểm'))
  it('GRAY NOT_RUN: x/y chưa chạy', () =>
    expect(pillText(area({ status: 'GRAY', reason: 'NOT_RUN', checkCount: 4, notRunCount: 3 }) as never)).toBe('◌ 3/4 chưa chạy'))
  it('GRAY STALE', () => expect(pillText(area({ status: 'GRAY', reason: 'STALE' }) as never)).toBe('◌ Số liệu cũ'))
  it('RED: số dòng định dạng vi-VN', () =>
    expect(pillText(area({ status: 'RED', openCount: 1234 }) as never)).toBe(`● ${(1234).toLocaleString('vi-VN')} dòng`))
  it('YELLOW có dòng', () => expect(pillText(area({ status: 'YELLOW', openCount: 7 }) as never)).toBe('▲ 7 dòng'))
  it('YELLOW 0 dòng do phép kiểm lỗi', () =>
    expect(pillText(area({ status: 'YELLOW', openCount: 0, failedCount: 1 }) as never)).toBe('▲ Phép kiểm lỗi'))
  // G3: chạm trần 500 dòng thì thêm dấu "+" sau số, số thật còn nhiều hơn.
  it('G3 YELLOW hasMore: "▲ N+ dòng"', () =>
    expect(pillText(area({ status: 'YELLOW', openCount: 500, hasMore: true }) as never)).toBe('▲ 500+ dòng'))
  it('G3 RED hasMore: số vi-VN rồi dấu +', () =>
    expect(pillText(area({ status: 'RED', openCount: 1234, hasMore: true }) as never)).toBe(
      `● ${(1234).toLocaleString('vi-VN')}+ dòng`,
    ))
  it('G3 hasMore=false hoặc thiếu: không có dấu +', () => {
    expect(pillText(area({ status: 'YELLOW', openCount: 7, hasMore: false }) as never)).toBe('▲ 7 dòng')
    expect(pillText(area({ status: 'RED', openCount: 3 }) as never)).toBe('● 3 dòng')
  })
  it('G3 phép kiểm lỗi (0 dòng) dù hasMore: không gắn "0+"', () =>
    expect(pillText(area({ status: 'YELLOW', openCount: 0, failedCount: 1, hasMore: true }) as never)).toBe(
      '▲ Phép kiểm lỗi',
    ))
})

describe('F1 pillWidth', () => {
  it('= độ dài chữ * 6,7 + 16', () => {
    expect(pillWidth('✓ Ổn')).toBeCloseTo(4 * 6.7 + 16, 5)
    expect(pillWidth('● 1.234 dòng')).toBeCloseTo(12 * 6.7 + 16, 5)
  })
  it('chuỗi rỗng vẫn có lề 16', () => expect(pillWidth('')).toBe(16))
})

describe('F1 callList: danh sách "Cần gọi"', () => {
  it('RED trước YELLOW; mỗi nhóm số dòng giảm dần; GREEN và GRAY không vào', () => {
    const r = callList([
      area({ code: 'A', status: 'YELLOW', openCount: 50 }),
      area({ code: 'B', status: 'RED', openCount: 3 }),
      area({ code: 'C', status: 'GREEN' }),
      area({ code: 'D', status: 'YELLOW', openCount: 90 }),
      area({ code: 'E', status: 'RED', openCount: 8 }),
      area({ code: 'F', status: 'GRAY', reason: 'STALE' }),
    ] as never)
    expect(r.map((a) => a.code)).toEqual(['E', 'B', 'D', 'A'])
  })
  it('không bước nào cần gọi thì rỗng', () => {
    expect(callList([area({ status: 'GREEN' }), area({ code: 'X', status: 'GRAY', reason: 'NO_CHECK' })] as never)).toEqual([])
  })
})

describe('F1 trendSummary: so phần tử cuối với đầu', () => {
  it('tăng', () => expect(trendSummary([3, 5, 7])).toEqual({ text: 'tăng 4', dir: 1 }))
  it('giảm', () => expect(trendSummary([7, 9, 2])).toEqual({ text: 'giảm 5', dir: -1 }))
  it('đứng yên khi cuối = đầu (dù giữa kỳ dao động)', () => expect(trendSummary([4, 9, 4])).toEqual({ text: 'đứng yên', dir: 0 }))
  it('một phần tử: đứng yên', () => expect(trendSummary([5])).toEqual({ text: 'đứng yên', dir: 0 }))
  it('rỗng: null', () => expect(trendSummary([])).toBeNull())
  // G4: null = ngày chưa có số; so điểm có số ĐẦU với điểm có số CUỐI.
  it('G4 null ở đầu/giữa/cuối bị bỏ qua: so 3 (thứ 2) với 9 (thứ 7) = tăng 6', () =>
    expect(trendSummary([null, 3, null, 7, null, null, 9])).toEqual({ text: 'tăng 6', dir: 1 }))
  it('G4 điểm cuối là null: so với điểm có số cuối cùng', () =>
    expect(trendSummary([8, null, 2, null, null, null, null])).toEqual({ text: 'giảm 6', dir: -1 }))
  it('G4 chỉ 1 điểm có số: "Chưa đủ số liệu", dir 0', () => {
    expect(trendSummary([null, null, null, null, null, null, 5])).toEqual({ text: 'Chưa đủ số liệu', dir: 0 })
    expect(trendSummary([4, null, null, null, null, null, null])).toEqual({ text: 'Chưa đủ số liệu', dir: 0 })
  })
  it('G4 toàn null: "Chưa đủ số liệu", dir 0 (không phải null, không NaN)', () =>
    expect(trendSummary([null, null, null, null, null, null, null])).toEqual({ text: 'Chưa đủ số liệu', dir: 0 }))
  it('G4 2 điểm có số bằng nhau (cách nhau khoảng trống): đứng yên', () =>
    expect(trendSummary([6, null, null, 6, null, null, null])).toEqual({ text: 'đứng yên', dir: 0 }))
})

describe('F1 sparkPoints: đường xu hướng', () => {
  const parse = (s: string) => s.trim().split(/\s+/).map((p) => p.split(',').map(Number))
  it('7 giá trị cho 7 điểm, x tăng dần, mọi điểm nằm trong khung', () => {
    const pts = parse(sparkPoints([5, 3, 8, 8, 0, 2, 9], 100, 30))
    expect(pts).toHaveLength(7)
    for (const [x, y] of pts) {
      expect(Number.isFinite(x)).toBe(true)
      expect(Number.isFinite(y)).toBe(true)
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThanOrEqual(100)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(30)
    }
    for (let i = 1; i < pts.length; i++) expect(pts[i][0]).toBeGreaterThan(pts[i - 1][0])
  })
  it('toàn số 0 (chia cho 0) không ra NaN và vẫn nằm trong khung', () => {
    const s = sparkPoints([0, 0, 0, 0, 0, 0, 0], 100, 30)
    expect(s).not.toContain('NaN')
    for (const [x, y] of parse(s)) {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(30)
    }
  })
  it('rỗng thì chuỗi rỗng', () => expect(sparkPoints([], 100, 30).trim()).toBe(''))

  // G4: điểm null bị bỏ, điểm có số vẫn đặt đúng vị trí ngày (x theo chỉ số ngày, không dồn lại).
  it('G4 bỏ điểm null: chỉ trả points của điểm có số, x theo đúng chỉ số ngày', () => {
    const pts = parse(sparkPoints([null, null, 3, null, 5, null, null], 120, 30))
    expect(pts).toHaveLength(2)
    expect(pts[0][0]).toBeCloseTo(40, 0) // ngày thứ 3 / 6 bước * 120
    expect(pts[1][0]).toBeCloseTo(80, 0) // ngày thứ 5
  })
  it('G4 giá trị lớn nằm cao hơn (y nhỏ hơn) dù có null ở giữa; không NaN', () => {
    const s = sparkPoints([2, null, 9, null, null, null, null], 100, 30)
    expect(s).not.toContain('NaN')
    const pts = parse(s)
    expect(pts).toHaveLength(2)
    expect(pts[1][1]).toBeLessThan(pts[0][1])
  })
  it('G4 toàn null: chuỗi rỗng', () =>
    expect(sparkPoints([null, null, null, null, null, null, null], 100, 30).trim()).toBe(''))
  it('G4 1 điểm có số: 1 point, trong khung, không NaN', () => {
    const s = sparkPoints([null, null, null, 4, null, null, null], 100, 30)
    expect(s).not.toContain('NaN')
    expect(parse(s)).toHaveLength(1)
  })
})

// G4 (hợp đồng do tester chọn): sparkGaps(trend, w, h) trả MỖI khoảng trống kẹp giữa 2 điểm có số một đoạn
// "x1,y1 x2,y2" (cùng hệ toạ độ với sparkPoints) để vẽ nét đứt mờ. Null ở đầu / cuối không tạo đoạn.
describe('G4 sparkGaps: đoạn nối qua khoảng trống', () => {
  const seg = (s: string) => s.trim().split(/\s+/).map((p) => p.split(',').map(Number))
  it('nối điểm có số cách nhau bởi null; 2 điểm liền nhau thì không có đoạn', () => {
    // chỉ số có số: 0, 3, 4, 6 -> khoảng trống 0-3 và 4-6; 3-4 liền nhau nên không có
    const g = sparkGaps([1, null, null, 4, 5, null, 7], 120, 30)
    expect(g).toHaveLength(2)
    const [a, b] = g.map(seg)
    expect(a).toHaveLength(2)
    expect(a[0][0]).toBeCloseTo(0, 0)
    expect(a[1][0]).toBeCloseTo(60, 0)
    expect(b[0][0]).toBeCloseTo(80, 0)
    expect(b[1][0]).toBeCloseTo(120, 0)
  })
  it('đầu đoạn trùng điểm của sparkPoints (cùng toạ độ)', () => {
    const trend = [1, null, 4, null, null, null, null]
    const pts = sparkPoints(trend, 120, 30).trim().split(/\s+/)
    const [g] = sparkGaps(trend, 120, 30)
    expect(g.trim().split(/\s+/)).toEqual(pts)
  })
  it('không có khoảng trống thì rỗng', () => expect(sparkGaps([1, 2, 3, 4, 5, 6, 7], 100, 30)).toEqual([]))
  it('null ở đầu và cuối không tạo đoạn', () =>
    expect(sparkGaps([null, 1, 2, null, null, null, null], 100, 30)).toEqual([]))
  it('0 hoặc 1 điểm có số, hoặc mảng rỗng: rỗng', () => {
    expect(sparkGaps([], 100, 30)).toEqual([])
    expect(sparkGaps([null, null, 3, null, null, null, null], 100, 30)).toEqual([])
    expect(sparkGaps([null, null, null, null, null, null, null], 100, 30)).toEqual([])
  })
  it('không NaN dù mọi số bằng 0', () => {
    const g = sparkGaps([0, null, 0, null, null, null, null], 100, 30)
    expect(g).toHaveLength(1)
    expect(g[0]).not.toContain('NaN')
  })
})

describe('F1 checksOfArea: phép kiểm của một bước', () => {
  const chk = (title: string, areaCode: string, severity: 'HIGH' | 'MEDIUM' | 'LOW', n: number) => ({
    title, area: areaCode, severity, findings: Array.from({ length: n }, (_, i) => ({ id: `${title}${i}` })),
  })
  it('chỉ lấy phép kiểm của bước; count = số findings', () => {
    const r = checksOfArea([chk('a', 'KCS', 'LOW', 3), chk('b', 'MUA_HANG', 'HIGH', 9)] as never, 'KCS')
    expect(r).toEqual([{ title: 'a', severity: 'LOW', count: 3 }])
  })
  it('có dòng trước, rồi mức H > M > L; phép kiểm 0 dòng xuống cuối', () => {
    const r = checksOfArea(
      [
        chk('zero-high', 'X', 'HIGH', 0),
        chk('low', 'X', 'LOW', 1),
        chk('high', 'X', 'HIGH', 1),
        chk('med', 'X', 'MEDIUM', 5),
        chk('zero-low', 'X', 'LOW', 0),
      ] as never,
      'X',
    )
    expect(r.map((c) => c.title)).toEqual(['high', 'med', 'low', 'zero-high', 'zero-low'])
  })
  it('bước không có phép kiểm thì rỗng', () => {
    expect(checksOfArea([chk('a', 'KCS', 'LOW', 1)] as never, 'GO_SOFA')).toEqual([])
  })
})

describe('F1 nextRunText: giờ VN HH:mm, đúng dưới mọi múi giờ máy', () => {
  const oldTz = process.env.TZ
  afterEach(() => {
    if (oldTz === undefined) delete process.env.TZ
    else process.env.TZ = oldTz
  })
  for (const tz of ['UTC', 'Asia/Ho_Chi_Minh', 'America/Los_Angeles']) {
    it(`TZ=${tz}: 05:00Z = 12:00 VN; 17:00Z = 00:00 VN`, () => {
      process.env.TZ = tz
      expect(nextRunText('2026-12-22T05:00:00.000Z')).toBe('12:00')
      expect(nextRunText('2026-12-22T17:00:00.000Z')).toBe('00:00')
    })
  }
})
