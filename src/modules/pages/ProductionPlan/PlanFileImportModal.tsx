// File Kế hoạch SX của KHSX (09/12/2026, quản lý trả lời 9 câu): hộp xem trước khi tải file Kế hoạch SX đã ký. FE đọc file (planFileReader.ts),
// BE tìm lệnh theo số LSX + kiểm luật (chưa ghi gì); KHSX xem bảng rồi bấm Xác nhận mới ghi. File đã ký nên lệnh Sếp đã duyệt cũng đổi thẳng
// (Sếp nhận thông báo); đóng gói sau hạn giao chỉ cảnh báo; xưởng / số bộ / màu / PO / hạn giao khác phần mềm chỉ báo lệch.
import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Info, Loader2, X } from 'lucide-react'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import { errMsg } from '../../../utils/errors'
import {
  commitPlanFile,
  previewPlanFile,
  type DeadlineSaveResult,
  type PlanFilePreview,
  type PlanFileRow,
  type PlanFileRowKind,
} from '../../../services/deadline-changes-api'
import { TONE_STYLE, fmtDayShort, summarizeSave, type DeadlineTone, type SaveSummary } from './deadlineChange'
import { readPlanWorkbook } from './planFileReader'
import DialogOverlay from '../../../components/DialogOverlay'

const cellHead: React.CSSProperties = { fontSize:11, fontWeight:700, color:'var(--text3)', textTransform:'uppercase', letterSpacing:'0.4px', textAlign:'left', padding:'8px 10px', background:'var(--surface2)', borderBottom:'1px solid var(--border)', whiteSpace:'nowrap', position:'sticky', top:0, zIndex:1 }
const cell: React.CSSProperties = { fontSize:12.5, padding:'8px 10px', borderBottom:'1px solid var(--border)', verticalAlign:'top', color:'var(--text)' }

const ROW_KIND: Record<PlanFileRowKind, { label: string; tone: DeadlineTone }> = {
  APPLY: { label: 'Đổi mốc', tone: 'green' },
  NO_CHANGE: { label: 'Không đổi', tone: 'gray' },
  ERROR: { label: 'Lỗi', tone: 'red' },
  NOT_FOUND: { label: 'Không thấy lệnh', tone: 'red' },
  NO_DATES: { label: 'Không có ngày', tone: 'gray' },
}

type Filter = 'need' | 'apply' | 'error' | 'notFound' | 'mismatch' | 'late' | 'all'
// "Không thấy lệnh" để tab riêng: lúc nhiều lệnh chưa có số LSX trên phần mềm, nhóm này lấn hết tab "Cần xem".
const FILTERS: { key: Filter; label: string; test: (r: PlanFileRow) => boolean }[] = [
  { key: 'need', label: 'Cần xem', test: (r) => r.kind === 'APPLY' || r.kind === 'ERROR' || (r.kind !== 'NOT_FOUND' && (r.mismatches.length > 0 || (r.lateDays ?? 0) > 0)) },
  { key: 'apply', label: 'Đổi mốc', test: (r) => r.kind === 'APPLY' },
  { key: 'error', label: 'Lỗi', test: (r) => r.kind === 'ERROR' },
  { key: 'notFound', label: 'Không thấy lệnh', test: (r) => r.kind === 'NOT_FOUND' },
  { key: 'mismatch', label: 'Lệch', test: (r) => r.mismatches.length > 0 },
  { key: 'late', label: 'Trễ hạn giao', test: (r) => (r.lateDays ?? 0) > 0 },
  { key: 'all', label: 'Tất cả', test: () => true },
]

function Badge({ label, tone }: { label: string; tone: DeadlineTone }) {
  const t = TONE_STYLE[tone]
  return <span style={{ fontSize:11, fontWeight:700, padding:'2px 9px', borderRadius:10, color:t.color, background:t.background, whiteSpace:'nowrap' }}>{label}</span>
}

