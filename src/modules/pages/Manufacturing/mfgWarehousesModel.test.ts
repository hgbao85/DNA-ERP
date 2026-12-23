import { describe, expect, it } from 'vitest'
import { cachGhiChieuDai, cauTonMoiLe, docChieuDaiCay, dongTonKhopTonLe, khoaOTon, laSatCay, lyDoKhoaSuaTon, quyenTrenKho, tachDongTheoO, thongKeTheKho, tonLeCuaKho, type QuantRow, type StockItem } from './mfgWarehousesModel'

const q = (stockLengthMm: number, qty: number, spec = ''): QuantRow => ({ materialId: '1', warehouseId: '9', stockLengthMm, qty, availableQty: qty, spec })

describe('thongKeTheKho (02/12: thẻ kho không cộng lẫn đơn vị)', () => {
  it('đếm mặt hàng, mặt hàng còn tồn, mặt hàng âm - không cộng số lượng', () => {
    const r = thongKeTheKho([
      { materialId: 1, qty: 1200 }, // kg
      { materialId: 2, qty: 0 },
      { materialId: 3, qty: 250 }, // cái
      { materialId: 4, qty: -5 },
    ])
    expect(r).toEqual({ soMatHang: 4, dangCoTon: 2, tonAm: 1 })
  })
  it('1 vật tư nhiều dòng (chiều dài / quy cách): đếm 1 mặt hàng; dòng âm KHÔNG bị dòng dương bù trừ (QA 03/12)', () => {
    expect(thongKeTheKho([{ materialId: 7, qty: 3 }, { materialId: 7, qty: -3 }, { materialId: 8, qty: 2 }, { materialId: 8, qty: 1 }]))
      .toEqual({ soMatHang: 2, dangCoTon: 2, tonAm: 1 })
  })
  it('dòng lệch số lẻ cực nhỏ (sai số tính) coi như 0', () => {
    expect(thongKeTheKho([{ materialId: 1, qty: 0.0001 }, { materialId: 2, qty: -0.0002 }])).toEqual({ soMatHang: 2, dangCoTon: 0, tonAm: 0 })
  })
  it('kho trống', () => expect(thongKeTheKho([])).toEqual({ soMatHang: 0, dangCoTon: 0, tonAm: 0 }))
})

describe('quyenTrenKho', () => {
  it('kho ảo không sửa không xoá', () => expect(quyenTrenKho(true, { code: 'SCRAP', isVirtual: true })).toEqual({ canWrite: false, isDeletable: false }))
  it('kho cố định sửa được, không xoá', () => expect(quyenTrenKho(true, { code: 'vat-tu-tp', isVirtual: false })).toEqual({ canWrite: true, isDeletable: false }))
  it('kho phụ sửa và xoá được', () => expect(quyenTrenKho(true, { code: 'thanh-pham-123', isVirtual: false })).toEqual({ canWrite: true, isDeletable: true }))
  it('không phải Admin', () => expect(quyenTrenKho(false, { code: 'thanh-pham-123', isVirtual: false })).toEqual({ canWrite: false, isDeletable: false }))
})

describe('tachDongTheoO', () => {
  it('giữ ô 0 có tồn, bỏ ô tồn 0', () => {
    const r = tachDongTheoO({ x: 1 }, [q(0, 4), q(6000, 7), q(4000, 0)])
    expect(r.map(i => [i.stockLengthMm, i.qty])).toEqual([[0, 4], [6000, 7]])
  })
  it('không có ô nào thì 1 dòng null, tồn 0', () => {
    const r = tachDongTheoO({ x: 1 }, [q(0, 0)])
    expect(r).toHaveLength(1)
    expect(r[0].stockLengthMm).toBeNull()
    expect(r[0].qty).toBe(0)
  })
})

describe('laSatCay', () => {
  const groups = [{ id: 1, systemKey: 'STEEL_BAR' }, { id: 2, systemKey: 'OTHER' }]
  it('sắt phần mềm hoặc nhóm con trống', () => {
    expect(laSatCay({ materialGroupId: 1, steelSubGroup: 'SOFTWARE' }, groups)).toBe(true)
    expect(laSatCay({ materialGroupId: 1, steelSubGroup: null }, groups)).toBe(true)
  })
  it('sắt tự tính, thành phẩm, nhóm khác, không nhóm', () => {
    expect(laSatCay({ materialGroupId: 1, steelSubGroup: 'SELF_CALC' }, groups)).toBe(false)
    expect(laSatCay({ materialGroupId: 1, steelSubGroup: 'FINISHED_COMPONENT' }, groups)).toBe(false)
    expect(laSatCay({ materialGroupId: 2, steelSubGroup: null }, groups)).toBe(false)
    expect(laSatCay({ materialGroupId: null }, groups)).toBe(false)
  })
})

