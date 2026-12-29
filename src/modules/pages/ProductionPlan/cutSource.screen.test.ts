// 29/12/2026: "Bảng cắt lấy từ" đặt theo từng xưởng. Thẻ ERP tính và bảng nhập từ tool nằm chung một danh sách, mỗi thẻ / lệnh nói và mở nút
// theo nguồn của chính nó.
import { createElement, type ComponentProps, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CuttingBatchSolve, CuttingSolveLine } from '../../../services/cutting-batch-api'
import type { CutPlanSource } from '../../../types/admin'

const h = vi.hoisted(() => ({ rows: [] as unknown[], isMobile: false }))
vi.mock('../../../hooks/useFetch', () => ({ useFetch: () => ({ data: h.rows, isLoading: false, error: null, refetch: () => {} }) }))
vi.mock('../../../hooks/useMediaQuery', () => ({ useIsMobile: () => h.isMobile, useIsCompact: () => h.isMobile }))
vi.mock('../../../realtime/hooks', () => ({ useRealtimeRefetch: () => {}, useRealtimeStatus: () => 'connected' }))

import CuttingProposalsPage from '../Admin/businessData/CuttingProposalsPage'
import { CutReimportNotice } from './CutReimportNotice'
import CuttingPlanNote from './CuttingPlanNote'
import CuttingSolvePanel, { SolveLinesTable } from './CuttingSolvePanel'
import { cutSourcesOf } from './cutSourceRules'
import RecheckBanner from './gomDotCat/RecheckBanner'
import SettingsPanel, { type SettingsPanelProps } from './gomDotCat/SettingsPanel'

const workshops = [{ id: '1', code: 'PHU_AN', name: 'Xưởng Phú An' }, { id: '2', code: 'PHUOC_AN', name: 'Xưởng Phước An' }]
const sourcesOf = (phuAn: CutPlanSource, phuocAn: CutPlanSource) =>
  cutSourcesOf([{ ...workshops[0], source: phuAn }, { ...workshops[1], source: phuocAn }])
const ALL_SOLVER = sourcesOf('SOLVER', 'SOLVER')
const LASER_BY_TOOL = sourcesOf('IMPORT', 'SOLVER')
const ALL_BY_TOOL = sourcesOf('IMPORT', 'IMPORT')

/** Chỉ còn chữ (thẻ HTML thành khoảng trắng). */
const textOf = (el: ReactElement) =>
  renderToStaticMarkup(el).replace(/<[^>]*>/g, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' ')

const line = (over: Partial<CuttingSolveLine> = {}): CuttingSolveLine => ({
  materialId: 'm1', materialCode: 'V15', materialName: 'Sắt vuông 15', unit: 'cây', feasible: true, bestStockLengthMm: 6000, lengthSource: 'fixed',
  totalBars: 10, wastePercentage: 2.5, maxWastePctThreshold: 1, normalWastePctThreshold: 1, overThreshold: true, timedOut: false, solveSeconds: null,
  displayReason: null, pieceSummary: [{ size: 500, demand: 100, produced: 100, names: ['Chân'] }], ...over,
})

beforeEach(() => { h.rows = []; h.isMobile = false })

describe.each([['máy tính', false], ['điện thoại', true]])('bảng từng loại sắt (%s)', (_ten, isMobile) => {
  const table = (lines: CuttingSolveLine[], imported: boolean) =>
    textOf(createElement(SolveLinesTable, { lines, totalBarsAll: 10, wastePercentage: 2.5, totalSolveSeconds: null, isMobile, imported }))

  it('bảng nhập: chỉ ghi số hao, không so ngưỡng', () => {
    const out = table([line(), line({ materialId: 'm2', overThreshold: null, maxWastePctThreshold: null, normalWastePctThreshold: null })], true)
    expect(out).toContain('2,50%')
    expect(out).not.toMatch(/ngưỡng|Vượt|Đạt|Kết quả|Đoạn thừa/)
  })

  it('bảng nhập cắt thừa: ghi số đoạn thừa của đúng loại sắt', () => {
    const extra = line({ materialId: 'm2', materialName: 'Sắt phi 19', pieceSummary: [{ size: 500, demand: 100, produced: 107, names: ['Chân'] }] })
    const out = table([line(), extra], true)
    expect(out.match(/Thừa \d+ đoạn/g)).toEqual(['Thừa 7 đoạn'])
    expect(out.indexOf('Thừa 7 đoạn')).toBeGreaterThan(out.indexOf('Sắt phi 19'))
    expect(out).not.toMatch(/ngưỡng|Vượt|Đạt/)
  })

  it('phương án ERP tính: vẫn so ngưỡng như cũ, dư đoạn là chuyện thường nên không báo', () => {
    const out = table([line({ pieceSummary: [{ size: 500, demand: 100, produced: 107, names: ['Chân'] }] }), line({ materialId: 'm2', wastePercentage: 0.4, overThreshold: false })], false)
    expect(out).toContain('Vượt ngưỡng')
    expect(out).toContain('Đạt')
    expect(out).toContain('(ngưỡng 1%)')
    expect(out).not.toContain('Thừa')
  })
})

