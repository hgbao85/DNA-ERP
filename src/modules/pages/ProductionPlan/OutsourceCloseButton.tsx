'use client'
/**
 * Phú Tài (14/12/2026, câu 7b anh Nhân): hết lệnh thì xoá tồn sắt dư - xưởng gia công ngoài không trả sắt. KHSX / Admin bấm "Kết thúc
 * lệnh Phú Tài": sắt lệnh còn giữ ở Kho Phôi Phú Tài ghi là đã dùng + hao hụt, nhả giữ chỗ. Bấm lại không ghi thêm.
 */
import { useState } from 'react'
import { useConfirm } from '../../../hooks/useConfirm'
import { buttonStyle } from '../../../components/ui/Button'
import { closeOutsourceOrder, type OutsourceCloseResult } from '../../../services/outsource-batches-api'

export default function OutsourceCloseButton({ piId, onDone }: { piId: string | number; onDone?: () => void }) {
  const { ask, confirmModal } = useConfirm()
  const [result, setResult] = useState<OutsourceCloseResult | null>(null)

  const onClick = () => ask(
    {
      title: 'Kết thúc lệnh Phú Tài',
      message:
        'Sắt lệnh này còn giữ ở Kho Phôi Phú Tài sẽ được ghi là đã dùng + hao hụt (Phú Tài không trả sắt dư) và nhả giữ chỗ. ' +
        'Chỉ bấm khi Phú Tài đã giao đủ khung của lệnh. Không hoàn tác được.',
      confirmLabel: 'Kết thúc lệnh',
      danger: true,
    },
    async () => {
      const r = await closeOutsourceOrder(String(piId))
      setResult(r)
      onDone?.()
    },
  )

  const written = result?.lines.reduce((s, l) => s + l.writtenOffQty, 0) ?? 0
  return (
    <div style={{ flexBasis: '100%', display: 'flex', alignItems: 'center', gap: '6px 12px', flexWrap: 'wrap', fontSize: 12.5 }}>
      {/* Chuẩn C2 (14/12): việc không hoàn tác được -> nút viền đỏ (như nút mở "Trả lại" phương án); nền đỏ đặc chỉ trong hộp xác nhận. */}
      <button type="button" onClick={onClick} style={buttonStyle('danger', 'md')}>
        Kết thúc lệnh Phú Tài (xoá sắt dư)
      </button>
      {result && (
        <span role="status" style={{ color: 'var(--fg-16a34a)' }}>
          {result.lines.length === 0
            ? 'Không còn sắt nào lệnh giữ ở Kho Phôi Phú Tài.'
            : `Đã ghi ${written} cây sắt là đã dùng + hao hụt (${result.lines.map(l => `${l.materialCode} ${l.writtenOffQty}`).join(', ')}).`}
        </span>
      )}
      {confirmModal}
    </div>
  )
}
