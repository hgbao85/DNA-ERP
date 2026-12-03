import { describe, expect, it } from 'vitest'
import { ghiChuKhoKhac, nhomTonTheoVatTu, tonMoiKhoThat, type QuantAcc } from './vatTuStock'

const acc = (qty: number, availableQty = qty): QuantAcc => ({ qty, availableQty })

describe('nhomTonTheoVatTu (02/12)', () => {
  it('bỏ kho ảo và dòng không có vật tư, gom theo vật tư', () => {
    const quant = new Map<string, QuantAcc>([
      ['7:1', acc(10)], // kho nhà
      ['7:2', acc(5)], // kho thật khác
      ['7:90', acc(-15)], // kho ảo đối ứng
      ['null:1', acc(3)],
      ['8:1', acc(4)],
    ])
    const g = nhomTonTheoVatTu(quant, new Set(['1', '2']))
    expect([...g.keys()].sort()).toEqual(['7', '8'])
    expect([...g.get('7')!.keys()].sort()).toEqual(['1', '2'])
  })
})

describe('tonMoiKhoThat (02/12)', () => {
  it('cộng mọi kho thật, tách phần ngoài kho nhà', () => {
    const r = tonMoiKhoThat(new Map([['1', acc(0)], ['2', acc(5, 4)]]), '1')
    expect(r).toEqual({ qty: 5, availableQty: 4, khoKhac: [{ warehouseId: '2', qty: 5 }] })
  })
  it('chỉ có tồn ở kho nhà thì không có kho khác', () => {
    expect(tonMoiKhoThat(new Map([['1', acc(12)]]), '1')).toEqual({ qty: 12, availableQty: 12, khoKhac: [] })
  })
  it('kho khác đã về 0 thì không ghi chú', () => {
    expect(tonMoiKhoThat(new Map([['1', acc(3)], ['2', acc(0)]]), '1')?.khoKhac).toEqual([])
  })
  it('chưa có dòng tồn ở kho thật nào thì undefined', () => {
    expect(tonMoiKhoThat(undefined, '1')).toBeUndefined()
    expect(tonMoiKhoThat(new Map(), '1')).toBeUndefined()
  })
  it('làm tròn số lẻ cộng dồn', () => {
    expect(tonMoiKhoThat(new Map([['1', acc(0.1)], ['2', acc(0.2)]]), '1')?.qty).toBe(0.3)
  })
  it('kho khác xếp số lượng giảm dần', () => {
    const r = tonMoiKhoThat(new Map([['2', acc(3)], ['3', acc(9)], ['1', acc(1)]]), '1')
    expect(r?.khoKhac.map(k => k.warehouseId)).toEqual(['3', '2'])
  })
})

describe('ghiChuKhoKhac (02/12)', () => {
  it('1 kho thì ghi tên kho', () => {
    expect(ghiChuKhoKhac([{ name: 'Kho Phôi Phước An', qty: 30 }])).toEqual({
      text: 'gồm 30 ở Kho Phôi Phước An',
      textKho: '+ Kho Phôi Phước An: 30',
      title: 'Kho Phôi Phước An: 30',
    })
  })
  it('nhiều kho thì ghi tổng + số kho, title đủ từng kho', () => {
    const r = ghiChuKhoKhac([{ name: 'A', qty: 1500 }, { name: 'B', qty: 2 }])
    expect(r?.text).toBe('gồm 1.502 ở 2 kho khác')
    expect(r?.textKho).toBe('+ 2 kho khác: 1.502')
    expect(r?.title).toBe('A: 1.500 · B: 2')
  })
  it('không có kho khác thì null', () => {
    expect(ghiChuKhoKhac(undefined)).toBeNull()
    expect(ghiChuKhoKhac([])).toBeNull()
  })
})
