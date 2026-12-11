import { describe, expect, it } from 'vitest'
import { urlWithoutFocus } from './notificationFocusUrl'

describe('urlWithoutFocus', () => {
  it('bỏ focus, giữ tham số khác từ URL hiện tại', () => {
    expect(urlWithoutFocus('/', '?m=boss&p=xem-nhanh&focus=A%3Ab', 'A:b')).toBe('/?m=boss&p=xem-nhanh')
  })
  it('URL không còn focus thì không làm gì', () => {
    expect(urlWithoutFocus('/', '?m=boss&p=lenh-sx', 'A:b')).toBeNull()
  })
  it('focus đã đổi sang mục khác thì không làm gì', () => {
    expect(urlWithoutFocus('/', '?focus=X%3Ay', 'A:b')).toBeNull()
  })
  it('chỉ còn focus thì về đường dẫn trơn', () => {
    expect(urlWithoutFocus('/', '?focus=A%3Ab', 'A:b')).toBe('/')
  })
})
