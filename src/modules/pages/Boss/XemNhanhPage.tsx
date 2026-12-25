'use client'
// "Xem nhanh" của Giám đốc (10/12/2026, spec việc 3): 3 khối - việc chờ duyệt, lệnh trễ / sắp trễ hạn giao, vật tư tới hạn chót chưa về.
// Chỉ xem; bấm vào số / dòng thì sang đúng màn chi tiết có sẵn. Không có tiền. Số lấy từ `GET /boss/overview`.
// 11/12/2026: làm lại giao diện (dải số + khối kẻ vạch); dữ liệu, điều hướng, tải lại giữ nguyên.
import { useEffect, useRef, useState } from 'react'
import { ClipboardCheck, CalendarClock, PackageX } from 'lucide-react'
import { useFetch } from '../../../hooks/useFetch'
import { useMaxWidth } from '../../../hooks/useMediaQuery'
import { useWorkQueue } from '../../../context/WorkQueueContext'
import { useRealtimeRefetch } from '../../../realtime/hooks'
import { getBossOverview } from '../../../services/boss-api'
import LoadErrorState from '../../../components/LoadErrorState'
import LoadingState from '../../../components/LoadingState'
import RefreshButton from '../../../components/RefreshButton'
import {
  deliveryDaysText,
  deliveryRowSkuText,
  deliveryUnknownText,
  fmtDeadline,
  materialDaysText,
  materialOrderedText,
  materialRemainText,
  overviewSubtitle,
  pendingRowParts,
  pendingTotal,
  queueRefetchStep,
  sortDeliveryRows,
  MATERIALS_DUE_TARGET,
  type BossLinkTarget,
  type BossTarget,
} from './bossModel'
import { AllClear, BlockError, BossPageHeader, Chip, InfoNote, KpiGrid, KpiTile, LinkButton, ListRow, Panel, RowList } from './bossUi'

const MAX_ROWS = 10

