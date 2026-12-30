import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  canRecalcPlan, cutSourcesOf, importChangeText, importedMachineMode, orderCutByImport, pinNotes, redoByImport, redoWays, reimportNextStep, reworkWorkshops,
} from './cutSourceRules'
import { invalidateCutSources, loadCutSources } from './useCutSources'
import { machineModeLabel } from '../../../utils/cutMachine'
import type { CutPlanSource } from '../../../types/admin'

const h = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('../../../services/core/http', () => ({ http: h }))

const PHU_AN = { id: '1', code: 'PHU_AN', name: 'Xưởng Phú An' }
const PHUOC_AN = { id: '2', code: 'PHUOC_AN', name: 'Xưởng Phước An' }
const workshopsWith = (phuAn: CutPlanSource, phuocAn: CutPlanSource) => [{ ...PHU_AN, source: phuAn }, { ...PHUOC_AN, source: phuocAn }]

const allSolver = cutSourcesOf(workshopsWith('SOLVER', 'SOLVER'))
const laserByTool = cutSourcesOf(workshopsWith('IMPORT', 'SOLVER'))
const allByTool = cutSourcesOf(workshopsWith('IMPORT', 'IMPORT'))

beforeEach(() => {
  h.get.mockReset()
  invalidateCutSources()
})

describe('xưởng nào nhập từ tool', () => {
  it('mọi xưởng ERP tự tính: không khoá gì; chưa có danh sách xưởng cũng vậy', () => {
    for (const s of [allSolver, cutSourcesOf([])]) {
      expect(s).toMatchObject({ anyImport: false, anySolver: true, laserImport: null })
      expect(s.isImport('1')).toBe(false)
    }
  })

  it('Phú An nhập từ tool: chỉ xưởng đó, khoá máy laze; chưa biết xưởng thì coi là ERP tự tính', () => {
    expect(laserByTool).toMatchObject({ anyImport: true, anySolver: true, laserImport: 'Xưởng Phú An' })
    expect([laserByTool.isImport('1'), laserByTool.isImport('2'), laserByTool.isImport(null)]).toEqual([true, false, false])
  })

  it('xưởng không có máy laze nhập từ tool thì không khoá MC Laser', () => {
    expect(cutSourcesOf(workshopsWith('SOLVER', 'IMPORT'))).toMatchObject({ anyImport: true, anySolver: true, laserImport: null })
  })

  it('mọi xưởng đều nhập: ERP không còn tính cho ai', () => {
    expect(allByTool).toMatchObject({ anyImport: true, anySolver: false })
  })
})