describe('cachGhiChieuDai', () => {
  it('ô 0 có tồn thì ghi đúng ô 0', () => expect(cachGhiChieuDai({ stockLengthMm: 0 }, true)).toEqual({ kind: 'dung-o', stockLengthMm: 0 }))
  it('ô 6000', () => expect(cachGhiChieuDai({ stockLengthMm: 6000 }, false)).toEqual({ kind: 'dung-o', stockLengthMm: 6000 }))
  it('sắt chưa có ô', () => expect(cachGhiChieuDai({ stockLengthMm: null }, true)).toEqual({ kind: 'chon-chieu-dai', macDinh: 6000 }))
  it('vật tư khác chưa có ô', () => expect(cachGhiChieuDai({ stockLengthMm: null }, false)).toEqual({ kind: 'mac-dinh' }))
})

describe('docChieuDaiCay', () => {
  it('hợp lệ', () => { expect(docChieuDaiCay('6000')).toBe(6000); expect(docChieuDaiCay(' 450 ')).toBe(450) })
  it('sai thì null', () => {
    for (const s of ['', '6010', '-50', 'abc', '0', '6000.5', '1e3']) expect(docChieuDaiCay(s)).toBeNull()
  })
})

describe('lyDoKhoaSuaTon', () => {
  it('nhóm chưa tải: vật tư có nhóm bị khoá, kèm câu đang tải', () => {
    expect(lyDoKhoaSuaTon({ materialGroupId: 1 }, 'dang-tai')).toBe('Đang tải nhóm vật tư…')
  })
  it('nhóm tải lỗi: vật tư có nhóm bị khoá, câu nhắc thử lại', () => {
    expect(lyDoKhoaSuaTon({ materialGroupId: '1' }, 'loi')).toContain('Thử lại')
  })
  it('nhóm đã tải thì không khoá', () => {
    expect(lyDoKhoaSuaTon({ materialGroupId: 1 }, 'ok')).toBeNull()
  })
  it('vật tư không có nhóm thì không cần danh sách nhóm', () => {
    expect(lyDoKhoaSuaTon({ materialGroupId: null }, 'loi')).toBeNull()
    expect(lyDoKhoaSuaTon(undefined, 'loi')).toBeNull()
  })
})

describe('tồn lẻ hàng đếm (22/12/2026)', () => {
  const item = (materialId: number, stockLengthMm: number | null, bucketSpec = ''): StockItem =>
    ({ materialId, code: 'X', name: 'X', unit: 'Cái', spec: null, groupName: '—', stockLengthMm, bucketSpec, qty: 2.5, availableQty: 2.5 })

  it('tonLeCuaKho chỉ giữ dòng của kho đang xem', () => {
    const rows = [{ warehouseId: '1' }, { warehouseId: '2' }, { warehouseId: '1' }]
    expect(tonLeCuaKho(rows, 1)).toHaveLength(2)
    expect(tonLeCuaKho(null, 1)).toEqual([])
  })
  it('khoaOTon coi null = 0 và quy cách trống', () => {
    expect(khoaOTon(5, null, undefined)).toBe(khoaOTon('5', 0, ''))
  })
  it('dongTonKhopTonLe ghép đúng ô vật tư + chiều dài + quy cách', () => {
    const items = [item(7, null), item(7, 6000), item(8, 0, '10x29')]
    expect(dongTonKhopTonLe(items, { materialId: '8', stockLengthMm: 0, spec: '10x29' })).toBe(items[2])
    expect(dongTonKhopTonLe(items, { materialId: '7', stockLengthMm: 0, spec: '' })).toBe(items[0])
    expect(dongTonKhopTonLe(items, { materialId: '9', stockLengthMm: 0, spec: '' })).toBeNull()
  })
  it('cauTonMoiLe: hàng đếm chỉnh về 17,5 bị chặn; về 17 qua; kg 12,3 qua; chưa biết cờ thì để BE chặn', () => {
    expect(cauTonMoiLe(true, 17.5, 'Con')).toContain('phải là số nguyên')
    expect(cauTonMoiLe(true, 17, 'Con')).toBeNull()
    expect(cauTonMoiLe(false, 12.3, 'Kg')).toBeNull()
  })
})
