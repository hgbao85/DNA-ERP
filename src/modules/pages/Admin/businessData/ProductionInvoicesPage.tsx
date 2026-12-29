'use client'
import { useState } from 'react'
import { Factory } from 'lucide-react'
import { getProductionInvoices, recomputeNonSteelPurchase } from '../../../../services/api'
import { errMsg } from '../../../../utils/errors'
import type { CutReimport } from '../../../../services/production-invoices-api'
import { Chip, type Tone } from '../../Boss/bossUi'
import { CutReimportBadge } from '../../ProductionPlan/CutReimportNotice'
import { buttonStyle } from '../../../../components/ui/Button'
import AdminReadOnlyList, { type AdminReadOnlyListConfig } from '../shared/AdminReadOnlyList'
import { pickRetryItem, type RetryItem } from './retryPurchaseModel'

interface ProductionInvoice {
  id: string
  code: string
  displayCode?: string
  deadline?: string
  status: string
  exportOrder?: { poNumber: string }
  items?: RetryItem[]
  cutReimport?: CutReimport | null
}

const STATUS_LABEL: Record<string, string> = {
  PLANNING: 'Lên kế hoạch',
  PRODUCING: 'Đang sản xuất',
  DONE: 'Hoàn thành',
  CANCELLED: 'Đã huỷ',
}

// Chỉ đổi cách trình bày: chip theo nghĩa (xong = xanh, đang sản xuất = xanh dương), chữ nhãn giữ nguyên.
const STATUS_TONE: Record<string, Tone> = { PLANNING: 'neutral', PRODUCING: 'info', DONE: 'ok', CANCELLED: 'neutral' }

const fmtDate = (d?: string) => d ? new Date(d).toLocaleDateString('vi-VN') : '—'

/**
 * 10/11/2026: sau khi Sếp duyệt, bước tự tạo dòng mua ngoài sắt (vật tư tiêu hao, pat, chân nhôm) từng có thể lỗi im lặng
 * (transaction quá giờ) -> lệnh không có dòng mua nào. Admin bấm "Tạo lại" để chạy lại cho cả lệnh (không tạo dòng trùng).
 * Tìm lệnh đã dính lỗi: prisma/sql/tim-lenh-thieu-dong-mua-ngoai-sat.sql (BE).
 * 26/12/2026: lệnh đã huỷ cũng có nút - làm bù bước đóng dòng mua và nhả hàng đang giữ (cùng route, BE rẽ nhánh theo trạng thái).
 */
function RecomputeNonSteelButton({ pi }: { pi: ProductionInvoice }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const cancelled = pi.status === 'CANCELLED'
  const item = pickRetryItem(pi.status, pi.items ?? [])
  if (!item) return <span style={{ color: 'var(--text3)' }}>—</span>

  const run = async () => {
    setBusy(true); setMsg(null)
    try {
      await recomputeNonSteelPurchase(pi.id, item.id)
      // Lệnh cần bảng cắt mới mà xưởng để ERP tự tính: máy tính sau khi trả lời, xong hay không thì có tin báo.
      const done = pi.cutReimport?.source === 'SOLVER' ? 'ERP đang tính lại bảng cắt' : 'Đã tạo lại'
      setMsg({ ok: true, text: cancelled ? 'Đã đóng' : done })
    } catch (e) {
      setMsg({ ok: false, text: errMsg(e, cancelled ? 'Không đóng được' : 'Không tạo lại được') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
      <button onClick={e => { e.stopPropagation(); void run() }} disabled={busy}
        title={cancelled
          ? 'Chạy lại bước đóng dòng mua và nhả hàng đang giữ của lệnh đã huỷ, bấm nhiều lần không sao'
          : 'Chạy lại bước sau khi Sếp duyệt cho cả lệnh: duyệt phương án cắt tính trước (nếu còn chưa duyệt) + tạo dòng mua vật tư tiêu hao, pat, chân nhôm - không tạo dòng trùng'}
        // Cột hẹp: chữ nút dài thì xuống dòng, không để bị cắt ở mép bảng.
        style={{ ...buttonStyle('secondary', 'sm', busy), whiteSpace: 'normal', padding: '5px 10px', textAlign: 'left' }}>
        {cancelled ? (busy ? 'Đang đóng…' : 'Đóng nốt dòng mua') : busy ? 'Đang tạo…' : 'Tạo lại'}
      </button>
      {msg && <span style={{ fontSize: 11, color: msg.ok ? 'var(--fg-2e7d32)' : 'var(--fg-dc2626, #dc2626)' }}>{msg.text}</span>}
    </div>
  )
}

export default function ProductionInvoicesPage() {
  const config: AdminReadOnlyListConfig<ProductionInvoice> = {
    title: 'Lệnh sản xuất (PI)',
    icon: <Factory size={16} color="var(--fg-3949ab)" />,
    searchFields: ['code', 'displayCode'],
    searchPlaceholder: 'Tìm theo mã PI / số LSX...',
    emptyMessage: 'Chưa có lệnh sản xuất nào',
    // Thông báo "thiếu dòng mua ngoài sắt" (NON_STEEL_PURCHASE_FAILED, 13/11/2026) trỏ tới đúng dòng lệnh.
    focusEntityType: 'PRODUCTION_INVOICE',
    pageSize: 10,
    columns: [
      { key: 'code', label: 'Mã PI' },
      { key: 'displayCode', label: 'Số LSX', render: (p) => p.displayCode ?? '—' },
      { key: 'exportOrder', label: 'Đơn xuất khẩu', render: (p) => p.exportOrder?.poNumber ?? '—' },
      { key: 'deadline', label: 'Deadline', render: (p) => fmtDate(p.deadline) },
      {
        key: 'status', label: 'Trạng thái', isStatus: true, width: 190,
        render: (p) => (
          <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
            <Chip tone={STATUS_TONE[p.status] ?? 'neutral'}>{STATUS_LABEL[p.status] ?? p.status}</Chip>
            {p.cutReimport && <CutReimportBadge />}
          </span>
        ),
      },
      // CS3 rà soát 18/11: cùng nút chạy lại cả phần duyệt phương án cắt tính trước bị lỗi (BE retryProductionOrder).
      { key: 'nonSteelPurchase', label: 'Tạo lại dòng mua / phương án cắt', render: (p) => <RecomputeNonSteelButton pi={p} /> },
    ],
    filters: [
      { key: 'CUT_REIMPORT', label: 'Cần nhập lại bảng cắt', color: 'var(--fg-b45309)', bg: 'var(--bg-fffbeb)', hideWhenEmpty: true, predicate: (p) => p.cutReimport != null },
      { key: 'PLANNING', label: 'Lên kế hoạch', predicate: (p) => p.status === 'PLANNING' },
      { key: 'PRODUCING', label: 'Đang sản xuất', predicate: (p) => p.status === 'PRODUCING' },
      { key: 'DONE', label: 'Hoàn thành', predicate: (p) => p.status === 'DONE' },
      // 26/12/2026: lệnh đã huỷ có nút "Đóng nốt dòng mua" nên phải lọc ra được.
      { key: 'CANCELLED', label: 'Đã huỷ', predicate: (p) => p.status === 'CANCELLED' },
    ],
    fetch: () => getProductionInvoices() as Promise<ProductionInvoice[]>,
    realtimeTopics: ['production-invoices'],
  }

  return <AdminReadOnlyList config={config} />
}
