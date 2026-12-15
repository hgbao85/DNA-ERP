'use client'

/**
 * "Sửa định mức SKU đã duyệt" (2026-10-15) - cửa riêng cho ADMIN ghi đè trực tiếp định mức mảnh/
 * chi tiết của 1 SKU dù đã qua KHSX/Sếp duyệt (BomRevision đã ACTIVE), không cần quay lại luồng
 * duyệt. Backend đã chặn mọi role khác bằng BomRevisionsService/SkusService.
 * resolveNonDraftOrAdminOverride (ghi đè + mở escape hatch DB + ghi AuditLog tay, xem
 * SkusService.writeAdminOverrideAudit) - trang này chỉ là lối vào UI, tái dùng NGUYÊN
 * SpecSteelPage/SpecDetailQuotaPage (đã tự có nhánh `isAdmin` cho đúng việc này) thay vì viết lại
 * form nhập mảnh/chi tiết phức tạp. Đặt trong AdminApp vì ADMIN không vào được giao diện Sản xuất
 * (mfgRole null - xem resolveDefaultModule.ts), cùng lý do PhoiSkuAdminPage.tsx.
 */
import { useState } from 'react'
import SpecSteelPage from '../Manufacturing/SpecSteelPage'
import SpecDetailQuotaPage from '../Manufacturing/SpecDetailQuotaPage'
import { BossPageHeader, UnderlineTabs } from '../Boss/bossUi'

type Section = 'manh' | 'detail'

export default function SkuQuotaAdminPage() {
  const [section, setSection] = useState<Section>('manh')

  return (
    <div>
      <BossPageHeader title="Sửa định mức SKU" />
      <details style={{ fontSize: 13, color: 'var(--text2)', margin: '0 0 var(--space-4)', maxWidth: 760 }}>
        <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Cách làm</summary>
        <div style={{ marginTop: 6 }}>
          Chỉ Quản trị viên mới sửa được định mức của 1 SKU sau khi đã duyệt (sửa = ghi đè trực tiếp, không cần KHSX/Sếp duyệt lại).
          SKU chưa duyệt vẫn nhập/sửa bình thường như tài khoản Sắt/Chi tiết chuyên trách.
        </div>
      </details>

      <UnderlineTabs<Section>
        items={[{ key: 'manh', label: 'Định mức mảnh' }, { key: 'detail', label: 'Định mức chi tiết' }]}
        value={section}
        onChange={setSection}
      />

      {/* subTab cố định 'dinh-muc' - tab 'catalog' (danh mục vật tư) đã có riêng ở Admin > Danh
          mục hệ thống, không cần lặp lại ở đây. */}
      {section === 'manh'
        ? <SpecSteelPage subTab="dinh-muc" />
        : <SpecDetailQuotaPage subTab="dinh-muc" onSubTabChange={() => {}} />}
    </div>
  )
}
