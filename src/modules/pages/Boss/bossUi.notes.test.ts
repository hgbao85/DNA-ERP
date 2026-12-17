import { describe, expect, it } from 'vitest'
import { splitSentences } from './bossUi'

describe('splitSentences - tách khối hướng dẫn thành từng ý (17/12)', () => {
  it('ngắt ở ". " và "; ", giữ dấu câu, ";" cuối ý thành ".", viết hoa chữ đầu', () => {
    expect(
      splitSentences(
        'Người thống kê nhập sản lượng, KCS chấm theo đợt cả tổ. Bạn chia sắt cho máy cắt; sản lượng theo lệnh xem ở Xem các tổ.',
      ),
    ).toEqual([
      'Người thống kê nhập sản lượng, KCS chấm theo đợt cả tổ.',
      'Bạn chia sắt cho máy cắt.',
      'Sản lượng theo lệnh xem ở Xem các tổ.',
    ])
  })

  it('không ngắt số có dấu chấm ("6.000 mm") và không sinh ý rỗng ở cuối', () => {
    expect(splitSentences('Lệnh chưa có thì tính 6.000 mm. Ngày theo giờ Việt Nam. ')).toEqual([
      'Lệnh chưa có thì tính 6.000 mm.',
      'Ngày theo giờ Việt Nam.',
    ])
  })

  it('câu bắt đầu bằng dấu nháy kép giữ nguyên', () => {
    expect(splitSentences('"Chưa có phôi" = Phôi nên làm trước. "Chờ KCS" = giục KCS.')).toEqual([
      '"Chưa có phôi" = Phôi nên làm trước.',
      '"Chờ KCS" = giục KCS.',
    ])
  })

  it('1 câu → 1 ý; chuỗi rỗng → không có ý nào', () => {
    expect(splitSentences('Chỉ để theo dõi.')).toEqual(['Chỉ để theo dõi.'])
    expect(splitSentences('')).toEqual([])
  })
})
