'use client'
import { Fragment, useEffect, useMemo, useState } from 'react'
import { Scissors, Info, ChevronDown, ChevronRight, X, Loader2, AlertTriangle } from 'lucide-react'
import { useFetch } from '../../../../hooks/useFetch'
import SearchInput from '../../../../components/SearchInput'
import FilterPills from '../../../../components/FilterPills'
import EmptyState from '../../../../components/EmptyState'
import LoadingState from '../../../../components/LoadingState'
import LoadErrorState from '../../../../components/LoadErrorState'
import Pagination from '../../../../components/Pagination'
import ConfirmModal from '../../../../components/ConfirmModal'
import MobileListCards from '../../../../components/MobileListCards'
import { useIsCompact, useIsMobile } from '../../../../hooks/useMediaQuery'
import { tableWrap, tbl, th, td, row, badge, tableScrollBox, stickyHeaderRow } from '../../../../styles/table'
import { cardTitle } from '../../../../styles/typography'
import { buttonStyle } from '../../../../components/ui/Button'
import { buildCuttingGuideTable, exportCuttingGuideExcel, printCuttingGuide } from '../../../../utils/cuttingGuide'
import PrintExportButton from '../../../../components/PrintExportButton'
import { PatternMachineCell } from '../../ProductionPlan/CuttingSolvePanel'
import { importedMachineMode } from '../../ProductionPlan/cutSourceRules'
import { fmtBundles, fmtBundleSummary, isSplitLaserRow, isSplitLine, linesMachine, machineLabel, machineModeLabel } from '../../../../utils/cutMachine'
import { fmtBars, fmtMm, fmtNum, fmtPct } from '../../../../utils/numberFormat'
import { stockLengthBreakdown } from '../../../../utils/stockLengthBreakdown'
import {
  getCuttingProposals,
  getCuttingProposal,
  retryCuttingProposal,
  retryCuttingProposalForInvoice,
  type CuttingProposal,
  type CuttingProposalDisplayStatus,
} from '../../../../services/cutting-proposals-api'
import { useRealtimeRefetch, useRealtimeStatus } from '../../../../realtime/hooks'

const ACCENT = 'var(--fg-3949ab)'

/** 3 nhãn rút gọn (2026-08-19, xem BE CuttingProposalDisplayStatus) - SUPERSEDED không nằm trong
 *  danh sách lọc, bị ẩn khỏi `items` mặc định (bản cũ đã bị "Tính lại" thay thế, không ai cần
 *  xem lại trừ khi audit trực tiếp qua DB). */
const DISPLAY_LABELS: Record<Exclude<CuttingProposalDisplayStatus, 'SUPERSEDED'>, { label: string; bg: string; color: string }> = {
  CALCULATING: { label: 'Đang tính', bg: 'var(--bg-eceff1)', color: 'var(--fg-546e7a)' },
  OK: { label: 'Đạt', bg: 'var(--bg-e8f5e9)', color: 'var(--fg-2e7d32)' },
  NEEDS_ACTION: { label: 'Cần xử lý', bg: 'var(--bg-ffebee)', color: 'var(--fg-c62828)' },
  // (30/11/2026) BE có thêm CANCELLED (KHSX huỷ lượt tính) - thiếu khoá này thì renderStatus đọc undefined.
  CANCELLED: { label: 'Đã huỷ', bg: 'var(--surface2)', color: 'var(--text2)' },
}

const ALL_KEY = '__all__'
const fmtDate = (d: string | null) => (d ? new Date(d).toLocaleString('vi-VN') : '—')
/** 0.413 -> "0,41 s" (dấu phẩy thập phân như các số khác, 13/11/2026). */
const fmtSeconds = (s: number) => `${fmtNum(Math.round(s * 100) / 100)} s`
/** "Sắt phi 6zem · Ø19" - cùng cách ghi loại sắt ở Tối ưu cắt sắt / Lệnh SX; thiếu tên thì rơi về mã. */
const materialMain = (l: { materialCode: string; materialName?: string | null; materialSpec?: string | null }) => {
  const n = l.materialName?.trim() || l.materialCode
  const sp = l.materialSpec?.trim()
  return sp ? `${n} · ${sp}` : n
}