describe('thẻ phương án', () => {
  const solve = (over: Partial<CuttingBatchSolve>): CuttingBatchSolve => ({
    id: 's1', status: 'DRAFT', displayStatus: 'OK', displayReason: null, totalBarsAll: 10, wastePercentage: 2.5, totalSolveSeconds: null, errorMessage: null,
    requestedAt: '2026-12-29T01:00:00Z', completedAt: '2026-12-29T01:05:00Z', items: [], lines: [line()], source: 'SOLVER', cutSource: 'SOLVER',
    invoiceReadiness: { ready: true, reason: null }, ...over,
  })
  const imported = solve({ source: 'IMPORT', cutSource: 'IMPORT', solverOptions: { workshopId: '1' }, importedByName: 'Thống kê Phôi', importFileNames: ['LENH_CAT.xlsx'] })
  /** ERP tính cho Phú An từ trước, nay Phú An nhập từ tool. */
  const oldLaser = solve({ cutSource: 'IMPORT', solverOptions: { workshopId: '1' } })
  const noWorkshop = solve({ solverOptions: { solverMachine: 'tu_dong' } })

  const card = (mode: 'qlsx' | 'khsx', s: CuttingBatchSolve | null, sources = LASER_BY_TOOL) => createElement(CuttingSolvePanel, {
    solves: s ? [s] : [], expandedId: 's1', onToggle: () => {}, creating: false, onCreateInvoice: () => {}, onRecalc: () => {}, onDiscard: () => {}, onCancel: () => {},
    onGoChoose: () => {}, isMobile: false, workshops, mode, onReturn: async () => {}, onRework: async () => {}, sources,
  } satisfies ComponentProps<typeof CuttingSolvePanel>)

  it('QLSX: "Tính lại" chỉ ở phương án ERP tính cho xưởng ERP đang tính', () => {
    expect(textOf(card('qlsx', noWorkshop))).toContain('Tính lại với chế độ khác')
    for (const s of [imported, oldLaser]) expect(textOf(card('qlsx', s))).not.toContain('Tính lại')
    expect(textOf(card('qlsx', oldLaser, ALL_SOLVER))).not.toContain('Tính lại')
    expect(textOf(card('qlsx', { ...oldLaser, cutSource: 'SOLVER' }, ALL_SOLVER))).toContain('Tính lại với chế độ khác')
  })

  it('QLSX: phương án chưa tạo được lệnh, xưởng nay nhập từ tool thì không mời quay lại chỉnh', () => {
    const blocked = { status: 'DRAFT' as const, invoiceReadiness: { ready: false, reason: 'Đơn đã đổi số bộ' } }
    expect(textOf(card('qlsx', { ...noWorkshop, ...blocked }))).toContain('Quay lại chỉnh')
    expect(textOf(card('qlsx', { ...oldLaser, ...blocked }))).not.toContain('Quay lại chỉnh')
  })

  it('KHSX trả lại: nói đúng người làm tiếp của từng thẻ', () => {
    expect(textOf(card('khsx', noWorkshop))).toContain('Trả lại để QLSX tính lại.')
    for (const s of [imported, oldLaser]) {
      const out = textOf(card('khsx', s))
      expect(out).toContain('Trả lại để thống kê Phôi nhập bảng cắt mới.')
      expect(out).not.toContain('QLSX')
    }
    expect(textOf(card('khsx', { ...imported, cutSource: 'SOLVER' }))).toContain('Trả lại để QLSX tính lại.')
  })

  it('KHSX tạo lệnh từ bảng nhập như phương án thường', () => {
    const out = textOf(card('khsx', imported))
    expect(out).toContain('Tạo lệnh sản xuất')
    expect(out).toContain('Lệnh làm ở Xưởng Phú An')
    expect(out).toContain('Nhập từ tool · Thống kê Phôi')
    expect(out).toContain('LENH_CAT.xlsx')
  })

  it('"Tính lại theo xưởng": xưởng nhập từ tool bị khoá, có câu chỉ đường', () => {
    const out = renderToStaticMarkup(card('khsx', noWorkshop))
    expect(out).toContain('<option value="1" disabled="">Xưởng Phú An (nhập từ tool)</option>')
    expect(out).toContain('<option value="2">Xưởng Phước An</option>')
    expect(textOf(card('khsx', noWorkshop))).toContain('Muốn làm ở Xưởng Phú An thì bấm "Trả lại" để thống kê Phôi nhập bảng cắt.')
  })

  it('mọi xưởng ERP tự tính: không khoá xưởng nào, không nhắc tới tool', () => {
    const out = renderToStaticMarkup(card('khsx', noWorkshop, ALL_SOLVER))
    expect(out).toContain('<option value="1">Xưởng Phú An</option>')
    expect(out).not.toMatch(/disabled=""[^>]*>Xưởng|tool|thống kê Phôi/)
  })

  it('mọi xưởng nhập từ tool: phương án chưa có xưởng chỉ còn đường trả lại', () => {
    const out = textOf(card('khsx', noWorkshop, ALL_BY_TOOL))
    expect(out).toContain('Trả lại để thống kê Phôi nhập bảng cắt.')
    expect(out).not.toMatch(/Tính lại theo xưởng|Chọn xưởng/)
  })

  it('danh sách trống nói đúng ai làm bước trước', () => {
    expect(textOf(card('khsx', null, ALL_SOLVER))).not.toContain('Phôi')
    expect(textOf(card('khsx', null))).toMatch(/QLSX tính xong hoặc thống kê Phôi nhập/)
    expect(textOf(card('qlsx', null, ALL_BY_TOOL))).toContain('Chưa có bảng cắt nào chờ. Thống kê Phôi nhập ở Nhập bảng cắt.')
  })
})

