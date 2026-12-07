import { describe, expect, it } from 'vitest'
import { closeGroupBody, isGroupStopped, isPiStopped, isTonChungGroup, tonChungLabel } from './kcsReviewModel'

const stopped = [{ productionInvoiceId: 'pi-9', code: 'L9' }]

describe('đợt tồn chung ở KCS Phôi (AC15)', () => {
  it('đợt PI null / rỗng là nhóm tồn chung; đợt có PI là nhóm theo lệnh', () => {
    expect(isTonChungGroup({ productionInvoiceId: null })).toBe(true)
    expect(isTonChungGroup({ productionInvoiceId: '' })).toBe(true)
    expect(isTonChungGroup({})).toBe(true)
    expect(isTonChungGroup({ productionInvoiceId: 'pi-1' })).toBe(false)
  })

  it('nhãn "Tồn chung · <xưởng>"; thiếu tên xưởng → "Tồn chung"', () => {
    expect(tonChungLabel('Phú An')).toBe('Tồn chung · Phú An')
    expect(tonChungLabel('  Phú An ')).toBe('Tồn chung · Phú An')
    expect(tonChungLabel(null)).toBe('Tồn chung')
    expect(tonChungLabel('  ')).toBe('Tồn chung')
  })

  it('nhóm tồn chung không bao giờ bị coi là lệnh dừng, kể cả khi mã trùng PI dừng', () => {
    expect(isGroupStopped(stopped, { productionInvoiceId: null, code: 'L9' })).toBe(false)
    expect(isGroupStopped(stopped, { productionInvoiceId: null })).toBe(false)
  })

  it('nhóm theo lệnh vẫn tra như cũ (isPiStopped)', () => {
    const g = { productionInvoiceId: 'pi-9', code: 'L9' }
    expect(isGroupStopped(stopped, g)).toBe(true)
    expect(isGroupStopped(stopped, g)).toBe(isPiStopped(stopped, g))
    expect(isGroupStopped(stopped, { productionInvoiceId: 'pi-1', code: 'L1' })).toBe(false)
    expect(isGroupStopped(null, g)).toBe(false)
  })
})

describe('closeGroupBody (AC15: chốt nhóm gửi đúng MỘT trong PI / kho)', () => {
  it('nhóm tồn chung → warehouseId, KHÔNG có productionInvoiceId', () => {
    const body = closeGroupBody({ productionInvoiceId: null, warehouseId: 'wh-X', recipeId: 'r1', step: 'CAT' })
    expect(body).toEqual({ warehouseId: 'wh-X', recipeId: 'r1', step: 'CAT' })
    expect('productionInvoiceId' in body).toBe(false)
  })

  it('nhóm theo lệnh → productionInvoiceId, KHÔNG có warehouseId (kể cả khi có kho)', () => {
    const body = closeGroupBody({ productionInvoiceId: 'pi-1', warehouseId: 'wh-X', recipeId: 'r1', step: 'CAT' })
    expect(body).toEqual({ productionInvoiceId: 'pi-1', recipeId: 'r1', step: 'CAT' })
    expect('warehouseId' in body).toBe(false)
  })
})
