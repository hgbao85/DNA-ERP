import { describe, expect, it } from 'vitest'
import type { Notification } from '../types/admin'
import { pickToast } from './notificationToast'

const NOW = Date.parse('2026-12-17T01:37:01Z')

function tin(id: string, severity: Notification['severity'], createdAt: string): Notification {
  return {
    id,
    type: null,
    category: 'ALERT',
    severity,
    title: id,
    message: '',
    entityType: null,
    entityId: null,
    link: null,
    data: null,
    createdAt,
    isRead: false,
    isResolved: false,
  } as Notification
}

describe('pickToast - chọn tin bật ô nổi khi số chưa đọc tăng', () => {
  it('Q2 (review QLSX 17/12): tin mới là THÔNG TIN, tin cảnh báo cũ 2 ngày chưa đọc -> KHÔNG bật tin cũ', () => {
    const items = [
      tin('moi-da-tinh-xong', 'SUCCESS', '2026-12-17T01:37:01Z'),
      tin('cu-tien-do-15-12', 'WARNING', '2026-12-15T00:03:29Z'),
    ]
    expect(pickToast(items, new Set(), NOW)).toBeNull()
  })

  it('tin cảnh báo vừa tạo -> bật', () => {
    const items = [tin('moi-canh-bao', 'WARNING', '2026-12-17T01:36:30Z')]
    expect(pickToast(items, new Set(), NOW)?.id).toBe('moi-canh-bao')
  })

  it('tin nghiêm trọng mới hơn 10 phút một chút -> vẫn bật; cũ hơn 10 phút -> không', () => {
    expect(pickToast([tin('a', 'CRITICAL', '2026-12-17T01:27:30Z')], new Set(), NOW)?.id).toBe('a')
    expect(pickToast([tin('b', 'CRITICAL', '2026-12-17T01:26:00Z')], new Set(), NOW)).toBeNull()
  })

  it('đồng hồ máy chạy chậm hơn máy chủ (tin "ở tương lai") -> vẫn bật', () => {
    expect(pickToast([tin('c', 'WARNING', '2026-12-17T01:40:00Z')], new Set(), NOW)?.id).toBe('c')
  })

  it('đã bật trong phiên này -> không bật lại; tin thông tin / thành công -> không bật', () => {
    expect(pickToast([tin('d', 'WARNING', '2026-12-17T01:37:00Z')], new Set(['d']), NOW)).toBeNull()
    expect(pickToast([tin('e', 'INFO', '2026-12-17T01:37:00Z')], new Set(), NOW)).toBeNull()
  })

  it('createdAt hỏng -> không bật (không đoán)', () => {
    expect(pickToast([tin('f', 'WARNING', 'khong-phai-ngay')], new Set(), NOW)).toBeNull()
  })
})
