'use client'
import { useState, type CSSProperties } from 'react'
import { ChevronDown, ChevronRight, Play, ShieldCheck } from 'lucide-react'
import { useFetch } from '../../../hooks/useFetch'
import {
  getDataHealthReport,
  runDataHealth,
  type DataHealthCheck,
  type DataHealthReport,
  type DataHealthSeverity,
} from '../../../services/data-health-api'
import LoadingState from '../../../components/LoadingState'
import LoadErrorState from '../../../components/LoadErrorState'
import { buttonStyle } from '../../../components/ui/Button'
import { Chip, wrapText, type Tone } from '../Boss/bossUi'

// "Kiểm tra dữ liệu" (2026-10-28, changelog BE 2026-09-25 mục 32.19-32.20): kết quả các phép kiểm CHỈ ĐỌC mà BE tự chạy mỗi
// ngày 1 lần (hẹn giờ trong app - lần đầu máy chủ chạy trong ngày, từ 32.24 thay lịch GitHub Actions) hoặc khi Admin bấm "Kiểm ngay". Bảng chi tiết dựng theo `columns` BE trả về - thêm phép kiểm mới ở BE
// không phải sửa FE.

// H-07 (11/12/2026): chip mức chỉ tô màu khi phép kiểm CÓ vấn đề; phép kiểm Ổn / Chưa kiểm thì chip mức trung tính.
const SEVERITY_META: Record<DataHealthSeverity, { label: string; tone: Tone }> = {
  HIGH: { label: 'Cao', tone: 'danger' },
  MEDIUM: { label: 'Trung bình', tone: 'warn' },
  LOW: { label: 'Thấp', tone: 'neutral' },
}

/** Thứ tự hiện: có vấn đề / lỗi trước (nhiều dòng mới lên đầu), rồi Chưa kiểm, cuối cùng Ổn. */
function checkRank(c: DataHealthCheck): number {
  if (c.lastCount === -1 || c.findings.length > 0) return 0
  if (c.lastCount === null) return 1
  return 2
}
function sortChecks(checks: DataHealthCheck[]): DataHealthCheck[] {
  const newOf = (c: DataHealthCheck) => c.findings.filter(f => f.isNew).length
  return checks
    .map((c, i) => ({ c, i }))
    .sort((a, b) => checkRank(a.c) - checkRank(b.c) || newOf(b.c) - newOf(a.c) || a.i - b.i)
    .map(x => x.c)
}

