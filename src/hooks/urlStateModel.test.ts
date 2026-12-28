import { describe, expect, it } from 'vitest'
import { queryWith } from './urlStateModel'

describe('queryWith', () => {
  it('mở / đóng chi tiết giữ nguyên màn đang đứng', () => {
    expect(queryWith('m=sales&p=orders', 'po', '7')).toBe('m=sales&p=orders&po=7')
    expect(queryWith('m=sales&p=orders&po=7', 'po', null)).toBe('m=sales&p=orders')
  })
  it('mở SKU trong lệnh giữ lệnh, đóng SKU về đúng lệnh', () => {
    expect(queryWith('p=thongke&pi=3', 'order', '9')).toBe('p=thongke&pi=3&order=9')
    expect(queryWith('p=thongke&pi=3&order=9', 'order', null)).toBe('p=thongke&pi=3')
  })
  it('đổi màn hoặc bấm lại mục menu đang mở thì bỏ chi tiết', () => {
    expect(queryWith('m=sales&p=orders&po=7', 'p', 'customers')).toBe('m=sales&p=customers')
    expect(queryWith('m=sales&p=orders&po=7', 'p', 'orders')).toBe('m=sales&p=orders')
    expect(queryWith('m=boss&p=cho-duyet&sku=5', 'filter', 'lenh-sx')).toBe('m=boss&p=cho-duyet&filter=lenh-sx')
  })
  it('đổi phân hệ thì bỏ chi tiết; đặt lại cùng phân hệ hoặc link thiếu m thì giữ', () => {
    expect(queryWith('m=sales&p=orders&po=7', 'm', 'boss')).toBe('m=boss&p=orders')
    expect(queryWith('m=sales&p=orders&po=7', 'm', 'sales')).toBe('m=sales&p=orders&po=7')
    expect(queryWith('p=thongke&pi=3', 'm', 'production_plan')).toBe('p=thongke&pi=3&m=production_plan')
  })
  it('đổi tham số khác không đụng chi tiết', () => {
    expect(queryWith('p=thongke&pi=3', 'view', 'moc')).toBe('p=thongke&pi=3&view=moc')
  })
})