/** "Đang tính... (đã chạy X phút)" - thời gian solve dao động rất lớn (đo thật: 4,7 -> hơn 15
 *  phút tuỳ vật tư). Tự đếm bằng interval riêng (không phụ thuộc refetch cha) để số luôn đúng dù
 *  danh sách có tự làm mới hay không - mirror LenhSXPage.tsx::CalculatingBadge. */
function CalculatingBadge({ requestedAt }: { requestedAt: string }) {
  const [, forceTick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => forceTick(n => n + 1), 15000)
    return () => clearInterval(id)
  }, [])
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(requestedAt).getTime()) / 60000))
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 600, color: 'var(--fg-546e7a)', background: 'var(--bg-eceff1)', padding: '2px 8px', borderRadius: 10 }}>
      <Loader2 size={10} className="spin" /> Đang tính... (đã chạy {minutes} phút)
    </span>
  )
}

/** Gọi đúng route retry theo neo của phương án (1 lệnh SX riêng, hoặc cả PI gộp) - xem
 *  cutting-proposals-api.ts. Trước 2026-08-19 chỉ có nhánh productionOrderId, phương án neo PI
 *  gộp bấm "Tính lại" luôn lỗi vì route BE tương ứng chưa tồn tại. */
async function retryProposal(p: CuttingProposal): Promise<CuttingProposal> {
  if (p.productionOrderId) return retryCuttingProposal(p.productionOrderId)
  if (p.productionInvoiceId) return retryCuttingProposalForInvoice(p.productionInvoiceId)
  throw new Error('Phương án không neo vào lệnh sản xuất hay đợt gộp nào (dữ liệu hỏng)')
}

