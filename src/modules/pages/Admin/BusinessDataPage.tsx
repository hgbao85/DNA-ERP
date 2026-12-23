'use client'
import { useUrlState } from '../../../hooks/useUrlState'
import { ClipboardList, FileText, Layers3, Factory, Truck, Scissors } from 'lucide-react'
import { useHScrollActive } from '../../../hooks/useHScrollActive'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import { tabBtn } from '../../../styles/buttons'
import SalesPOsPage from './businessData/SalesPOsPage'
import PurchaseProposalsPage from './businessData/PurchaseProposalsPage'
import SkuPage from './businessData/SkuPage'
import ProductionInvoicesPage from './businessData/ProductionInvoicesPage'
import WarehouseTransfersPage from './businessData/WarehouseTransfersPage'
import CuttingProposalsPage from './businessData/CuttingProposalsPage'
import { BossPageHeader } from '../Boss/bossUi'

const ACCENT = 'var(--fg-3949ab)'

type Tab = 'sales-po' | 'purchase-proposals' | 'sku' | 'production-invoices' | 'warehouse-transfers' | 'cutting-proposals'

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'sales-po',             label: 'Đơn hàng bán',        icon: <ClipboardList size={14} /> },
  { id: 'purchase-proposals',   label: 'Đề xuất mua hàng',    icon: <FileText size={14} /> },
  { id: 'sku',                  label: 'SKU / Định mức',      icon: <Layers3 size={14} /> },
  { id: 'production-invoices',  label: 'Lệnh sản xuất',       icon: <Factory size={14} /> },
  { id: 'warehouse-transfers',  label: 'Chuyển kho',          icon: <Truck size={14} /> },
  { id: 'cutting-proposals',    label: 'Cắt sắt',             icon: <Scissors size={14} /> },
]

const isTab = (v: string | null): v is Tab => !!v && TABS.some(t => t.id === v)

export default function BusinessDataPage() {
  const isMobile = useIsMobile()
  // Tab theo URL (?tab=...) - thông báo "thiếu dòng mua ngoài sắt" (13/11/2026) mở thẳng tab Lệnh sản xuất.
  const [urlTab, setUrlTab] = useUrlState('tab')
  const tab: Tab = isTab(urlTab) ? urlTab : 'sales-po'
  const setTab = (t: Tab) => setUrlTab(t)
  // Điện thoại: thanh tab cuộn ngang, tự cuộn tới tab đang chọn (kể cả khi mở bằng đường link ?tab=...).
  const { ref: tabsRef, fadeStyle } = useHScrollActive<HTMLDivElement>([tab, isMobile])

  return (
    <div>
      <BossPageHeader title="Module nghiệp vụ" />
      <details style={{ fontSize: 13, color: 'var(--text2)', margin: '0 0 var(--space-4)', maxWidth: 760 }}>
        <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Cách làm</summary>
        <ul style={{ margin: '6px 0 0', paddingLeft: 20, display: 'grid', gap: 4 }}>
          <li>Màn này chỉ để xem tổng hợp dữ liệu các phân hệ nghiệp vụ, không duyệt hay thao tác tại đây.</li>
          <li>Muốn tạo / sửa đơn hàng, hoặc tạo lệnh sản xuất thay Kinh doanh / Kế hoạch sản xuất: mở nhóm menu &ldquo;Làm thay nghiệp vụ&rdquo;.</li>
          <li>Việc duyệt vẫn do Giám đốc.</li>
        </ul>
      </details>

      <div
        ref={tabsRef}
        role="tablist"
        style={{
          display: 'flex', gap: 2, borderBottom: '1px solid var(--border)', marginBottom: 18,
          ...(isMobile ? { flexWrap: 'nowrap', overflowX: 'auto', scrollbarWidth: 'none', ...fadeStyle } : { flexWrap: 'wrap' }),
        }}
      >
        {TABS.map(t => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            style={{
              ...tabBtn(tab === t.id, ACCENT), display: 'inline-flex', alignItems: 'center', gap: 6,
              ...(isMobile && { flexShrink: 0, whiteSpace: 'nowrap', padding: '8px 12px', marginBottom: 0 }),
            }}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {tab === 'sales-po' && <SalesPOsPage />}
      {tab === 'purchase-proposals' && <PurchaseProposalsPage />}
      {tab === 'sku' && <SkuPage />}
      {tab === 'production-invoices' && <ProductionInvoicesPage />}
      {tab === 'warehouse-transfers' && <WarehouseTransfersPage />}
      {tab === 'cutting-proposals' && <CuttingProposalsPage />}
    </div>
  )
}
