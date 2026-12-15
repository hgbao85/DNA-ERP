'use client'

/**
 * Màn "Tiến độ theo ngày" (02/12/2026): thay bảng Excel các tổ Phôi / Hàn / Sơn chụp gửi Zalo mỗi ngày. Chọn tổ + lệnh, ra bảng
 * mỗi dòng là đoạn (Phôi, theo công đoạn) hoặc mảnh (Hàn / Sơn): Cần | từng ngày tách Sáng / Chiều | Tổng báo | Còn thiếu | %.
 * Chỉ đọc. Nguồn: GET /floor/stage-progress (danh sách lệnh), /floor/stage-progress/:stage/:piId (Cần, Còn thiếu, %: đã trừ lỗi KCS)
 * và /floor/stage-progress/:stage/:piId/daily (số tổ báo theo ngày). Tổ Phôi / Hàn / Sơn chỉ xem tổ mình; QLSX và Giám đốc chọn tổ.
 */

import { useMemo, useState, type CSSProperties } from 'react'
import { Download } from 'lucide-react'
import { floorAdmin, type BeStageDetail, type BeStageDailyBoard, type BeStageProgressRow, type FloorStage } from '../../../services/floor-api'
import { useFetch } from '../../../hooks/useFetch'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import ScrollX from '../../../components/ScrollX'
import { useRealtimeRefetch } from '../../../realtime/hooks'
import LoadingState from '../../../components/LoadingState'
import LoadErrorState from '../../../components/LoadErrorState'
import { useLenhCodeLookup } from '../../../components/LenhCode'
import { QueueWorkshopPicker, useQueueWorkshop } from './queueWorkshop'
import { phoiMaterialsOf, piecesOf } from './piDetailModel'
import { buildDailyBoard, dayLabel, type DailyBoardView, type DailyRowView } from './stageDailyModel'
import { buildDailyWorkbook, dailyFileName } from './stageDailyExport'
import { todayVn } from './floorStats'
import { deadlineText } from './stageOutputModel'
import { btn, input, Notice, STAGE_LABEL } from './qlsxUi'
import { pageTitle, pageSubtitle } from '../../../styles/typography'
import { BossPageHeader, Segmented } from '../Boss/bossUi'

const TOPICS = ['floor', 'steel-issues', 'production-batches', 'qc-reviews'] as const
const STAGES: FloorStage[] = ['PHOI', 'HAN', 'SON']
const fmt = (n: number) => n.toLocaleString('vi-VN')

const NAME_W = 190
const NAME_W_MOBILE = 120
const NUM_W = 56

