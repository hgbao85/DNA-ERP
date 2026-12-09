import { describe, expect, it } from 'vitest'
import type { BeUserProfile } from '../types/auth'
import { mapBeToFe } from './users-mapper'

const beUser = (over: Record<string, unknown> = {}) =>
  ({
    id: 'u1', username: 'cn1', firstName: 'An', lastName: 'Nguyễn', email: null, roles: ['FLOOR_WORKER'], mfgRole: 'PHOI',
    workshopId: '2', workshopName: 'Xưởng Phú An', isActive: true, createdAt: '2026-12-01', updatedAt: '2026-12-01', ...over,
  }) as unknown as BeUserProfile

describe('users-mapper - tổ được nhập thay và xưởng công nhân (Gói 2)', () => {
  it('đọc statsStages của BE; BE cũ chưa trả thì là mảng rỗng', () => {
    expect(mapBeToFe(beUser({ statsStages: ['PHOI', 'HAN'] })).statsStages).toEqual(['PHOI', 'HAN'])
    expect(mapBeToFe(beUser()).statsStages).toEqual([])
  })

  it('nhận ra tài khoản công nhân xưởng để form hiện ô xưởng', () => {
    expect(mapBeToFe(beUser()).isFloorWorker).toBe(true)
    expect(mapBeToFe(beUser({ roles: ['WAREHOUSE_STAFF'] })).isFloorWorker).toBe(false)
  })

  it('giữ xưởng của công nhân', () => {
    const u = mapBeToFe(beUser())
    expect(u.workshopId).toBe('2')
    expect(u.workshopName).toBe('Xưởng Phú An')
  })
})
