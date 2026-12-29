// 29/12/2026: bấm thử các màn kế hoạch khi có xưởng nhập bảng cắt từ tool - không hỏi ERP thứ nó không tính, không gửi máy đang bị khoá, câu
// trả lệnh về đúng theo xưởng của lệnh, số đỏ của QLSX.
import { createElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CuttingBatchSolve } from '../../../services/cutting-batch-api'
import type { CutPlanSource } from '../../../types/admin'
import { cutSourcesOf } from './cutSourceRules'

type Fn = (...args: unknown[]) => unknown
interface ButtonProps { onClick?: () => void; children?: ReactNode; 'data-focus-id'?: string }
const h = vi.hoisted(() => ({
  sources: null as unknown, orders: [] as unknown[], user: {} as object, fetchers: [] as (() => unknown)[], menu: [] as string[],
  cells: [] as unknown[], at: 0, effects: [] as (() => unknown)[], buttons: [] as unknown[],
  panel: {} as { onRecalc: (s: unknown) => void }, settings: {} as { usedMachine?: string | null },
  api: {
    getCuttingBatchCandidates: vi.fn(), getCuttingBatchSolves: vi.fn(), getCuttingBatchFixOptions: vi.fn(), previewCuttingBatch: vi.fn(),
    getCuttingDefaults: vi.fn(), requestCuttingBatchSolve: vi.fn(), getCuttingBatchSuggestions: vi.fn(),
  },
}))

// Không có DOM: giữ state giữa các lượt vẽ, gom effect và nút lại để chạy / bấm bằng tay.
vi.mock('react', async (orig) => {
  const actual = await orig<typeof import('react')>()
  const useState = (init: unknown) => {
    const i = h.at++
    if (!(i in h.cells)) h.cells[i] = typeof init === 'function' ? (init as Fn)() : init
    return [h.cells[i], (v: unknown) => { h.cells[i] = typeof v === 'function' ? (v as Fn)(h.cells[i]) : v }]
  }
  const useEffect = (run: () => unknown) => { h.effects.push(run) }
  return { ...actual, useState, useEffect, default: { ...actual, useState, useEffect } }
})
vi.mock('react/jsx-dev-runtime', async (orig) => {
  const actual = await orig<{ jsxDEV: Fn }>()
  const jsxDEV: Fn = (type, props, ...rest) => {
    if (type === 'button') h.buttons.push(props)
    return actual.jsxDEV(type, props, ...rest)
  }
  return { ...actual, jsxDEV }
})
vi.mock('./useCutSources', () => ({ useCutSources: () => h.sources, loadCutSources: async () => h.sources }))
vi.mock('../../../services/cutting-batch-api', async (orig) => ({ ...(await orig<object>()), ...h.api }))
vi.mock('../../../services/workshops-api', () => ({ getWorkshops: async () => [{ id: '1', code: 'PHU_AN', name: 'Xưởng Phú An' }, { id: '2', code: 'PHUOC_AN', name: 'Xưởng Phước An' }] }))
vi.mock('../../../hooks/useMediaQuery', () => ({ useIsMobile: () => false }))
vi.mock('../../../hooks/useFetch', () => ({
  useFetch: (fn: () => unknown) => {
    h.fetchers.push(fn)
    return { data: String(fn).includes('getProductionInvoices') ? h.orders : [], isLoading: false, error: null, refetch: () => {} }
  },
}))
vi.mock('../../../realtime/hooks', () => ({ useRealtimeRefetch: () => {}, useRealtimeStatus: () => 'connected' }))
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: h.user, isBoss: false }) }))
vi.mock('../../../context/WorkQueueContext', () => ({ useWorkQueue: () => ({ counts: {}, refresh: () => {} }) }))
vi.mock('../CutImport/useCutImportStatus', () => ({ useCutImportStatus: () => ({ show: false }) }))
vi.mock('next/navigation', () => ({ usePathname: () => '/', useRouter: () => ({ replace: () => {} }), useSearchParams: () => new URLSearchParams() }))
vi.mock('../../../components/shell/AppShell', () => ({
  default: (p: { groups: { items: { label: string }[] }[] }) => { h.menu = p.groups.flatMap((g) => g.items.map((i) => i.label)); return null },
}))
vi.mock('./gomDotCat/SettingsPanel', () => ({ default: (p: typeof h.settings) => { h.settings = p; return null } }))
vi.mock('./CuttingSolvePanel', async (orig) => ({ ...(await orig<object>()), default: (p: typeof h.panel) => { h.panel = p; return null } }))

import MfgApp from '../Manufacturing/MfgApp'
import GomDotCatPage from './GomDotCatPage'
import LenhSXPage from './LenhSXPage'

const WORKSHOPS = [{ id: '1', code: 'PHU_AN', name: 'Xưởng Phú An' }, { id: '2', code: 'PHUOC_AN', name: 'Xưởng Phước An' }]
const sourcesOf = (phuAn: CutPlanSource, phuocAn: CutPlanSource) => cutSourcesOf([{ ...WORKSHOPS[0], source: phuAn }, { ...WORKSHOPS[1], source: phuocAn }])