export default function StageDailyPage({ fixedStage }: { fixedStage: FloorStage | null }) {
  const [pickedStage, setPickedStage] = useState<FloorStage>('PHOI')
  const stage: FloorStage = fixedStage ?? pickedStage
  const [pickedPi, setPickedPi] = useState<string | null>(null)
  const [exportErr, setExportErr] = useState<string | null>(null)

  const ws = useQueueWorkshop()
  // Tài khoản tổ có thể không đọc được danh sách xưởng: khi đó bỏ ô chọn xưởng, để máy chủ tự lọc theo quyền.
  const wsId = ws.error ? null : ws.workshopId
  const ready = !ws.isLoading
  const showPicker = !ws.error && (ws.scoped || ws.list.length > 0)

  // useFetch giữ data cũ khi đổi deps (không bật lại "đang tải") - gắn khoá (tổ + xưởng) vào kết quả để chỉ dùng danh sách
  // ĐÚNG lựa chọn hiện tại (QA 03/12: trước đó đổi tổ thì còn danh sách tổ cũ; mở lần đầu nháy "chưa có lệnh" lúc đang tải).
  const listKey = `${stage}|${wsId ?? ''}`
  const list = useFetch<{ key: string; rows: BeStageProgressRow[] } | null>(
    () => (ready ? floorAdmin.stageProgress(stage, wsId).then((rows) => ({ key: listKey, rows })) : Promise.resolve(null)),
    [listKey, ready],
  )
  const listFresh = ready && !!list.data && list.data.key === listKey
  const rows = useMemo(() => (listFresh && list.data ? list.data.rows : []), [listFresh, list.data])
  const selected = rows.find((r) => r.productionInvoiceId === pickedPi) ?? rows[0] ?? null
  const piId = selected?.productionInvoiceId ?? null

  const detail = useFetch<BeStageDetail | null>(() => (piId ? floorAdmin.stageDetail(stage, piId) : Promise.resolve(null)), [stage, piId])
  const daily = useFetch<BeStageDailyBoard | null>(() => (piId ? floorAdmin.stageDaily(stage, piId) : Promise.resolve(null)), [stage, piId])
  const refetchAll = () => { void list.refetch(); void detail.refetch(); void daily.refetch() }
  useRealtimeRefetch(TOPICS, refetchAll)

  const lookup = useLenhCodeLookup(rows.map((r) => r.code))
  // Chỉ dựng bảng (và cho Xuất Excel) khi số đúng lệnh + đúng tổ đang chọn (QA 03/12): đổi lệnh / tổ thì useFetch còn giữ số
  // cũ tới khi tải xong - trước đây bảng hiện số lệnh cũ và Xuất Excel ra file mang tên lệnh mới chứa số lệnh cũ.
  const board = useMemo<DailyBoardView | null>(() => {
    const d = detail.data
    const b = daily.data
    if (!piId || !d || !b) return null
    if (d.productionInvoiceId !== piId || d.stage !== stage || b.productionInvoiceId !== piId || b.stage !== stage) return null
    return buildDailyBoard(stage as 'PHOI' | 'HAN' | 'SON', b, phoiMaterialsOf(d, null), piecesOf(d, null), d.plans)
  }, [stage, piId, detail.data, daily.data])

  const exportExcel = async () => {
    if (!board || !selected) return
    setExportErr(null)
    try {
      const XLSX = await import('xlsx')
      const today = todayVn()
      const [y, m, d] = today.split('-')
      const code = lookup(selected.code)
      XLSX.writeFile(
        buildDailyWorkbook(XLSX, { lenhCode: code, stageLabel: STAGE_LABEL[stage], exportedOn: `${d}/${m}/${y}`, board }),
        dailyFileName(code, STAGE_LABEL[stage], today),
      )
    } catch (e) {
      setExportErr(e instanceof Error ? e.message : 'Không xuất được file Excel')
    }
  }

  const pickStage = (s: FloorStage) => { setPickedStage(s); setPickedPi(null) }
  const loadError = list.error ?? detail.error ?? daily.error

  return (
    <section aria-label="Tiến độ theo ngày" style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0, maxWidth: '100%' }}>
      {fixedStage ? (
        <div>
          {/* Màn của 1 tổ: giữ tiêu đề hiện cả trên điện thoại vì thanh trên không ghi tên tổ. */}
          <h2 style={{ ...pageTitle, margin: 0 }}>Tiến độ theo ngày · Tổ {STAGE_LABEL[fixedStage]}</h2>
          <div style={pageSubtitle}>Số mỗi tổ báo theo từng ngày, tách buổi sáng (trước 12h) và buổi chiều (từ 12h).</div>
        </div>
      ) : (
        <BossPageHeader title="Tiến độ theo ngày" subtitle="Số mỗi tổ báo theo từng ngày, tách buổi sáng (trước 12h) và buổi chiều (từ 12h)." />
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        {!fixedStage && (
          <Segmented ariaLabel="Chọn tổ" value={stage} onChange={pickStage} items={STAGES.map((s) => ({ key: s, label: STAGE_LABEL[s] }))} />
        )}
        {showPicker && <div style={{ display: 'flex', alignItems: 'center', minHeight: 36 }}><QueueWorkshopPicker ws={ws} /></div>}
        {!list.error && listFresh && rows.length > 0 && (
          <>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, minWidth: 0 }}>
              <span style={{ whiteSpace: 'nowrap' }}>Lệnh</span>
              <select style={{ ...input, width: 'auto', minWidth: 0, minHeight: 36, maxWidth: '100%' }} value={piId ?? ''} onChange={(e) => setPickedPi(e.target.value)} aria-label="Chọn lệnh">
                {rows.map((r) => (
                  <option key={r.productionInvoiceId} value={r.productionInvoiceId}>
                    {[lookup(r.code), `${r.percent}%`, deadlineText(r.deadline)].filter(Boolean).join(' · ')}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" style={{ ...btn('secondary', !board), marginLeft: 'auto' }} disabled={!board} onClick={() => { void exportExcel() }}>
              <Download size={14} aria-hidden /> Xuất Excel
            </button>
          </>
        )}
      </div>

      {list.error ? <LoadErrorState error={list.error} onRetry={refetchAll} />
        : !listFresh ? <LoadingState />
          : rows.length === 0 ? (
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 20, textAlign: 'center', color: 'var(--text3)', fontSize: 13 }}>
              Tổ {STAGE_LABEL[stage]} chưa có lệnh nào để xem.
            </div>
          ) : (
            <>
              {exportErr && <Notice tone="err">{exportErr}</Notice>}
              {loadError ? <LoadErrorState error={loadError} onRetry={refetchAll} />
                : !board ? <LoadingState />
                  : <BoardTable board={board} />}
            </>
          )}
    </section>
  )
}