function formatDateTime(iso: string): string {
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getHours())}:${p(d.getMinutes())} ${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`
}

// Mã tổ máy chủ trả thô -> chữ người dùng.
const CELL_TEXT: Record<string, string> = { CHUYEN_KIEM: 'Chuyền kiểm', DONG_GOI: 'Đóng gói' }

function formatCell(v: string | number | boolean | null | undefined): string {
  if (v === null || v === undefined || v === '') return '—'
  if (typeof v === 'number') return v.toLocaleString('vi-VN')
  if (typeof v === 'boolean') return v ? 'Có' : 'Không'
  return CELL_TEXT[v] ?? v
}

const chip = (color: string, bg: string): CSSProperties => ({
  display: 'inline-flex', alignItems: 'center', padding: '2px 8px', borderRadius: 20, fontSize: 11, fontWeight: 700,
  color, background: bg, whiteSpace: 'nowrap',
})

function CheckCard({ check, open, onToggle }: { check: DataHealthCheck; open: boolean; onToggle: () => void }) {
  const sev = SEVERITY_META[check.severity]
  const count = check.findings.length
  const newCount = check.findings.filter(f => f.isNew).length
  const failed = check.lastCount === -1
  const sevTone: Tone = failed || count > 0 ? sev.tone : 'neutral'
  return (
    <div style={{ borderBottom: '1px solid var(--border)' }}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', minHeight: 44, background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left' }}
      >
        <span style={{ flexShrink: 0, display: 'inline-flex' }}>{open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</span>
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)', ...wrapText }}>{check.title}</span>
          <Chip tone={sevTone}>{sev.label}</Chip>
        </span>
        <span style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          {failed ? (
            <Chip tone="danger">Lỗi khi kiểm</Chip>
          ) : check.lastCount === null ? (
            <span style={{ ...chip('var(--text2)', 'transparent'), border: '1px dashed var(--border)', fontWeight: 500 }}>Chưa kiểm</span>
          ) : count === 0 ? (
            <Chip tone="ok">Ổn</Chip>
          ) : (
            <>
              {newCount > 0 && <Chip tone="danger">{newCount} mới</Chip>}
              <Chip tone="warn">{count} dòng</Chip>
            </>
          )}
        </span>
      </button>
      {open && (
        <div style={{ padding: '0 14px 12px 36px', fontSize: 12, color: 'var(--text2)' }}>
          <div style={{ marginBottom: 4 }}>{check.description}</div>
          <div style={{ marginBottom: count > 0 ? 10 : 0 }}><b>Cách xử lý:</b> {check.hint}</div>
          {count > 0 && (
            <div style={{ overflowX: 'auto', maxHeight: 360, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 8 }}>
              <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 12 }}>
                <thead>
                  <tr style={{ background: 'var(--surface2)', position: 'sticky', top: 0 }}>
                    {check.columns.map(c => (
                      <th key={c.key} style={{ textAlign: 'left', padding: '6px 10px', fontWeight: 600, whiteSpace: 'nowrap' }}>{c.label}</th>
                    ))}
                    <th style={{ textAlign: 'left', padding: '6px 10px', fontWeight: 600, whiteSpace: 'nowrap' }}>Thấy từ</th>
                  </tr>
                </thead>
                <tbody>
                  {check.findings.map(f => (
                    <tr key={f.id} style={{ borderTop: '1px solid var(--border)', background: f.isNew ? 'var(--red-bg)' : undefined }}>
                      {check.columns.map(c => (
                        <td key={c.key} style={{ padding: '6px 10px', whiteSpace: 'nowrap', color: 'var(--text)' }}>{formatCell(f.detail[c.key])}</td>
                      ))}
                      <td style={{ padding: '6px 10px', whiteSpace: 'nowrap' }}>
                        {formatDateTime(f.firstSeenAt)}{f.isNew && <span style={{ ...chip('var(--red)', 'transparent'), padding: '0 0 0 6px' }}>mới</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {check.truncated && (
            <div style={{ marginTop: 6, color: 'var(--amber)' }}>Lần kiểm gần nhất chạm trần số dòng - chỉ hiện phần đầu.</div>
          )}
        </div>
      )}
    </div>
  )
}

export default function DataHealthSection() {
  const { data, isLoading, error, refetch } = useFetch<DataHealthReport>(getDataHealthReport)
  const [report, setReport] = useState<DataHealthReport | null>(null)
  const [running, setRunning] = useState(false)
  const [runError, setRunError] = useState<string | null>(null)
  // Mặc định mở các phép kiểm có dòng MỚI - người xem thấy ngay cái vừa phát sinh, phần cũ gọn lại.
  const [toggled, setToggled] = useState<Record<string, boolean>>({})

  const current = report ?? data

  const handleRun = async () => {
    setRunning(true)
    setRunError(null)
    try {
      setReport(await runDataHealth())
      setToggled({})
    } catch (e) {
      setRunError(e instanceof Error ? e.message : 'Không kiểm được')
    } finally {
      setRunning(false)
    }
  }

  return (
    <div style={{ marginBottom: 'var(--space-5)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
        <ShieldCheck size={16} color="var(--module-accent, var(--blue))" />
        <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)', flex: 1 }}>Kiểm tra dữ liệu</span>
        <button
          type="button"
          onClick={handleRun}
          disabled={running}
          style={{ ...buttonStyle('primary', 'md'), cursor: running ? 'default' : 'pointer', opacity: running ? 0.7 : 1 }}
        >
          <Play size={12} /> {running ? 'Đang kiểm...' : 'Kiểm ngay'}
        </button>
      </div>
      <div style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 10 }}>
        Hệ thống tự kiểm tồn kho, hàng đang giữ, mốc thời gian, người mua phụ trách vật tư, công nhân và máy chưa gắn xưởng mỗi ngày 1 lần (chỉ đọc, không sửa gì). Có dòng bất thường mới hoặc phép kiểm bị lỗi thì Admin nhận thông báo.
      </div>

      {isLoading && !current ? (
        <LoadingState />
      ) : error && !current ? (
        <LoadErrorState error={error} onRetry={refetch} />
      ) : current ? (
        <>
          <div style={{ fontSize: 13, color: 'var(--text2)', marginBottom: 10 }}>
            {current.lastRun ? (
              <>
                Lần kiểm gần nhất: <b>{formatDateTime(current.lastRun.startedAt)}</b>{' '}
                ({current.lastRun.trigger === 'CRON' ? 'lịch tự chạy' : 'Admin bấm Kiểm ngay'})
                {' · '}
                {current.totalOpen === 0 ? (
                  <span style={{ color: 'var(--green)', fontWeight: 600 }}>không có bất thường</span>
                ) : (
                  <>
                    <b>{current.totalOpen}</b> dòng bất thường
                    {current.newCount > 0 && <>, trong đó <b style={{ color: 'var(--red)' }}>{current.newCount} mới</b></>}
                  </>
                )}
              </>
            ) : (
              'Chưa kiểm lần nào - bấm "Kiểm ngay".'
            )}
          </div>
          {runError && (
            <div style={{ fontSize: 12, color: 'var(--red)', background: 'var(--red-bg)', borderRadius: 8, padding: '8px 12px', marginBottom: 10 }}>{runError}</div>
          )}
          {current.pendingRun && (
            // Lần mới hơn chưa xong: số trong các thẻ vẫn là của lần đã xong ở trên (BE 32.27 - trước đây lần dở làm mọi thẻ "Chưa kiểm").
            current.pendingRun.error ? (
              <div style={{ fontSize: 12, color: 'var(--red)', background: 'var(--red-bg)', borderRadius: 8, padding: '8px 12px', marginBottom: 10, whiteSpace: 'pre-wrap' }}>
                Lần kiểm lúc {formatDateTime(current.pendingRun.startedAt)} dừng giữa chừng (báo kỹ thuật) - đang hiện kết quả lần trước:{'\n'}
                {current.pendingRun.error}
              </div>
            ) : (
              <div style={{ fontSize: 12, color: 'var(--amber)', background: 'var(--amber-bg)', borderRadius: 8, padding: '8px 12px', marginBottom: 10 }}>
                Đang có lần kiểm chạy từ {formatDateTime(current.pendingRun.startedAt)} - đang hiện kết quả lần trước.
              </div>
            )
          )}
          {current.lastRun?.error && (
            <div style={{ fontSize: 12, color: 'var(--red)', background: 'var(--red-bg)', borderRadius: 8, padding: '8px 12px', marginBottom: 10, whiteSpace: 'pre-wrap' }}>
              Có phép kiểm bị lỗi ở lần kiểm gần nhất (báo kỹ thuật):{'\n'}{current.lastRun.error}
            </div>
          )}
          <div style={{ border: '1px solid var(--border)', borderRadius: 12, background: 'var(--surface)', overflow: 'hidden' }}>
            {sortChecks(current.checks).map(c => {
              const open = toggled[c.code] ?? c.findings.some(f => f.isNew)
              return (
                <CheckCard key={c.code} check={c} open={open} onToggle={() => setToggled(t => ({ ...t, [c.code]: !open }))} />
              )
            })}
          </div>
        </>
      ) : null}
    </div>
  )
}