describe('chọn máy lúc tính', () => {
  const panel = (laserImport: string | null) => createElement(SettingsPanel, {
    panelRef: { current: null }, isMobile: false, workshops: [], workshopId: '', laserWorkshopName: null, laserImport, selectedWorkshop: null,
    workshopMaxSizes: undefined, selectedCount: 1, usedMachine: 'tu_dong', forcedMachine: null, defaultMachine: 'laser', onMachine: () => {}, maxWastePct: 1,
    modeText: 'Bình thường', modeOpen: false, onToggleMode: () => {}, overrideNeeded: false, helpOpen: false, onToggleHelp: () => {}, lengthOpen: false,
    onToggleLength: () => {}, length: { materials: [], changed: [] } as unknown as SettingsPanelProps['length'],
    machineParamsButton: null, machineParamsBody: null, cutModeDetail: null,
  })
  const REASON = /nhập bảng cắt từ tool nên ở đây chỉ tính MC Tự động\./g

  it('Phú An nhập từ tool: chỉ chọn được MC Tự động, đúng 1 dòng lý do', () => {
    const out = renderToStaticMarkup(panel('Xưởng Phú An'))
    expect([...out.matchAll(/<option value="([^"]*)"( disabled="")?/g)].map((m) => [m[1], !!m[2]])).toEqual([['', true], ['laser', true], ['tu_dong', false]])
    expect(textOf(panel('Xưởng Phú An'))).toContain('Xưởng Phú An nhập bảng cắt từ tool nên ở đây chỉ tính MC Tự động.')
    expect(out.match(REASON)).toHaveLength(1)
  })

  it('Phú An ERP tự tính: chọn máy như cũ', () => {
    const out = renderToStaticMarkup(panel(null))
    expect(out).not.toContain('disabled=""')
    expect(out).not.toMatch(REASON)
  })
})

describe('lệnh vừa đổi xưởng', () => {
  const order = (id: string, cutSource: CutPlanSource) => ({
    productionInvoiceId: id, piCode: id, displayCode: `LSX-${id}`, workshopName: 'Xưởng Phú An', cutSource, requiredAt: '2026-12-29T01:00:00Z',
  })
  const banner = (...items: ReturnType<typeof order>[]) => textOf(createElement(RecheckBanner, { items, isMobile: false, ask: () => {} }))

  it('chỉ có lệnh ERP tính: không nhắc tới nhập bảng cắt', () => {
    const out = banner(order('1', 'SOLVER'), order('2', 'SOLVER'))
    expect(out).toContain('nhờ Giám đốc Từ chối lệnh để QLSX tính lại theo xưởng mới')
    expect(out).not.toMatch(/nhập|Phôi nhập/)
  })

  it('chỉ có lệnh nhập từ tool: không nói QLSX tính lại', () => {
    const out = banner(order('1', 'IMPORT'))
    expect(out).toContain('nhờ Giám đốc Từ chối lệnh để thống kê Phôi nhập lại bảng cắt theo xưởng mới')
    expect(out).not.toContain('tính lại')
  })

  it('có cả hai: từng lệnh ghi cách của nó', () => {
    const out = banner(order('1', 'SOLVER'), order('2', 'IMPORT'))
    const [first, second] = [out.indexOf('Cần cắt khác: QLSX tính lại'), out.indexOf('Cần cắt khác: thống kê Phôi nhập lại bảng cắt')]
    expect(first).toBeGreaterThan(out.indexOf('LSX-1'))
    expect(first).toBeLessThan(out.indexOf('LSX-2'))
    expect(second).toBeGreaterThan(out.indexOf('LSX-2'))
  })
})

describe('lệnh sản xuất', () => {
  it('khung cần nhập lại: nhãn, lý do, việc tiếp theo; không có nút', () => {
    const notice = (source: CutPlanSource) => createElement(CutReimportNotice, { code: 'LSX-1', cutReimport: { reason: 'Đơn thêm 10 bộ', at: '2026-12-29T01:00:00Z', source } })
    const out = textOf(notice('IMPORT'))
    expect(out).toContain('LSX-1 Cần nhập lại bảng cắt Đơn thêm 10 bộ Chờ thống kê Phôi nhập bảng cắt mới ở Nhập bảng cắt.')
    expect(renderToStaticMarkup(notice('IMPORT'))).not.toContain('<button')
    expect(textOf(notice('SOLVER'))).toContain('"Tạo lại"')
  })

  it('tóm tắt phương án lúc duyệt: bảng nhập không có nhãn vượt ngưỡng, phương án ERP tính vẫn có', () => {
    const note = (source: CutPlanSource) => textOf(createElement(CuttingPlanNote, {
      plan: { proposalId: 'p', status: 'DRAFT', totalBars: 10, wastePercentage: 2.5, hasOverThreshold: true, source }, isMobile: false,
    }))
    expect(note('SOLVER')).toContain('Có loại sắt hao hụt cao hơn mức mặc định')
    expect(note('IMPORT')).toContain('hao hụt 2,50%')
    expect(note('IMPORT')).not.toMatch(/ngưỡng|mức mặc định/)
  })
})

describe.each([['máy tính', false], ['điện thoại', true]])('Admin: Cắt sắt (%s)', (_ten, isMobile) => {
  const plan = (id: string, over: Record<string, unknown>) => ({
    id, salesOrderCode: `DH-${id}`, mfgProductCode: 'SKU', mfgProductName: null, displayStatus: 'NEEDS_ACTION', displayReason: 'Không cắt được', totalBarsAll: 10,
    wastePercentage: 2.5, requestedAt: '2026-12-29T01:00:00Z', source: 'SOLVER', cutSource: 'SOLVER', ...over,
  })
  const buttons = (rows: unknown[]) => {
    h.isMobile = isMobile
    h.rows = rows
    return renderToStaticMarkup(createElement(CuttingProposalsPage)).match(/<button[^>]*>Tính lại<\/button>/g)?.length ?? 0
  }

  it('"Tính lại" theo từng dòng: xưởng nhập từ tool thì không có', () => {
    expect(buttons([plan('1', {}), plan('2', { cutSource: 'IMPORT' }), plan('3', {})])).toBe(2)
    expect(buttons([plan('2', { cutSource: 'IMPORT' })])).toBe(0)
  })

  it('bảng nhập ghi "Đã nhập", không ghi "Đạt"', () => {
    h.isMobile = isMobile
    const badge = (source: CutPlanSource) => {
      h.rows = [plan('1', { source, cutSource: source, displayStatus: 'OK', displayReason: null })]
      const out = textOf(createElement(CuttingProposalsPage))
      return out.slice(out.lastIndexOf('DH-1'))
    }
    expect(badge('IMPORT')).toContain('Đã nhập')
    expect(badge('IMPORT')).not.toContain('Đạt')
    expect(badge('SOLVER')).toContain('Đạt')
  })
})