function BoardTable({ board }: { board: DailyBoardView }) {
  const mobile = useIsMobile()
  const nameW = mobile ? NAME_W_MOBILE : NAME_W
  const cols = 2 + board.days.length * 2 + 3
  const head: CSSProperties = {
    padding: '6px 6px', fontSize: 12, fontWeight: 600, color: 'var(--text2)', background: 'var(--surface2)',
    borderBottom: '1px solid var(--border)', textAlign: 'right', whiteSpace: 'nowrap',
  }
  const sumHead = (
    <>
      <th rowSpan={2} style={{ ...head, minWidth: NUM_W, ...(mobile ? null : { borderLeft: '1px solid var(--border)' }) }}>Tổng báo</th>
      <th rowSpan={2} style={{ ...head, minWidth: NUM_W }}>Còn thiếu</th>
      <th rowSpan={2} style={{ ...head, minWidth: 48 }}>%</th>
    </>
  )
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
      {!board.hasReports && <Notice tone="info">Chưa có lần báo nào trên ERP cho lệnh này.</Notice>}
      {board.groups.length === 0 ? (
        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 20, textAlign: 'center', color: 'var(--text3)', fontSize: 13 }}>
          Lệnh này chưa có dòng nào để hiện.
        </div>
      ) : (
        <ScrollX style={{ maxWidth: '100%', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12 }}>
          <table style={{ borderCollapse: 'separate', borderSpacing: 0, width: 'max-content', minWidth: '100%' }}>
            <thead>
              <tr>
                <th rowSpan={2} style={{ ...head, textAlign: 'left', position: 'sticky', left: 0, zIndex: 2, minWidth: nameW, maxWidth: nameW }}>Tên</th>
                <th rowSpan={2} style={{ ...head, minWidth: NUM_W }}>Cần</th>
                {mobile && sumHead}
                {board.days.map((d) => <th key={d} colSpan={2} style={{ ...head, textAlign: 'center', borderLeft: '1px solid var(--border)', borderBottom: 'none' }}>{dayLabel(d)}</th>)}
                {!mobile && sumHead}
              </tr>
              <tr>
                {board.days.flatMap((d) => [
                  <th key={`${d}-s`} title="Sáng (trước 12h)" style={{ ...head, minWidth: 40, borderLeft: '1px solid var(--border)', fontWeight: 500 }}>S</th>,
                  <th key={`${d}-c`} title="Chiều (từ 12h)" style={{ ...head, minWidth: 40, fontWeight: 500 }}>C</th>,
                ])}
              </tr>
            </thead>
            <tbody>
              {board.groups.map((g) => (
                <GroupRows key={g.id} nameW={nameW} title={g.title} rows={g.rows} totals={g.totals} cols={cols} />
              ))}
            </tbody>
          </table>
        </ScrollX>
      )}
      <div style={{ fontSize: 12, color: 'var(--text2)' }}>
        Ô ngày là số tổ báo (gồm phần KCS chưa chấm, đã trừ lần báo QLSX huỷ). Còn thiếu và % lấy từ chi tiết lệnh, đã trừ lỗi KCS, nên có thể khác Tổng báo.
      </div>
    </div>
  )
}

