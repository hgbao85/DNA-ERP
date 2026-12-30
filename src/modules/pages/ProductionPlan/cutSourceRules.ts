/**
 * Bảng cắt lấy từ đâu, theo từng xưởng (Cấu hình hệ thống, 29/12/2026): SOLVER = ERP tự tính, IMPORT = thống kê Phôi nhập bảng cắt
 * từ tool. Thuần dữ liệu để test; hook đọc cấu hình ở useCutSources.ts.
 */
import type { CutImportStatus } from '../../../services/cut-import-api'
import type { CuttingBundleSummary } from '../../../services/cutting-proposals-api'
import type { CutPlanSource, MachineMode, SolverMachine } from '../../../types/admin'
import { fmtNum } from '../../../utils/numberFormat'

/** Xưởng duy nhất có máy laze, khớp LASER_WORKSHOP_CODE của BE. */
export const LASER_WORKSHOP_CODE = 'PHU_AN'

export interface CutSources {
  /** Chưa biết xưởng (null) = ERP tự tính. */
  isImport(workshopId: string | null | undefined): boolean
  anyImport: boolean
  /** Còn xưởng nào để ERP tự tính. */
  anySolver: boolean
  /** Tên xưởng có máy laze khi xưởng đó nhập từ tool: MC Laser và 2 máy không tính ở ERP được. */
  laserImport: string | null
}

export function cutSourcesOf(workshops: CutImportStatus['workshops']): CutSources {
  const imported = workshops.filter((w) => w.source === 'IMPORT')
  const ids = new Set(imported.map((w) => w.id))
  return {
    isImport: (workshopId) => workshopId != null && ids.has(workshopId),
    anyImport: imported.length > 0,
    anySolver: imported.length === 0 || imported.length < workshops.length,
    laserImport: imported.find((w) => w.code === LASER_WORKSHOP_CODE)?.name ?? null,
  }
}

/** `source` = phương án làm bằng cách nào; `cutSource` = xưởng của nó HIỆN lấy bảng cắt từ đâu (BE trả sẵn, thiếu = theo `source`). */
interface PlanSource { source?: CutPlanSource; cutSource?: CutPlanSource }

/** Phương án này mà phải làm lại thì thống kê Phôi nhập (true) hay QLSX cho ERP tính lại. Mọi xưởng đều nhập thì không ai tính được. */
export function redoByImport(plan: PlanSource, sources: CutSources): boolean {
  return !sources.anySolver || (plan.cutSource ?? plan.source) === 'IMPORT'
}

/** QLSX còn "Tính lại" / "Quay lại chỉnh" phương án này được không. */
export function canRecalcPlan(plan: PlanSource, sources: CutSources): boolean {
  return plan.source !== 'IMPORT' && !redoByImport(plan, sources)
}

/**
 * Ô xưởng của "Tính lại theo xưởng": xưởng nhập từ tool vẫn hiện nhưng khoá, `hint` chỉ đường cho xưởng đó. `cutsNothing` = mã hàng
 * không cắt sắt: không có gì để nhập từ tool nên xưởng nào cũng chọn được.
 */
export function reworkWorkshops(workshops: { id: string; name: string }[], sources: CutSources, cutsNothing = false): {
  options: { id: string; label: string; locked: boolean }[]
  hint: string | null
} {
  const options = workshops.map((w) => {
    const locked = !cutsNothing && sources.isImport(String(w.id))
    return { id: String(w.id), label: locked ? `${w.name} (nhập từ tool)` : w.name, locked }
  })
  const names = workshops.filter((_, i) => options[i].locked).map((w) => w.name).join(' hoặc ')
  return { options, hint: names ? `Muốn làm ở ${names} thì bấm "Trả lại" để thống kê Phôi nhập bảng cắt.` : null }
}

/** Câu chung cho nhiều lệnh: chỉ nêu cách làm lại của những lệnh đang có trong danh sách. */
export function redoWays(orders: { cutSource: CutPlanSource }[], solver: string, imported: string): string {
  const has = (tool: boolean) => orders.some((o) => (o.cutSource === 'IMPORT') === tool)
  return [has(false) && solver, has(true) && imported].filter(Boolean).join(' hoặc ')
}

