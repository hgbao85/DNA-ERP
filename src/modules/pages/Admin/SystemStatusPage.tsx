'use client'
import { useState } from 'react'
import { Activity, Database, HardDrive, RefreshCcw, Send } from 'lucide-react'
import { useFetch } from '../../../hooks/useFetch'
import { useConfirm } from '../../../hooks/useConfirm'
import { getSystemStats, resetSystemData } from '../../../services/api'
import { resendBossDigest } from '../../../services/boss-api'
import { errMsg } from '../../../utils/errors'
import { digestResendText } from '../Boss/bossModel'
import type { SystemStats } from '../../../lib/mock/services/system.service'
import LoadingState from '../../../components/LoadingState'
import LoadErrorState from '../../../components/LoadErrorState'
import { pageTitle, pageSubtitle } from '../../../styles/typography'
import DataHealthSection from './DataHealthSection'

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

// 10/12/2026 (gói màn Sếp, việc 4): đường làm bù cho tin 7 giờ sáng của Giám đốc - Admin bấm gửi lại khi tin không tới / lỗi.
// Gửi lại dựng đủ các mục của hôm nay và thay tin hôm nay (không ra tin thứ 2).
function BossDigestResendSection() {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null)
  const run = async () => {
    setBusy(true)
    setResult(null)
    try {
      const r = await resendBossDigest()
      setResult({ ok: r.sent, text: digestResendText(r) })
    } catch (e) {
      setResult({ ok: false, text: errMsg(e, 'Không gửi lại được tin sáng Giám đốc') })
    } finally {
      setBusy(false)
    }
  }
  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)', padding: '12px 14px', marginBottom: 20 }}>
      <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)', marginBottom: 4 }}>Tin sáng Giám đốc</div>
      <div style={{ fontSize: 12, color: 'var(--text3)', marginBottom: 10 }}>
        Tin 7 giờ sáng tóm tắt việc chờ duyệt, lệnh trễ hạn giao, vật tư tới hạn và các việc để biết. Nếu Giám đốc chưa nhận được tin hôm nay, bấm gửi lại - tin hôm nay được dựng lại đủ nội dung, không ra thêm tin thứ hai.
      </div>
      <button
        type="button"
        onClick={() => void run()}
        disabled={busy}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 36, padding: '0 16px', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 600, color: '#fff', background: 'var(--fg-3949ab)', cursor: busy ? 'not-allowed' : 'pointer', opacity: busy ? 0.6 : 1 }}
      >
        <Send size={14} /> {busy ? 'Đang gửi...' : 'Gửi lại tin sáng Giám đốc'}
      </button>
      {result && (
        <div role="status" style={{ marginTop: 10, fontSize: 13, overflowWrap: 'anywhere', color: result.ok ? 'var(--green)' : 'var(--red)' }}>{result.text}</div>
      )}
    </div>
  )
}

export default function SystemStatusPage() {
  const { data, isLoading, error, refetch } = useFetch<SystemStats>(getSystemStats)
  const { ask, confirmModal } = useConfirm()

  const handleReset = () => {
    ask(
      {
        title: 'Reset dữ liệu demo',
        message: 'Chỉ xoá dữ liệu mẫu còn lưu trong trình duyệt này (chủ yếu nhật ký cũ). Dữ liệu thật trên máy chủ (người dùng, đơn hàng, vật tư, kho...) không bị đụng tới.',
        danger: true,
        confirmLabel: 'Reset dữ liệu',
      },
      async () => {
        await resetSystemData()
        window.location.reload()
      }
    )
  }

  if (isLoading) return <LoadingState />
  if (error || !data) return <LoadErrorState error={error ?? 'Không rõ nguyên nhân'} onRetry={refetch} />

  const totalRecords = data.collectionCounts.reduce((sum, c) => sum + c.count, 0)

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Activity size={18} color="var(--fg-3949ab)" />
        <h2 style={{ ...pageTitle, margin: 0 }}>Tình trạng hệ thống</h2>
      </div>
      <div style={{ ...pageSubtitle, marginBottom: 'var(--space-5)' }}>
        Kiểm tra dữ liệu thật trên máy chủ, và số liệu dữ liệu demo lưu trong trình duyệt.
      </div>

      <DataHealthSection />

      <BossDigestResendSection />

      {/* Phần dưới là dữ liệu MOCK trong localStorage (màn có từ thời chưa có backend) - KHÔNG phải dữ liệu máy chủ ở trên. */}
      <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)', marginBottom: 4 }}>Dữ liệu demo trong trình duyệt</div>
      <div style={{ fontSize: 12, color: 'var(--text3)', marginBottom: 10 }}>
        Dữ liệu mock lưu trong localStorage của trình duyệt này, không phải dữ liệu trên máy chủ.
      </div>

      <div style={{ display: 'flex', gap: 14, marginBottom: 20, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 160, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: '16px 18px' }}>
          <div style={{ color: 'var(--fg-3949ab)', marginBottom: 10 }}><Database size={18} /></div>
          <div style={{ fontSize: 24, fontWeight: 700 }}>{totalRecords.toLocaleString('vi-VN')}</div>
          <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 2 }}>Tổng bản ghi ({data.collectionCounts.length} collection)</div>
        </div>
        <div style={{ flex: 1, minWidth: 160, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: '16px 18px' }}>
          <div style={{ color: 'var(--fg-3949ab)', marginBottom: 10 }}><HardDrive size={18} /></div>
          <div style={{ fontSize: 24, fontWeight: 700 }}>{formatBytes(data.storageBytes)}</div>
          <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 2 }}>Dung lượng localStorage</div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 20, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div style={{ flex: 2, minWidth: 'min(320px, 100%)' }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text2)', marginBottom: 10 }}>Số bản ghi theo collection</div>
          <div style={{ border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)', maxHeight: 420, overflowY: 'auto' }}>
            {data.collectionCounts.map((c, i) => (
              <div
                key={c.key}
                style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 14px', fontSize: 13, borderTop: i === 0 ? undefined : '1px solid var(--border)' }}
              >
                <span style={{ color: 'var(--text2)' }}>{c.key}</span>
                <span style={{ fontWeight: 600 }}>{c.count}</span>
              </div>
            ))}
          </div>
          <button onClick={() => refetch()} style={{ marginTop: 10, display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text2)', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 8, padding: '6px 12px', cursor: 'pointer' }}>
            <RefreshCcw size={12} /> Làm mới
          </button>
        </div>

        <div style={{ flex: 1, minWidth: 260 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--fg-c62828)', marginBottom: 10 }}>Vùng nguy hiểm</div>
          <div style={{ border: '1px solid var(--fg-f5c6cb)', borderRadius: 10, background: 'var(--red-bg)', padding: 16 }}>
            <div style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 12 }}>
              Xóa toàn bộ dữ liệu demo hiện có trong trình duyệt này và khôi phục lại dữ liệu gốc ban đầu.
            </div>
            <button
              onClick={handleReset}
              style={{ padding: '8px 16px', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 600, color: '#fff', background: 'var(--bg-c62828)', cursor: 'pointer' }}
            >
              Reset dữ liệu demo
            </button>
          </div>
        </div>
      </div>

      {confirmModal}
    </div>
  )
}