export default function XemNhanhPage({ onNavigate }: { onNavigate: (t: BossTarget | BossLinkTarget) => void }) {
  const { data, isLoading, error, refetch } = useFetch(getBossOverview)
  useRealtimeRefetch(['production-invoices', 'skus'], refetch)

  // Thẻ 1 phải khớp số đỏ trên menu: khi số đếm của hàng đợi việc đổi (vừa duyệt / từ chối xong) thì tải lại ngay.
  // Rà màn 23/12: số việc chờ về LẦN ĐẦU chỉ lấy mốc, không tải lại (trước đây mỗi lần mở màn tải 2 lần) - xem queueRefetchStep.
  const { counts: wq, loaded: wqLoaded } = useWorkQueue()
  const queueTotal = (wq.bossSkuApproval ?? 0) + (wq.bossProductionApproval ?? 0) + (wq.bossDeadlineChange ?? 0) + (wq.bossOrderCancel ?? 0)
  const lastQueueTotal = useRef<number | null>(null)
  useEffect(() => {
    const step = queueRefetchStep(lastQueueTotal.current, wqLoaded, queueTotal)
    lastQueueTotal.current = step.prev
    if (step.refetch) refetch()
  }, [wqLoaded, queueTotal, refetch])

  // Giờ "cập nhật lúc" = lúc tải xong dữ liệu (đổi khi `data` đổi).
  const [stamp, setStamp] = useState<{ data: unknown; at: Date } | null>(null)
  if (data && stamp?.data !== data) setStamp({ data, at: new Date() })
  const updatedAt = stamp?.at ?? null
  const twoCols = !useMaxWidth(1100)

  if (isLoading && !data) {
    return (
      <div>
        <BossPageHeader title="Xem nhanh" actions={<RefreshButton onRefresh={refetch} loading />} />
        <LoadingState />
      </div>
    )
  }
  if (error && !data) return <LoadErrorState error={error} onRetry={refetch} />
  if (!data) return null

  const pending = data.pendingApprovals
  const total = pendingTotal(pending)
  const lines = pendingRowParts(pending)
  const delivery = data.delivery
  const materials = data.materialsDue
  const unknown = delivery ? deliveryUnknownText(delivery) : null
  const allDelivery = delivery ? sortDeliveryRows(delivery.rows) : []
  const deliveryRows = allDelivery.slice(0, MAX_ROWS)
  const materialRows = materials ? materials.rows.slice(0, MAX_ROWS) : []
  const deliveryError = data.errors.find(e => e.includes('lệnh trễ')) ?? 'Chưa lấy được lệnh trễ / sắp trễ hạn giao'
  const materialsError = data.errors.find(e => e.includes('vật tư')) ?? 'Chưa lấy được vật tư tới hạn chót'
  const deliveryTotal = delivery ? delivery.late + delivery.dueSoon : 0
  const materialsTotal = materials ? materials.overdue + materials.deadlineToday : 0
  const toMoc = () => onNavigate({ page: 'thong-ke', view: 'moc' })
  const toMaterials = () => onNavigate(MATERIALS_DUE_TARGET)
  const toChoDuyet = () => onNavigate({ page: 'cho-duyet' })

  const detailBtn = (onClick: () => void) => <LinkButton onClick={onClick}>Xem chi tiết</LinkButton>

  const pendingPanel = (
    <Panel ariaLabel="Chờ Giám đốc duyệt" title="Chờ Giám đốc duyệt" icon={<ClipboardCheck size={18} />}
      count={total === 0 ? 'Không có' : `${total} việc`} countTone={total > 0 ? 'warn' : 'ok'} action={detailBtn(toChoDuyet)}>
      {total === 0 ? (
        <AllClear>Không có việc nào chờ duyệt.</AllClear>
      ) : (
        <RowList>
          {lines.map(l => (
            <ListRow key={l.key} primary={l.label} secondary={l.detail ?? undefined}
              trailing={<Chip tone={l.count > 0 ? 'warn' : 'neutral'}>{l.count}</Chip>} onClick={() => onNavigate(l.target)} />
          ))}
        </RowList>
      )}
    </Panel>
  )

  const deliveryPanel = (
    <Panel ariaLabel="Lệnh trễ / sắp trễ hạn giao" title="Lệnh trễ / sắp trễ hạn giao" icon={<CalendarClock size={18} />}
      count={delivery ? (deliveryTotal === 0 ? 'Không có' : `Trễ ${delivery.late} · Sắp trễ ${delivery.dueSoon}`) : undefined}
      countTone={delivery && delivery.late > 0 ? 'danger' : delivery && delivery.dueSoon > 0 ? 'warn' : 'ok'}
      action={detailBtn(toMoc)}
      footer={delivery && deliveryTotal > deliveryRows.length ? <LinkButton onClick={toMoc}>Xem tất cả {deliveryTotal} lệnh</LinkButton> : undefined}>
      {!delivery && <BlockError>{deliveryError}</BlockError>}
      {unknown && <div style={{ padding: '10px 16px', fontSize: 12, color: 'var(--text2)', borderBottom: deliveryRows.length > 0 ? '1px solid var(--border)' : undefined }}>{unknown}</div>}
      {delivery && deliveryRows.length === 0 && !unknown && <AllClear>Không có lệnh nào trễ hoặc sắp trễ hạn giao.</AllClear>}
      {deliveryRows.length > 0 && (
        <RowList>
          {deliveryRows.map(r => (
            <ListRow key={r.piId} primary={r.displayCode} secondary={deliveryRowSkuText(r)} tertiary={`Hạn giao ${fmtDeadline(r.deadline)}`}
              trailing={<Chip tone={r.status === 'LATE' ? 'danger' : 'warn'}>{deliveryDaysText(r)}</Chip>} onClick={toMoc} />
          ))}
        </RowList>
      )}
    </Panel>
  )

  const materialsPanel = (
    <Panel ariaLabel="Vật tư tới hạn chót chưa về" title="Vật tư tới hạn chót chưa về" icon={<PackageX size={18} />}
      count={materials ? (materialsTotal === 0 ? 'Không có' : `Quá hạn ${materials.overdue} · Hạn hôm nay ${materials.deadlineToday}`) : undefined}
      countTone={materials && materials.overdue > 0 ? 'danger' : materials && materials.deadlineToday > 0 ? 'warn' : 'ok'}
      action={detailBtn(toMaterials)}
      footer={materials && materialsTotal > materialRows.length ? <LinkButton onClick={toMaterials}>Xem tất cả {materialsTotal} dòng</LinkButton> : undefined}>
      {!materials && <BlockError>{materialsError}</BlockError>}
      {materials && materialRows.length === 0 && <AllClear>Không có vật tư nào tới hạn chót mà chưa về.</AllClear>}
      {materialRows.length > 0 && (
        <RowList>
          {materialRows.map((r, i) => (
            <ListRow key={`${r.lenhCode}-${r.materialName}-${i}`} primary={r.materialName}
              secondary={`${materialRemainText(r)} · ${r.lenhCode}`}
              tertiary={`Hạn chót ${fmtDeadline(r.deadline)} · ${materialOrderedText(r)}`}
              trailing={<Chip tone={r.daysLeft < 0 ? 'danger' : 'warn'}>{materialDaysText(r)}</Chip>} onClick={toMaterials} />
          ))}
        </RowList>
      )}
    </Panel>
  )

  return (
    <div>
      <BossPageHeader title="Xem nhanh" subtitle={overviewSubtitle(updatedAt ?? new Date())}
        actions={<RefreshButton onRefresh={refetch} loading={isLoading} />} />

      {error && <InfoNote tone="warn">Chưa tải lại được: {error}. Đang hiện số lần trước.</InfoNote>}

      <KpiGrid>
        <KpiTile label="Chờ Giám đốc duyệt" value={total} tone={total > 0 ? 'warn' : 'ok'} onClick={toChoDuyet} />
        <KpiTile label="Lệnh trễ hạn giao" value={delivery ? delivery.late : null} tone={delivery && delivery.late > 0 ? 'danger' : 'neutral'}
          hint={delivery ? undefined : deliveryError} onClick={toMoc} />
        <KpiTile label="Sắp trễ hạn giao" value={delivery ? delivery.dueSoon : null} tone={delivery && delivery.dueSoon > 0 ? 'warn' : 'neutral'}
          hint={delivery ? 'trong 2 ngày tới' : deliveryError} onClick={toMoc} />
        <KpiTile label="Vật tư quá hạn chót" value={materials ? materials.overdue : null} tone={materials && materials.overdue > 0 ? 'danger' : 'neutral'}
          hint={materials ? `Hạn chót hôm nay: ${materials.deadlineToday}` : materialsError} onClick={toMaterials} />
      </KpiGrid>

      {twoCols ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 16, alignItems: 'start' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0 }}>{pendingPanel}{deliveryPanel}</div>
          <div style={{ minWidth: 0 }}>{materialsPanel}</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>{pendingPanel}{deliveryPanel}{materialsPanel}</div>
      )}
    </div>
  )
}
