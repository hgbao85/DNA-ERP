import { describe, expect, it } from 'vitest'
import { daiSeLuu, docDai, docKhucThua } from './khucThuaModel'

const dong = (materialId: string, dai: string, soCay: string) => ({ materialId, dai, soCay })

describe('docDai', () => {
  it.each([
    ['1237', 1237], ['1.237', 1237], ['12.350', 12350], ['1 200', 1200],
    // Phần lẻ không được dính vào số nguyên: 1.237,5 mm không phải 12.375 mm.
    ['1237,5', 1237.5], ['1.237,5', 1237.5], ['1237.5', 1237.5],
  ])('%s -> %s', (text, mm) => expect(docDai(text)).toBe(mm))
  it.each(['', 'abc', '-5', '12a', '1,2,3'])('"%s" không phải chiều dài', (text) => expect(docDai(text)).toBeNull())
})

describe('daiSeLuu', () => {
  it.each([[1237, 1200], [1200, 1200], [1249.9, 1200], [50, 50], [49, 0]])('%s mm lưu %s mm', (mm, luu) => {
    expect(daiSeLuu(mm)).toBe(luu)
  })
})

describe('docKhucThua', () => {
  it('làm tròn xuống bội 50 mm, bỏ dòng chưa gõ gì (kể cả đã chọn sẵn loại sắt)', () => {
    expect(docKhucThua([dong('5', '1.237', '4'), dong('5', '', ''), dong('', ' ', '')])).toEqual({
      lines: [{ materialId: '5', stockLengthMm: 1200, barCount: 4 }], loi: null,
    })
  })
  it.each([
    ['chưa chọn loại sắt', dong('', '1200', '4'), 'Dòng 2: chọn loại sắt'],
    ['thiếu chiều dài', dong('5', '', '4'), 'Dòng 2: nhập chiều dài (mm)'],
    ['khúc quá ngắn', dong('5', '40', '4'), 'Dòng 2: khúc dưới 50 mm không lưu được'],
    ['thiếu số cây', dong('5', '1200', ''), 'Dòng 2: nhập số cây từ 1 trở lên'],
    ['số cây 0', dong('5', '1200', '0'), 'Dòng 2: nhập số cây từ 1 trở lên'],
    ['số cây lẻ', dong('5', '1200', '1,5'), 'Dòng 2: nhập số cây từ 1 trở lên'],
  ])('%s: báo đúng dòng, không gửi cả dòng đúng', (_ten, sai, loi) => {
    expect(docKhucThua([dong('5', '900', '1'), sai])).toEqual({ lines: [], loi })
  })
  it('chưa nhập gì', () => expect(docKhucThua([dong('', '', '')]).loi).toBe('Nhập ít nhất 1 dòng'))
})
