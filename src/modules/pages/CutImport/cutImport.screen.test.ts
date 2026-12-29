// Xưởng đã về ERP tự tính mà còn bảng treo: vẫn vào được "Nhập bảng cắt" để xem và xoá, không mời nhập bảng mới.
import { createElement, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CutImportPage from './CutImportPage'
import { useCutImportStatus } from './useCutImportStatus'

const h = vi.hoisted(() => ({
  status: {} as object, cells: [] as unknown[], at: 0, effects: [] as (() => unknown)[],
  options: null as unknown, draft: {} as object,
}))

// Không có DOM: giữ state giữa hai lượt vẽ và gom effect để chạy tay.
vi.mock('react', async (orig) => {
  const actual = await orig<typeof import('react')>()
  const useState = (init: unknown) => {
    const i = h.at++
    if (!(i in h.cells)) h.cells[i] = typeof init === 'function' ? (init as () => unknown)() : init
    return [h.cells[i], (v: unknown) => { h.cells[i] = v }]
  }
  const useEffect = (run: () => unknown) => { h.effects.push(run) }
  return { ...actual, useState, useEffect, default: { ...actual, useState, useEffect } }
})
vi.mock('../../../services/cut-import-api', () => ({ getCutImportStatus: async () => h.status, getCutImportOptions: async () => h.options }))
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: {} }) }))
vi.mock('../StatsEntry/steelReceiveModel', () => ({ canReceiveSteel: () => true }))
vi.mock('../StatsEntry/useEntryLoad', () => ({ useEntryLoad: () => ({ data: h.options, error: null, loading: false, reload: async () => {} }) }))
vi.mock('./useCutImportDraft', () => ({ useCutImportDraft: () => h.draft }))
vi.mock('../../../hooks/useMediaQuery', () => ({ useIsCompact: () => false }))
vi.mock('../../../hooks/useUrlState', () => ({ useUrlParamValue: () => null }))
vi.mock('../../../hooks/useBackGuard', () => ({ useBackGuard: () => () => {} }))
vi.mock('../../../components/ConfirmModal', () => ({ default: () => null }))
vi.mock('./HistoryTab', () => ({ default: () => 'NOI-DUNG-DA-NHAP' }))
vi.mock('./NewImportTab', () => ({ default: () => 'NOI-DUNG-NHAP-MOI' }))
vi.mock('./ReimportTab', () => ({ default: () => 'NOI-DUNG-NHAP-LAI' }))

const draw = (el: ReactElement) => {
  h.at = 0
  h.effects = []
  return renderToStaticMarkup(el).replace(/<[^>]*>/g, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' ')
}

beforeEach(() => {
  h.cells = []
  h.draft = { files: [], dirty: false, saved: null, reset: () => {} }
  vi.stubGlobal('window', { addEventListener: () => {}, removeEventListener: () => {} })
})

describe('có hiện mục "Nhập bảng cắt" không', () => {
  const read = async (status: object) => {
    h.status = { workshops: [], reimportCount: 0, ...status }
    h.cells = []
    let out: ReturnType<typeof useCutImportStatus> | undefined
    const Probe = () => { out = useCutImportStatus(); return null }
    draw(createElement(Probe))
    h.effects.forEach((run) => run())
    await new Promise((done) => setTimeout(done))
    draw(createElement(Probe))
    return out
  }

  it('còn bảng treo thì hiện dù không còn xưởng nào nhập từ tool', async () => {
    expect(await read({ canImport: false, openCount: 2 })).toMatchObject({ show: true, badge: 0 })
  })

  it('được nhập thì hiện, số đỏ là số bảng phải nhập lại', async () => {
    expect(await read({ canImport: true, openCount: 0, reimportCount: 3 })).toMatchObject({ show: true, badge: 3 })
  })

  it('không được nhập và không còn bảng treo (kể cả BE cũ không trả openCount) thì ẩn', async () => {
    expect(await read({ canImport: false, openCount: 0 })).toMatchObject({ show: false, badge: 0 })
    expect(await read({ canImport: false })).toMatchObject({ show: false, badge: 0 })
  })
})

describe('màn khi không còn xưởng nào nhập từ tool', () => {
  const OLD_ONLY = 'Xưởng đang để ERP tự tính cắt nên không nhập bảng mới. Bảng đã nhập trước đó xem và xoá ở đây.'
  const page = (over: { workshops?: object[]; reimports?: object[]; dirty?: boolean; saved?: object | null } = {}) => {
    h.cells = []
    h.options = { workshops: over.workshops ?? [], reimports: over.reimports ?? [], items: [], maxSkus: 3 }
    h.draft = { files: [], dirty: over.dirty ?? false, saved: over.saved ?? null, reset: () => {} }
    return draw(createElement(CutImportPage))
  }

  it('chỉ còn tab "Đã nhập" và đứng ở tab đó', () => {
    const out = page()
    expect(out).toContain(OLD_ONLY)
    expect(out).toContain('Đã nhập')
    expect(out).toContain('NOI-DUNG-DA-NHAP')
    expect(out).not.toMatch(/Nhập mới|Cần nhập lại|NOI-DUNG-NHAP-MOI/)
  })

  it.each([
    ['còn xưởng nhập từ tool', { workshops: [{ id: '1', name: 'Xưởng Phú An', hasLaser: true }] }],
    ['còn lệnh cần nhập lại', { reimports: [{}] }],
    ['đang nhập dở', { dirty: true }],
    ['vừa lưu xong', { saved: {} }],
  ])('%s: giữ đủ tab', (_ten, over) => {
    const out = page(over)
    expect(out).not.toContain(OLD_ONLY)
    expect(out).toContain('Nhập mới')
    expect(out).toContain('NOI-DUNG-NHAP-MOI')
  })
})