function Count({ label, value, tone }: { label: string; value: number; tone: DeadlineTone }) {
  const t = TONE_STYLE[tone]
  return (
    <div style={{ flex:'1 1 100px', background:t.background, borderRadius:8, padding:'8px 12px', minWidth:0 }}>
      <div style={{ fontSize:20, fontWeight:800, color:t.color, lineHeight:1.2, fontVariantNumeric:'tabular-nums' }}>{value}</div>
      <div style={{ fontSize:11.5, color:t.color, fontWeight:600 }}>{label}</div>
    </div>
  )
}

/** Nhãn 1 dòng SKU trong dòng file. */
function itemBadge(i: PlanFileRow['items'][number]): { label: string; tone: DeadlineTone } {
  if (i.kind === 'ERROR') return { label: 'Lỗi', tone: 'red' }
  if (i.kind === 'NO_CHANGE') return { label: 'Không đổi', tone: 'gray' }
  return i.approved ? { label: 'Đã duyệt – đổi thẳng', tone: 'blue' } : { label: 'Đổi thẳng', tone: 'green' }
}

/** Tóm tắt sau khi xác nhận (dòng lỗi lúc xem trước không nằm trong commitPayload - nói thêm cho đủ). */
export function summarizePlanFile(res: DeadlineSaveResult, previewSkipped: number): SaveSummary {
  const base = summarizeSave(res)
  const n = res.applied?.length ?? 0
  const k = res.skipped?.length ?? 0
  const parts: string[] = []
  parts.push(n > 0 ? `Đã đổi mốc ${n} SKU theo file Kế hoạch SX, đã báo Sếp.` : 'Không có mốc nào thay đổi.')
  if (k > 0) parts.push(`${k} SKU bị bỏ vì lỗi lúc ghi (mốc vừa bị đổi chỗ khác - xem trước lại).`)
  if (previewSkipped > 0) parts.push(`${previewSkipped} dòng lỗi / không thấy lệnh ở bản xem trước đã bỏ qua.`)
  return { message: parts.join(' '), warnings: base.warnings, tone: k > 0 || previewSkipped > 0 ? 'yellow' : 'green' }
}