export default function CuttingProposalsPage() {
  const { data, isLoading, error, refetch } = useFetch(() => getCuttingProposals(), [])
  // SUPERSEDED ẩn mặc định - bản cũ đã bị "Tính lại" thay thế, xem DISPLAY_LABELS.
  const items = useMemo(() => (data ?? []).filter(p => p.displayStatus !== 'SUPERSEDED'), [data])

  const [search, setSearch] = useState('')
  const [activeFilter, setActiveFilter] = useState<string>(ALL_KEY)
  const [page, setPage] = useState(1)
  const pageSize = 10

  const [detailId, setDetailId] = useState<string | null>(null)
  const [detail, setDetail] = useState<CuttingProposal | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [expandedLines, setExpandedLines] = useState<Set<string>>(new Set())

  const [retryTarget, setRetryTarget] = useState<CuttingProposal | null>(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  // Điện thoại: thẻ thay bảng 7 cột + panel chi tiết phủ kín màn. Máy tính bảng: bảng cuộn ngang với sàn rộng hơn.
  const isCompact = useIsCompact()
  const isMobile = useIsMobile()

  // Poll có điều kiện: chỉ khi còn dòng đang tính, tự tắt ngay khi hết - tránh request vô ích khi
  // màn hình đứng yên. Mirror LenhSXPage.tsx (đã chạy ổn với cùng bài toán ở màn Lệnh SX).
  const hasCalculating = items.some(p => p.displayStatus === 'CALCULATING')
  // Realtime: BE phát khi solver xong / PI đổi - làm mới ngay. Chỉ poll dự phòng khi MẤT kết nối.
  const rtConnected = useRealtimeStatus() === 'connected'
  useRealtimeRefetch(['cutting-proposals'], refetch)
  useEffect(() => {
    if (!hasCalculating || rtConnected) return
    const id = setInterval(refetch, 20000)
    return () => clearInterval(id)
  }, [hasCalculating, refetch, rtConnected])

  const filterOptions = [
    { key: ALL_KEY, label: 'Tất cả' },
    ...(Object.entries(DISPLAY_LABELS) as [CuttingProposalDisplayStatus, (typeof DISPLAY_LABELS)[keyof typeof DISPLAY_LABELS]][])
      .map(([key, s]) => ({ key, label: s.label, color: s.color, bg: s.bg })),
  ]
  const countFor = (key: string) =>
    key === ALL_KEY ? items.length : items.filter(p => p.displayStatus === key).length

  const filtered = useMemo(() => {
    let list = items
    if (activeFilter !== ALL_KEY) list = list.filter(p => p.displayStatus === activeFilter)
    if (search.trim()) {
      const q = search.trim().toLocaleLowerCase('vi')
      list = list.filter(p =>
        (p.salesOrderCode ?? '').toLocaleLowerCase('vi').includes(q) ||
        p.mfgProductCode.toLocaleLowerCase('vi').includes(q) ||
        (p.mfgProductName ?? '').toLocaleLowerCase('vi').includes(q),
      )
    }
    return list
  }, [items, activeFilter, search])

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const paged = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  const openDetail = async (id: string) => {
    setDetailId(id)
    setDetail(null)
    setDetailError(null)
    setDetailLoading(true)
    setExpandedLines(new Set())
    try {
      setDetail(await getCuttingProposal(id))
    } catch (e) {
      setDetailError(e instanceof Error ? e.message : 'Không thể tải chi tiết')
    } finally {
      setDetailLoading(false)
    }
  }

  const toggleLine = (materialId: string) => {
    setExpandedLines(prev => {
      const next = new Set(prev)
      if (next.has(materialId)) next.delete(materialId)
      else next.add(materialId)
      return next
    })
  }

  const doRetry = async () => {
    if (!retryTarget) return
    setBusy(true)
    setActionError(null)
    try {
      await retryProposal(retryTarget)
      setRetryTarget(null)
      refetch()
    } catch (e: unknown) {
      setActionError(e instanceof Error ? e.message : 'Lỗi tính lại')
    } finally {
      setBusy(false)
    }
  }

  // Dòng khả thi chưa ghi máy = phương án cũ = MC Laser (quy tắc chung ở cutMachine.ts).
  const detailMachine = detail?.source === 'IMPORT'
    ? machineModeLabel(importedMachineMode(detail.lines))
    : machineLabel(linesMachine(detail?.lines))
  // Chi tiết có nhãn máy từng kiểu cắt (MC Tự động / MC Laser theo loại cây): "Máy cắt: MC Laser" bên cạnh dễ bị hiểu là máy thứ hai
  // -> ghi là máy dùng để TÍNH (13/11/2026).
  const detailHasPatternMachines = detail?.lines?.some((l) => l.patterns?.some((pt) => (pt.machineGroups?.length ?? 0) > 0)) ?? false

  const renderBadge = (p: CuttingProposal) => {
    if (p.displayStatus === 'CALCULATING') return <CalculatingBadge requestedAt={p.requestedAt} />
    const s = DISPLAY_LABELS[p.displayStatus as Exclude<CuttingProposalDisplayStatus, 'SUPERSEDED'>]
    // Bảng nhập từ tool không so ngưỡng hao nên không có gì để ghi "Đạt".
    const label = p.source === 'IMPORT' && p.displayStatus === 'OK' ? 'Đã nhập' : s.label
    return <span style={{ ...badge, background: s.bg, color: s.color }}>{label}</span>
  }
  const reasonOf = (p: CuttingProposal) => (p.displayStatus === 'NEEDS_ACTION' ? p.displayReason : null)
  const renderStatus = (p: CuttingProposal) => (
    <div>
      {renderBadge(p)}
      {reasonOf(p) && <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 4, maxWidth: 260 }}>{reasonOf(p)}</div>}
    </div>
  )

  // Xưởng của phương án nhập bảng cắt từ tool thì ERP không tính lại được (BE trả 409).
  const retryBtn = (p: CuttingProposal) => p.cutSource !== 'IMPORT' && (
    <button
      onClick={() => setRetryTarget(p)}
      style={buttonStyle('secondary', 'sm')}
    >
      Tính lại
    </button>
  )

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 'var(--space-2)', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
          <Scissors size={16} color={ACCENT} />
          <h3 style={{ ...cardTitle, margin: 0 }}>Cắt sắt</h3>
          <span style={{ fontSize: 12, color: 'var(--text3)' }}>({filtered.length})</span>
        </div>
        <div style={isMobile ? { flex: '1 1 100%', minWidth: '100%' } : { flex: '0 0 280px' }}>
          <SearchInput value={search} onChange={v => { setSearch(v); setPage(1) }} placeholder="Tìm theo mã PO hoặc SKU..." />
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6, fontSize: 12, color: 'var(--text3)', marginBottom: 'var(--space-4)' }}>
        <Info size={13} style={{ flexShrink: 0, marginTop: 1 }} />
        Xem lại mọi phương án cắt. Phương án &quot;Cần xử lý&quot; thì bấm &quot;Tính lại&quot;.
      </div>

      <div style={{ marginBottom: 'var(--space-4)' }}>
        <FilterPills options={filterOptions} active={activeFilter} onChange={k => { setActiveFilter(k); setPage(1) }} countFor={countFor} />
      </div>

      {isLoading ? (
        <LoadingState />
      ) : error ? (
        <LoadErrorState error={error} onRetry={refetch} />
      ) : filtered.length === 0 ? (
        <EmptyState icon={<Scissors size={28} color={ACCENT} />} message="Chưa có đề xuất cắt sắt nào" />
      ) : isMobile ? (
        <>
          <MobileListCards
            emptyText=""
            items={paged.map(p => ({
              key: p.id,
              onClick: () => void openDetail(p.id),
              title: <span style={{ fontWeight: 600 }}>{p.salesOrderCode ?? '—'}</span>,
              // Lý do để ở chân thẻ: câu dài đặt cạnh nhãn sẽ ép mã đơn còn vài chữ mỗi dòng (26/12/2026).
              badge: renderBadge(p),
              meta: [
                { label: 'SKU / Sản phẩm', value: p.mfgProductName ? `${p.mfgProductCode} — ${p.mfgProductName}` : p.mfgProductCode },
                { label: 'Ngày yêu cầu', value: fmtDate(p.requestedAt) },
                { label: 'Tổng số cây cắt', value: fmtNum(p.totalBarsAll) },
                { label: 'Hao hụt %', value: fmtPct(p.wastePercentage) },
              ],
              footer: p.displayStatus === 'NEEDS_ACTION' ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}>
                  {reasonOf(p) && <div style={{ alignSelf: 'stretch', fontSize: 12.5, color: 'var(--text2)', wordBreak: 'break-word' }}>{reasonOf(p)}</div>}
                  {retryBtn(p)}
                </div>
              ) : undefined,
            }))}
          />
          <div className="card" style={{ padding: 0, marginTop: 8 }}>
            <Pagination page={currentPage} pageSize={pageSize} total={filtered.length} onPageChange={setPage} />
          </div>
        </>
      ) : (
        <div style={tableWrap}>
          <div style={tableScrollBox}>
            <table style={isCompact ? { ...tbl, minWidth: 880 } : tbl}>
              <thead>
                <tr style={stickyHeaderRow}>
                  <th style={th}>Mã PO</th>
                  <th style={th}>SKU / Sản phẩm</th>
                  <th style={th}>Trạng thái</th>
                  <th style={{ ...th, textAlign: 'right' }} title="Tổng số cây cắt, gồm cả cây lẻ có sẵn ở kho Phôi (nếu có) - số cây mua xem trong chi tiết">Tổng số cây cắt</th>
                  <th style={{ ...th, textAlign: 'right' }}>Hao hụt %</th>
                  <th style={th}>Ngày yêu cầu</th>
                  <th style={th}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {paged.map(p => (
                  <tr key={p.id} style={row} onClick={() => void openDetail(p.id)}>
                    <td style={td}>{p.salesOrderCode ?? '—'}</td>
                    <td style={td}>{p.mfgProductName ? `${p.mfgProductCode} — ${p.mfgProductName}` : p.mfgProductCode}</td>
                    <td style={td}>{renderStatus(p)}</td>
                    <td style={{ ...td, textAlign: 'right' }}>{fmtNum(p.totalBarsAll)}</td>
                    <td style={{ ...td, textAlign: 'right' }}>{fmtPct(p.wastePercentage)}</td>
                    <td style={td}>{fmtDate(p.requestedAt)}</td>
                    <td style={td} onClick={e => e.stopPropagation()}>
                      {p.displayStatus === 'NEEDS_ACTION' && retryBtn(p)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ borderTop: '1px solid var(--border)' }}>
            <Pagination page={currentPage} pageSize={pageSize} total={filtered.length} onPageChange={setPage} />
          </div>
        </div>
      )}

      {/* Side panel chi tiết (thay modal giữa màn hình) - danh sách vẫn thấy được bên trái,
          liệt kê từng vật tư (khả thi/không, lý do), mở rộng xem bảng hướng dẫn cắt. */}
      {detailId !== null && (
        <div
          onClick={() => { setDetailId(null); setDetail(null) }}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.35)', zIndex: 1000 }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              // 960 px (13/11/2026, trước 720): bảng 7 cột + dòng bó MC Tự động chật, tên loại sắt xuống 3 dòng.
              position: 'fixed', top: 0, right: 0, height: '100dvh', width: isMobile ? '100vw' : 'min(960px, 92vw)',
              background: 'var(--surface)', boxShadow: '-8px 0 32px rgba(0,0,0,.18)',
              display: 'flex', flexDirection: 'column',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8, padding: isMobile ? '14px 14px 10px' : '20px 24px 12px', borderBottom: '1px solid var(--border)' }}>
              <div style={{ minWidth: 0 }}>
                <h3 style={{ margin: '0 0 4px', fontSize: 16, fontWeight: 700 }}>Chi tiết đề xuất cắt sắt</h3>
                {detail && (
                  <div style={{ fontSize: 12, color: 'var(--text3)' }}>
                    {detail.salesOrderCode ?? '—'} — {detail.mfgProductCode}
                    {detailMachine && <span> · {detail.source === 'IMPORT' ? `Bảng cắt nhập từ tool · ${detailMachine}` : detailHasPatternMachines ? `Tính theo thông số ${detailMachine}` : `Máy cắt: ${detailMachine}`}</span>}
                    {/* Tổng thời gian giải THẬT cộng dồn mọi loại sắt (2026-09-22) - mức tổng quan
                        "ở ngoài", tách bạch với thời gian riêng từng dòng hiện trong bảng bên dưới. */}
                    {detail.totalSolveSeconds != null && (
                      <span> · Tổng thời gian giải: {fmtSeconds(detail.totalSolveSeconds)}</span>
                    )}
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                {detail?.displayStatus === 'NEEDS_ACTION' && retryBtn(detail)}
                <button
                  onClick={() => { setDetailId(null); setDetail(null) }}
                  aria-label="Đóng"
                  style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 4, color: 'var(--text3)', minWidth: isMobile ? 40 : undefined, minHeight: isMobile ? 40 : undefined }}
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: isMobile ? 12 : 24 }}>
        {detailLoading ? (
          <LoadingState />
        ) : detailError ? (
          <LoadErrorState error={detailError} onRetry={() => void openDetail(detailId!)} />
        ) : detail?.displayStatus === 'NEEDS_ACTION' && detail.displayReason ? (
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, background: 'rgba(198,40,40,.08)', border: '1px solid rgba(198,40,40,.3)', borderRadius: 8, padding: '10px 12px', color: 'var(--fg-c62828)', fontSize: 13, marginBottom: 16 }}>
            <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{detail.displayReason}</span>
          </div>
        ) : null}
        {detail?.lines && detail.lines.length > 0 ? (
          <div style={{ ...tableWrap, marginBottom: 0 }}>
            <table style={isCompact ? { ...tbl, minWidth: 760 } : tbl}>
              <thead>
                <tr style={{ background: 'var(--surface2)' }}>
                  {/* Bảng chia cột đều (table-layout fixed) - đặt độ rộng riêng (13/11/2026) để cột Số cây đủ chỗ cho dòng
                      "4 bó + 5 cây cắt tay = 9 lần cắt", cột Vật tư đủ "Tên · Quy cách" trên 1 dòng. */}
                  <th style={{ ...th, width: 36 }}></th>
                  <th style={{ ...th, width: '27%', textAlign: 'left' }}>Vật tư</th>
                  <th style={{ ...th, width: '12%', textAlign: 'left' }}>Khả thi</th>
                  <th style={{ ...th, width: '25%', textAlign: 'right' }}>Số cây</th>
                  <th style={{ ...th, width: '11%', textAlign: 'right' }}>Hao hụt %</th>
                  <th style={{ ...th, width: '14%', textAlign: 'right' }}>Chiều dài</th>
                  <th style={{ ...th, width: '11%', textAlign: 'right' }}>Thời gian</th>
                </tr>
              </thead>
              <tbody>
                {detail.lines.map(l => {
                  const hasGuide = l.patterns && l.patterns.length > 0
                  const expanded = expandedLines.has(l.materialId)
                  const guide = expanded && hasGuide ? buildCuttingGuideTable(l) : null
                  return (
                    <Fragment key={l.materialId}>
                      <tr
                        style={{ ...row, cursor: hasGuide ? 'pointer' : 'default' }}
                        onClick={() => hasGuide && toggleLine(l.materialId)}
                      >
                        <td style={{ ...td, width: 24 }} aria-hidden="true">
                          {hasGuide && (expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />)}
                        </td>
                        <td style={td}>
                          {hasGuide ? (
                            // Nút thật cho bàn phím/trình đọc màn hình; click/Enter nổi bọt lên onClick của hàng nên không cần onClick riêng.
                            <button type="button" aria-expanded={expanded} style={{ padding: 0, border: 'none', background: 'none', color: 'inherit', font: 'inherit', textAlign: 'left', cursor: 'pointer' }}>
                              {materialMain(l)}
                            </button>
                          ) : (
                            <>{materialMain(l)}</>
                          )}
                          {/* "Tên · Quy cách" như các màn cắt sắt khác (13/11/2026); mã xám bên dưới. */}
                          {materialMain(l) !== l.materialCode && <div style={{ fontSize: 11, color: 'var(--text3)' }}>{l.materialCode}</div>}
                          {l.displayReason && (
                            <div style={{ fontSize: 11, color: 'var(--fg-c62828)', marginTop: 4, maxWidth: 320 }}>{l.displayReason}</div>
                          )}
                        </td>
                        <td style={td}>
                          <span style={{ ...badge, background: l.feasible ? 'var(--bg-e8f5e9)' : 'var(--bg-ffebee)', color: l.feasible ? 'var(--fg-2e7d32)' : 'var(--fg-c62828)' }}>
                            {l.feasible ? 'Khả thi' : 'Không khả thi'}
                          </span>
                        </td>
                        <td style={{ ...td, textAlign: 'right' }}>
                          {(() => {
                            // CS2 (review IT 21/11): cây lẻ kho Phôi cắt trước, không phải mua - số chính là cây MUA.
                            const leftover = stockLengthBreakdown(l).filter(e => e.leftover).reduce((s, e) => s + e.bars, 0)
                            if (l.totalBars == null || leftover === 0) return fmtNum(l.totalBars)
                            return (
                              <>
                                {fmtNum(l.totalBars - leftover)}
                                <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 2, whiteSpace: 'nowrap' }}>
                                  cắt {fmtNum(l.totalBars)} cây, {fmtNum(leftover)} cây lẻ có sẵn
                                </div>
                              </>
                            )
                          })()}
                          {/* MC Tự động: nói luôn số bó / cây cắt tay / lần cắt ngay dưới số cây. */}
                          {l.machine === 'tu_dong' && fmtBundleSummary(l.bundleSummary) && (
                            // Cho xuống dòng (13/11/2026): để 1 dòng thì chữ tràn đè sang cột Hao hụt trong khung chi tiết hẹp.
                            <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 2, whiteSpace: 'normal', minWidth: 120 }}>{fmtBundleSummary(l.bundleSummary)}</div>
                          )}
                        </td>
                        <td style={{ ...td, textAlign: 'right' }}>
                          {fmtPct(l.wastePercentage)}
                          {/* Chỉ đích danh dòng đã tiêu tới ngưỡng đặc cách của đợt: một con số
                              xin cho CẢ đợt có thể vô tình bao luôn loại sắt người xin không nghĩ
                              tới, nên phải thấy được tiền sắt chi thêm nằm ở đâu. */}
                          {l.usedWasteOverride && (
                            <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--fg-b45309)', marginTop: 2, whiteSpace: 'nowrap' }}>
                              ⚠ Cao hơn mức mặc định {l.normalWastePctThreshold}%
                            </div>
                          )}
                        </td>
                        <td style={{ ...td, textAlign: 'right' }}>
                          {l.bestStockLengthMm ? fmtMm(l.bestStockLengthMm) : '—'}
                          {/* Cỡ đặt riêng (auto_scan mở lại 2026-08-26) - không phải cây chuẩn NCC
                              bán sẵn, phải nổi bật ngay ở bảng tóm tắt này. */}
                          {l.lengthSource === 'scan' && (
                            <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--fg-e65100)', marginTop: 2 }}>⚠ đặt riêng</div>
                          )}
                          {stockLengthBreakdown(l).filter(e => e.leftover).map(e => (
                            <div key={e.lengthMm} style={{ fontSize: 10, fontWeight: 700, color: 'var(--fg-166534)', marginTop: 2, whiteSpace: 'nowrap' }}>
                              + {fmtBars(e.bars)} lẻ {fmtMm(e.lengthMm)} kho Phôi
                            </div>
                          ))}
                        </td>
                        <td style={{ ...td, textAlign: 'right' }}>
                          {l.solveSeconds != null ? fmtSeconds(l.solveSeconds) : '—'}
                        </td>
                      </tr>
                      {guide && (
                        <tr>
                          <td colSpan={7} style={{ padding: '4px 12px 16px 32px', background: 'var(--surface2)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                              <div style={{ fontSize: 12, color: 'var(--text3)' }}>
                                Tổng khúc thừa (phế liệu): {fmtMm(l.totalWasteMm ?? 0)}
                              </div>
                              {/* stopPropagation trên cả khối - PrintExportButton tự có menu con,
                                  click chọn Excel/PDF bên trong cũng không được để lọt lên tr.onClick
                                  (toggleLine) như nút rời trước đây đã chặn riêng từng cái. */}
                              <div onClick={e => e.stopPropagation()}>
                                <PrintExportButton
                                  label="In"
                                  color={ACCENT}
                                  onExcel={() => exportCuttingGuideExcel(detail.poNumber, l, detail.machineContext?.laserAllowed !== false)}
                                  onPdf={() => printCuttingGuide(detail.poNumber, [l], detail.machineContext?.laserAllowed !== false)}
                                />
                              </div>
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                              {guide.rows.map(r => {
                                const chips = guide.columns
                                  .map((c, i) => ({ size: c, label: guide.columnLabels[i], count: r.counts[i] }))
                                  .filter(c => c.count > 0)
                                return (
                                  <div
                                    key={r.patternIndex}
                                    style={{
                                      border: '1px solid var(--border)', borderRadius: 8, padding: '10px 12px',
                                      background: 'var(--surface)',
                                    }}
                                  >
                                    <div style={{ fontSize: 12, marginBottom: 6 }}>
                                      Thanh <b>{fmtMm(r.stockLengthMm ?? l.bestStockLengthMm)}</b>{r.stockLengthMm != null && r.stockLengthMm !== l.bestStockLengthMm && <span style={{ color: 'var(--fg-166534)', fontWeight: 600 }}> (cây lẻ kho Phôi)</span>} × <b>{fmtNum(r.barCount)} cây</b>
                                      <span style={{ color: 'var(--text3)' }}> · phần thừa {fmtMm(r.wastePerBarMm)}/cây</span>
                                    </div>
                                    {/* Lớp máy của kiểu cắt (13/11/2026): huy hiệu + số cây mỗi nhóm khi kiểu có nhiều nhóm. */}
                                    {r.machineGroups && (
                                      <div style={{ marginBottom: 6 }}>
                                        <PatternMachineCell groups={r.machineGroups} laserAllowed={detail.machineContext?.laserAllowed !== false} splitLaser={isSplitLaserRow(r.bundles, isSplitLine(l, guide.rows.some((x) => x.bundles != null)))} />
                                      </div>
                                    )}
                                    {fmtBundles(r.bundles) && (
                                      <div style={{ fontSize: 12, marginBottom: 6, fontWeight: 600 }}>{fmtBundles(r.bundles)}</div>
                                    )}
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                      {chips.map(c => (
                                        <span
                                          key={c.size}
                                          style={{ fontSize: 12, padding: '3px 9px', borderRadius: 20, background: 'var(--surface2)', border: '1px solid var(--border)' }}
                                        >
                                          {c.label} ×{c.count}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                )
                              })}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : detail?.pendingMaterials && detail.pendingMaterials.length > 0 ? (
          // Đang tính (2026-09-22) - biết TRƯỚC danh sách loại sắt sẽ giải (đọc từ requestParams
          // ghi sớm, xem BE CuttingProposalsService.runSolverAndSave/findOne) dù solver chưa trả
          // lời dòng nào - thay màn trắng trơn cũ, người xem biết ngay đang chờ đúng bao nhiêu loại.
          <div style={{ ...tableWrap, marginBottom: 0 }}>
            <table style={tbl}>
              <thead>
                <tr style={{ background: 'var(--surface2)' }}>
                  <th style={th}>Vật tư</th>
                  <th style={th}>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {detail.pendingMaterials.map(m => (
                  <tr key={m.materialId} style={row}>
                    <td style={td}>{m.materialCode} — {m.materialName}</td>
                    <td style={td}>
                      <span style={{ ...badge, display: 'inline-flex', alignItems: 'center', gap: 4, background: 'var(--bg-eceff1)', color: 'var(--fg-546e7a)' }}>
                        <Loader2 size={10} className="spin" /> Đang tính
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : !detailLoading && !detailError && detail?.displayStatus !== 'NEEDS_ACTION' ? (
          <div style={{ fontSize: 13, color: 'var(--text3)' }}>Chưa có dữ liệu (đang tính).</div>
        ) : null}
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={retryTarget !== null}
        title="Tính lại phương án cắt"
        message={`Gọi lại solver cho ${retryTarget?.salesOrderCode ?? ''} — kết quả cũ (nếu có) sẽ được thay thế bằng phương án mới.`}
        confirmLabel="Tính lại"
        busy={busy}
        error={actionError}
        onConfirm={() => void doRetry()}
        onCancel={() => { setRetryTarget(null); setActionError(null) }}
      />
    </div>
  )
}