const draw = (el: ReactElement) => {
  h.at = 0
  h.effects = []
  h.buttons = []
  h.fetchers = []
  return renderToStaticMarkup(el).replace(/<[^>]*>/g, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' ')
}
const textIn = (n: ReactNode): string => {
  if (typeof n === 'string' || typeof n === 'number') return String(n)
  if (Array.isArray(n)) return n.map(textIn).join('')
  return n && typeof n === 'object' && 'props' in n ? textIn((n.props as { children?: ReactNode }).children) : ''
}
const press = (match: (b: ButtonProps) => boolean) => (h.buttons as ButtonProps[]).find(match)!.onClick!()
const label = (text: string) => (b: ButtonProps) => textIn(b.children).includes(text)

beforeEach(() => {
  vi.useFakeTimers()
  h.cells = []
})
afterEach(() => { vi.useRealTimers() })

describe('Tối ưu cắt sắt', () => {
  type Mode = 'qlsx' | 'khsx' | 'view'
  const oldLaser = {
    id: 's1', status: 'DRAFT', displayStatus: 'OK', source: 'SOLVER', items: [{ productionInvoiceItemId: 'i1', quantity: 10 }],
    lines: [{ machine: 'laser', feasible: true }], solverOptions: { workshopId: '1', solverMachine: 'laser' },
  } as unknown as CuttingBatchSolve

  /** Vẽ, chạy effect, chờ dữ liệu về, vẽ lại. */
  const open = async (mode: Mode) => {
    const page = createElement(GomDotCatPage, { mode })
    draw(page)
    for (const run of h.effects) run()
    await vi.advanceTimersByTimeAsync(1000)
    return draw(page)
  }
  const machinesAsked = () => [
    ...h.api.getCuttingBatchCandidates.mock.calls.map((c) => c[1]), ...h.api.getCuttingBatchFixOptions.mock.calls.map((c) => c[2]),
  ]

  beforeEach(() => {
    for (const fn of Object.values(h.api)) fn.mockReset()
    h.api.getCuttingBatchCandidates.mockResolvedValue({
      items: [{ productionInvoiceItemId: 'i1', mfgProductCode: 'SKU-1', quantity: 10, materials: [], hasActiveBom: true }],
      recommendedItemIds: ['i1'], solverTimeoutSeconds: 600, defaultTimeLimitSeconds: 20,
    })
    h.api.getCuttingBatchSolves.mockResolvedValue([oldLaser])
    h.api.getCuttingBatchFixOptions.mockResolvedValue({ materials: [], addAllItemIds: [] })
    h.api.getCuttingDefaults.mockResolvedValue({ solverMachine: 'laser' })
    h.api.requestCuttingBatchSolve.mockResolvedValue({ id: 's2' })
  })

  it('chưa đọc xong cấu hình: chờ, chưa hỏi ERP gì', async () => {
    h.sources = null
    expect(await open('qlsx')).toContain('Đang tải')
    for (const fn of Object.values(h.api)) expect(fn).not.toHaveBeenCalled()
  })

  it.each<Mode>(['qlsx', 'khsx', 'view'])('mọi xưởng nhập từ tool (%s): không có "Chọn và tính", không hỏi số ước tính, vẫn có danh sách phương án', async (mode) => {
    h.sources = sourcesOf('IMPORT', 'IMPORT')
    const out = await open(mode)
    expect(out).toContain('Tối ưu cắt sắt')
    expect(out).not.toContain('Chọn và tính')
    expect(h.api.getCuttingBatchSolves).toHaveBeenCalledTimes(1)
    press(label('Tải lại'))
    expect(h.api.getCuttingBatchSolves).toHaveBeenCalledTimes(2)
    expect(machinesAsked()).toEqual([])
    expect(h.api.previewCuttingBatch).not.toHaveBeenCalled()
  })

  it('Phú An nhập từ tool: "Tính lại" một phương án MC Laser cũ vẫn chỉ gửi MC Tự động', async () => {
    h.sources = sourcesOf('IMPORT', 'SOLVER')
    await open('qlsx')
    h.panel.onRecalc(oldLaser)
    await open('qlsx')
    expect(h.settings.usedMachine).toBe('tu_dong')
    expect(new Set(machinesAsked())).toEqual(new Set(['tu_dong']))
    press(label('phương án cắt (1 SKU)'))
    expect(h.api.requestCuttingBatchSolve).toHaveBeenCalledTimes(1)
    const sent = h.api.requestCuttingBatchSolve.mock.calls[0][1]
    expect(sent).toMatchObject({ solverMachine: 'tu_dong' })
    expect(sent).not.toHaveProperty('workshopId')
  })

  it('Phú An ERP tự tính: "Tính lại" giữ đúng MC Laser và xưởng như cũ', async () => {
    h.sources = sourcesOf('SOLVER', 'IMPORT')
    await open('qlsx')
    h.panel.onRecalc(oldLaser)
    await open('qlsx')
    expect(h.settings.usedMachine).toBe('laser')
    press(label('phương án cắt (1 SKU)'))
    expect(h.api.requestCuttingBatchSolve.mock.calls[0][1]).toMatchObject({ solverMachine: 'laser', workshopId: '1' })
  })

  it('Giám đốc xem: số ước tính cũng theo MC Tự động khi Phú An nhập từ tool', async () => {
    h.sources = sourcesOf('IMPORT', 'SOLVER')
    await open('view')
    expect(machinesAsked()).toEqual(['tu_dong'])
  })

  it('"Cách làm" của KHSX: có ý về bảng nhập từ tool khi có xưởng nhập', async () => {
    h.sources = sourcesOf('SOLVER', 'SOLVER')
    expect(await open('khsx')).not.toContain('tool')
    h.cells = []
    h.sources = sourcesOf('IMPORT', 'SOLVER')
    const out = await open('khsx')
    expect(out).toContain('Phương án QLSX tính xong hiện ở đây.')
    expect(out).toContain('Bảng cắt thống kê Phôi nhập từ tool nằm cùng danh sách, tạo lệnh như phương án thường.')
  })
})