describe('làm lại phương án cắt', () => {
  it('theo nơi xưởng HIỆN lấy bảng cắt, không theo cách phương án đã làm', () => {
    expect(redoByImport({ source: 'SOLVER', cutSource: 'IMPORT' }, laserByTool)).toBe(true)
    expect(redoByImport({ source: 'IMPORT', cutSource: 'SOLVER' }, laserByTool)).toBe(false)
    expect(redoByImport({ source: 'IMPORT' }, laserByTool)).toBe(true)
    expect(redoByImport({}, laserByTool)).toBe(false)
  })

  it('phương án chưa có xưởng: còn xưởng ERP tính thì QLSX tính, hết thì thống kê Phôi nhập', () => {
    const noWorkshop = { source: 'SOLVER', cutSource: 'SOLVER' } as const
    expect(redoByImport(noWorkshop, laserByTool)).toBe(false)
    expect(redoByImport(noWorkshop, allByTool)).toBe(true)
  })

  it('"Tính lại" chỉ còn ở phương án ERP tính, của xưởng ERP đang tính', () => {
    expect(canRecalcPlan({ source: 'SOLVER', cutSource: 'SOLVER' }, laserByTool)).toBe(true)
    expect(canRecalcPlan({ source: 'SOLVER', cutSource: 'IMPORT' }, laserByTool)).toBe(false)
    expect(canRecalcPlan({ source: 'IMPORT', cutSource: 'SOLVER' }, laserByTool)).toBe(false)
    expect(canRecalcPlan({ source: 'SOLVER', cutSource: 'SOLVER' }, allByTool)).toBe(false)
  })

  it('"Tính lại theo xưởng": khoá xưởng nhập từ tool và chỉ đường cho xưởng đó', () => {
    expect(reworkWorkshops([PHU_AN, PHUOC_AN], laserByTool)).toEqual({
      options: [
        { id: '1', label: 'Xưởng Phú An (nhập từ tool)', locked: true },
        { id: '2', label: 'Xưởng Phước An', locked: false },
      ],
      hint: 'Muốn làm ở Xưởng Phú An thì bấm "Trả lại" để thống kê Phôi nhập bảng cắt.',
    })
    const plain = reworkWorkshops([PHU_AN, PHUOC_AN], allSolver)
    expect(plain.hint).toBeNull()
    expect(plain.options.map((o) => [o.label, o.locked])).toEqual([['Xưởng Phú An', false], ['Xưởng Phước An', false]])
  })

  it('mã hàng không cắt sắt: xưởng nào cũng chọn được, không nhắc nhập từ tool', () => {
    expect(reworkWorkshops([PHU_AN, PHUOC_AN], allByTool, true)).toEqual({
      options: [
        { id: '1', label: 'Xưởng Phú An', locked: false },
        { id: '2', label: 'Xưởng Phước An', locked: false },
      ],
      hint: null,
    })
  })

  it('câu chung cho nhiều lệnh chỉ nêu cách của lệnh đang có', () => {
    const [solver, tool] = [{ cutSource: 'SOLVER' as const }, { cutSource: 'IMPORT' as const }]
    expect(redoWays([solver, solver], 'QLSX tính lại', 'thống kê Phôi nhập')).toBe('QLSX tính lại')
    expect(redoWays([tool], 'QLSX tính lại', 'thống kê Phôi nhập')).toBe('thống kê Phôi nhập')
    expect(redoWays([tool, solver], 'QLSX tính lại', 'thống kê Phôi nhập')).toBe('QLSX tính lại hoặc thống kê Phôi nhập')
  })

  it('lệnh bị trả về: theo xưởng của lệnh; đang đọc cấu hình thì nói như ERP tự tính', () => {
    const orderAt = (id: string | null) => ({ items: [{ workshop: null }, { workshop: id ? { id } : null }] })
    expect(orderCutByImport(orderAt('1'), laserByTool)).toBe(true)
    expect(orderCutByImport(orderAt('2'), laserByTool)).toBe(false)
    expect(orderCutByImport(orderAt(null), laserByTool)).toBe(false)
    expect(orderCutByImport(orderAt(null), allByTool)).toBe(true)
    expect(orderCutByImport(orderAt('1'), null)).toBe(false)
    expect(orderCutByImport(null, laserByTool)).toBe(false)
  })

  it('lệnh cần nhập lại: xưởng đã về ERP tự tính thì chỉ sang "Tạo lại", không chỉ sang mục Nhập bảng cắt đã ẩn', () => {
    expect(reimportNextStep('IMPORT')).toBe('Chờ thống kê Phôi nhập bảng cắt mới ở Nhập bảng cắt.')
    expect(reimportNextStep('SOLVER')).toContain('"Tạo lại"')
    expect(reimportNextStep('SOLVER')).not.toContain('Nhập bảng cắt')
  })
})

describe('đọc cấu hình', () => {
  it('nhiều nơi cùng hỏi thì gọi một lần; hết hạn nhớ hoặc Admin vừa lưu thì gọi lại', async () => {
    h.get.mockResolvedValue({ workshops: workshopsWith('IMPORT', 'SOLVER') })
    const [a, b] = await Promise.all([loadCutSources(1000), loadCutSources(1001)])
    expect([a.laserImport, b.laserImport]).toEqual(['Xưởng Phú An', 'Xưởng Phú An'])
    expect(h.get).toHaveBeenCalledTimes(1)
    expect(h.get).toHaveBeenCalledWith('/cutting-imports/status')
    await loadCutSources(31_000)
    expect(h.get).toHaveBeenCalledTimes(2)
    invalidateCutSources()
    await loadCutSources(31_001)
    expect(h.get).toHaveBeenCalledTimes(3)
  })

  it('lỗi mạng: mọi xưởng coi như ERP tự tính và không nhớ kết quả đó', async () => {
    h.get.mockRejectedValueOnce(new Error('mất mạng'))
    expect(await loadCutSources(1000)).toMatchObject({ anyImport: false, anySolver: true, laserImport: null })
    h.get.mockResolvedValue({ workshops: workshopsWith('IMPORT', 'IMPORT') })
    expect(await loadCutSources(1001)).toMatchObject({ anySolver: false })
  })
})

