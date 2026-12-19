/**
 * Logic thuần của màn "Tiến độ theo ngày" (02/12/2026): ghép 2 nguồn thành bảng giống Excel các tổ Phôi / Hàn / Sơn.
 *  - Số theo ngày (Sáng / Chiều) từ GET /floor/stage-progress/:stage/:piId/daily (BE đã tính: số TỔ BÁO, gồm phần KCS chưa chấm,
 *    đã trừ lần báo QLSX huỷ).
 *  - Cần / Còn thiếu / % từ ngăn chi tiết lệnh (piDetailModel: đã trừ lỗi KCS) nên khớp tab "Còn thiếu".
 * "Tổng báo" = cộng các ô ngày; "Còn thiếu" = Cần - (đã báo - lỗi KCS) nên 2 số này không cần bằng nhau.
 */

import type { BeStageDailyBoard, BeStageDailyRow, BeStageDetail } from '../../../services/floor-api'
import type { PhoiMaterialView } from '../../../components/sanxuat/PhoiMaterialBoard'
import { percentOf } from './progressModel'
import type { PieceView } from './piDetailModel'
import { STEP_LABEL } from './floorUi'

export interface DailyCellView { morning: number; afternoon: number }

export interface DailyRowView {
  key: string
  name: string
  /** Dòng nhỏ dưới tên (mã sắt / mã mảnh); '' = không có. */
  sub: string
  /** null = dòng báo ngoài định mức (không có Cần). */
  required: number | null
  /** Cùng độ dài `days` của bảng; ngày không có số = 0 / 0. */
  cells: DailyCellView[]
  /** Tổng báo = cộng các ô ngày. */
  total: number
  /** Còn thiếu lấy từ chi tiết lệnh (đã trừ lỗi KCS); null khi không có Cần. */
  remaining: number | null
  /** Đã được tính (đã chặn trần, đã trừ lỗi) - dùng cho % và tổng nhóm; 0 khi không có Cần. */
  counted: number
  percent: number | null
  /** Dòng báo ngoài định mức. */
  outOfPlan: boolean
}

export interface DailyGroupView {
  id: string
  title: string
  rows: DailyRowView[]
  /** Dòng TỔNG của nhóm. */
  totals: DailyRowView
}

export interface DailyBoardView {
  /** Các ngày có số, tăng dần ('YYYY-MM-DD'). */
  days: string[]
  groups: DailyGroupView[]
  /** Có ít nhất 1 lần báo trên ERP cho lệnh này. */
  hasReports: boolean
}

/** Chọn lệnh mở sẵn: lệnh đang chọn (kể cả đã xong) -> lệnh đầu tiên chưa xong -> lệnh đầu danh sách -> null. */
export function pickStageRow<T extends { productionInvoiceId: string; complete: boolean }>(rows: T[], pickedPi: string | null | undefined): T | null {
  if (pickedPi) {
    const hit = rows.find((r) => r.productionInvoiceId === pickedPi)
    if (hit) return hit
  }
  return rows.find((r) => !r.complete) ?? rows[0] ?? null
}

/** 'YYYY-MM-DD' -> 'dd/MM' (xử lý chuỗi, không qua múi giờ). */
export function dayLabel(day: string): string {
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(day)
  return m ? `${m[2]}/${m[1]}` : day
}

/** Khoá dòng đoạn khớp với BE: `s:<materialId>:<step>:<cutLengthMm>`, chiều dài = String(Number) ("445", "590.5"). */
export function segmentKey(materialId: string, step: string, cutLengthMm: number): string {
  return `s:${materialId}:${step}:${String(Number(cutLengthMm))}`
}

const fmtNum = (n: number) => n.toLocaleString('vi-VN')

/** "Sắt phi 4 · 445 mm" (số kiểu vi-VN: 590,5). */
export function segmentName(materialName: string, cutLengthMm: number): string {
  return `${materialName} · ${fmtNum(cutLengthMm)} mm`
}

interface Plan { key: string; name: string; sub: string; required: number; remaining: number; counted: number }

function stepLabelOf(step: string): string {
  return step === 'PIECE' ? 'Mảnh' : STEP_LABEL[step] ?? step
}

