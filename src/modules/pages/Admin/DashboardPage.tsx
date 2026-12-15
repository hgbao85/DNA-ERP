'use client'
import { Factory, ShoppingCart, ClipboardList, ArrowRight } from 'lucide-react'
import { useMemo } from 'react'
import { useFetch } from '../../../hooks/useFetch'
import { getUsers, getSalesOrders, getProductionInvoices, getSuppliers } from '../../../services/api'
import { getAuditLogs, type AuditLogPageResult } from '../../../services/audit-log-api'
import LoadingState from '../../../components/LoadingState'
import LoadErrorState from '../../../components/LoadErrorState'
import AuditLogList from '../../../components/AuditLogList'
import type { SystemUser } from '../../../types/admin'
import { buttonStyle } from '../../../components/ui/Button'
import { BossPageHeader, KpiGrid, KpiTile, ListRow, Panel } from '../Boss/bossUi'

interface DashboardPageProps {
  onViewAuditLog: () => void
}

export default function DashboardPage({ onViewAuditLog }: DashboardPageProps) {
  const { data: users, isLoading: loadingUsers, error: usersError, refetch: refetchUsers } = useFetch<SystemUser[]>(getUsers)
  const { data: logs, isLoading: loadingLogs, error: logsError, refetch: refetchLogs } = useFetch<AuditLogPageResult>(() => getAuditLogs({ page: 1, limit: 5 }))
  const { data: salesPOs } = useFetch(getSalesOrders)
  const { data: pis } = useFetch(getProductionInvoices)
  const { data: suppliers } = useFetch(getSuppliers)

  const userList = users ?? []
  const activeCount = userList.filter(u => u.isActive).length
  const bossCount = userList.filter(u => u.role === 'BOSS').length
  const mfgCount = userList.filter(u => !!u.mfgRole).length
  const purchaserCount = userList.filter(u => u.isPurchaser).length
  const plannerCount = userList.filter(u => u.isProductPlanner).length
  const saleCount = userList.filter(u => u.isSale).length

  const recentLogs = logs?.data ?? []
  const userNames = useMemo(() => new Map((users ?? []).map(u => [String(u.id), u.name])), [users])

  if (loadingUsers || loadingLogs) return <LoadingState />
  if (usersError || logsError) {
    return <LoadErrorState error={usersError ?? logsError ?? 'Không rõ nguyên nhân'} onRetry={() => { refetchUsers(); refetchLogs() }} />
  }

  return (
    <div>
      <BossPageHeader title="Tổng quan" subtitle="Số liệu quản trị hệ thống" />

      {/* H-01: ô số gọn (nhãn trên, số dưới, không biểu tượng); giữ một ô "Mua hàng / KH SX / Sales". */}
      <KpiGrid>
        <KpiTile label={`Tổng người dùng (${activeCount} hoạt động)`} value={userList.length} />
        <KpiTile label="Giám đốc" value={bossCount} />
        <KpiTile label="Nhân sự sản xuất" value={mfgCount} />
        <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0, minHeight: 96, padding: '14px 16px 14px 18px', background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: 12, boxShadow: 'var(--shadow-sm)' }}>
          <span style={{ position: 'absolute', left: 0, top: 12, bottom: 12, width: 3, borderRadius: 3, background: 'var(--border)' }} aria-hidden />
          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text2)' }}>Mua hàng / KH SX / Sales</span>
          <span style={{ fontSize: 30, fontWeight: 700, lineHeight: 1.1, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{purchaserCount} / {plannerCount} / {saleCount}</span>
        </div>
      </KpiGrid>

      <div style={{ display: 'flex', gap: 20, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div style={{ flex: 2, minWidth: 'min(320px, 100%)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text2)' }}>Hoạt động gần đây</div>
            <button
              onClick={onViewAuditLog}
              style={{ ...buttonStyle('ghost', 'sm'), gap: 4 }}
            >
              Xem tất cả <ArrowRight size={12} />
            </button>
          </div>
          <div style={{ border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface)', padding: '4px 14px' }}>
            {recentLogs.length === 0
              ? <div style={{ fontSize: 13, color: 'var(--text2)', padding: '10px 0' }}>Chưa có hoạt động nào</div>
              : <AuditLogList entries={recentLogs} userNames={userNames} />}
          </div>
        </div>

        <div style={{ flex: 1, minWidth: 240 }}>
          <Panel
            title="Tổng quan hệ thống"
            footer={<div style={{ fontSize: 12, color: 'var(--text2)', padding: '8px 16px' }}>Số liệu chỉ để tham khảo, xem/quản lý chi tiết trong từng phân hệ nghiệp vụ.</div>}
          >
            <ListRow primary={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><ClipboardList size={14} /> Đơn hàng bán</span>} trailing={<b>{(salesPOs ?? []).length}</b>} />
            <ListRow primary={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Factory size={14} /> Lệnh sản xuất (PI)</span>} trailing={<b>{(pis ?? []).length}</b>} />
            <ListRow primary={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><ShoppingCart size={14} /> Nhà cung cấp</span>} trailing={<b>{(suppliers ?? []).length}</b>} />
          </Panel>
        </div>
      </div>
    </div>
  )
}
