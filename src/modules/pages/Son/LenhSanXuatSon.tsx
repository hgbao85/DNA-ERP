'use client'

/**
 * Lệnh sản xuất — Công đoạn SƠN (2 tầng: PO → Mảnh).
 * Đã nối BE thật (M3, đợt 2): TwoTierScreen tự fetch PO/Piece thật qua production-batches-api.ts
 * khi có `stage` — không còn seed cứng.
 *
 * Từ đợt QR: màn này luôn CHỈ XEM — số mảnh do người thống kê nhập ở mục Nhập sản lượng, KCS tự chấm
 * (QLSX chỉ hủy lần báo sai ở "Sản lượng xưởng"). Prop `readOnly` giữ lại để không vỡ chỗ gọi.
 */

import { TwoTierScreen, SON_CFG } from '../../../components/sanxuat/core'
import LegacyReportNotice from '../../../components/sanxuat/LegacyReportNotice'

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export default function LenhSanXuatSon(_props: { readOnly?: boolean }) {
  return (
    <div>
      <LegacyReportNotice>
        Người thống kê nhập sản lượng Hàn / Sơn ở mục Nhập sản lượng; KCS chấm theo đợt cả tổ; báo sai số thì KCS sửa bằng &quot;Thực có&quot; lúc chấm.
      </LegacyReportNotice>
      <TwoTierScreen cfg={SON_CFG} readOnly stage="SON" />
    </div>
  )
}
