'use client'

/**
 * Hộp chi tiết 1 thông báo (16/12/2026, người dùng: "phần thông báo thì chỉ để ngắn gọn thôi, rồi click vào thì mới mở ra chi tiết";
 * rồi "tối ưu UI chỗ này… nhìn còn không muốn đọc nữa chứ nói gì công nhân").
 * Ô nổi, danh sách chuông và trang "Xem tất cả" chỉ hiện tiêu đề + 2-3 dòng; bấm 1 thông báo mở hộp này:
 *  - tin gom theo lệnh ("GP-1 (còn 3 ngày tới hạn chót): Băng keo còn thiếu 121,86 Cuộn, …") → mỗi lệnh 1 khối: mã lệnh + nhãn hạn
 *    (đỏ quá hạn / cam còn N ngày) + số mục; bảng 2 cột tên | số còn thiếu (hoặc trạng thái); dài thì hiện 8 dòng + "Xem thêm";
 *  - câu thường → đoạn chữ;
 *  - nút "Mở màn liên quan" (trước đây bấm là nhảy thẳng sang màn) và "Đã xử lý" nếu tin cho đóng tay.
 */
import { useEffect, useRef, useState } from 'react'
import { X, Info, CheckCircle2, AlertTriangle, AlertCircle, ArrowRight, ChevronDown } from 'lucide-react'
import type { Notification } from '../types/admin'
import { useIsMobile } from '../hooks/useMediaQuery'
import { errMsg } from '../utils/errors'
import Button from './ui/Button'
import {
  messageTone,
  notificationMessageBlocks,
  parseMessageHead,
  parseMessageRow,
  type MessageTone,
  type NotificationMessageBlock,
} from '../utils/notificationMessage'

const SEVERITY_STYLE: Record<string, { color: string; Icon: typeof Info }> = {
  INFO: { color: 'var(--text3)', Icon: Info },
  SUCCESS: { color: 'var(--fg-2e7d32)', Icon: CheckCircle2 },
  WARNING: { color: 'var(--fg-e65100)', Icon: AlertTriangle },
  CRITICAL: { color: 'var(--fg-c62828)', Icon: AlertCircle },
}

const CATEGORY_LABEL: Record<string, string> = {
  ANNOUNCEMENT: 'Thông báo chung',
  ACTION_REQUIRED: 'Cần xử lý',
  RESULT: 'Kết quả',
  ALERT: 'Cảnh báo',
  INFO: 'Thông tin',
}

const TONE: Record<MessageTone, { color: string; background: string; border: string }> = {
  red: { color: 'var(--fg-b91c1c)', background: 'var(--bg-fef2f2)', border: 'var(--fg-fecaca)' },
  amber: { color: 'var(--fg-c2410c)', background: 'var(--bg-fff3e0)', border: 'transparent' },
  neutral: { color: 'var(--text2)', background: 'var(--surface2)', border: 'transparent' },
}

/** Số dòng hiện sẵn mỗi khối; dư từ MIN_HIDDEN dòng trở lên mới gập + nút "Xem thêm" (không bắt bấm để xem 1-2 dòng). */
const ROWS_SHOWN = 8
const MIN_HIDDEN = 3

const p2 = (n: number) => String(n).padStart(2, '0')
function fmtDateTime(iso: string): string {
  const d = new Date(iso)
  return `${p2(d.getHours())}:${p2(d.getMinutes())} ${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()}`
}

function Chip({ text }: { text: string }) {
  const t = TONE[messageTone(text)]
  return (
    <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: 999, fontSize: 12, fontWeight: 600, lineHeight: 1.4, color: t.color, background: t.background, border: `1px solid ${t.border}`, whiteSpace: 'nowrap' }}>
      {text}
    </span>
  )
}

/** 1 khối "lệnh: mục, mục…" → tiêu đề + bảng 2 cột. */
function Group({ block }: { block: NotificationMessageBlock }) {
  const [expanded, setExpanded] = useState(false)
  const { title, status } = parseMessageHead(block.head)
  const rows = block.items.map(parseMessageRow)
  const allShortage = rows.every((r) => r.kind === 'shortage')
  const noun = allShortage ? 'vật tư' : 'mục'
  const shown = expanded || rows.length < ROWS_SHOWN + MIN_HIDDEN ? rows : rows.slice(0, ROWS_SHOWN)
  const rest = rows.length - shown.length
  return (
    // flexShrink 0: thân hộp là cột flex có cuộn - không có thì khối (overflow hidden) bị ép thấp, cắt mất dòng (thấy ở 375 px).
    <section style={{ flexShrink: 0, border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: '9px 12px', background: 'var(--surface2)' }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>{title}</span>
        {status && <Chip text={status} />}
        <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--text2)', whiteSpace: 'nowrap' }}>{rows.length} {noun}</span>
      </div>
      {allShortage && (
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '6px 12px 4px', fontSize: 11.5, fontWeight: 600, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: 0.3 }}>
          <span>Vật tư</span>
          <span>Còn thiếu</span>
        </div>
      )}
      <div>
        {shown.map((r, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, padding: '7px 12px', borderTop: i === 0 && !allShortage ? 'none' : '1px solid var(--border)', fontSize: 13.5, lineHeight: 1.4 }}>
            <span style={{ flex: 1, minWidth: 0, color: 'var(--text)', overflowWrap: 'anywhere' }}>{r.label}</span>
            {r.value && (
              <span style={{ flexShrink: 0, maxWidth: '45%', textAlign: 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: r.kind === 'status' ? TONE[messageTone(r.value)].color : 'var(--text)' }}>
                {r.value}
              </span>
            )}
          </div>
        ))}
        {rest > 0 && (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, width: '100%', minHeight: 40, padding: '8px 12px', fontSize: 13, fontWeight: 600, color: 'var(--module-accent, var(--blue))', background: 'transparent', border: 'none', borderTop: '1px solid var(--border)', cursor: 'pointer' }}
          >
            <ChevronDown size={15} /> Xem thêm {rest} {noun}
          </button>
        )}
      </div>
    </section>
  )
}

