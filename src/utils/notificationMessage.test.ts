import { describe, expect, it } from 'vitest'
import {
  messageTone,
  notificationMessageBlocks,
  notificationMessageLines,
  parseMessageHead,
  parseMessageRow,
} from './notificationMessage'

describe('đọc đầu khối / dòng / màu (hộp chi tiết, 16/12)', () => {
  it('parseMessageHead: "GP-202-2 (còn 3 ngày tới hạn chót):" → mã + trạng thái; không ngoặc → chỉ tiêu đề', () => {
    expect(parseMessageHead('GP-202-2 (còn 3 ngày tới hạn chót):')).toEqual({ title: 'GP-202-2', status: 'còn 3 ngày tới hạn chót' })
    expect(parseMessageHead('GP-193 · I3 MỚI GP:')).toEqual({ title: 'GP-193 · I3 MỚI GP', status: null })
  })

  it('parseMessageRow: "còn thiếu" → số; "trễ N ngày" → trạng thái; câu khác → chữ', () => {
    expect(parseMessageRow('Bì zipper còn thiếu 1.053,57 Cái')).toEqual({ label: 'Bì zipper', value: '1.053,57 Cái', kind: 'shortage' })
    expect(parseMessageRow('Phôi trễ 42 ngày')).toEqual({ label: 'Phôi', value: 'trễ 42 ngày', kind: 'status' })
    expect(parseMessageRow('Chuyền kiểm còn 2 ngày')).toEqual({ label: 'Chuyền kiểm', value: 'còn 2 ngày', kind: 'status' })
    expect(parseMessageRow('chưa bấm Bắt đầu')).toEqual({ label: 'chưa bấm Bắt đầu', value: null, kind: 'text' })
  })

  it('messageTone: quá hạn / trễ / hôm nay → đỏ; còn N ngày → cam; khác → trung tính', () => {
    expect(messageTone('quá hạn 12 ngày')).toBe('red')
    expect(messageTone('HẠN CHÓT HÔM NAY')).toBe('red')
    expect(messageTone('trễ 3 ngày')).toBe('red')
    expect(messageTone('còn 3 ngày tới hạn chót')).toBe('amber')
    expect(messageTone('ghế')).toBe('neutral')
  })
})

describe('notificationMessageBlocks (ý + danh sách con, 16/12)', () => {
  it('"<lệnh (trạng thái)>: a, b, c" từ 3 mục → đầu dòng + danh sách; số thập phân, "Mỹ,EU" giữ nguyên; bỏ dấu chấm cuối', () => {
    expect(
      notificationMessageBlocks(
        'GP-1 (quá hạn 12 ngày): Sơn dặm còn thiếu 1,05 Lon; GP-1 (còn 3 ngày tới hạn chót): Băng keo còn thiếu 121,86 Cuộn, Logo hàng đi Mỹ,EU còn thiếu 1.053,57 Cái, Thùng còn thiếu 346 Cái.',
      ),
    ).toEqual([
      // 1 vật tư có số vẫn thành khối (cùng kiểu bảng với khối nhiều vật tư).
      { head: 'GP-1 (quá hạn 12 ngày):', items: ['Sơn dặm còn thiếu 1,05 Lon'] },
      {
        head: 'GP-1 (còn 3 ngày tới hạn chót):',
        items: ['Băng keo còn thiếu 121,86 Cuộn', 'Logo hàng đi Mỹ,EU còn thiếu 1.053,57 Cái', 'Thùng còn thiếu 346 Cái'],
      },
    ])
  })

  it('dấu phẩy trong ngoặc không tách; dưới 3 mục giữ 1 dòng', () => {
    const line = 'Hạn giao: Trễ 8 lệnh · Sắp trễ 0 lệnh (GP-186 (ghế), GP-187 (ghế), MY-328 và 3 lệnh khác)'
    expect(notificationMessageBlocks(line)).toEqual([{ head: line, items: [] }])
    expect(notificationMessageBlocks('MY-313 · SKU-1: chưa bấm Bắt đầu, Phôi trễ 1 ngày')).toEqual([
      { head: 'MY-313 · SKU-1: chưa bấm Bắt đầu, Phôi trễ 1 ngày', items: [] },
    ])
  })

  it('tin tiến độ: "<lệnh> · <SKU>: mục, mục, mục" → danh sách; câu không có đầu dòng giữ nguyên', () => {
    expect(notificationMessageBlocks('GP-193 · I3 MỚI GP: chưa bấm Bắt đầu, Phôi trễ 42 ngày, Hàn trễ 41 ngày')).toEqual([
      { head: 'GP-193 · I3 MỚI GP:', items: ['chưa bấm Bắt đầu', 'Phôi trễ 42 ngày', 'Hàn trễ 41 ngày'] },
    ])
    expect(notificationMessageBlocks('QLSX đã gửi, vào xử lý, rồi báo lại.')).toEqual([
      { head: 'QLSX đã gửi, vào xử lý, rồi báo lại.', items: [] },
    ])
  })
})

describe('notificationMessageLines (hộp chi tiết thông báo, 16/12)', () => {
  it('tin gom nối "; " → mỗi lệnh 1 ý, giữ dấu phẩy và số thập phân trong ý', () => {
    expect(
      notificationMessageLines(
        'GP-1 (quá hạn 12 ngày): Sơn dặm còn thiếu 1,05 Lon; GP-1 (còn 3 ngày tới hạn chót): Băng keo còn thiếu 121,86 Cuộn, Bì zipper còn thiếu 702,38 Cái.',
      ),
    ).toEqual([
      'GP-1 (quá hạn 12 ngày): Sơn dặm còn thiếu 1,05 Lon',
      'GP-1 (còn 3 ngày tới hạn chót): Băng keo còn thiếu 121,86 Cuộn, Bì zipper còn thiếu 702,38 Cái.',
    ])
  })

  it('tin có xuống dòng (tin sáng Giám đốc) → mỗi dòng 1 ý, bỏ dòng trống', () => {
    expect(notificationMessageLines('Hạn giao: Trễ 8 lệnh\n\nĐể biết:\r\n- Đổi xưởng (3)')).toEqual([
      'Hạn giao: Trễ 8 lệnh',
      'Để biết:',
      '- Đổi xưởng (3)',
    ])
  })

  it('tin 1 câu giữ nguyên; rỗng / null → không có ý nào', () => {
    expect(notificationMessageLines('QLSX đã gửi - vào xử lý.')).toEqual(['QLSX đã gửi - vào xử lý.'])
    expect(notificationMessageLines('')).toEqual([])
    expect(notificationMessageLines(null)).toEqual([])
  })

  it('dấu ";" không có khoảng trắng sau (vd mã "A;B") không tách', () => {
    expect(notificationMessageLines('Mã A;B còn thiếu 2 Cái')).toEqual(['Mã A;B còn thiếu 2 Cái'])
  })
})