describe('Lệnh sản xuất (KHSX)', () => {
  const page = createElement(LenhSXPage)
  beforeEach(() => { h.user = { id: 1, role: 'STAFF', isProductPlanner: true } })
  const order = (id: number, workshop: (typeof WORKSHOPS)[number], reimport = false) => ({
    id, code: `PI-${id}`, displayCode: `LSX-${id}`, status: 'PLANNING', deadline: '2027-01-20T00:00:00Z',
    cutReimport: reimport ? { reason: `Lý do ${id}`, at: '2026-12-29T01:00:00Z', source: 'IMPORT' } : null,
    items: [{ id: `i${id}`, quantity: 10, lsxCode: `LSX-${id}`, workshop, productVariant: { mfgProduct: { factoryCode: `SKU-${id}` } } }],
  })

  it('lệnh cần nhập lại bảng cắt: hiện 3 lệnh đầu, "Xem thêm" mở hết', () => {
    h.sources = sourcesOf('IMPORT', 'SOLVER')
    h.orders = [1, 2, 3, 4, 5].map((id) => order(id, WORKSHOPS[0], true))
    const reasons = (out: string) => out.match(/Lý do \d/g)
    expect(reasons(draw(page))).toEqual(['Lý do 1', 'Lý do 2', 'Lý do 3'])
    press(label('Xem thêm 2 lệnh'))
    const all = draw(page)
    expect(reasons(all)).toHaveLength(5)
    expect(all).not.toContain('Xem thêm')
  })

  it('"Trả lệnh về": theo xưởng của lệnh, xưởng khác vẫn nói Tối ưu cắt sắt', () => {
    h.sources = sourcesOf('IMPORT', 'SOLVER')
    h.orders = [order(1, WORKSHOPS[0]), order(2, WORKSHOPS[1])]
    const dialogOf = (id: number) => {
      h.cells = []
      draw(page)
      press((b) => b['data-focus-id'] === `PRODUCTION_INVOICE:${id}`)
      draw(page)
      press(label('Trả lệnh về'))
      const out = draw(page)
      return out.slice(out.indexOf('Trả về sẽ'))
    }
    const byTool = dialogOf(1)
    expect(byTool).toContain('về chờ nhập bảng cắt kèm lý do. Bảng cắt của lệnh bỏ đi - thống kê Phôi nhập lại, rồi KHSX tạo lệnh lại')
    expect(byTool).not.toContain('QLSX')
    const byErp = dialogOf(2)
    expect(byErp).toContain('về màn "Tối ưu cắt sắt" kèm lý do. Phương án cắt của lệnh bỏ đi - QLSX tính lại, rồi KHSX tạo lệnh lại')
    expect(byErp).not.toMatch(/bảng cắt|thống kê Phôi/)
  })
})

describe('Menu Sản xuất MES (QLSX)', () => {
  it.each<[string, CutPlanSource, number]>([['còn xưởng ERP tự tính', 'SOLVER', 1], ['mọi xưởng nhập từ tool', 'IMPORT', 0]])(
    'mục "Tối ưu cắt sắt" luôn có, số đỏ chỉ hỏi gợi ý gộp khi ERP còn tính (%s)', async (_, phuocAn, asked) => {
      h.user = { id: 2, role: 'STAFF', mfgRole: 'PRODUCTION_MANAGER' }
      h.sources = sourcesOf('IMPORT', phuocAn)
      h.api.getCuttingBatchSuggestions.mockReset().mockResolvedValue([])
      draw(createElement(MfgApp))
      for (const fn of h.fetchers) await fn()
      expect(h.menu).toContain('Tối ưu cắt sắt')
      expect(h.api.getCuttingBatchSuggestions).toHaveBeenCalledTimes(asked)
    },
  )
})