export default function NotificationDetailDialog({ n, onClose, onOpenScreen, onResolve }: {
  n: Notification
  onClose: () => void
  /** Có màn để mở (link tới được với vai trò này) thì truyền - hiện nút "Mở màn liên quan". */
  onOpenScreen?: () => void
  /** Tin cho đóng tay (manualResolvable, chưa xử lý) thì truyền - hiện nút "Đã xử lý". */
  onResolve?: () => Promise<void>
}) {
  const isMobile = useIsMobile()
  const cardRef = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const { color, Icon } = SEVERITY_STYLE[n.severity] ?? SEVERITY_STYLE.INFO
  const blocks = notificationMessageBlocks(n.message)

  useEffect(() => {
    cardRef.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); onClose() } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const resolve = async () => {
    if (!onResolve) return
    setBusy(true); setErr(null)
    try { await onResolve() } catch (e) { setErr(errMsg(e, 'Không đóng được thông báo')) } finally { setBusy(false) }
  }

  const size = isMobile ? 'lg' : 'md'
  return (
    // Cao hơn panel chuông (1200), ô nổi (1300) và trang "Xem tất cả" (1400) - hộp mở từ cả 3 chỗ.
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 1450, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: isMobile ? 'flex-end' : 'center', justifyContent: 'center', padding: isMobile ? 0 : 16 }}>
      <div
        ref={cardRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="notif-detail-title"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: isMobile ? '100%' : 'min(560px, 100%)', maxHeight: isMobile ? '88vh' : 'min(82vh, 720px)',
          display: 'flex', flexDirection: 'column', background: 'var(--surface)', color: 'var(--text)',
          border: '1px solid var(--border)', borderRadius: isMobile ? '14px 14px 0 0' : 12,
          boxShadow: '0 12px 40px rgba(0,0,0,.3)', outline: 'none', overflow: 'hidden',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '14px 12px 12px 16px', borderBottom: '1px solid var(--border)' }}>
          <Icon size={20} color={color} style={{ flexShrink: 0, marginTop: 2 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 12, color: 'var(--text2)' }}>
              <span style={{ fontWeight: 700, color }}>{CATEGORY_LABEL[n.category] ?? n.category}</span>
              <span>{fmtDateTime(n.createdAt)}</span>
              {n.isResolved && <span style={{ color: 'var(--fg-2e7d32)', fontWeight: 600 }}>· Đã xử lý</span>}
            </div>
            <h2 id="notif-detail-title" style={{ margin: '4px 0 0', fontSize: 17, fontWeight: 700, lineHeight: 1.35, overflowWrap: 'anywhere' }}>{n.title}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" style={{ width: 40, height: 40, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, background: 'none', border: 'none', borderRadius: 8, cursor: 'pointer' }}>
            <X size={20} color="var(--text3)" />
          </button>
        </div>

        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '14px 16px 16px', display: 'flex', flexDirection: 'column', gap: 12, fontSize: 14, lineHeight: 1.55, overflowWrap: 'anywhere' }}>
          {blocks.length === 0 && <div style={{ color: 'var(--text3)' }}>Không có nội dung thêm.</div>}
          {blocks.map((b, i) =>
            b.items.length > 0
              ? <Group key={i} block={b} />
              : <p key={i} style={{ flexShrink: 0, margin: 0, color: 'var(--text)', whiteSpace: 'pre-line' }}>{b.head}</p>,
          )}
          {!onOpenScreen && n.link && (
            <div style={{ fontSize: 12.5, color: 'var(--text3)' }}>Thông báo này trỏ tới màn của phân hệ khác, vai trò của bạn chỉ xem được tin.</div>
          )}
          {err && <div role="alert" style={{ fontSize: 12.5, color: 'var(--fg-c62828)' }}>{err}</div>}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8, padding: isMobile ? '10px 16px 16px' : '12px 16px 14px', borderTop: '1px solid var(--border)' }}>
          {onResolve && !n.isResolved && (
            <Button size={size} disabled={busy} onClick={resolve} title="Đánh dấu đã xử lý xong việc này (việc làm ngoài phần mềm)" style={isMobile ? { flex: 1 } : undefined}>
              {busy ? 'Đang lưu...' : 'Đã xử lý'}
            </Button>
          )}
          <Button size={size} onClick={onClose} style={isMobile ? { flex: 1 } : undefined}>Đóng</Button>
          {onOpenScreen && (
            <Button size={size} variant="primary" icon={<ArrowRight size={15} />} onClick={onOpenScreen} style={isMobile ? { flex: '1 1 100%' } : undefined}>
              Mở màn liên quan
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
