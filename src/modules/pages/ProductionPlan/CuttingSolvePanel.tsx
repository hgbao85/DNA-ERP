'use client'

/**
 * KHSX - tab "Kết quả đã tính" của màn "Tối ưu cắt sắt" (luồng "Solve trước → tạo lệnh
 * sản xuất", 2026-09-30).
 *
 * Solver chạy NGAY khi KHSX bấm "Tính phương án cắt", TRƯỚC khi có lệnh sản xuất nào. Khối này cho
 * KHSX xem tiến độ (đang tính bao lâu, đang giải loại sắt nào) và kết quả THẬT (số cây, chiều dài
 * cây, % hao hụt từng loại sắt), rồi mới tạo lệnh sản xuất từ chính phương án đó - QLSX/Sếp duyệt
 * đúng số này, solver không chạy lại sau khi duyệt.
 *
 * Nút "Tạo lệnh sản xuất" chỉ bật khi BE báo phương án dùng được (`invoiceReadiness.ready`): mọi
 * loại sắt cắt được, không vượt ngưỡng, và định mức/số lượng chưa đổi kể từ lúc tính. Không bật thì
 * nêu thẳng lý do BE trả về - KHSX biết phải chỉnh gì (gộp khác, xin đặc cách, tính lại).
 */

import { focusAttr } from '../../../utils/notificationLink'
import { buttonStyle } from '../../../components/ui/Button'
import { Fragment, useEffect, useState } from 'react'
import { AlertTriangle, Check, ChevronDown, ChevronRight, ChevronUp, Loader2, X } from 'lucide-react'
import type { CuttingBatchSolve, CuttingSolveLine } from '../../../services/cutting-batch-api'
import { solveHeaderState } from './gomDotCatUi'
import type { CuttingMachineContext, CuttingPatternMachineGroup } from '../../../services/cutting-proposals-api'
import type { MachineMode } from '../../../types/admin'
import {
  fmtBundles, fmtBundleSummary, groupHint, isSplitLaserRow, isSplitLine, lineMachine, machineModeLabel, linesMachine, machineLabel, patternGroupColors, patternGroupLabel, punchedSegmentsText,
} from '../../../utils/cutMachine'
import { fmtBars, fmtMm, fmtNum, fmtPercent } from '../../../utils/numberFormat'
import { stockLengthBreakdown } from '../../../utils/stockLengthBreakdown'
import { fmtDateTime } from '../../../utils/dateFormat'
import { canRecalcPlan, importedMachineMode, pinNotes, redoByImport, reworkWorkshops, type CutSources, type ImportPin } from './cutSourceRules'

const TH: React.CSSProperties = {
  textAlign: 'left', fontSize: 12, fontWeight: 600,
  color: 'var(--text2)', padding: '7px 10px',
  borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap',
}
const TD: React.CSSProperties = {
  padding: '8px 10px', borderBottom: '1px solid var(--border)', fontSize: 13, verticalAlign: 'top',
}
const NUM: React.CSSProperties = { ...TD, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }

/** Nhãn loại sắt "Tên · Quy cách" (13/11/2026, cùng cách tab Chọn và tính); thiếu tên thì rơi về mã. Mã đưa xuống dòng xám/tooltip. */
function materialMain(l: Pick<SolveLineLike, 'materialCode' | 'materialName' | 'materialSpec'>): string {
  const n = l.materialName?.trim() || l.materialCode
  const sp = l.materialSpec?.trim()
  return sp ? `${n} · ${sp}` : n
}