function emptyCells(n: number): DailyCellView[] {
  return Array.from({ length: n }, () => ({ morning: 0, afternoon: 0 }))
}

function rowOf(p: Plan | null, be: BeStageDailyRow | undefined, days: string[], fallbackName: string, fallbackSub: string): DailyRowView {
  const cells = emptyCells(days.length)
  if (be) {
    for (const c of be.cells) {
      const i = days.indexOf(c.day)
      if (i >= 0) { cells[i].morning += c.morning; cells[i].afternoon += c.afternoon }
    }
  }
  const total = cells.reduce((a, c) => a + c.morning + c.afternoon, 0)
  if (!p) {
    return { key: be?.key ?? '', name: fallbackName, sub: fallbackSub, required: null, cells, total, remaining: null, counted: 0, percent: null, outOfPlan: true }
  }
  return {
    key: p.key, name: p.name, sub: p.sub, required: p.required, cells, total, remaining: p.remaining, counted: p.counted,
    percent: percentOf(p.counted, p.required), outOfPlan: false,
  }
}

function totalsOf(rows: DailyRowView[], dayCount: number): DailyRowView {
  const cells = emptyCells(dayCount)
  let required = 0, total = 0, remaining = 0, counted = 0
  for (const r of rows) {
    r.cells.forEach((c, i) => { cells[i].morning += c.morning; cells[i].afternoon += c.afternoon })
    required += r.required ?? 0
    total += r.total
    remaining += r.remaining ?? 0
    counted += r.counted
  }
  return { key: 'total', name: 'TỔNG', sub: '', required, cells, total, remaining, counted, percent: percentOf(counted, required), outOfPlan: false }
}

/** Dòng BE không ghép được: tên lấy từ chính dòng BE. */
function beName(r: BeStageDailyRow): { name: string; sub: string } {
  if (r.step === 'PIECE' || r.pieceId !== null) return { name: r.pieceName ?? r.pieceCode ?? 'Mảnh không rõ', sub: r.pieceCode && r.pieceName ? r.pieceCode : '' }
  const base = r.materialName ?? r.materialCode ?? 'Sắt không rõ'
  return { name: r.cutLengthMm !== null ? segmentName(base, r.cutLengthMm) : base, sub: r.materialCode && r.materialName ? r.materialCode : '' }
}

/**
 * Ghép chi tiết lệnh + số theo ngày thành các nhóm.
 * Phôi: mỗi công đoạn 1 nhóm (Cắt trước, rồi công đoạn phụ theo thứ tự trong loại sắt) + nhóm "Mảnh Phôi"; Hàn / Sơn: 1 nhóm "Mảnh".
 * Dòng có Cần mà chưa báo vẫn hiện (ô trống); dòng BE không ghép được hiện cuối nhóm với Cần "—".
 */
