import { describe, expect, it } from 'vitest'
import { menuQuery } from './menuQuery'

describe('menuQuery', () => {
  it('giữ m, đặt p, bỏ view/pi và tham số khác', () => {
    expect(menuQuery('m=production&view=dong-bo&p=ke-hoach&pi=5', 'tien-do-theo-ngay')).toBe(
      'm=production&p=tien-do-theo-ngay',
    )
  })

  it('bỏ focus, loc, ws, sub', () => {
    expect(menuQuery('m=floor&focus=3&loc=a&ws=b&sub=c', 'x')).toBe('m=floor&p=x')
  })

  it('đầu vào rỗng thì chỉ có p', () => {
    expect(menuQuery('', 'x')).toBe('p=x')
  })

  it('chấp nhận dấu ? đứng đầu và không trả ?', () => {
    const r = menuQuery('?m=production&pi=5', 'x')
    expect(r).toBe('m=production&p=x')
    expect(r.startsWith('?')).toBe(false)
  })

  it('không có m thì chỉ p', () => {
    expect(menuQuery('view=a&pi=1', 'tien-do')).toBe('p=tien-do')
  })

  it('page có dấu gạch ngang giữ nguyên', () => {
    expect(menuQuery('m=a', 'a-b-c')).toBe('m=a&p=a-b-c')
  })
})