/** "13/11 08:15" - giờ có kết quả của lượt tính, để phân biệt các lượt cùng SKU/máy. */
function fmtShortTime(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`
}

/** "3 phút 20 giây" - thời gian solve dao động rất lớn (vài giây tới hơn 15 phút tuỳ vật tư) nên
 *  phải nói tới giây, không làm tròn phút như chip cũ ở màn Admin. */
function fmtElapsed(fromIso: string, toMs: number): string {
  const sec = Math.max(0, Math.floor((toMs - new Date(fromIso).getTime()) / 1000))
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return m > 0 ? `${m} phút ${s} giây` : `${s} giây`
}

/** Tự đếm bằng interval riêng - số đúng dù danh sách cha chưa kịp tải lại. */
function ElapsedText({ requestedAt }: { requestedAt: string }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  return <>{fmtElapsed(requestedAt, now)}</>
}

export function solveSkuCodes(s: CuttingBatchSolve): string {
  return [...new Set((s.items ?? []).map((i) => i.mfgProductCode))].join(', ') || '—'
}

export function solveOrderCodes(s: CuttingBatchSolve): string {
  return [...new Set((s.items ?? []).map((i) => i.salesOrderCode).filter((c): c is string => !!c))].join(', ')
}

/** Cùng tập SKU (không phân biệt thứ tự) - phương án chỉ dùng được cho ĐÚNG tổ hợp đã tính. */
export function sameItemSet(s: CuttingBatchSolve, ids: string[]): boolean {
  const own = (s.items ?? []).map((i) => i.productionInvoiceItemId)
  return own.length === ids.length && own.every((id) => ids.includes(id))
}

function StatusBadge({ solve }: { solve: CuttingBatchSolve }) {
  const base: React.CSSProperties = {
    display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 600,
    padding: '3px 10px', borderRadius: 20, whiteSpace: 'nowrap',
  }
  const state = solveHeaderState(solve)
  // (30/11/2026) Lượt còn chờ hàng đợi chưa chạy - không hiện "đã chạy N giây" như lượt đang chạy.
  if (state.kind === 'QUEUED') {
    return (
      <span style={{ ...base, background: 'var(--bg-eceff1)', color: 'var(--fg-546e7a)' }}>
        <Loader2 size={12} className="spin" /> Đang chờ (thứ {state.position})
      </span>
    )
  }
  if (state.kind === 'RUNNING') {
    return (
      <span style={{ ...base, background: 'var(--bg-eceff1)', color: 'var(--fg-546e7a)' }}>
        <Loader2 size={12} className="spin" /> Đang tính… (đã chạy <ElapsedText requestedAt={solve.requestedAt} />)
      </span>
    )
  }
  // (30/11/2026) KHSX tự huỷ: xám trung tính, không phải "Cần xử lý".
  if (state.kind === 'CANCELLED') {
    return (
      <span style={{ ...base, background: 'var(--surface2)', color: 'var(--text2)' }}>
        <X size={12} /> Đã huỷ
      </span>
    )
  }
  if (state.kind === 'NEEDS_ACTION') {
    return (
      <span style={{ ...base, background: 'var(--bg-fee2e2)', color: 'var(--fg-b91c1c)' }}>
        <AlertTriangle size={12} /> Cần xử lý
      </span>
    )
  }
  return (
    <span style={{ ...base, background: 'var(--bg-e8f5e9)', color: 'var(--fg-166534)' }}>
      <Check size={12} /> {solve.source === 'IMPORT' ? 'Chờ tạo lệnh' : 'Đã tính xong'}
    </span>
  )
}

function lineResult(l: SolveLineLike) {
  if (!l.feasible) {
    return (
      <span style={{ color: 'var(--fg-b91c1c)', fontWeight: 600 }}>
        {l.timedOut ? 'Hết giờ, chưa kết luận' : 'Không cắt được'}
      </span>
    )
  }
  if (l.overThreshold) {
    return <span style={{ color: 'var(--fg-b91c1c)', fontWeight: 600 }}>Vượt ngưỡng</span>
  }
  // Cắt được nhờ chế độ "Chấp nhận hao hụt cao hơn": hao hụt thật đã vượt mức mặc định - không được ghi "Đạt" xanh.
  if (l.usedWasteOverride) {
    return <span style={{ color: 'var(--fg-b45309)', fontWeight: 600 }}>Cao hơn mức mặc định</span>
  }
  return (
    <span style={{ color: 'var(--fg-166534)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
      <Check size={12} /> Đạt
    </span>
  )
}

/** Đủ field để dựng bảng - cả CuttingSolveLine (màn tính) lẫn CuttingProposalLine (chi tiết phương án
 *  đã duyệt) đều thoả, nên dùng chung được cho màn Lệnh sản xuất. */
export type SolveLineLike = Pick<
  CuttingSolveLine,
  | 'materialId' | 'materialCode' | 'materialName' | 'feasible' | 'bestStockLengthMm' | 'lengthSource' | 'totalBars'
  | 'wastePercentage' | 'maxWastePctThreshold' | 'overThreshold' | 'timedOut' | 'displayReason'
>
  & Partial<Pick<CuttingSolveLine, 'normalWastePctThreshold' | 'usedWasteOverride' | 'sizesRelaxNote' | 'pieceSummary' | 'patterns' | 'machine' | 'bundleSummary' | 'materialSpec'>>


/**
 * Ô "Máy" của một kiểu cắt (13/11/2026): mỗi nhóm cây cùng lớp máy là một dòng - huy hiệu lớp máy + đoạn dập. Kiểu có nhiều nhóm
 * thì đầu dòng ghi số cây của nhóm ("50 cây · Bắt buộc laze · đoạn dập 425 mm × 2 (1 lỗ ô van)"). Dùng chung cho Lệnh SX, Phôi, Admin.
 * Rê chuột vào huy hiệu để xem câu giải thích ngắn (groupHint). Không có nhóm -> gạch ngang.
 */
export function PatternMachineCell({ groups, laserAllowed, splitLaser = false }: {
  groups: CuttingPatternMachineGroup[] | null | undefined; laserAllowed: boolean
  /** Chế độ 2 máy (01/12/2026): kiểu cắt bị chuyển sang MC Laser vì không chia được bó - xem isSplitLaserRow. */
  splitLaser?: boolean
}) {
  if (!groups || groups.length === 0) return <span style={{ color: 'var(--text3)' }}>—</span>
  const multi = groups.length > 1
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 150 }}>
      {groups.map((g, i) => {
        const c = patternGroupColors(g.machineClass, laserAllowed)
        const seg = punchedSegmentsText(g)
        return (
          <div key={i} style={{ fontSize: 12, lineHeight: 1.45, whiteSpace: 'normal', overflowWrap: 'anywhere' }}>
            {multi && <b>{g.bars} cây · </b>}
            <span title={groupHint(g, laserAllowed, splitLaser) ?? undefined} style={{ display: 'inline-block', fontSize: 11.5, fontWeight: 700, padding: '1px 8px', borderRadius: 20, background: c.bg, color: c.color }}>
              {patternGroupLabel(g, laserAllowed)}
            </span>
            {seg && <span style={{ color: 'var(--text2)' }}> · {seg}</span>}
          </div>
        )
      })}
    </div>
  )
}

/**
 * Chi tiết 1 loại sắt khi bấm vào dòng: (1) các cỡ đoạn cần cắt - cần bao nhiêu, phương án cắt ra bao nhiêu, mảnh gì;
 * (2) cách cắt từng cây - mỗi kiểu là các đoạn trên một cây và số cây cắt theo kiểu đó. Cho KHSX hiểu VÌ SAO ra
 * ngần ấy cây trước khi tạo lệnh sản xuất.
 */
function LineDetail({ line, laserAllowed, noRecompute, imported, importPins }: {
  line: SolveLineLike; laserAllowed: boolean; noRecompute?: boolean; imported?: boolean; importPins?: ImportPin[]
}) {
  const sizes = [...(line.pieceSummary ?? [])].sort((a, b) => b.size - a.size)
  const patterns = [...(line.patterns ?? [])].sort((a, b) => b.barCount - a.barCount || a.patternIndex - b.patternIndex)
  const sub: React.CSSProperties = { fontSize: 12, fontWeight: 700, color: 'var(--text2)', margin: '2px 0 6px' }
  const box: React.CSSProperties = { overflowX: 'auto', maxWidth: '100%', border: '1px solid var(--border)', borderRadius: 'var(--radius)', background: 'var(--surface)' }
  // MC Tự động: mỗi kiểu cắt có thêm cách cắt theo bó ("16 cây × 12 bó + 5 cây cắt tay"); MC Laser/phương án cũ không có cột này.
  const hasBundles = patterns.some((pt) => fmtBundles(pt.bundles) !== null)
  // Cột Máy chỉ có khi phương án chi tiết trả nhóm máy (Lệnh SX); kết quả tính của KHSX không có -> giữ bảng như cũ.
  const hasMachine = patterns.some((pt) => (pt.machineGroups?.length ?? 0) > 0)
  // CS2 (20/11/2026): có cây lẻ kho Phôi thì ghi dài cây của từng kiểu cắt.
  const hasLen = stockLengthBreakdown(line).some((e) => e.leftover)
  if (sizes.length === 0 && patterns.length === 0) {
    return <div style={{ fontSize: 12.5, color: 'var(--text3)' }}>Phương án này chưa lưu chi tiết các đoạn cắt.{noRecompute ? '' : ' Bấm “Tính lại” để có.'}</div>
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {pinNotes(importPins, line.materialId).map((t) => <div key={t} style={{ fontSize: 12.5, color: 'var(--text2)' }}>{t}</div>)}
      {sizes.length > 0 && (
        <div>
          <div style={sub}>Các đoạn cần cắt</div>
          <div style={box}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={TH}>Cỡ đoạn</th>
                  <th style={TH}>Mảnh</th>
                  <th style={{ ...TH, textAlign: 'right' }}>Cần</th>
                  <th style={{ ...TH, textAlign: 'right' }}>Cắt ra</th>
                </tr>
              </thead>
              <tbody>
                {sizes.map((p) => (
                  <tr key={p.size}>
                    <td style={{ ...TD, fontWeight: 600 }}>{fmtMm(p.size)}</td>
                    <td style={{ ...TD, color: 'var(--text2)' }}>{p.names.length > 0 ? p.names.join(', ') : '—'}</td>
                    <td style={NUM}>{p.demand}</td>
                    <td style={NUM}>
                      {p.produced}
                      {!!p.manualCut && <span style={{ marginLeft: 6, fontSize: 12, color: 'var(--text2)' }}>+ {fmtNum(p.manualCut)} cắt tay từ phôi dư</span>}
                      {p.produced > p.demand && (imported
                        ? <b style={{ marginLeft: 6, fontSize: 12, color: 'var(--amber)' }}>thừa {fmtNum(p.produced - p.demand)}</b>
                        : <span style={{ marginLeft: 6, fontSize: 11, color: 'var(--text3)' }} title="Dư ra khi cắt cho vừa cây">dư {p.produced - p.demand}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {patterns.length > 0 && (
        <div>
          <div style={sub}>Cách cắt từng cây</div>
          <div style={box}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={TH}>Kiểu</th>
                  <th style={{ ...TH, textAlign: 'right' }}>Số cây</th>
                  {hasMachine && <th style={TH}>Máy</th>}
                  {hasLen && <th style={TH}>Dài cây</th>}
                  <th style={TH}>Các đoạn trên 1 cây</th>
                  <th style={{ ...TH, textAlign: 'right' }}>Phần thừa/cây</th>
                  {hasBundles && <th style={TH}>Cách cắt theo bó</th>}
                </tr>
              </thead>
              <tbody>
                {patterns.map((pt, i) => (
                  <tr key={pt.id}>
                    <td style={{ ...TD, color: 'var(--text2)' }}>{i + 1}</td>
                    <td style={NUM}><b>{pt.barCount}</b></td>
                    {hasMachine && <td style={TD}><PatternMachineCell groups={pt.machineGroups} laserAllowed={laserAllowed} splitLaser={isSplitLaserRow(pt.bundles, isSplitLine(line, hasBundles))} /></td>}
                    {hasLen && (
                      <td style={{ ...TD, whiteSpace: 'nowrap' }}>
                        {fmtMm(pt.stockLengthMm ?? line.bestStockLengthMm)}
                        {(pt.stockLengthMm ?? line.bestStockLengthMm) !== line.bestStockLengthMm && (
                          <span style={{ marginLeft: 6, fontSize: 11, fontWeight: 600, color: 'var(--fg-166534)' }}>cây lẻ</span>
                        )}
                      </td>
                    )}
                    <td style={TD}>
                      {[...pt.segments]
                        .filter((sg) => sg.countPerBar > 0)
                        .sort((a, b) => b.cutLengthMm - a.cutLengthMm)
                        .map((sg) => `${fmtNum(sg.cutLengthMm)} × ${sg.countPerBar}`)
                        .join('  +  ')}
                    </td>
                    <td style={NUM}>{pt.wastePerBarMm != null ? fmtMm(pt.wastePerBarMm) : '—'}</td>
                    {/* Cho xuống dòng (không nowrap) + minWidth: nowrap làm cột tràn mép phải khung ở màn rộng, mất chữ. */}
                    {hasBundles && <td style={{ ...TD, minWidth: 150, whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{fmtBundles(pt.bundles) ?? '—'}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

/** Bảng kết quả theo từng loại sắt: số cây mua, chiều dài cây, hao hụt, đạt/vượt/không cắt được.
 *  Màn hẹp (< 640 px, isMobile): mỗi loại sắt là một THẺ (13/11/2026) - bảng 6 cột phải vuốt ngang mới thấy số. */
export function SolveLinesTable({
  lines, totalBarsAll, wastePercentage, totalSolveSeconds, isMobile, machineContext, noRecompute, imported, importPins,
}: {
  lines: SolveLineLike[]
  totalBarsAll: number | null
  wastePercentage: number | null
  totalSolveSeconds?: number | null
  isMobile: boolean
  /** Xưởng của phương án (chỉ chi tiết phương án có); thiếu = coi như laze dùng được. laserAllowed=false -> nhóm laze ghi "MC Tự động · lỗ làm tay". */
  machineContext?: CuttingMachineContext | null
  /** Bảng nhập, hoặc xưởng của phương án đang nhập từ tool: không nhắc "Tính lại". */
  noRecompute?: boolean
  /** Bảng nhập từ tool: không so ngưỡng hao (29/12/2026), chỉ ghi số hao; cắt thừa đoạn là bất thường nên phải nổi lên (bộ giải thì dư vài đoạn là chuyện thường). */
  imported?: boolean
  /** Đoạn chốt trong file nhập mà ERP không theo dõi. */
  importPins?: ImportPin[]
}) {
  // Loại sắt đang mở chi tiết (bấm vào dòng để mở/đóng).
  const [openMaterial, setOpenMaterial] = useState<string | null>(null)
  // MC Tự động có thể kèm vài dòng cắt từng cây bằng MC Laser (quy cách ngoài bảng bó, 13/11/2026): các dòng khác máy nhau thì
  // mỗi dòng phải ghi ĐÚNG máy của nó, không để nhãn máy chung của phương án làm tưởng cả đợt cùng một máy.
  const mixedMachines = new Set(lines.map((l) => lineMachine(l)).filter((m) => m != null)).size > 1
  const laserAllowed = machineContext?.laserAllowed !== false

  // CS2 (nghiệp vụ 20/11/2026): cây lẻ có sẵn ở kho Phôi được cắt trước, không phải mua -> cột "Số cây mua" và dòng Tổng trừ ra.
  const leftoverBarsOf = (l: SolveLineLike) =>
    stockLengthBreakdown(l).filter(e => e.leftover).reduce((s, e) => s + e.bars, 0)
  const totalLeftover = lines.reduce((s, l) => s + (l.feasible ? leftoverBarsOf(l) : 0), 0)
  const totalBuyAll = totalBarsAll != null ? totalBarsAll - totalLeftover : null

  // ── Nội dung từng ô, dùng chung cho bảng (máy tính) và thẻ (điện thoại) ──
  // Bảng (máy tính): số cây đứng riêng ở cột, câu diễn giải đặt dưới tên loại sắt (barsNote). Thẻ điện thoại: gộp như cũ (withNote).
  const barsNote = (l: SolveLineLike) => (
    <>
      {l.feasible && l.totalBars != null && leftoverBarsOf(l) > 0 && (
        <div style={{ fontSize: 12, color: 'var(--text2)', textAlign: 'left', marginTop: 3 }}>
          cắt {fmtNum(l.totalBars)} cây, {fmtNum(leftoverBarsOf(l))} cây lẻ có sẵn
        </div>
      )}
      {/* MC Tự động: cây cắt theo bó + cây cắt tay = số lần cắt máy phải làm. */}
      {l.feasible && l.machine === 'tu_dong' && fmtBundleSummary(l.bundleSummary) && (
        <div style={{ fontSize: 12, color: 'var(--text2)', textAlign: 'left', marginTop: 3 }}>{fmtBundleSummary(l.bundleSummary)}</div>
      )}
    </>
  )
  const barsCell = (l: SolveLineLike, withNote = false) => (
    <>
      {l.feasible && l.totalBars != null ? <b>{fmtNum(l.totalBars - leftoverBarsOf(l))}</b> : '—'}
      {withNote && barsNote(l)}
    </>
  )
  const lengthCell = (l: SolveLineLike) => (
    l.bestStockLengthMm != null ? (
      <>
        {fmtMm(l.bestStockLengthMm)}
        {l.lengthSource === 'scan' && (
          <span style={{ marginLeft: 6, fontSize: 11, fontWeight: 600, color: 'var(--fg-854d0e)' }} title="Cây ĐẶT RIÊNG - phải chờ NCC cán, không phải cây chuẩn có sẵn">
            đặt riêng
          </span>
        )}
        {/* "stock" (13/11/2026): chiều dài không chuẩn nhưng đang có tồn ở kho Phôi - KHÔNG phải đặt riêng. */}
        {l.lengthSource === 'stock' && (
          <span style={{ marginLeft: 6, fontSize: 11, fontWeight: 600, color: 'var(--fg-166534)' }} title="Chiều dài đang có trong kho Phôi; thiếu thì mua đúng chiều dài này">
            có trong kho
          </span>
        )}
        {/* CS2 (nghiệp vụ 20/11/2026): cây lẻ đang có ở kho Phôi của xưởng làm lệnh được dùng trước; chiều dài trên là chiều dài mua. */}
        {stockLengthBreakdown(l).filter(e => e.leftover).map(e => (
          <div key={e.lengthMm} style={{ fontSize: 11, fontWeight: 600, color: 'var(--fg-166534)', whiteSpace: 'nowrap' }} title="Cây lẻ đang có ở kho Phôi của xưởng làm lệnh - dùng trước, không mua">
            + {fmtBars(e.bars)} lẻ {fmtMm(e.lengthMm)} kho Phôi
          </div>
        ))}
      </>
    ) : '—'
  )
  // Mọi dòng cùng 1 ngưỡng thì ghi ngưỡng 1 lần ở đầu cột "Hao hụt" (bảng), không lặp ở từng ô.
  const thresholdOf = (l: SolveLineLike) => (imported ? null : l.normalWastePctThreshold ?? l.maxWastePctThreshold)
  const headThreshold = lines.length > 0 && lines.every((l) => thresholdOf(l) != null && thresholdOf(l) === thresholdOf(lines[0])) ? thresholdOf(lines[0]) : null
  const wasteCell = (l: SolveLineLike, inline = false) => (
    <>
      {l.feasible && l.wastePercentage != null ? `${fmtPercent(l.wastePercentage)}%` : '—'}
      {/* Ngưỡng MẶC ĐỊNH của công ty, không phải trần đã gửi solver (đợt đơn gấp là 100% - vô nghĩa với người đọc). */}
      {thresholdOf(l) != null && (inline
        ? <span style={{ fontSize: 11, color: 'var(--text2)' }}> (ngưỡng {fmtNum(thresholdOf(l))}%)</span>
        : headThreshold == null && <div style={{ fontSize: 11, color: 'var(--text2)' }}>ngưỡng {fmtNum(thresholdOf(l))}%</div>)}
    </>
  )
  /** Số đoạn bảng nhập cắt thừa so với định mức. */
  const extraOf = (l: SolveLineLike) => (l.pieceSummary ?? []).reduce((t, p) => t + Math.max(0, p.produced - p.demand), 0)
  const extraText = (l: SolveLineLike) => (extraOf(l) > 0 ? <b style={{ fontWeight: 600, color: 'var(--amber)' }}>Thừa {fmtNum(extraOf(l))} đoạn</b> : null)
  /** Bảng nhập không có gì để kết luận: cột cuối chỉ ghi đoạn thừa, không loại sắt nào thừa thì bỏ cột. */
  const hasResultCol = !imported || lines.some((l) => extraOf(l) > 0)
  /** Lý do + nới số cỡ + nhãn máy: nằm dưới tên loại sắt. */
  const notes = (l: SolveLineLike) => (
    <>
      {l.displayReason && (
        <div style={{ fontSize: 11.5, color: 'var(--text2)', marginTop: 3, maxWidth: 420 }}>{l.displayReason}</div>
      )}
      {/* Nới số cỡ đoạn/cây so với luật xưởng (13/11/2026): cảnh báo nhẹ, không phải lỗi. */}
      {l.sizesRelaxNote && (
        <div style={{ fontSize: 11.5, color: 'var(--fg-854d0e)', marginTop: 3, maxWidth: 420 }}>{l.sizesRelaxNote}</div>
      )}
      {mixedMachines && machineLabel(lineMachine(l)) && (
        <div style={{ fontSize: 11.5, color: 'var(--text2)', marginTop: 3 }}>Máy cắt: <b>{machineLabel(lineMachine(l))}</b></div>
      )}
    </>
  )
  /** Tên · Quy cách in đậm, mã xám nhỏ bên dưới (chỉ khi dòng chính không phải chính mã). */
  const nameBlock = (l: SolveLineLike) => {
    const main = materialMain(l)
    return (
      <span style={{ display: 'inline-flex', flexDirection: 'column', minWidth: 0 }} title={l.materialCode}>
        <b style={{ overflowWrap: 'anywhere' }}>{main}</b>
        {main !== l.materialCode && <span style={{ fontSize: 11.5, fontWeight: 400, color: 'var(--text2)' }}>{l.materialCode}</span>}
      </span>
    )
  }
  const toggleBtn = (l: SolveLineLike, open: boolean) => (
    // Nút thật (bàn phím + trình đọc màn hình); không cần onClick riêng - click/Enter nổi bọt lên onClick của hàng/thẻ.
    <button
      type="button"
      aria-expanded={open}
      aria-label={`${l.materialCode}: ${open ? 'thu gọn' : 'xem'} các đoạn cắt`}
      style={{ display: 'inline-flex', alignItems: 'flex-start', gap: 4, padding: 0, border: 'none', background: 'none', color: 'inherit', font: 'inherit', fontWeight: 700, textAlign: 'left', cursor: 'pointer', minHeight: isMobile ? 40 : undefined, minWidth: 0, maxWidth: '100%' }}
    >
      <span style={{ marginTop: 2, flexShrink: 0, display: 'inline-flex' }}>{open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</span>
      {nameBlock(l)}
    </button>
  )
  const totalText = (totalSolveSeconds != null ? `giải ${fmtNum(Number(totalSolveSeconds), 1)}s` : '')

  if (isMobile) {
    const sub: React.CSSProperties = { fontSize: 12, color: 'var(--text2)', marginTop: 4, fontVariantNumeric: 'tabular-nums' }
    return (
      <div style={{ display: 'flex', flexDirection: 'column', padding: '0 12px' }}>
        {lines.map((l) => {
          const hasDetail = (l.pieceSummary?.length ?? 0) > 0 || (l.patterns?.length ?? 0) > 0
          const open = openMaterial === l.materialId
          // Chỉ vẽ "Kết quả" khi không đạt / vượt ngưỡng / cao hơn mặc định; dòng đạt thì khỏi lặp.
          const showResult = !l.feasible || l.overThreshold || !!l.usedWasteOverride
          return (
            <div
              key={l.materialId}
              onClick={hasDetail ? () => setOpenMaterial(open ? null : l.materialId) : undefined}
              style={{ border: 'none', borderBottom: '1px solid var(--border)', background: open ? 'var(--surface2)' : 'transparent', padding: '10px 0', minWidth: 0, cursor: hasDetail ? 'pointer' : 'default' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, fontSize: 13 }}>
                <div style={{ minWidth: 0 }}>{hasDetail ? toggleBtn(l, open) : nameBlock(l)}</div>
                <span aria-label="Số cây mua" style={{ flexShrink: 0, textAlign: 'right', fontSize: 14, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{barsCell(l)}</span>
              </div>
              {barsNote(l)}
              {notes(l)}
              <div style={sub}>
                <span aria-label="Chiều dài cây">{lengthCell(l)}</span>
                {' · hao hụt '}
                <span aria-label="Hao hụt">{wasteCell(l, true)}</span>
              </div>
              {imported
                ? extraText(l) && <div style={{ fontSize: 12, marginTop: 4 }}>{extraText(l)}</div>
                : <div style={{ fontSize: 12, marginTop: 4, color: showResult ? undefined : 'var(--text2)' }} aria-label="Kết quả">{lineResult(l)}</div>}
              {open && hasDetail && (
                <div style={{ marginTop: 8 }} onClick={(e) => e.stopPropagation()}>
                  <LineDetail line={l} laserAllowed={laserAllowed} noRecompute={noRecompute} imported={imported} importPins={importPins} />
                </div>
              )}
            </div>
          )
        })}
        {totalBarsAll != null && (
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', fontSize: 13, fontWeight: 700, padding: '2px 4px' }}>
            <span>Tổng: {fmtNum(totalBuyAll)} cây mua{totalLeftover > 0 ? ` + ${fmtNum(totalLeftover)} cây lẻ` : ''}{wastePercentage != null ? ` · hao hụt ${fmtPercent(wastePercentage)}%` : ''}</span>
            {totalText && <span style={{ fontSize: 11.5, fontWeight: 400, color: 'var(--text3)' }}>{totalText}</span>}
          </div>
        )}
      </div>
    )
  }

  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th style={TH}>Loại sắt</th>
            <th style={{ ...TH, textAlign: 'right' }}>Số cây mua</th>
            <th style={TH}>Chiều dài cây</th>
            <th style={{ ...TH, textAlign: 'right' }}>Hao hụt{headThreshold != null && <span style={{ fontWeight: 400 }}> (ngưỡng {fmtNum(headThreshold)}%)</span>}</th>
            {hasResultCol && <th style={TH}>{imported ? 'Đoạn thừa' : 'Kết quả'}</th>}
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => {
            const hasDetail = (l.pieceSummary?.length ?? 0) > 0 || (l.patterns?.length ?? 0) > 0
            const open = openMaterial === l.materialId
            return (
            <Fragment key={l.materialId}>
            <tr
              onClick={hasDetail ? () => setOpenMaterial(open ? null : l.materialId) : undefined}
              style={{ cursor: hasDetail ? 'pointer' : 'default', background: open ? 'var(--surface2)' : undefined }}
              title={hasDetail ? 'Bấm để xem các đoạn cắt của loại sắt này' : undefined}
            >
              <td style={TD}>
                {hasDetail ? toggleBtn(l, open) : nameBlock(l)}
                {notes(l)}
                {barsNote(l)}
              </td>
              <td style={NUM}>{barsCell(l)}</td>
              <td style={TD}>{lengthCell(l)}</td>
              <td style={NUM}>{wasteCell(l)}</td>
              {hasResultCol && <td style={TD}>{imported ? (extraText(l) ?? '—') : lineResult(l)}</td>}
            </tr>
            {open && hasDetail && (
              <tr>
                <td colSpan={hasResultCol ? 5 : 4} style={{ ...TD, background: 'var(--surface2)', padding: '12px 14px' }}>
                  <LineDetail line={l} laserAllowed={laserAllowed} noRecompute={noRecompute} imported={imported} importPins={importPins} />
                </td>
              </tr>
            )}
            </Fragment>
            )
          })}
        </tbody>
        {totalBarsAll != null && (
          <tfoot>
            <tr>
              <td style={{ ...TD, fontWeight: 700 }}>Tổng</td>
              <td style={{ ...NUM, fontWeight: 700 }}>
                {fmtNum(totalBuyAll)}
                {totalLeftover > 0 && (
                  <div style={{ fontSize: 12, fontWeight: 400, color: 'var(--text2)' }}>+ {fmtNum(totalLeftover)} cây lẻ</div>
                )}
              </td>
              <td style={TD} />
              <td style={{ ...NUM, fontWeight: 700 }}>
                {wastePercentage != null ? `${fmtPercent(wastePercentage)}%` : '—'}
              </td>
              {hasResultCol && <td style={{ ...TD, fontSize: 11.5, color: 'var(--text3)' }}>{totalText}</td>}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
}

interface Props {
  /** Các lượt tính gần đây, mới nhất trước. */
  solves: CuttingBatchSolve[]
  /** Thẻ đang mở chi tiết. */
  expandedId: string | null
  onToggle: (id: string) => void
  creating: boolean
  /** Tạo lệnh sản xuất từ ĐÚNG lượt tính này (SKU lấy từ chính lượt tính, không phụ thuộc đang tick gì). */
  onCreateInvoice: (solve: CuttingBatchSolve) => void
  /** "Tính lại với chế độ khác": quay lại tab chọn với đúng SKU + cài đặt của lượt này. */
  onRecalc: (solve: CuttingBatchSolve) => void
  /** Xoá lượt tính này khỏi danh sách (chỉ lượt đã xong/lỗi, chưa dùng tạo lệnh sản xuất). */
  onDiscard: (solve: CuttingBatchSolve) => void
  /** (30/11/2026) Huỷ lượt đang tính (đang chờ hàng đợi hoặc đang chạy). */
  onCancel: (solve: CuttingBatchSolve) => void
  /** Bấm ở trạng thái rỗng: quay lại tab chọn SKU. */
  onGoChoose: () => void
  isMobile: boolean
  /** Danh sách xưởng để hiện tên xưởng đã tính ở "Cài đặt đã dùng" (13/11/2026). Thiếu = hiện "xưởng: đã chọn". */
  workshops?: { id: string; name: string }[]
  /** 01/12/2026: Giám đốc chỉ xem kết quả - ẩn nút tính lại / xoá / huỷ / tạo lệnh sản xuất. */
  readOnly?: boolean
  /**
   * Gói 1 đổi cách làm (Quản lý 08/12/2026): 'qlsx' = người tính (tính lại / xoá / huỷ lượt, KHÔNG tạo lệnh); 'khsx' = tạo lệnh
   * sản xuất + "Trả lại" kèm lý do; 'view' = chỉ xem. Thiếu = suy từ readOnly như cũ.
   */
  mode?: 'qlsx' | 'khsx' | 'view'
  /** KHSX "Trả lại" phương án kèm lý do (lỗi ném ra hiện ngay dưới ô lý do). */
  onReturn?: (solve: CuttingBatchSolve, reason: string) => Promise<void>
  /** Luồng mới 08/12/2026: KHSX chọn xưởng cho phương án chưa có xưởng (MC Tự động) - phần mềm tính lại theo xưởng đó. */
  onRework?: (solve: CuttingBatchSolve, workshopId: string) => Promise<void>
  /** Xưởng nào nhập bảng cắt từ tool (29/12/2026). Thẻ ERP tính và thẻ nhập nằm chung nên chữ, nút xét theo `source` / `cutSource` của TỪNG thẻ. */
  sources: CutSources
}

/** Máy cắt đã dùng cho lượt tính: ưu tiên máy BE ghi trên từng loại sắt (đã quy đổi theo mặc định), rồi tới máy KHSX chọn. */
export function solveMachine(s: CuttingBatchSolve): MachineMode | null {
  if (s.source === 'IMPORT') return importedMachineMode(s.lines)
  // Chế độ 2 máy (01/12/2026): chỉ lượt này mới ghi laserBars trong tóm tắt bó (kể cả 0).
  if ((s.lines ?? []).some((l) => l.bundleSummary?.laserBars !== undefined)) return 'laser_tu_dong'
  // Dòng khả thi chưa ghi máy = phương án cũ = MC Laser (quy tắc chung ở utils/cutMachine.ts).
  // Phương án MC Tự động có thể kèm dòng cắt từng cây bằng MC Laser (quy cách ngoài bảng bó): vẫn là phương án MC Tự động.
  if ((s.lines ?? []).some((l) => lineMachine(l) === 'tu_dong')) return 'tu_dong'
  return linesMachine(s.lines) ?? s.solverOptions?.solverMachine ?? null
}

/** "Hao hụt tối đa 1%, chỉ cây chuẩn" - để KHSX biết lượt này chạy với cài đặt nào trước khi đổi. */
function settingsSummary(s: CuttingBatchSolve): string[] {
  // Máy cắt · xưởng · hao hụt đã ghi ở dòng tóm tắt đầu thẻ (summaryText) và ngưỡng ở đầu cột "Hao hụt" - không lặp lại ở đây.
  const parts: string[] = []
  const over = s.solverOptions?.solverMaxWastePctOverride
  // Chế độ đơn gấp không đặt trần (trần gửi solver = 100% chỉ là quy ước) - đừng in "hao hụt tối đa 100%".
  if (over != null) parts.push('chế độ: chấp nhận hao hụt cao hơn (đơn gấp, không đặt trần)')
  else parts.push('chế độ: bình thường')
  parts.push(s.solverOptions?.solverAllowCustomLength === false ? 'giữ chiều dài đã định' : 'được đặt cây riêng')
  const n = Object.keys(s.solverOptions?.solverStockLengthsByMaterial ?? {}).length
  if (n > 0) parts.push(`chiều dài cây tự chọn cho ${n} quy cách`)
  return parts
}

/** Tên xưởng đã chọn lúc Tính; chưa tra được tên thì null (lượt cũ chưa có xưởng cũng null). */
function solveWorkshopName(s: CuttingBatchSolve, workshops: { id: string; name: string }[]): string | null {
  const wsId = s.solverOptions?.workshopId
  if (!wsId) return null
  return workshops.find((w) => String(w.id) === String(wsId))?.name ?? null
}

/** Tóm tắt 1 dòng của thẻ: "387 cây · hao hụt 0,27%". */
function summaryText(s: CuttingBatchSolve, workshops: { id: string; name: string }[] = []): string {
  if (s.displayStatus === 'CALCULATING') {
    // Đang tính chưa có dòng nào: chỉ biết máy KHSX đã chọn (nếu có chọn riêng).
    const m = machineModeLabel(solveMachine(s))
    return m ? `${m} · đang tính` : ''
  }
  // (30/11/2026) Lượt KHSX tự huỷ không phải lỗi solver.
  if (s.displayStatus === 'CANCELLED') {
    const m = machineModeLabel(solveMachine(s))
    return m ? `${m} · đã huỷ` : ''
  }
  if (s.status === 'FAILED') return 'Solver lỗi'
  if (s.totalBarsAll == null) return ''
  const pct = s.wastePercentage != null ? ` · hao hụt ${fmtPercent(s.wastePercentage)}%` : ''
  const machine = machineModeLabel(solveMachine(s))
  // Thêm xưởng + giờ có kết quả (13/11/2026): 3 lượt cùng SKU/máy/số cây không còn trông y hệt nhau.
  const ws = solveWorkshopName(s, workshops)
  const when = fmtShortTime(s.completedAt ?? s.requestedAt)
  return `${fmtNum(s.totalBarsAll)} cây${pct}${machine ? ` · ${machine}` : ''}${ws ? ` · ${ws}` : ''}${when ? ` · ${when}` : ''}`
}

/**
 * Tab "Kết quả đã tính": mỗi lượt tính là 1 THẺ (mã SKU + trạng thái + tóm tắt). Bấm thẻ mở chi tiết:
 * tiến độ khi đang tính, bảng từng loại sắt khi xong, và nút "Tạo lệnh sản xuất" CHỈ khi phương án dùng
 * được. Thiết kế để công nhân/KHSX chỉ cần nhìn màu + 1 nút: xanh = tạo lệnh; vàng = đọc lý do rồi
 * quay lại tab chọn để chỉnh và tính lại.
 */
export default function CuttingSolvePanel({
  solves, expandedId, onToggle, creating, onCreateInvoice, onRecalc, onDiscard, onCancel, onGoChoose, isMobile, workshops, readOnly: readOnlyProp = false,
  mode: modeProp, onReturn, onRework, sources,
}: Props) {
  const { anySolver, anyImport } = sources
  const mode = modeProp ?? (readOnlyProp ? 'view' : 'qlsx')
  // readOnly = không có nút của người TÍNH (tính lại / xoá / huỷ / quay lại chỉnh) - KHSX và Giám đốc.
  const readOnly = mode !== 'qlsx'
  const canCreate = mode === 'khsx'
  // Ô lý do "Trả lại" đang mở ở thẻ nào (1 thẻ 1 lúc).
  const [returnFor, setReturnFor] = useState<string | null>(null)
  const [returnText, setReturnText] = useState('')
  const [returnBusy, setReturnBusy] = useState(false)
  const [returnError, setReturnError] = useState<string | null>(null)
  // Xưởng KHSX đang chọn cho từng thẻ chưa có xưởng + thẻ đang gửi tính lại.
  const [reworkWs, setReworkWs] = useState<Record<string, string>>({})
  const [reworkBusy, setReworkBusy] = useState<string | null>(null)
  const [reworkError, setReworkError] = useState<string | null>(null)
  const submitRework = async (solve: CuttingBatchSolve) => {
    const ws = reworkWs[solve.id]
    if (!onRework || !ws) return
    setReworkBusy(solve.id)
    setReworkError(null)
    try {
      await onRework(solve, ws)
    } catch (e) {
      setReworkError(e instanceof Error ? e.message : 'Không tính lại được theo xưởng này')
    } finally {
      setReworkBusy(null)
    }
  }
  const submitReturn = async (solve: CuttingBatchSolve) => {
    if (!onReturn || !returnText.trim()) return
    setReturnBusy(true)
    setReturnError(null)
    try {
      await onReturn(solve, returnText.trim())
      setReturnFor(null)
      setReturnText('')
    } catch (e) {
      setReturnError(e instanceof Error ? e.message : 'Không trả lại được phương án này')
    } finally {
      setReturnBusy(false)
    }
  }
  if (solves.length === 0) {
    return (
      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: '24px 16px', textAlign: 'center', fontSize: 13, color: 'var(--text2)' }}>
        {!anySolver ? 'Chưa có bảng cắt nào chờ. Thống kê Phôi nhập ở Nhập bảng cắt.' : mode === 'khsx' ? (anyImport
          ? 'Chưa có phương án nào. QLSX tính xong hoặc thống kê Phôi nhập bảng cắt thì phương án hiện ở đây để tạo lệnh sản xuất.'
          : 'Chưa có phương án nào QLSX đã tính. QLSX tính xong thì phương án hiện ở đây để chọn xưởng và tạo lệnh sản xuất.') : readOnly ? 'Chưa có lượt tính nào.' : (<>
          Chưa có lượt tính nào. Sang tab{' '}
          <button onClick={onGoChoose} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--fg-e65100)', fontWeight: 600, fontSize: 13 }}>
            Chọn và tính
          </button>{' '}
          để chọn SKU rồi bấm “Tính phương án cắt”.
        </>)}
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {solves.map((s) => {
        const open = expandedId === s.id
        const ready = s.displayStatus === 'OK' && s.invoiceReadiness?.ready === true
        const reason = s.invoiceReadiness && !s.invoiceReadiness.ready ? s.invoiceReadiness.reason : null
        // Cảnh báo KHÔNG chặn (vd có loại sắt vượt ngưỡng hao hụt): vẫn tạo được lệnh, nhưng nói rõ
        // QLSX/Sếp sẽ thấy để KHSX không bất ngờ.
        const warning = ready ? (s.invoiceReadiness?.warning ?? null) : null
        const skuCount = (s.items ?? []).length
        const imported = s.source === 'IMPORT'
        const rework = reworkWorkshops(workshops ?? [], sources, s.totalBarsAll === 0)
        // Trả lại thì ai làm tiếp: theo nơi xưởng của thẻ HIỆN lấy bảng cắt, không theo cách thẻ này đã làm.
        const toStats = redoByImport(s, sources)
        const canRecalc = !readOnly && canRecalcPlan(s, sources)
        const returnTarget = toStats ? 'thống kê Phôi' : 'QLSX'
        const returnHint = toStats
          ? 'Phương án chưa ổn? Trả lại để thống kê Phôi nhập bảng cắt mới.'
          : 'Phương án chưa ổn (hao cao, sai máy, sai chiều dài cây)? Trả lại để QLSX tính lại.'
        const approveHint = imported
          ? 'Sếp sẽ duyệt đúng bảng cắt này.'
          : 'Sếp sẽ duyệt đúng phương án này — bộ giải không chạy lại sau khi duyệt.'
        const showReturn = canCreate && !!onReturn && (s.status === 'DRAFT' || s.status === 'FAILED') && s.displayStatus !== 'CALCULATING'
        const showCreate = ready && canCreate && !!s.solverOptions?.workshopId
        // Cả 2 dải cùng hiện và không đang nhập lý do trả lại -> gộp 1 hàng chân thẻ.
        const merged = showReturn && showCreate && returnFor !== s.id
        const returnBtn = (
          <button
            onClick={() => { setReturnFor(s.id); setReturnText(''); setReturnError(null) }}
            style={{ ...buttonStyle('danger', isMobile ? 'lg' : 'md'), fontWeight: 600 }}
          >
            Trả lại
          </button>
        )
        const createBtn = (
          <button
            onClick={() => onCreateInvoice(s)}
            disabled={creating}
            style={{
              ...buttonStyle('primary', isMobile ? 'lg' : 'md'),
              width: isMobile ? '100%' : undefined,
              cursor: creating ? 'not-allowed' : 'pointer', opacity: creating ? 0.5 : 1,
            }}
          >
            {creating && <Loader2 size={14} className="spin" />}
            {skuCount >= 2 ? `Tạo lệnh sản xuất (gộp ${skuCount} SKU)` : 'Tạo lệnh sản xuất'}
          </button>
        )
        return (
          <div key={s.id} data-solve-id={s.id} {...focusAttr('CUTTING_PROPOSAL', s.id)} style={{ background: 'var(--surface)', border: `1px solid ${ready ? 'var(--fg-86efac)' : 'var(--border)'}`, borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
            <button
              onClick={() => onToggle(s.id)}
              aria-expanded={open}
              style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '12px 14px', background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left', color: 'var(--text)' }}
            >
              <b style={{ fontSize: 13, wordBreak: 'break-word' }}>{solveSkuCodes(s)}</b>
              {skuCount >= 2 && <span style={{ fontSize: 11.5, color: 'var(--text3)' }}>gộp {skuCount} SKU</span>}
              {/* Mã đơn: 2 đơn cùng SKU cho ra 2 thẻ trùng tên SKU - thiếu dòng này KHSX không biết thẻ nào của đơn nào. */}
              {solveOrderCodes(s) && <span style={{ fontSize: 11.5, color: 'var(--text2)' }}>đơn {solveOrderCodes(s)}</span>}
              <span style={{ fontSize: 12.5, color: 'var(--text2)' }}>{summaryText(s, workshops ?? [])}</span>
              {!!s.importExtraSegments && <b style={{ fontSize: 12.5, color: 'var(--amber)' }}>thừa {fmtNum(s.importExtraSegments)} đoạn</b>}
              <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <StatusBadge solve={s} />
                {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </span>
            </button>

            {open && (
              <div style={{ borderTop: '1px solid var(--border)' }}>
                {imported && (
                  <div style={{ padding: '9px 14px', borderBottom: '1px solid var(--border)', background: 'var(--surface2)', fontSize: 12, color: 'var(--text2)', overflowWrap: 'anywhere' }}>
                    <div>
                      <b>Nhập từ tool</b>
                      {s.importedByName ? <> · {s.importedByName}</> : null}
                      {' · '}{fmtDateTime(s.completedAt ?? s.requestedAt)}
                    </div>
                    {(s.importFileNames?.length ?? 0) > 0 && <div style={{ marginTop: 3 }}>File: {s.importFileNames!.join(', ')}</div>}
                  </div>
                )}
                {!imported && s.displayStatus !== 'CALCULATING' && (
                  <div style={{ padding: '9px 14px', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', borderBottom: '1px solid var(--border)', background: 'var(--surface2)' }}>
                    {/* flex-basis 260px: nếu để flex:1 + minWidth:0 thì ở điện thoại chữ bị ép thành cột 19px, 2 nút không xuống dòng. */}
                    <span style={{ fontSize: 12, color: 'var(--text2)', flex: '1 1 260px', minWidth: 0 }}>
                      Cài đặt đã dùng:{' '}
                      {settingsSummary(s).map((p, i) => {
                        const k = p.indexOf(': ')
                        return (
                          <span key={p}>
                            {i > 0 && ' · '}
                            {k >= 0 ? <>{p.slice(0, k + 2)}<b>{p.slice(k + 2)}</b></> : <b>{p}</b>}
                          </span>
                        )
                      })}
                    </span>
                    {canRecalc && <button
                      onClick={() => onRecalc(s)}
                      style={buttonStyle('secondary', isMobile ? 'lg' : 'sm')}
                    >
                      Tính lại với chế độ khác
                    </button>}
                    {!readOnly && <button
                      onClick={() => onDiscard(s)}
                      style={buttonStyle('danger', isMobile ? 'lg' : 'sm')}
                    >
                      Xóa lượt tính này
                    </button>}
                  </div>
                )}
                {s.displayStatus === 'CALCULATING' && (
                  <div style={{ padding: '11px 14px', fontSize: 12.5, color: 'var(--text2)' }}>
                    Solver đang tìm cách cắt ít hao nhất
                    {s.pendingMaterials && s.pendingMaterials.length > 0
                      ? <> cho <b>{s.pendingMaterials.map((m) => m.materialCode).join(', ')}</b></>
                      : null}
                    . Có thể mất từ vài giây tới vài phút. Bạn có thể rời màn này — kết quả vẫn được giữ và sẽ có
                    thông báo khi xong. Nếu đang có lượt khác chạy thì lượt này xếp hàng chờ tới lượt.
                    {s.queuePosition != null && (
                      <> Hiện đang <b>chờ tới lượt (thứ {s.queuePosition})</b>.</>
                    )}
                    {!readOnly && <div style={{ marginTop: 8 }}>
                      {/* 30/11/2026: trước đây không có cách dừng lượt tính, lượt treo/không cần nữa phải chờ hết giờ. */}
                      <button
                        onClick={() => onCancel(s)}
                        style={buttonStyle('danger', isMobile ? 'lg' : 'sm')}
                      >
                        Huỷ lượt tính
                      </button>
                    </div>}
                  </div>
                )}

                {/* (30/11/2026) Đã huỷ: 1 dòng xám thay hộp đỏ "Solver lỗi". */}
                {s.displayStatus === 'CANCELLED' && (
                  <div style={{ padding: '11px 14px', fontSize: 12.5, color: 'var(--text2)' }}>
                    Đã huỷ lượt tính{s.completedAt ? ` lúc ${fmtShortTime(s.completedAt)}` : ''}.{canRecalc ? ' Muốn có kết quả thì bấm “Tính lại với chế độ khác” hoặc tính lại ở tab “Chọn và tính”.' : ''}
                  </div>
                )}

                {s.status === 'FAILED' && s.displayStatus !== 'CALCULATING' && s.displayStatus !== 'CANCELLED' && (
                  <div style={{ margin: '11px 14px', background: 'var(--bg-fee2e2)', border: '1px solid var(--fg-fca5a5)', color: 'var(--fg-991b1b)', borderRadius: 'var(--radius)', padding: '9px 12px', fontSize: 12.5 }}>
                    Solver lỗi: {s.errorMessage ?? 'không rõ nguyên nhân'}.{toStats ? '' : readOnly ? ' QLSX tính lại.' : ' Quay lại tab “Chọn và tính” để tính lại.'}
                  </div>
                )}

                {s.lines && s.lines.length > 0 && (
                  <SolveLinesTable
                    lines={s.lines}
                    totalBarsAll={s.totalBarsAll}
                    wastePercentage={s.wastePercentage}
                    totalSolveSeconds={s.totalSolveSeconds}
                    isMobile={isMobile}
                    noRecompute={imported || toStats}
                    imported={imported}
                    importPins={s.importPins}
                  />
                )}

                {reason && (
                  <div style={{ margin: '11px 14px', display: 'flex', gap: 8, alignItems: 'flex-start', background: 'var(--bg-fffbeb)', border: '1px solid var(--fg-fcd34d)', color: 'var(--fg-854d0e)', borderRadius: 'var(--radius)', padding: '9px 12px', fontSize: 12.5 }}>
                    <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                    <span>
                      <b>Chưa tạo được lệnh sản xuất:</b> {reason}{' '}
                      {canRecalc && <button onClick={onGoChoose} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--fg-e65100)', fontWeight: 600, fontSize: 12.5 }}>
                        Quay lại chỉnh
                      </button>}
                    </span>
                  </div>
                )}

                {warning && (
                  <div style={{ margin: '11px 14px', display: 'flex', gap: 8, alignItems: 'flex-start', background: 'var(--bg-fffbeb)', border: '1px solid var(--fg-fcd34d)', color: 'var(--fg-854d0e)', borderRadius: 'var(--radius)', padding: '9px 12px', fontSize: 12.5 }}>
                    <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                    <span><b>Lưu ý:</b> {warning}</span>
                  </div>
                )}

                {/* Gói 1: QLSX tính xong thì KHSX tạo lệnh - QLSX chỉ thấy trạng thái. */}
                {ready && mode === 'qlsx' && (
                  <div style={{ padding: '11px 14px', borderTop: '1px solid var(--border)', fontSize: 12.5, color: 'var(--text2)' }}>
                    {imported
                      ? 'Chờ KHSX tạo lệnh sản xuất từ bảng cắt này. KHSX thấy chưa ổn sẽ “Trả lại” kèm lý do.'
                      : s.solverOptions?.workshopId
                      ? 'Chờ KHSX tạo lệnh sản xuất từ phương án này. KHSX thấy chưa ổn sẽ “Trả lại” kèm lý do.'
                      : anySolver
                      ? 'Chờ KHSX chọn xưởng (phần mềm tính lại theo xưởng đó) rồi tạo lệnh. KHSX thấy chưa ổn sẽ “Trả lại” kèm lý do.'
                      : 'Phương án chưa có xưởng nên chưa tạo lệnh được. KHSX sẽ “Trả lại” để thống kê Phôi nhập bảng cắt.'}
                  </div>
                )}

                {/* Gói 1 (câu 2a): KHSX thấy phương án chưa ổn (hao cao, sai máy, sai chiều dài cây) thì trả lại kèm lý do. */}
                {showReturn && !merged && (
                  <div style={{ padding: '11px 14px', borderTop: '1px solid var(--border)' }}>
                    {returnFor === s.id ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <label style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text)' }} htmlFor={`return-${s.id}`}>
                          Lý do trả lại cho {returnTarget} (bắt buộc)
                        </label>
                        <textarea
                          id={`return-${s.id}`}
                          value={returnText}
                          onChange={(e) => setReturnText(e.target.value)}
                          maxLength={500}
                          rows={2}
                          placeholder="vd: hao hụt cao, nên cắt máy khác, chiều dài cây chưa đúng"
                          style={{ width: '100%', boxSizing: 'border-box', padding: '7px 9px', fontSize: 13, border: '1px solid var(--border)', borderRadius: 'var(--radius)', background: 'var(--surface)', color: 'var(--text)', resize: 'vertical' }}
                        />
                        {returnError && <div role="alert" style={{ fontSize: 12.5, color: 'var(--fg-b91c1c)' }}>{returnError}</div>}
                        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                          <button
                            onClick={() => { setReturnFor(null); setReturnError(null) }}
                            disabled={returnBusy}
                            style={{ ...buttonStyle('secondary', isMobile ? 'lg' : 'md'), fontWeight: 600 }}
                          >
                            Thôi
                          </button>
                          <button
                            onClick={() => void submitReturn(s)}
                            disabled={returnBusy || !returnText.trim()}
                            style={{ ...buttonStyle('danger', isMobile ? 'lg' : 'md'), fontWeight: 600, opacity: returnBusy || !returnText.trim() ? 0.5 : 1, cursor: returnBusy || !returnText.trim() ? 'not-allowed' : 'pointer' }}
                          >
                            {returnBusy && <Loader2 size={13} className="spin" />}
                            Gửi trả lại {returnTarget}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 12, color: 'var(--text2)', flex: '1 1 240px', minWidth: 0 }}>
                          {returnHint}
                        </span>
                        {returnBtn}
                      </div>
                    )}
                  </div>
                )}

                {/* Luồng mới 08/12/2026: phương án MC Tự động chưa có xưởng - KHSX chọn xưởng, phần mềm tính lại theo xưởng đó
                    (trừ đoạn tồn + cây lẻ của xưởng) rồi mới tạo lệnh. MC Laser thì đã tính cho Xưởng Phú An. */}
                {ready && canCreate && !s.solverOptions?.workshopId && !anySolver && (
                  <div style={{ padding: '11px 14px', borderTop: '1px solid var(--border)', fontSize: 12.5, color: 'var(--text2)' }}>
                    Phương án tính trước đây chưa có xưởng nên chưa tạo lệnh được. Trả lại để thống kê Phôi nhập bảng cắt.
                  </div>
                )}
                {ready && canCreate && !s.solverOptions?.workshopId && anySolver && (
                  <div style={{ padding: '11px 14px', borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <span style={{ fontSize: 12.5, color: 'var(--text2)' }}>
                      Phương án MC Tự động chưa có xưởng. Chọn xưởng làm lệnh này - phần mềm tính lại theo xưởng đó (trừ đoạn tồn, cây lẻ của xưởng) rồi mới tạo lệnh được.
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <label htmlFor={`rework-ws-${s.id}`} style={{ fontSize: 12.5, color: 'var(--text2)' }}>Xưởng cơ khí</label>
                      <select
                        id={`rework-ws-${s.id}`}
                        value={reworkWs[s.id] ?? ''}
                        onChange={(e) => setReworkWs((prev) => ({ ...prev, [s.id]: e.target.value }))}
                        style={{ padding: '7px 9px', fontSize: 13, border: '1px solid var(--border)', borderRadius: 'var(--radius)', background: 'var(--surface)', color: 'var(--text)', minWidth: 160, flex: isMobile ? '1 1 auto' : '0 0 auto' }}
                      >
                        <option value="">— Chọn xưởng —</option>
                        {rework.options.map((w) => <option key={w.id} value={w.id} disabled={w.locked}>{w.label}</option>)}
                      </select>
                      <button
                        onClick={() => void submitRework(s)}
                        disabled={!reworkWs[s.id] || reworkBusy !== null}
                        style={{
                          ...buttonStyle('primary', isMobile ? 'lg' : 'md'),
                          width: isMobile ? '100%' : undefined,
                          cursor: !reworkWs[s.id] || reworkBusy !== null ? 'not-allowed' : 'pointer',
                          opacity: !reworkWs[s.id] || reworkBusy !== null ? 0.5 : 1,
                        }}
                      >
                        {reworkBusy === s.id && <Loader2 size={14} className="spin" />}
                        Tính lại theo xưởng
                      </button>
                    </div>
                    {rework.hint && <div style={{ fontSize: 12, color: 'var(--text2)' }}>{rework.hint}</div>}
                    {reworkError && reworkBusy === null && <div role="alert" style={{ fontSize: 12.5, color: 'var(--fg-b91c1c)' }}>{reworkError}</div>}
                  </div>
                )}

                {/* Nút CHỈ hiện khi tạo được - không bày nút mờ gây thắc mắc "vì sao bấm không được". */}
                {showCreate && !merged && (
                  <div style={{ padding: '11px 14px', borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 12, color: 'var(--text2)', flex: 1, minWidth: isMobile ? 0 : 240 }}>
                      Lệnh làm ở <b>{solveWorkshopName(s, workshops ?? []) ?? 'xưởng đã chọn'}</b>. {approveHint}
                    </span>
                    {createBtn}
                  </div>
                )}

                {/* Gộp 2 dải chân thẻ (Trả lại + Tạo lệnh sản xuất) thành 1 hàng khi chưa nhập lý do trả lại. */}
                {merged && (
                  <div style={{ padding: '11px 14px', borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 12, color: 'var(--text2)', flex: 1, minWidth: isMobile ? 0 : 240 }}>
                      Lệnh làm ở <b>{solveWorkshopName(s, workshops ?? []) ?? 'xưởng đã chọn'}</b>. {approveHint}
                      {' '}{returnHint}
                    </span>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', width: isMobile ? '100%' : undefined, flexDirection: isMobile ? 'column' : 'row' }}>
                      {returnBtn}
                      {createBtn}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