/** Lệnh này mà phải làm lại phương án cắt thì thống kê Phôi nhập (true): theo xưởng của lệnh. `sources` null = chưa đọc xong cấu hình. */
export function orderCutByImport(order: { items?: { workshop?: { id: string } | null }[] } | null | undefined, sources: CutSources | null): boolean {
  if (!sources) return false
  return !sources.anySolver || sources.isImport(order?.items?.find((i) => i.workshop)?.workshop?.id)
}

/** Lệnh cần nhập lại bảng cắt đang chờ ai làm gì. Xưởng đã về ERP tự tính thì không còn chỗ nhập, Admin cho ERP tính lại. */
export function reimportNextStep(source: CutPlanSource): string {
  return source === 'SOLVER'
    ? 'Xưởng này đang để ERP tự tính cắt: Admin bấm "Tạo lại" ở Module nghiệp vụ > Lệnh sản xuất để tính lại.'
    : 'Chờ thống kê Phôi nhập bảng cắt mới ở Nhập bảng cắt.'
}

/** Số khung "cần nhập lại" hiện sẵn ở đầu "Lệnh sản xuất". */
export const REIMPORT_SHOWN = 3

/** Đoạn chốt có trong file nhưng ERP không theo dõi (BE: importPins của chi tiết phương án; BE cũ thiếu = không có). */
export interface ImportPin { materialId: string; cutLengthMm: number; count: number }

export function pinNotes(pins: ImportPin[] | null | undefined, materialId: string): string[] {
  return (pins ?? [])
    .filter((p) => p.materialId === materialId)
    .map((p) => `File có thêm ${fmtNum(p.count)} đoạn chốt ${fmtNum(p.cutLengthMm)} mm, ERP không theo dõi số này.`)
}

/** 1 chỗ người nhập đã sửa so với file (BE: importChanges của chi tiết bảng nhập). */
export function importChangeText(c: { kind: 'BARS' | 'LENGTH' | 'STEEL' | 'STOCK_USE' | 'MANUAL_CUT'; where: string; from: string | null; to: string }): string {
  const n = (v: string | null) => fmtNum(Number(v))
  if (c.kind === 'BARS') return `${c.where}: ${n(c.to)} cây (file ghi ${n(c.from)})`
  if (c.kind === 'LENGTH') return `${c.where}: cây ${n(c.to)} mm (file ghi ${n(c.from)})`
  if (c.kind === 'STOCK_USE') return `${c.where}: lấy ${n(c.to)} đoạn từ kho Phôi`
  if (c.kind === 'MANUAL_CUT') return `${c.where}: cắt tay ${n(c.to)} đoạn từ phôi dư`
  return `${c.where} trong file là ${c.to}`
}

/**
 * Máy cắt của bảng NHẬP từ tool: mọi dòng đều có bundleSummary.laserBars nên không dùng được luật đoán "có laserBars = chạy 2
 * máy" của phương án ERP tính. Đếm thật: số cây máy laze và số cây còn lại (MC Tự động). Dòng thiếu laserBars thì xem từng kiểu
 * cắt (có chia bó = MC Tự động, không = laze), không có kiểu cắt thì lấy máy ghi trên dòng. Không đủ số liệu thì null.
 */
export function importedMachineMode(
  lines: {
    totalBars?: number | null
    bundleSummary?: CuttingBundleSummary | null
    patterns?: { bundles?: unknown }[] | null
    machine?: SolverMachine | null
  }[] | null | undefined,
): MachineMode | null {
  const used = new Set<SolverMachine>()
  for (const l of lines ?? []) {
    const laserBars = l.bundleSummary?.laserBars
    if (laserBars != null) {
      if (laserBars > 0) used.add('laser')
      if ((l.totalBars ?? 0) - laserBars > 0) used.add('tu_dong')
    } else if (l.patterns?.length) {
      for (const p of l.patterns) used.add(p.bundles != null ? 'tu_dong' : 'laser')
    } else if (l.machine) {
      used.add(l.machine)
    }
  }
  if (used.size === 2) return 'laser_tu_dong'
  return used.values().next().value ?? null
}
