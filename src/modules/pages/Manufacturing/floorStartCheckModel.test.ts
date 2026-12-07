import { describe, expect, it } from 'vitest'
import {
  buildStartPrompt, earlierLine, shouldCheckBeforeStart, steelLine, warnTitle, type FloorStartCheck,
} from './floorStartCheckModel'

const check = (over: Partial<FloorStartCheck> = {}): FloorStartCheck => ({
  phoiStart: '2026-12-10', daysEarly: 4, warn: true, steel: [], heldForEarlier: [], ...over,
})

describe('hộp nhắc Bắt đầu sớm (AC38-AC40)', () => {
  it('AC38: warn → tiêu đề "sớm N ngày so với kế hoạch bắt đầu Phôi dd/MM" + 2 nút "Vẫn bắt đầu" / "Huỷ"', () => {
    const p = buildStartPrompt(check(), 'Bắt đầu lệnh L2?')
    expect(p).not.toBeNull()
    expect(p!.title).toBe('Lệnh này bắt đầu sớm 4 ngày so với kế hoạch bắt đầu Phôi 10/12')
    expect(p!.confirmLabel).toBe('Vẫn bắt đầu')
    expect(p!.cancelLabel).toBe('Huỷ')
    expect(p!.message).toContain('Bắt đầu lệnh L2?')
  })

  it('AC38: số ngày > 4 ghi đúng số (10 ngày)', () => {
    expect(warnTitle({ daysEarly: 10, phoiStart: '2026-12-17' })).toBe('Lệnh này bắt đầu sớm 10 ngày so với kế hoạch bắt đầu Phôi 17/12')
  })

  it('AC39: không warn → null (dùng hộp xác nhận cũ)', () => {
    expect(buildStartPrompt(check({ warn: false, daysEarly: 3 }), 'x')).toBeNull()
  })

  it('AC38/4b-20: kiểm tra lỗi (check null / undefined) → null, không chặn bắt đầu', () => {
    expect(buildStartPrompt(null, 'x')).toBeNull()
    expect(buildStartPrompt(undefined, 'x')).toBeNull()
  })

  it('"Tiếp tục" / "Tạm dừng" / "Kết thúc" không gọi kiểm tra; chỉ "Bắt đầu" mới gọi', () => {
    expect(shouldCheckBeforeStart('start')).toBe(true)
    expect(shouldCheckBeforeStart('resume')).toBe(false)
    expect(shouldCheckBeforeStart('pause')).toBe(false)
    expect(shouldCheckBeforeStart('finish')).toBe(false)
  })

  it('AC40: dòng sắt ghi tên ô, số chờ về, lệnh đang giữ + ngày cần, câu đuôi hiện tại; không id số', () => {
    const line = steelLine({
      materialCode: 'SAT-HOP-2020', materialName: 'Sắt hộp 20x20', stockLengthMm: 6000, waitingQty: 25,
      heldFor: [{ lenhCode: 'L-A', qty: 40, needDay: '2026-12-10' }],
    })
    expect(line).toBe(
      'Sắt hộp 20x20 dài 6.000: còn chờ về 25 cây; kho có 40 cây đang giữ cho lệnh L-A (cần từ 10/12)'
      + ' — phần đang giữ cho L-A chưa lấy trước được, phải chờ hàng về',
    )
  })

  it('AC40: không ai giữ → không có phần "kho có" và không có câu đuôi; thiếu ngày cần → không ngoặc', () => {
    const base = { materialCode: 'S', materialName: 'Sắt', stockLengthMm: 6000, waitingQty: 3 }
    expect(steelLine({ ...base, heldFor: [] })).toBe('Sắt dài 6.000: còn chờ về 3 cây')
    expect(steelLine({ ...base, heldFor: [{ lenhCode: 'L-B', qty: 2, needDay: null }] })).toContain('kho có 2 cây đang giữ cho lệnh L-B —')
  })

  it('AC40: nhiều lệnh giữ → câu đuôi nêu đủ tên các lệnh', () => {
    const line = steelLine({
      materialCode: 'S', materialName: 'Sắt', stockLengthMm: 6000, waitingQty: 3,
      heldFor: [{ lenhCode: 'L-A', qty: 1, needDay: null }, { lenhCode: 'L-B', qty: 2, needDay: null }],
    })
    expect(line).toContain('phần đang giữ cho L-A, L-B chưa lấy trước được')
  })

  it('AC40: dòng lệnh sớm hơn còn chờ về', () => {
    const line = earlierLine({
      lenhCode: 'L-D', materialCode: 'S', materialName: 'Sắt hộp 20x20', stockLengthMm: 6000, heldQty: 40, waitingQty: 25, phoiStart: '2026-12-08',
    })
    expect(line).toBe('Lệnh L-D (bắt đầu Phôi 08/12, sớm hơn) còn chờ về 25 cây Sắt hộp 20x20 dài 6.000; lệnh này đang giữ 40 cây ở ô đó')
  })

  it('nội dung hộp liệt kê dòng sắt + dòng lệnh sớm hơn, chỉ chứa mã lệnh chữ (không id số thô)', () => {
    const p = buildStartPrompt(
      check({
        steel: [{ materialCode: 'S', materialName: 'Sắt', stockLengthMm: 6000, waitingQty: 3, heldFor: [{ lenhCode: 'L-A', qty: 1, needDay: '2026-12-10' }] }],
        heldForEarlier: [{ lenhCode: 'L-D', materialCode: 'S', materialName: 'Sắt', stockLengthMm: 6000, heldQty: 1, waitingQty: 2, phoiStart: '2026-12-08' }],
      }),
      'Bắt đầu?',
    )!
    expect(p.message.match(/^• /gm)).toHaveLength(2)
    expect(p.message).toContain('Lệnh L-D')
    expect(p.message).toContain('lệnh L-A')
  })

  it('V18: không warn nhưng cần kiểm lại phương án cắt → hộp "Kiểm trước khi bắt đầu lệnh" + dòng KHSX', () => {
    const p = buildStartPrompt(check({ warn: false, daysEarly: null, cuttingRecheckRequired: true }), 'Bắt đầu?')!
    expect(p.title).toBe('Kiểm trước khi bắt đầu lệnh')
    expect(p.message).toContain('KHSX chưa bấm "Đã kiểm" phương án cắt sau khi đổi xưởng')
    expect(p.message).not.toContain('Bắt đầu sớm thì')
    expect(p.confirmLabel).toBe('Vẫn bắt đầu')
  })

  it('V18: không warn, có hàng mua chờ về → hộp; sắt cây ghi "dài N", vật tư khác không', () => {
    const p = buildStartPrompt(
      check({
        warn: false,
        pendingPurchase: [
          { materialName: 'Sắt hộp', unit: 'cây', stockLengthMm: 6000, waitingQty: 1200 },
          { materialName: 'Ốc', unit: 'cái', stockLengthMm: null, waitingQty: 5 },
        ],
      }),
      'x',
    )!
    expect(p.title).toBe('Kiểm trước khi bắt đầu lệnh')
    expect(p.message).toContain('Hàng mua còn chờ về: Sắt hộp 1.200 cây dài 6.000, Ốc 5 cái')
  })

  it('V18: quá 5 loại → "và N loại khác"', () => {
    const items = Array.from({ length: 7 }, (_, i) => ({ materialName: `V${i}`, unit: 'cái', stockLengthMm: null, waitingQty: 1 }))
    const p = buildStartPrompt(check({ warn: false, pendingPurchase: items }), 'x')!
    expect(p.message).toContain('V4 1 cái và 2 loại khác')
    expect(p.message).not.toContain('V5')
  })

  it('V18: BE cũ thiếu 2 trường, không warn → null; warn + recheck → cả hai dòng, tiêu đề như cũ', () => {
    expect(buildStartPrompt(check({ warn: false }), 'x')).toBeNull()
    const p = buildStartPrompt(check({ cuttingRecheckRequired: true }), 'x')!
    expect(p.title).toContain('bắt đầu sớm 4 ngày')
    expect(p.message).toContain('KHSX chưa bấm')
  })

  it('warn nhưng không có dòng sắt / lệnh sớm → vẫn có hộp, không có gạch đầu dòng', () => {
    const p = buildStartPrompt(check(), 'Bắt đầu?')!
    expect(p.message).not.toContain('•')
  })
})
