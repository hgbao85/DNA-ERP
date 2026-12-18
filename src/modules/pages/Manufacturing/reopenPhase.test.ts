import { describe, it, expect } from 'vitest'
import { reopenPhase, phaseRowStatus, isWaitingBoss, pendingChipLabel, type ReopenPhase } from './reopenPhase'

const STATUSES = ['IN_PROGRESS', 'WAITING_BOSS_APPROVAL', 'APPROVED']
const REVIEWS = ['APPROVED', 'REJECTED', undefined, null]

describe('reopenPhase', () => {
  it('L1-1: chờ Sếp + sửa lại + nhánh đã duyệt -> waitingBossRevision', () => {
    expect(reopenPhase({ status: 'WAITING_BOSS_APPROVAL', reopened: true, review: 'APPROVED', hasItems: true })).toBe('waitingBossRevision')
  })
  it('L1-3: SKU mới chờ Sếp -> waitingBossNew', () => {
    expect(reopenPhase({ status: 'WAITING_BOSS_APPROVAL', reopened: false, review: 'APPROVED', hasItems: true })).toBe('waitingBossNew')
    expect(reopenPhase({ status: 'WAITING_BOSS_APPROVAL', reopened: undefined, review: 'APPROVED', hasItems: true })).toBe('waitingBossNew')
  })
  it('L1-5: SKU APPROVED (không sửa lại) -> approved', () => {
    expect(reopenPhase({ status: 'APPROVED', reopened: false, review: 'APPROVED', hasItems: true })).toBe('approved')
  })
  it('nhánh duyệt, SKU còn IN_PROGRESS (nhánh kia đang làm): không sửa lại -> approved', () => {
    expect(reopenPhase({ status: 'IN_PROGRESS', reopened: false, review: 'APPROVED', hasItems: true })).toBe('approved')
  })
  it('nhánh duyệt + reopened + IN_PROGRESS (nhánh kia đang sửa, chưa gửi Sếp) -> approvedInRevision', () => {
    expect(reopenPhase({ status: 'IN_PROGRESS', reopened: true, review: 'APPROVED', hasItems: true })).toBe('approvedInRevision')
    expect(phaseRowStatus('approvedInRevision')).toBe('pending')
    expect(pendingChipLabel('approvedInRevision')).toBe('✓ Đã duyệt (mã đang sửa lại)')
  })
  it('bị trả: reopened -> reopenEditing, không -> rejected', () => {
    for (const status of STATUSES) {
      expect(reopenPhase({ status, reopened: true, review: 'REJECTED', hasItems: true })).toBe('reopenEditing')
      expect(reopenPhase({ status, reopened: false, review: 'REJECTED', hasItems: true })).toBe('rejected')
    }
  })
  it('chưa quyết + có dữ liệu -> chờ KHSX (bản sửa nếu reopened)', () => {
    for (const review of [undefined, null, 'PENDING']) {
      expect(reopenPhase({ status: 'IN_PROGRESS', reopened: false, review, hasItems: true })).toBe('pendingKhsx')
      expect(reopenPhase({ status: 'IN_PROGRESS', reopened: true, review, hasItems: true })).toBe('pendingKhsxRevision')
    }
  })
  it('chưa quyết + chưa có dữ liệu -> canInput', () => {
    for (const reopened of [true, false]) {
      expect(reopenPhase({ status: 'IN_PROGRESS', reopened, review: undefined, hasItems: false })).toBe('canInput')
    }
  })
  it('phủ mọi tổ hợp status x reopened x review x hasItems: luôn trả 1 giai đoạn hợp lệ, chỉ chờ Sếp khi WAITING_BOSS + nhánh duyệt', () => {
    const valid: ReopenPhase[] = ['approved', 'canInput', 'pendingKhsx', 'pendingKhsxRevision', 'rejected', 'reopenEditing', 'waitingBossRevision', 'waitingBossNew', 'approvedInRevision']
    for (const status of STATUSES) for (const reopened of [true, false, undefined]) for (const review of REVIEWS) for (const hasItems of [true, false]) {
      const p = reopenPhase({ status, reopened, review, hasItems })
      expect(valid).toContain(p)
      expect(isWaitingBoss(p)).toBe(status === 'WAITING_BOSS_APPROVAL' && review === 'APPROVED')
    }
  })
})

describe('pendingChipLabel', () => {
  it('chữ thẻ theo giai đoạn', () => {
    expect(pendingChipLabel('waitingBossRevision')).toBe('⏳ Chờ Sếp duyệt (sửa lại)')
    expect(pendingChipLabel('waitingBossNew')).toBe('⏳ Chờ Sếp duyệt')
    expect(pendingChipLabel('pendingKhsxRevision')).toBe('⏳ Chờ duyệt (sửa lại)')
    expect(pendingChipLabel('pendingKhsx')).toBe('⏳ Chờ duyệt')
  })
})

describe('phaseRowStatus', () => {
  it('chờ Sếp vào nhóm pending, không vào approved', () => {
    expect(phaseRowStatus('waitingBossRevision')).toBe('pending')
    expect(phaseRowStatus('waitingBossNew')).toBe('pending')
  })
  it('các giai đoạn khác', () => {
    expect(phaseRowStatus('approved')).toBe('approved')
    expect(phaseRowStatus('pendingKhsx')).toBe('pending')
    expect(phaseRowStatus('pendingKhsxRevision')).toBe('pending')
    expect(phaseRowStatus('rejected')).toBe('rejected')
    expect(phaseRowStatus('reopenEditing')).toBe('rejected')
    expect(phaseRowStatus('canInput')).toBe('canInput')
  })
})
