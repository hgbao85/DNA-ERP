'use client'
import { useEffect, useState } from 'react'
import { canReceiveAt } from '../../../types/warehouse-transfer'
import { useUrlState } from '../../../hooks/useUrlState'
import { NhapNoiBoSection } from '../InboundWarehouse/InternalTransferSections'
import { pageTitle } from '../../../styles/typography'
import { UnderlineTabs } from '../Boss/bossUi'
import NhapKhoNhanHang from './NhapKhoNhanHang'

// ── Main page ────────────────────────────────────────────────
export default function NhapKhoPage({ lockedGroup, readOnly = false }: { lockedGroup?: string | null; readOnly?: boolean } = {}) {
  // `sub` trong query string - cho `WAREHOUSE_TRANSFER_CREATED` mở đúng sub-tab "Nhập nội bộ" thay
  // vì rơi vào "Nhập kho" (mua hàng) mặc định - 2 sub-tab hoàn toàn khác chức năng, không có route
  // riêng trước đây (xem changelog notification 2026-09-25 mục 23.2). Cùng cơ chế `p` ở cấp app
  // shell, chỉ khác đây là sub-tab lồng bên trong 1 page đã có `p='nhap-kho'`.
  const [urlSub, setUrlSub] = useUrlState('sub')
  const [nhapTab, setNhapTabState] = useState<'nhap' | 'noi-bo'>(() => (urlSub === 'noi-bo' ? 'noi-bo' : 'nhap'))
  const setNhapTab = (id: 'nhap' | 'noi-bo') => { setNhapTabState(id); setUrlSub(id === 'noi-bo' ? 'noi-bo' : null) }
  useEffect(() => {
    if (urlSub === 'noi-bo' && nhapTab !== 'noi-bo') setNhapTabState('noi-bo')
  }, [urlSub])

  const showNoiBo = canReceiveAt(lockedGroup ?? '')

  const tabs: { key: 'nhap' | 'noi-bo'; label: string }[] = [
    { key: 'nhap', label: 'Nhập kho' },
    ...(showNoiBo ? [{ key: 'noi-bo' as const, label: 'Nhập nội bộ' }] : []),
  ]

  return (
    <div>
      <h2 style={{ ...pageTitle, marginBottom: readOnly ? 4 : 'var(--space-5)' }}>Nhập kho</h2>
      {readOnly && <p style={{ margin: '0 0 var(--space-5)', fontSize: 13, color: 'var(--text3)' }}>Giám đốc chỉ xem</p>}

      {/* Tab cấp 1: UnderlineTabs dùng chung (gói 4, 11/12/2026) - 1 kiểu gạch chân cho cả phân hệ. */}
      <UnderlineTabs ariaLabel="Nhập kho" items={tabs} value={nhapTab} onChange={setNhapTab} />

      {nhapTab === 'nhap'    && <NhapKhoNhanHang lockedGroup={lockedGroup} readOnly={readOnly} />}
      {nhapTab === 'noi-bo'  && showNoiBo && <NhapNoiBoSection warehouseCode={lockedGroup ?? ''} />}
    </div>
  )
}