function GroupRows({ title, rows, totals, cols, nameW }: { nameW: number; title: string; rows: DailyRowView[]; totals: DailyRowView; cols: number }) {
  return (
    <>
      <tr>
        <td colSpan={cols} style={{ padding: 0, background: 'var(--surface2)', borderTop: '1px solid var(--border)' }}>
          <div style={{ position: 'sticky', left: 0, width: 'max-content', padding: '6px 10px', fontSize: 13, fontWeight: 600 }}>{title}</div>
        </td>
      </tr>
      {rows.map((r) => <DataRow key={r.key || r.name} r={r} nameW={nameW} />)}
      <DataRow r={totals} nameW={nameW} total />
    </>
  )
}

function DataRow({ r, nameW, total = false }: { r: DailyRowView; nameW: number; total?: boolean }) {
  const mobile = useIsMobile()
  const bg = total ? 'var(--surface2)' : 'var(--surface)'
  const cell: CSSProperties = {
    padding: '6px 8px', fontSize: 13, textAlign: 'right', borderTop: total ? '1px solid var(--border2)' : '1px solid var(--border)', background: bg,
    fontWeight: total ? 700 : 400, fontVariantNumeric: 'tabular-nums',
  }
  const dayCell = (n: number) => (n !== 0 ? fmt(n) : '')
  const sumCells = (
    <>
      <td style={{ ...cell, fontWeight: 700, ...(mobile ? null : { borderLeft: '1px solid var(--border)' }) }}>{r.total !== 0 ? fmt(r.total) : ''}</td>
      <td style={{ ...cell, fontWeight: 600, color: r.remaining !== null && r.remaining > 0 ? 'var(--amber)' : 'inherit' }}>
        {r.remaining === null ? '—' : fmt(r.remaining)}
      </td>
      <td style={cell}>{r.percent === null ? '—' : `${r.percent}%`}</td>
    </>
  )
  return (
    <tr>
      <td style={{ ...cell, textAlign: 'left', position: 'sticky', left: 0, zIndex: 1, minWidth: nameW, maxWidth: nameW, whiteSpace: 'normal', overflowWrap: 'anywhere', fontSize: nameW < NAME_W ? 12 : 13 }}>
        <div style={{ fontWeight: total ? 700 : 600 }}>{r.name}</div>
        {r.sub && <div style={{ fontSize: 11, color: 'var(--text2)', fontWeight: 400 }}>{r.sub}</div>}
        {r.outOfPlan && <div style={{ fontSize: 11, color: 'var(--text2)', fontWeight: 400 }}>ngoài định mức</div>}
      </td>
      <td style={cell}>{r.required === null ? '—' : fmt(r.required)}</td>
      {mobile && sumCells}
      {r.cells.flatMap((c, i) => [
        <td key={`${i}-s`} style={{ ...cell, borderLeft: '1px solid var(--border)' }}>{dayCell(c.morning)}</td>,
        <td key={`${i}-c`} style={cell}>{dayCell(c.afternoon)}</td>,
      ])}
      {!mobile && sumCells}
    </tr>
  )
}