export function buildDailyBoard(
  stage: 'PHOI' | 'HAN' | 'SON',
  daily: BeStageDailyBoard | null,
  materials: PhoiMaterialView[],
  pieces: PieceView[],
  /** Chỉ tổ Phôi dùng: mảnh có công đoạn (processSteps) tách thành từng dòng theo công đoạn (key `p<pieceId>:<step>`). */
  plans: BeStageDetail['plans'] = {},
): DailyBoardView {
  // Mảnh Phôi có công đoạn: mỗi công đoạn 1 dòng (số từ stepProgress), không còn ở nhóm "Mảnh Phôi".
  const stepPieces: (Plan & { step: string })[] = []
  const stepPieceIds = new Set<string>()
  if (stage === 'PHOI') {
    for (const plan of Object.values(plans)) {
      for (const it of plan.items) {
        if (!it.processSteps?.length || !it.stepProgress?.length) continue
        stepPieceIds.add(`p${it.pieceId}`)
        for (const sp of it.stepProgress) {
          const counted = Math.min(sp.requiredQty, Math.max(0, sp.doneQty - sp.failedQty - (sp.shortQty ?? 0)))
          stepPieces.push({ step: sp.step, key: `p${it.pieceId}:${sp.step}`, name: it.pieceName, sub: it.pieceCode, required: sp.requiredQty, remaining: sp.requiredQty - counted, counted })
        }
      }
    }
  }
  const beRows = new Map<string, BeStageDailyRow>()
  for (const r of daily?.rows ?? []) {
    const cur = beRows.get(r.key)
    // Cùng khoá (không nên xảy ra) thì cộng dồn ô, giữ thông tin dòng đầu.
    if (cur) beRows.set(r.key, { ...cur, cells: [...cur.cells, ...r.cells], total: cur.total + r.total })
    else beRows.set(r.key, r)
  }
  const days = [...new Set([...(daily?.days ?? []), ...[...beRows.values()].flatMap((r) => r.cells.map((c) => c.day))])].sort()

  // Nhóm theo thứ tự xuất hiện: id -> { title, plans (đã cộng dồn theo khoá) }.
  const groups = new Map<string, { title: string; plans: Map<string, Plan> }>()
  const groupOf = (id: string, title: string) => {
    let g = groups.get(id)
    if (!g) { g = { title, plans: new Map() }; groups.set(id, g) }
    return g
  }
  const addPlan = (id: string, title: string, p: Plan) => {
    const g = groupOf(id, title)
    const cur = g.plans.get(p.key)
    if (cur) { cur.required += p.required; cur.remaining += p.remaining; cur.counted += p.counted }
    else g.plans.set(p.key, { ...p })
  }

  if (stage === 'PHOI') {
    // Cắt luôn đứng đầu (kể cả khi công đoạn phụ xuất hiện trước trong dữ liệu).
    const stepOrder: string[] = ['CAT']
    for (const m of materials) for (const st of m.steps) if (!stepOrder.includes(st.step)) stepOrder.push(st.step)
    for (const sp of stepPieces) if (!stepOrder.includes(sp.step)) stepOrder.push(sp.step)
    for (const r of beRows.values()) if (r.step !== 'PIECE' && !stepOrder.includes(r.step)) stepOrder.push(r.step)
    for (const step of stepOrder) groupOf(`step:${step}`, stepLabelOf(step))
    for (const m of materials) {
      for (const st of m.steps) {
        for (const s of st.segments) {
          addPlan(`step:${st.step}`, stepLabelOf(st.step), {
            key: segmentKey(m.materialId, st.step, s.cutLengthMm), name: segmentName(m.materialName, s.cutLengthMm),
            sub: m.materialCode, required: s.required, remaining: s.remaining, counted: s.good,
          })
        }
      }
    }
    // Dòng mảnh có công đoạn nằm sau dòng đoạn sắt của cùng nhóm.
    for (const sp of stepPieces) addPlan(`step:${sp.step}`, stepLabelOf(sp.step), sp)
    groupOf('piece', 'Mảnh Phôi')
  } else {
    groupOf('piece', 'Mảnh')
  }
  for (const p of pieces) {
    if (stepPieceIds.has(p.key)) continue
    addPlan('piece', stage === 'PHOI' ? 'Mảnh Phôi' : 'Mảnh', { key: p.key, name: p.name, sub: p.code, required: p.required, remaining: p.remaining, counted: p.reported })
  }

  // Dòng BE vào đúng nhóm; không ghép được thì thành dòng ngoài định mức của nhóm đó.
  const outOfPlan = new Map<string, BeStageDailyRow[]>()
  for (const r of beRows.values()) {
    const gid = stage === 'PHOI' && r.step !== 'PIECE' ? `step:${r.step}` : 'piece'
    const g = groups.get(gid)
    if (g?.plans.has(r.key)) continue
    outOfPlan.set(gid, [...(outOfPlan.get(gid) ?? []), r])
  }

  const out: DailyGroupView[] = []
  for (const [id, g] of groups) {
    const rows: DailyRowView[] = [...g.plans.values()].map((p) => rowOf(p, beRows.get(p.key), days, p.name, p.sub))
    for (const r of outOfPlan.get(id) ?? []) {
      const n = beName(r)
      rows.push(rowOf(null, r, days, n.name, n.sub))
    }
    if (rows.length === 0) continue
    out.push({ id, title: g.title, rows, totals: totalsOf(rows, days.length) })
  }
  return { days, groups: out, hasReports: days.length > 0 || [...beRows.values()].some((r) => r.total > 0) }
}