export default function PlanFileImportModal({ file, onClose, onCommitted }: {
  file: File
  onClose: () => void
  onCommitted: (summary: SaveSummary, result: DeadlineSaveResult) => void
}) {
  const isMobile = useIsMobile()
  const [preview, setPreview] = useState<PlanFilePreview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [committing, setCommitting] = useState(false)
  const [done, setDone] = useState<SaveSummary | null>(null)
  const [commitError, setCommitError] = useState('')
  const [filter, setFilter] = useState<Filter>('need')

  useEffect(() => {
    let alive = true
    ;(async () => {
      const XLSX = await import('xlsx')
      const input = readPlanWorkbook(XLSX, await file.arrayBuffer(), file.name)
      return previewPlanFile(input)
    })()
      .then((p) => { if (alive) { setPreview(p); setError('') } })
      .catch((e) => { if (alive) setError(errMsg(e, 'Không đọc được file Kế hoạch SX')) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [file])

  const rows = useMemo(() => (preview && Array.isArray(preview.rows) ? preview.rows : []), [preview])
  const counts = preview?.counts
  const writable = preview?.commitPayload?.items?.length ?? 0
  const shown = useMemo(() => rows.filter(FILTERS.find((f) => f.key === filter)!.test), [rows, filter])

  const confirm = async () => {
    if (!preview || committing || writable === 0) return
    setCommitting(true)
    setCommitError('')
    try {
      const res = await commitPlanFile(preview.commitPayload)
      const summary = summarizePlanFile(res, (counts?.error ?? 0) + (counts?.notFound ?? 0))
      setDone(summary)
      onCommitted(summary, res)
    } catch (e) {
      setCommitError(errMsg(e, 'Lỗi ghi mốc từ file Kế hoạch SX'))
    } finally {
      setCommitting(false)
    }
  }

  const close = () => { if (!committing) onClose() }

  return (
    <DialogOverlay onClose={close} innerDialog
      style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.45)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:1100, padding:16 }}>
      <div onClick={e => e.stopPropagation()} role="dialog" aria-label="Xem trước file Kế hoạch SX"
        style={{ background:'var(--surface)', borderRadius:'var(--radius-lg)', padding: isMobile ? 16 : 24, width:1100, maxWidth:'100%', maxHeight:'92dvh', display:'flex', flexDirection:'column', boxShadow:'0 8px 32px rgba(0,0,0,0.22)' }}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:8, marginBottom:10, flexShrink:0 }}>
          <h3 style={{ margin:0, fontSize:16, fontWeight:700, display:'flex', alignItems:'center', gap:8, minWidth:0 }}>
            <FileSpreadsheet size={16} color="var(--fg-1976d2)"/> Xem trước file Kế hoạch SX
          </h3>
          <button onClick={close} disabled={committing} aria-label="Đóng" style={{ padding:4, background:'transparent', border:'none', cursor:'pointer' }}>
            <X size={18} color="var(--text3)"/>
          </button>
        </div>

        <div style={{ fontSize:12.5, color:'var(--text2)', marginBottom:10, flexShrink:0, overflowWrap:'anywhere' }}>
          File: <b>{preview?.fileName ?? file.name}</b>
          {preview && <> · {preview.sheets.map((s) => `${s.name}: ${s.dataRows} dòng`).join(' · ')}</>}
        </div>

        <div style={{ flex:1, minHeight:0, overflowY:'auto', display:'flex', flexDirection:'column', gap:10 }}>
          {loading ? (
            <div style={{ padding:40, textAlign:'center', color:'var(--text3)', display:'flex', alignItems:'center', justifyContent:'center', gap:8 }}>
              <Loader2 size={16} className="spin"/> Đang đọc file và tìm lệnh...
            </div>
          ) : error ? (
            <div role="alert" style={{ padding:'10px 14px', background:'var(--bg-fef2f2)', border:'1px solid var(--fg-fca5a5)', borderRadius:6, fontSize:13, color:'var(--fg-b91c1c)', display:'flex', gap:8, alignItems:'flex-start' }}>
              <AlertTriangle size={15} style={{ flexShrink:0, marginTop:1 }}/> <span style={{ overflowWrap:'anywhere' }}>{error}</span>
            </div>
          ) : preview && counts && (
            <>
              <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
                <Count label={`Đổi mốc (${counts.skuApply} SKU)`} value={counts.apply} tone="green"/>
                <Count label="Lỗi" value={counts.error} tone="red"/>
                <Count label="Không thấy lệnh" value={counts.notFound} tone="red"/>
                <Count label="Trễ hạn giao" value={counts.late} tone="yellow"/>
                <Count label="Không đổi" value={counts.noChange} tone="gray"/>
              </div>

              <div style={{ fontSize:12.5, color:'var(--fg-1d4ed8)', background:'var(--bg-dbeafe)', borderRadius:6, padding:'8px 12px', display:'flex', gap:8, alignItems:'flex-start' }}>
                <Info size={14} style={{ flexShrink:0, marginTop:2 }}/>
                <div>
                  Chỉ đổi <b>ngày mốc</b>. File đã ký nên lệnh Sếp đã duyệt cũng <b>đổi thẳng</b>, không chờ duyệt lại – Sếp nhận thông báo kèm các lệnh trễ hạn giao.
                  Lệnh đã bắt đầu sản xuất hoặc đang chờ Sếp duyệt lại thì bỏ qua. Xưởng, số bộ, màu, PO, hạn giao khác phần mềm chỉ báo <b>lệch</b>.
                  Mốc file không có (Hàn, Sơn, Xuất đan, Chuyền kiểm) tự dời theo mốc trước.
                </div>
              </div>

              {preview.sheets.filter((s) => s.note).map((s) => (
                <div key={s.name} style={{ fontSize:12.5, color:'var(--fg-b45309)' }}>Sheet {s.name}: {s.note}</div>
              ))}
              {counts.wood > 0 && (
                <div style={{ fontSize:12.5, color:'var(--text3)', overflowWrap:'anywhere' }}>
                  Bỏ qua {counts.wood} dòng hàng gỗ (chưa đi trên phần mềm): {preview.woodLenh.join(', ')}
                </div>
              )}
              {counts.noDates > 0 && (
                <div style={{ fontSize:12.5, color:'var(--text3)' }}>{counts.noDates} dòng không có ngày nào – bỏ qua.</div>
              )}
              {(counts.error > 0 || counts.notFound > 0) && (
                <div style={{ fontSize:12.5, color:'var(--fg-b91c1c)' }}>Dòng lỗi / không thấy lệnh sẽ bị bỏ qua – các dòng còn lại vẫn xác nhận được. Sửa file rồi tải lại để cập nhật các dòng đó.</div>
              )}

              <div role="tablist" style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
                {FILTERS.map((f) => {
                  const n = rows.filter(f.test).length
                  const active = filter === f.key
                  return (
                    <button key={f.key} role="tab" aria-selected={active} onClick={() => setFilter(f.key)}
                      style={{ padding:'5px 12px', borderRadius:16, fontSize:12.5, fontWeight:600, cursor:'pointer', border: active ? '1px solid var(--fg-1976d2)' : '1px solid var(--border)', background: active ? 'var(--bg-dbeafe)' : 'var(--surface)', color: active ? 'var(--fg-1d4ed8)' : 'var(--text2)' }}>
                      {f.label} ({n})
                    </button>
                  )
                })}
              </div>

              {shown.length === 0 ? (
                <div style={{ padding:28, textAlign:'center', color:'var(--text3)', fontSize:13, border:'1px dashed var(--border)', borderRadius:8 }}>
                  Không có dòng nào.
                </div>
              ) : (
                <div style={{ overflowX:'auto', border:'1px solid var(--border)', borderRadius:8 }}>
                  <table style={{ width:'100%', minWidth:860, borderCollapse:'collapse' }}>
                    <thead>
                      <tr>
                        <th style={cellHead}>Sheet · dòng</th>
                        <th style={cellHead}>Lệnh trong file</th>
                        <th style={cellHead}>Loại</th>
                        <th style={cellHead}>Dòng SKU · mốc cũ → mới</th>
                        <th style={cellHead}>Lỗi / cảnh báo / lệch</th>
                      </tr>
                    </thead>
                    <tbody>
                      {shown.map((r) => {
                        const kind = ROW_KIND[r.kind] ?? ROW_KIND.NO_CHANGE
                        const bad = r.kind === 'ERROR' || r.kind === 'NOT_FOUND'
                        return (
                          <tr key={`${r.sheet}-${r.rowNumber}`} style={{ background: bad ? 'var(--bg-fef2f2)' : undefined }}>
                            <td style={{ ...cell, whiteSpace:'nowrap', fontVariantNumeric:'tabular-nums', color:'var(--text2)' }}>{r.sheet} · {r.rowNumber}</td>
                            <td style={{ ...cell, fontWeight:700 }}>{r.lenh}</td>
                            <td style={cell}>
                              <div style={{ display:'flex', flexDirection:'column', gap:4, alignItems:'flex-start' }}>
                                <Badge label={kind.label} tone={kind.tone}/>
                                {(r.lateDays ?? 0) > 0 && <Badge label={`Trễ hạn ${r.lateDays} ngày`} tone="yellow"/>}
                              </div>
                            </td>
                            <td style={cell}>
                              {r.items.length === 0 ? <span style={{ color:'var(--text3)' }}>—</span> : r.items.map((i) => {
                                const b = itemBadge(i)
                                return (
                                  <div key={i.itemId} style={{ marginBottom: r.items.length > 1 ? 6 : 0 }}>
                                    <div style={{ display:'flex', gap:6, alignItems:'center', flexWrap:'wrap' }}>
                                      <span style={{ fontWeight:600 }}>{i.lsxCode}</span>
                                      <span style={{ color:'var(--text3)', fontSize:11.5 }}>{i.skuCode}</span>
                                      {!bad && <Badge label={b.label} tone={b.tone}/>}
                                    </div>
                                    {i.changes.map((c) => (
                                      <div key={c.key} style={{ whiteSpace:'nowrap' }}>
                                        <span style={{ color:'var(--text3)' }}>{c.label}: </span>
                                        {fmtDayShort(c.from)} → <b>{fmtDayShort(c.to)}</b>
                                        {c.auto && <span style={{ color:'var(--text3)', fontStyle:'italic' }}> (tự dời)</span>}
                                      </div>
                                    ))}
                                    {i.errors.map((m, k) => <div key={`ie${k}`} style={{ color:'var(--fg-b91c1c)', fontWeight:600 }}>{m}</div>)}
                                    {i.warnings.map((m, k) => <div key={`iw${k}`} style={{ color:'var(--fg-b45309)' }}>{m}</div>)}
                                  </div>
                                )
                              })}
                            </td>
                            <td style={{ ...cell, minWidth:220, overflowWrap:'anywhere' }}>
                              {r.errors.map((m, k) => <div key={`e${k}`} style={{ color:'var(--fg-b91c1c)', fontWeight:600 }}>{m}</div>)}
                              {r.mismatches.map((m, k) => (
                                <div key={`m${k}`} style={{ color:'var(--fg-b45309)' }}>
                                  Lệch {m.field}: file <b>{m.file}</b>, phần mềm <b>{m.erp}</b>
                                </div>
                              ))}
                              {r.notes.map((m, k) => <div key={`n${k}`} style={{ color:'var(--text3)' }}>{m}</div>)}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {done && (
            <div role="status" style={{ padding:'10px 14px', background: done.tone === 'green' ? 'var(--bg-dcfce7)' : 'var(--bg-fef3c7)', borderRadius:6, fontSize:13, color: done.tone === 'green' ? 'var(--fg-2e7d32)' : 'var(--fg-b45309)', display:'flex', gap:8, alignItems:'flex-start' }}>
              <CheckCircle2 size={16} style={{ flexShrink:0, marginTop:1 }}/>
              <div style={{ overflowWrap:'anywhere' }}><b>{done.message}</b></div>
            </div>
          )}
          {commitError && (
            <div role="alert" style={{ padding:'8px 12px', background:'var(--bg-fef2f2)', border:'1px solid var(--fg-fca5a5)', borderRadius:6, fontSize:12.5, color:'var(--fg-b91c1c)', overflowWrap:'anywhere' }}>
              {commitError}
            </div>
          )}
        </div>

        <div style={{ display:'flex', justifyContent:'flex-end', gap:8, marginTop:14, flexShrink:0, flexWrap:'wrap' }}>
          <button onClick={close} disabled={committing}
            style={{ padding:'9px 18px', background:'transparent', border:'1px solid var(--border)', borderRadius:'var(--radius)', fontSize:13, cursor: committing ? 'not-allowed' : 'pointer', color:'var(--text2)' }}>
            {done ? 'Đóng' : 'Huỷ'}
          </button>
          {!done && (
            <button onClick={confirm} disabled={committing || loading || !!error || writable === 0}
              title={writable === 0 && !loading && !error ? 'Không có dòng nào đổi mốc' : undefined}
              style={{ display:'inline-flex', alignItems:'center', gap:6, padding:'9px 20px', background:'var(--module-accent-solid, var(--bg-2563eb))', border:'none', borderRadius:'var(--radius)', fontSize:13, fontWeight:700, color:'#fff',
                cursor: (committing || loading || error || writable === 0) ? 'not-allowed' : 'pointer', opacity: (committing || loading || error || writable === 0) ? 0.5 : 1 }}>
              {committing ? <><Loader2 size={13} className="spin"/> Đang ghi...</> : `Xác nhận đổi mốc${writable > 0 ? ` (${writable} SKU)` : ''}`}
            </button>
          )}
        </div>
      </div>
    </DialogOverlay>
  )
}
