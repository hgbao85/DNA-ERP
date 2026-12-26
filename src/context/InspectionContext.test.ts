import { describe, expect, it } from 'vitest'
import { itemStatusLabel, wasActuallyPurchased, type PurchaseProposalItem } from './InspectionContext'

const item = (over: Partial<PurchaseProposalItem>) =>
  ({ status: 'purchased', buyQty: 0, purchaseQty: 0, actualStock: 0, unit: 'Kg', ...over }) as PurchaseProposalItem

describe('wasActuallyPurchased / itemStatusLabel', () => {
  it('dòng đã ký hết nhu cầu (cần mua 0) mà nhận đủ hàng theo số đã ký: là "Đã mua", không phải "Đủ tồn kho"', () => {
    const it0 = item({ buyQty: 0, purchaseQty: 10, receivedQty: 10 })
    expect(wasActuallyPurchased(it0)).toBe(true)
    expect(itemStatusLabel(it0).label).toBe('Đã mua')
  })

  it('đóng vì kho đã đủ, chưa từng nhận hàng: vẫn là "Đủ tồn kho", không vào lịch sử', () => {
    const it0 = item({ actualStock: 5, receivedQty: 0 })
    expect(wasActuallyPurchased(it0)).toBe(false)
    expect(itemStatusLabel(it0).label).toBe('Đủ tồn kho (5 Kg)')
    expect(wasActuallyPurchased(item({ receivedQty: undefined }))).toBe(false)
  })

  it('dòng mua thường đã nhận đủ là "Đã mua"; chưa xong thì không', () => {
    expect(wasActuallyPurchased(item({ buyQty: 8, receivedQty: 8 }))).toBe(true)
    expect(wasActuallyPurchased(item({ status: 'purchasing', receivedQty: 8 }))).toBe(false)
  })
})

describe('E9: nhãn dòng không phải mua (26/12/2026)', () => {
  it('không có tồn để lấy (cần mua 0, tồn 0 hoặc âm, chưa nhận) thì ghi "Không cần mua"', () => {
    expect(itemStatusLabel(item({ actualStock: 0 })).label).toBe('Không cần mua')
    expect(itemStatusLabel(item({ actualStock: -2 })).label).toBe('Không cần mua')
  })
})