describe('chữ của bảng nhập', () => {
  it('chỗ người nhập đã sửa so với file', () => {
    expect(importChangeText({ kind: 'BARS', where: 'Sắt vuông 15, V15 kiểu 2', from: '38', to: '1380' })).toBe('Sắt vuông 15, V15 kiểu 2: 1.380 cây (file ghi 38)')
    expect(importChangeText({ kind: 'LENGTH', where: 'Sắt vuông 15', from: '5850', to: '6000' })).toBe('Sắt vuông 15: cây 6.000 mm (file ghi 5.850)')
    expect(importChangeText({ kind: 'STOCK_USE', where: 'Sắt vuông 15, đoạn 450 mm', from: null, to: '12' })).toBe('Sắt vuông 15, đoạn 450 mm: lấy 12 đoạn từ kho Phôi')
    expect(importChangeText({ kind: 'MANUAL_CUT', where: 'Sắt vuông 14, đoạn 100 mm', from: null, to: '1200' })).toBe('Sắt vuông 14, đoạn 100 mm: cắt tay 1.200 đoạn từ phôi dư')
    expect(importChangeText({ kind: 'STEEL', where: 'V15', from: 'V15', to: 'Sắt vuông 15 dày 0,6' })).toBe('V15 trong file là Sắt vuông 15 dày 0,6')
  })

  it('đoạn chốt: đúng loại sắt; BE cũ thiếu trường thì không hiện', () => {
    const pins = [{ materialId: 'a', cutLengthMm: 40, count: 200 }, { materialId: 'b', cutLengthMm: 30, count: 5 }]
    expect(pinNotes(pins, 'a')).toEqual(['File có thêm 200 đoạn chốt 40 mm, ERP không theo dõi số này.'])
    expect(pinNotes(pins, 'c')).toEqual([])
    expect(pinNotes(undefined, 'a')).toEqual([])
  })
})

describe('máy cắt của bảng nhập', () => {
  const line = (totalBars: number, laserBars: number) => ({ totalBars, bundleSummary: { laserBars } as never })

  it('đếm số cây thật, không đoán "2 máy" chỉ vì có laserBars', () => {
    expect(importedMachineMode([line(10, 10)])).toBe('laser')
    expect(importedMachineMode([line(10, 0)])).toBe('tu_dong')
    expect(importedMachineMode([line(10, 10), line(5, 0)])).toBe('laser_tu_dong')
    expect(importedMachineMode([line(10, 4)])).toBe('laser_tu_dong')
    expect(importedMachineMode([{ totalBars: 3 }])).toBeNull()
    expect(importedMachineMode(null)).toBeNull()
  })

  it('thiếu laserBars: đọc kiểu cắt (có bó = MC Tự động), không có kiểu cắt thì đọc máy của dòng', () => {
    const bundled = { patterns: [{ bundles: { '14': 2 } }] }
    const single = { patterns: [{ bundles: null }] }
    expect(importedMachineMode([bundled])).toBe('tu_dong')
    expect(importedMachineMode([single])).toBe('laser')
    expect(importedMachineMode([bundled, single])).toBe('laser_tu_dong')
    expect(importedMachineMode([{ machine: 'tu_dong' as const }])).toBe('tu_dong')
    expect(importedMachineMode([{ machine: 'laser' as const }, bundled])).toBe('laser_tu_dong')
    expect(importedMachineMode([{ patterns: [] }])).toBeNull()
  })

  it('nhãn máy: có chế độ 2 máy, giá trị lạ không vỡ', () => {
    expect(machineModeLabel('laser_tu_dong')).toBe('MC Laser + MC Tự động')
    expect(machineModeLabel('gat_gu' as never)).toBeNull()
  })
})
