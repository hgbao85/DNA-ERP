import { useEffect, useState } from 'react'
import { focusAttr } from '../../../utils/notificationLink'
import { useFetch } from '../../../hooks/useFetch'
import { useConfirm } from '../../../hooks/useConfirm'
import { useUrlDetail } from '../../../hooks/useUrlState'
import * as api from '../../../services/api'
import { uploadDocument } from '../../../services/api'
import { format } from 'date-fns'
import { Plus, Trash2, X, Check, ChevronLeft, Paperclip, ClipboardList } from 'lucide-react'
import type { SalesOrder, SalesOrderItem, SalesOrderStatus, SalesCustomer } from '../../../types/sales'
import { SALES_ORDER_STATUS_LABEL, SALES_PRODUCTION_STAGES } from '../../../types/sales'
import type { Sku, SkuMaterialOption } from '../../../types/sku'
import type { SkuOrderOptions } from '../../../services/sku-api'
import MaterialChoiceTags from '../../../components/MaterialChoiceTags'
import ContainerLoadHint from '../../../components/ContainerLoadHint'
import ZoomableImage from '../../../components/ZoomableImage'
import { StatusBadge } from './StatusBadge'
import { cancelChipText, cancelHistoryLine } from './cancelHistoryModel'
import SearchableSelect from '../../../components/SearchableSelect'
import DatePicker from '../../../components/DatePicker'
import Modal from '../../../components/Modal'
import EmptyState from '../../../components/EmptyState'
import LoadingState from '../../../components/LoadingState'
import LoadErrorState from '../../../components/LoadErrorState'
import { btnSecondary } from '../../../styles/buttons'
import FilterPills from '../../../components/FilterPills'
import { pageSubtitle, sectionLabel } from '../../../styles/typography'
import { BossPageHeader } from '../Boss/bossUi'
import { buttonStyle } from '../../../components/ui/Button'
import { tableWrap, tableScrollBox, th as tableTh } from '../../../styles/table'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import { useRealtimeRefetch } from '../../../realtime/hooks'
import { todayVn } from '../../../utils/bookingDates'
import { useAuth } from '../../../context/AuthContext'
import { canWriteSalesOrders } from '../../../utils/salesAccess'
import { fmtNum, fmtQty } from '../../../utils/numberFormat'

/** Số SKU của đơn sẵn sàng giao: chưa huỷ, chưa giao hết, đang ở Đóng gói / Hoàn thành (khớp số đỏ menu "Quản lý đơn hàng"). */
const readyToShipCount = (po: SalesOrder) =>
  po.items.filter((it) => !it.cancelledAt && it.shippedQty < it.totalQty && (it.status === 'DONG_GOI' || it.status === 'HOAN_THANH')).length

/** Nhãn ô SKU: mã nhà máy trùng tên thì chỉ hiện 1 lần (test tay 09/11 điểm 11). */
const skuLabel = (code: string, name: string) => (!code ? '' : !name || name === code ? code : `${code} — ${name}`)

const fmtMoney = (n: number) => fmtNum(n)

/** `mfgProductId` là khoá thật của dòng — `skuCode` KHÔNG unique (2 khách có thể dùng cùng mã SKU
 *  cho 2 kết cấu khác nhau), chỉ để hiển thị. */
type ItemDraft = {
  mfgProductId: string; skuCode: string; skuName: string; totalQty: string; deliveryDate: string
  /** Loại dây (mã SHT)/loại nệm chọn trong số tick của định mức đã duyệt - '' = chưa chọn. Chỉ bắt
   *  buộc khi SKU có tick loại đó (xem optionsByProduct). */
  wireMaterialId: string; cushionMaterialId: string
}
const EMPTY_ITEM: ItemDraft = { mfgProductId: '', skuCode: '', skuName: '', totalQty: '', deliveryDate: '', wireMaterialId: '', cushionMaterialId: '' }
type FormState = {
  orderCode: string; customerId: string; orderDate: string; note: string
  /** File chọn tại chỗ, CHƯA upload - chỉ lên Cloudinary thật lúc bấm "Tạo PO" (handleSave), cùng
   *  pattern AdminEntityPage.tsx (tránh mồ côi file trên Cloudinary nếu Hủy giữa chừng). Trước
   *  2026-09-11 dùng URL.createObjectURL(file) rồi lưu thẳng blob: URL vào attachmentUrl - link đó
   *  chỉ sống trong tab hiện tại, sau khi tải lại trang/đổi máy thì chết hẳn (audit "check upload"). */
  attachmentName: string; attachmentFile: File | null
  items: ItemDraft[]
}
const emptyForm = (): FormState => ({
  // FE5 19/11: ngày theo giờ VN - toISOString() là UTC, tạo đơn 00:00–06:59 sáng ra ngày hôm trước.
  orderCode: '', customerId: '', orderDate: todayVn(), note: '',
  attachmentName: '', attachmentFile: null,
  items: [{ ...EMPTY_ITEM }],
})

export default function OrderManagementPage() {
  const { data: pos, isLoading, error, refetch } = useFetch<SalesOrder[]>(() => api.getSalesOrders())
  // Realtime: đơn bán đổi (tạo/sửa/xuất hàng) từ người khác -> làm mới danh sách.
  useRealtimeRefetch(['sales-orders'], refetch)
  const { data: customers } = useFetch<SalesCustomer[]>(() => api.getSalesCustomers())
  const { data: skus } = useFetch<Sku[]>(() => api.getSkus())
  const [showCreate, setShowCreate] = useState(false)
  // Đơn đang mở chi tiết nằm trên URL (?po=) để nút Back / F5 / gửi link giữ đúng đơn. `freshPO`: bản vừa sửa xong, dùng
  // thay dòng trong danh sách.
  const [poParam, openPO, closePO] = useUrlDetail('po')
  const [freshPO, setFreshPO] = useState<SalesOrder | null>(null)
  const detailPO = poParam === null ? null : freshPO?.id === poParam ? freshPO : pos?.find((p) => p.id === poParam) ?? null
  const [form, setForm] = useState<FormState>(emptyForm())
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [onlyReady, setOnlyReady] = useState(false)
  const isMobile = useIsMobile()
  // E2E-4 (20/11/2026): Giám đốc chỉ xem - ẩn nút ghi theo luật BE (SALES_STAFF, ADMIN).
  const { user } = useAuth()
  const canWrite = canWriteSalesOrders(user)
  // Loại dây/nệm Sales được chọn theo từng sản phẩm (định mức ACTIVE) - nạp 1 lần/sản phẩm khi SKU
  // xuất hiện trên form. Chưa có key = đang nạp (chặn lưu cho tới khi biết SKU có bắt chọn không).
  const [optionsByProduct, setOptionsByProduct] = useState<Map<string, SkuOrderOptions>>(new Map())
  const [requestedProducts] = useState<Set<string>>(() => new Set())

  // SKU chỉ có đúng 1 loại dây/nệm thì chọn sẵn - khỏi bắt Sales bấm cho lựa chọn duy nhất.
  const singlePick = (list: SkuMaterialOption[] | undefined) => (list && list.length === 1 ? list[0].materialId : '')

  useEffect(() => {
    for (const it of form.items) {
      const id = it.mfgProductId
      if (!id || requestedProducts.has(id)) continue
      requestedProducts.add(id)
      const store = (opts: SkuOrderOptions) => {
        setOptionsByProduct((prev) => new Map(prev).set(id, opts))
        // Điền lựa chọn duy nhất cho mọi dòng của sản phẩm này đang để trống (nạp xong mới biết).
        setForm((f) => ({
          ...f,
          items: f.items.map((row) => row.mfgProductId !== id ? row : {
            ...row,
            wireMaterialId: row.wireMaterialId || singlePick(opts.wireOptions),
            cushionMaterialId: row.cushionMaterialId || singlePick(opts.cushionOptions),
          }),
        }))
      }
      api.getSkuOrderOptions(id)
        .then(store)
        // Nạp lỗi: coi như không có lựa chọn - BE vẫn kiểm lại khi lưu và báo rõ nếu SKU bắt buộc chọn.
        .catch(() => store({ bomRevisionId: null, wireOptions: [], cushionOptions: [] }))
    }
  }, [form.items, requestedProducts])

  // SKU đã duyệt (danh sách SKU của productplan@demo.com) — nguồn chọn SKU khi tạo PO
  // Gom theo mfgProductId (không theo mã — mã có thể trùng giữa 2 khách), kèm tên khách để phân biệt.
  // Lọc theo KHÁCH HÀNG đã chọn ở trên (2026-10-23): chỉ SKU gán cho khách đó (SKU chưa gán khách nào vẫn hiện để
  // không bị mồ côi). Chưa chọn khách thì chưa liệt kê gì - form đặt Khách hàng trước SKU.
  const selectedCustomerName = ((customers ?? []).find(c => String(c.id) === form.customerId)?.name ?? '').trim().toLowerCase()
  const skuBelongsToCustomer = (pf: Sku, customerKey: string) => {
    const owner = (pf.customerName ?? '').trim().toLowerCase()
    return !!customerKey && (owner === '' || owner === customerKey)
  }
  const skuOptions = (() => {
    const byId = new Map<string, { id: string; code: string; name: string; customerName: string }>()
    for (const pf of skus ?? []) {
      if ((pf.status === 'APPROVED' || !!pf.reopened) && pf.mfgProduct && skuBelongsToCustomer(pf, selectedCustomerName)) {
        byId.set(pf.mfgProduct.id, {
          id: pf.mfgProduct.id,
          code: pf.mfgProduct.factoryCode,
          name: pf.mfgProduct.name,
          customerName: pf.customerName ?? '',
        })
      }
    }
    return [...byId.values()]
  })()

  // SKU đã duyệt, đã gán sẵn cho 1 khách hàng cụ thể (customerName nhập lúc "Tạo SKU mới")
  // và CHƯA gắn PO nào (exportOrderId null) — nguồn auto-fill "SKU trong PO" khi chọn khách hàng.
  const skusForCustomer = (customerName: string) => {
    const key = customerName.trim().toLowerCase()
    if (!key) return []
    return (skus ?? []).filter((pf) =>
      (pf.status === 'APPROVED' || !!pf.reopened) && !pf.exportOrderId && pf.mfgProduct &&
      (pf.customerName ?? '').trim().toLowerCase() === key
    )
  }

  // Đổi khách hàng thì bỏ các dòng đã chọn SKU của khách khác (dòng trống giữ nguyên) - tránh lên đơn lẫn SKU giữa 2 khách.
  const keepItemsOfCustomer = (items: ItemDraft[], customerName: string): ItemDraft[] => {
    const key = customerName.trim().toLowerCase()
    const allowed = new Set((skus ?? []).filter(pf => (pf.status === 'APPROVED' || !!pf.reopened) && pf.mfgProduct && skuBelongsToCustomer(pf, key)).map(pf => pf.mfgProduct!.id))
    const kept = items.filter(it => !it.mfgProductId || allowed.has(it.mfgProductId))
    return kept.length > 0 ? kept : [{ ...EMPTY_ITEM }]
  }

  const openNew = () => { setForm(emptyForm()); setFormError(null); setShowCreate(true) }

  const setItem = (i: number, patch: Partial<ItemDraft>) => {
    setForm((f) => ({ ...f, items: f.items.map((it, idx) => idx === i ? { ...it, ...patch } : it) }))
  }
  const addItem = () => setForm((f) => ({ ...f, items: [...f.items, { ...EMPTY_ITEM }] }))
  const removeItem = (i: number) => setForm((f) => ({ ...f, items: f.items.filter((_, idx) => idx !== i) }))

  // Hạn giao BẮT BUỘC cho từng dòng SKU (2026-10-12, theo yêu cầu): hạn này chép xuống lệnh sản xuất
  // của đúng đơn đó - bỏ trống thì lệnh sinh ra không có hạn, các màn kho/sản xuất hiện "—". BE cũng
  // chặn (CreateSalesOrderItemDto.deliveryDate), đây là lớp báo sớm ngay trên form.
  const filledItems = form.items.filter((it) => it.skuCode.trim())
  const missingDeliveryDate = filledItems.some((it) => !it.deliveryDate)
  const missingQty = filledItems.some((it) => !(Number(it.totalQty) > 0))
  // Số bộ phải nguyên (test tay 09/11 điểm 10): trước đây gõ 2,5 vẫn qua, tới khi Lưu mới hiện câu tiếng Anh của máy chủ.
  const isFractionalQty = (it: ItemDraft) => it.totalQty.trim() !== '' && Number(it.totalQty) > 0 && !Number.isInteger(Number(it.totalQty))
  const fractionalQty = filledItems.some(isFractionalQty)
  // Hạn giao đã qua (test tay 09/11 điểm 12): chỉ nhắc + hỏi lại khi lưu, không chặn cứng.
  const todayStr = format(new Date(), 'yyyy-MM-dd')
  const isPastDelivery = (it: ItemDraft) => !!it.deliveryDate && it.deliveryDate < todayStr
  const hasPastDelivery = filledItems.some(isPastDelivery)
  const { ask: askPast, confirmModal: pastConfirmModal } = useConfirm()
  // Loại dây/nệm: chưa nạp xong danh sách (undefined) hoặc SKU có tick mà chưa chọn -> chưa lưu được.
  const pendingOptions = filledItems.some((it) => it.mfgProductId && !optionsByProduct.has(it.mfgProductId))
  const missingChoice = filledItems.some((it) => {
    const opts = optionsByProduct.get(it.mfgProductId)
    if (!opts) return false
    return (opts.wireOptions.length > 0 && !it.wireMaterialId) || (opts.cushionOptions.length > 0 && !it.cushionMaterialId)
  })
  // Nhắc đúng ô còn thiếu ngay cả khi form còn trống (nút Lưu khoá mà không nói lý do thì tưởng bấm hỏng).
  const missingFields = [
    !form.orderCode.trim() && 'Mã đơn hàng',
    !form.customerId && 'Khách hàng',
    filledItems.length === 0 && 'SKU',
    filledItems.length > 0 && missingDeliveryDate && 'Hạn giao của mọi dòng SKU',
    filledItems.length > 0 && missingQty && 'Tổng số (lớn hơn 0) của mọi dòng SKU',
    filledItems.length > 0 && fractionalQty && 'Tổng số phải là số nguyên (không để số lẻ)',
  ].filter((x): x is string => !!x)
  const canSave = !!form.orderCode.trim() && !!form.customerId && filledItems.length > 0 && !missingDeliveryDate && !missingQty && !fractionalQty && !pendingOptions && !missingChoice

  const handleSave = () => {
    if (!canSave) return
    if (hasPastDelivery) {
      askPast(
        { title: 'Hạn giao đã qua', message: 'Có dòng hạn giao đã qua - vẫn lưu?', confirmLabel: 'Vẫn lưu' },
        doSave,
      )
      return
    }
    void doSave()
  }

  const doSave = async () => {
    setSaving(true)
    setFormError(null)
    try {
      const customer = (customers ?? []).find((c) => String(c.id) === form.customerId)
      const items = form.items
        .filter((it) => it.skuCode.trim())
        .map((it) => ({
          mfgProductId: it.mfgProductId || undefined,
          skuCode: it.skuCode.trim(),
          skuName: it.skuName.trim() || undefined,
          wireMaterialId: it.wireMaterialId || undefined,
          cushionMaterialId: it.cushionMaterialId || undefined,
          totalQty: Number(it.totalQty) || 0,
          shippedQty: 0,
          status: 'LEN_KE_HOACH' as SalesOrderStatus,
          deliveryDate: it.deliveryDate ? new Date(it.deliveryDate).toISOString() : '',
        }))
      // Hạn giao PO = hạn giao xa nhất trong các SKU
      const deliveryDate = items.reduce((latest, it) => (
        it.deliveryDate && (!latest || it.deliveryDate > latest) ? it.deliveryDate : latest
      ), '')
      // Upload thật lên Cloudinary CHỈ tới lúc này (không phải lúc chọn file) - xem comment
      // FormState.attachmentFile.
      const attachmentUrl = form.attachmentFile ? await uploadDocument(form.attachmentFile) : undefined
      const payload = {
        orderCode: form.orderCode.trim(),
        customerId: form.customerId,
        customerName: customer?.name ?? '',
        orderDate: new Date(form.orderDate).toISOString(),
        deliveryDate,
        attachmentName: form.attachmentName || undefined,
        attachmentUrl,
        note: form.note.trim() || undefined,
        items,
      }
      await api.createSalesOrder(payload)
      await refetch()
      setShowCreate(false)
    } catch (e) {
      // orderCode do Sales tự gõ tay - khác code cũ tự sinh (không bao giờ trùng), giờ trùng mã
      // là tình huống thật sẽ xảy ra (BE trả 409 rõ ràng) - phải hiện lỗi trong modal thay vì để
      // rơi vào unhandled rejection như trước (khi field này chưa tồn tại thì không cần catch).
      setFormError(e instanceof Error ? e.message : 'Không thể lưu đơn hàng')
    } finally {
      setSaving(false)
    }
  }

  // 28/12/2026: hỏi lại trước khi đổi - nhãn nằm ngay trên dòng bấm được, chạm nhầm là đổi trạng thái cọc của đơn.
  // Lỗi (nếu có) hiện ngay trong hộp hỏi lại.
  const toggleDeposit = (e: React.MouseEvent, po: SalesOrder) => {
    e.stopPropagation()
    if (!canWrite) return
    const next = !po.depositConfirmed
    askPast(
      next
        ? { title: 'Xác nhận đã nhận cọc?', message: `Đơn ${po.orderCode} - ${po.customerName}`, confirmLabel: 'Đã nhận cọc' }
        : { title: 'Bỏ xác nhận cọc?', message: `Đơn ${po.orderCode} - ${po.customerName} sẽ về "Chưa xác nhận".`, confirmLabel: 'Bỏ xác nhận', danger: true },
      async () => {
        await api.updateSalesOrder(po.id, { depositConfirmed: next })
        await refetch()
      },
    )
  }

  if (isLoading) return <LoadingState />
  if (error || !pos) return <LoadErrorState error={error ?? 'Không rõ nguyên nhân'} onRetry={refetch} />

  if (detailPO) {
    return (
      <PODetailView
        po={detailPO}
        onBack={() => { setFreshPO(null); closePO() }}
        onDeleted={async () => { setFreshPO(null); closePO(); await refetch() }}
        onUpdated={(fresh) => { setFreshPO(fresh); void refetch() }}
        canWrite={canWrite}
      />
    )
  }

  const readyCount = (pos ?? []).filter((po) => readyToShipCount(po) > 0).length
  const shownPos = onlyReady ? (pos ?? []).filter((po) => readyToShipCount(po) > 0) : (pos ?? [])

  return (
    <div>
      {isMobile && canWrite ? (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <span style={{ fontSize: 13, color: 'var(--text2)' }}>{`${pos?.length ?? 0} PO`}</span>
          <button onClick={openNew} style={buttonStyle('primary', 'lg')}>
            <Plus size={14} /> Tạo PO
          </button>
        </div>
      ) : (
        <BossPageHeader
          title="Quản lý đơn hàng"
          subtitle={`${pos?.length ?? 0} PO${canWrite ? '' : ' · chỉ xem'}`}
          actions={canWrite && (
            <button onClick={openNew} style={buttonStyle('primary', isMobile ? 'lg' : 'md')}>
              <Plus size={14} /> Tạo PO
            </button>
          )}
        />
      )}
      <div style={{ marginBottom: 12 }}>
        <FilterPills
          options={[{ key: 'all', label: 'Tất cả' }, { key: 'ready', label: 'Sẵn sàng giao' }]}
          active={onlyReady ? 'ready' : 'all'}
          onChange={k => setOnlyReady(k === 'ready')}
          countFor={k => (k === 'ready' ? readyCount : (pos ?? []).length)}
        />
      </div>

      {isMobile ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {shownPos.map((po) => {
            const totalQty = po.items.reduce((s, it) => s + it.totalQty, 0)
            const doneCount = po.items.filter((it) => it.status === 'HOAN_THANH').length
            const notDoneCount = po.items.length - doneCount
            return (
              <div key={po.id} {...focusAttr('SALES_ORDER_CODE', po.orderCode)} className="card" onClick={() => { setFreshPO(null); openPO(po.id) }} style={{ cursor: 'pointer', padding: '12px 14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, color: 'var(--blue)', wordBreak: 'break-word' }}>{po.orderCode}</div>
                    <div style={{ fontSize: 13, marginTop: 2, wordBreak: 'break-word' }}>{po.customerName}</div>
                  </div>
                  {/* E2E-4: Giám đốc chỉ xem -> nhãn không bấm được. */}
                  <button
                    onClick={(e) => toggleDeposit(e, po)}
                    disabled={!canWrite}
                    style={{
                      flexShrink: 0, fontSize: 11, fontWeight: 700, padding: '4px 10px', borderRadius: 20, cursor: canWrite ? 'pointer' : 'default', border: 'none',
                      ...(canWrite ? { border: '7px solid transparent', backgroundClip: 'padding-box', margin: -7 } : null),
                      background: po.depositConfirmed ? 'var(--bg-dcfce7)' : 'var(--bg-fef3c7)',
                      color: po.depositConfirmed ? 'var(--fg-15803d)' : 'var(--fg-b45309)',
                    }}
                  >
                    {po.depositConfirmed ? 'Đã xác nhận cọc' : 'Chưa xác nhận'}
                  </button>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', marginTop: 8, fontSize: 12, color: 'var(--text2)' }}>
                  <span>{po.items.length} SKU · <b style={{ color: 'var(--text)' }}>{fmtQty(totalQty)}</b></span>
                  {readyToShipCount(po) > 0 && <span style={{ color: 'var(--fg-15803d)', fontWeight: 600 }}>{readyToShipCount(po)} SKU sẵn sàng giao</span>}
                  <span>Hạn giao {po.deliveryDate ? format(new Date(po.deliveryDate), 'dd/MM/yyyy') : '—'}</span>
                  <span>
                    <b style={{ color: doneCount > 0 ? 'var(--fg-15803d)' : 'var(--text)' }}>{doneCount}</b> xong · <b style={{ color: notDoneCount > 0 ? 'var(--fg-b45309)' : 'var(--text2)' }}>{notDoneCount}</b> chưa xong
                  </span>
                </div>
              </div>
            )
          })}
          {shownPos.length === 0 && (
            <EmptyState icon={<ClipboardList size={28} />} message={onlyReady ? 'Chưa có đơn nào sẵn sàng giao' : 'Chưa có PO nào'} />
          )}
        </div>
      ) : (
      <div style={tableWrap}><div style={tableScrollBox}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border)', background: 'var(--surface2)' }}>
              {['PO', 'Khách hàng', 'SKU', 'Số lượng', 'Hạn giao', 'Trạng thái', 'Xác nhận cọc'].map(h => (
                <th key={h} style={{ ...tableTh, padding: '10px 12px', whiteSpace: 'nowrap', ...(h === 'Số lượng' ? { textAlign: 'right' } : null) }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shownPos.map((po) => {
              const totalQty = po.items.reduce((s, it) => s + it.totalQty, 0)
              const doneCount = po.items.filter((it) => it.status === 'HOAN_THANH').length
              const notDoneCount = po.items.length - doneCount
              return (
                <tr
                  key={po.id}
                  {...focusAttr('SALES_ORDER_CODE', po.orderCode)}
                  onClick={() => { setFreshPO(null); openPO(po.id) }}
                  style={{ borderBottom: '1px solid var(--border)', cursor: 'pointer' }}
                  onMouseEnter={e => { e.currentTarget.style.background = 'var(--surface2)' }}
                  onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
                >
                  <td style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--blue)' }}>{po.orderCode}</td>
                  <td style={{ padding: '10px 12px', fontSize: 13 }}>{po.customerName}</td>
                  <td style={{ padding: '10px 12px', fontSize: 13, whiteSpace: 'nowrap' }}>
                    {po.items.length} SKU
                    {readyToShipCount(po) > 0 && <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--fg-15803d)' }}>{readyToShipCount(po)} SKU sẵn sàng giao</div>}
                  </td>
                  <td style={{ padding: '10px 12px', fontWeight: 600, fontSize: 13, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{fmtQty(totalQty)}</td>
                  {/* Hạn giao đã qua mà đơn chưa giao xong thì tô đỏ (test tay 09/11 điểm 12). */}
                  <td style={{ padding: '10px 12px', fontSize: 12, whiteSpace: 'nowrap', ...(po.deliveryDate && notDoneCount > 0 && format(new Date(po.deliveryDate), 'yyyy-MM-dd') < todayStr ? { color: 'var(--red)', fontWeight: 600 } : null) }}>{po.deliveryDate ? format(new Date(po.deliveryDate), 'dd/MM/yyyy') : '—'}</td>
                  <td style={{ padding: '10px 12px', fontSize: 12, whiteSpace: 'nowrap' }}>
                    <span style={{ fontWeight: 700, color: doneCount > 0 ? 'var(--fg-15803d)' : 'var(--text)' }}>{doneCount}</span>
                    <span style={{ color: 'var(--text2)' }}> xong</span>
                    <span style={{ color: 'var(--text2)' }}> · </span>
                    <span style={{ fontWeight: 700, color: notDoneCount > 0 ? 'var(--fg-b45309)' : 'var(--text2)' }}>{notDoneCount}</span>
                    <span style={{ color: 'var(--text2)' }}> chưa xong</span>
                  </td>
                  <td style={{ padding: '10px 12px' }}>
                    <button
                      onClick={(e) => toggleDeposit(e, po)}
                      disabled={!canWrite}
                      style={{
                        whiteSpace: 'nowrap', fontSize: 11, fontWeight: 700, padding: '3px 10px', minHeight: 28, borderRadius: 20, cursor: canWrite ? 'pointer' : 'default', border: 'none',
                        background: po.depositConfirmed ? 'var(--bg-dcfce7)' : 'var(--bg-fef3c7)',
                        color: po.depositConfirmed ? 'var(--fg-15803d)' : 'var(--fg-b45309)',
                      }}
                    >
                      {po.depositConfirmed ? 'Đã xác nhận cọc' : 'Chưa xác nhận'}
                    </button>
                  </td>
                </tr>
              )
            })}
            {shownPos.length === 0 && (
              <tr><td colSpan={7} style={{ padding: 32, textAlign: 'center', color: 'var(--text2)' }}><div className="table-empty-msg">{onlyReady ? 'Chưa có đơn nào sẵn sàng giao' : 'Chưa có PO nào'}</div></td></tr>
            )}
          </tbody>
        </table>
      </div></div>
      )}

      <Modal open={showCreate} onClose={() => setShowCreate(false)} maxWidth={680}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-5)' }}>
              <div style={{ fontWeight: 700, fontSize: 17 }}>Tạo PO mới</div>
              <button onClick={() => setShowCreate(false)} style={{ background: 'transparent', border: 'none', cursor: 'pointer' }}><X size={18} /></button>
            </div>

            {formError && (
              <div style={{ padding: '8px 12px', marginBottom: 'var(--space-4)', borderRadius: 'var(--radius)', background: 'rgba(226,75,74,.1)', border: '1px solid var(--fg-e24b4a)', color: 'var(--fg-e24b4a)', fontSize: 13 }}>
                {formError}
              </div>
            )}

            <div style={{ marginBottom: 'var(--space-4)' }}>
              <Field label="Mã đơn hàng *">
                <input
                  value={form.orderCode}
                  onChange={e => setForm(f => ({ ...f, orderCode: e.target.value }))}
                  placeholder="Mã đơn hàng (vd mã PO giấy của khách) *"
                />
              </Field>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 14, marginBottom: 'var(--space-4)' }}>
              <Field label="Khách hàng *">
                <SearchableSelect
                  displayValue={(customers ?? []).find(c => String(c.id) === form.customerId)?.name ?? ''}
                  options={customers ?? []}
                  getKey={c => String(c.id)}
                  getSearchText={c => `${c.name} ${c.phone}`}
                  renderOption={c => <><strong>{c.name}</strong> <span style={{ color: 'var(--text3)' }}>— {c.phone}</span></>}
                  onSelect={c => setForm(f => {
                    const preAssigned = skusForCustomer(c.name)
                    return {
                      ...f,
                      customerId: String(c.id),
                      // Khách hàng đã có sẵn SKU đã duyệt (gán lúc "Tạo SKU mới") thì tự fill vào
                      // "SKU trong PO" luôn, khỏi phải tìm/chọn lại thủ công từng dòng.
                      items: preAssigned.length > 0
                        ? preAssigned.map((pf) => ({
                            mfgProductId: pf.mfgProduct!.id,
                            skuCode: pf.mfgProduct!.factoryCode,
                            skuName: pf.mfgProduct!.name,
                            totalQty: '',
                            deliveryDate: '',
                            wireMaterialId: singlePick(optionsByProduct.get(pf.mfgProduct!.id)?.wireOptions),
                            cushionMaterialId: singlePick(optionsByProduct.get(pf.mfgProduct!.id)?.cushionOptions),
                          }))
                        : keepItemsOfCustomer(f.items, c.name),
                    }
                  })}
                  placeholder="Tìm hoặc chọn khách hàng *"
                  emptyText="Không tìm thấy khách hàng"
                />
              </Field>
              <Field label="Ngày đặt">
                <DatePicker value={form.orderDate} onChange={v => setForm(f => ({ ...f, orderDate: v }))} />
              </Field>
            </div>

            <div style={{ marginBottom: 'var(--space-5)' }}>
              <Field label="File đính kèm (PO, hợp đồng...)">
                {/* Nút "Choose File / No file chosen" gốc do trình duyệt vẽ theo ngôn ngữ máy - ẩn
                    input thật, <label> bọc ngoài vẫn mở hộp chọn file khi bấm. */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 6px', border: '1px solid var(--border)', borderRadius: 'var(--radius)', background: 'var(--surface)' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0, padding: '5px 10px', fontSize: 12, fontWeight: 500, border: '1px solid var(--border2)', borderRadius: 6, background: 'var(--surface2)', cursor: 'pointer' }}>
                    <Paperclip size={12} /> Chọn file
                    <input
                      key={form.attachmentFile ? 'has-file' : 'empty'}
                      type="file"
                      style={{ display: 'none' }}
                      onChange={e => {
                        const file = e.target.files?.[0]
                        setForm(f => ({ ...f, attachmentName: file?.name ?? '', attachmentFile: file ?? null }))
                      }}
                    />
                  </label>
                  <span style={{ flex: 1, minWidth: 0, fontSize: 12, color: form.attachmentName ? 'var(--text)' : 'var(--text3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {form.attachmentName || 'Chưa chọn file'}
                  </span>
                  {form.attachmentName && (
                    <button
                      type="button"
                      onClick={() => setForm(f => ({ ...f, attachmentName: '', attachmentFile: null }))}
                      aria-label="Bỏ file đã chọn"
                      title="Bỏ file đã chọn"
                      style={{ display: 'flex', flexShrink: 0, padding: 4, border: 'none', background: 'transparent' }}
                    >
                      <X size={14} color="var(--text3)" />
                    </button>
                  )}
                </div>
              </Field>
            </div>

            <div style={{ ...sectionLabel, marginBottom: 'var(--space-2)' }}>SKU trong PO</div>
            {!isMobile && (
              <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 135px 100px 28px', gap: 6, marginBottom: 6 }}>
                {['SKU', 'Hạn giao *', 'Tổng số *', ''].map(h => (
                  <div key={h} style={{ fontSize: 11, fontWeight: 600, color: 'var(--text3)' }}>{h}</div>
                ))}
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: isMobile ? 10 : 8, marginBottom: 8 }}>
              {form.items.map((it, i) => (
                <div key={i} style={isMobile
                  // Điện thoại: SKU chiếm trọn dòng đầu, Hạn giao/Tổng số/xoá chia dòng dưới.
                  ? { display: 'grid', gridTemplateColumns: '1fr 1fr 28px', gap: 6, alignItems: 'center', padding: 10, border: '1px solid var(--border)', borderRadius: 'var(--radius)' }
                  : { display: 'grid', gridTemplateColumns: '1.6fr 135px 100px 28px', gap: 6, alignItems: 'center' }}>
                  <div style={isMobile ? { gridColumn: '1 / -1' } : undefined}>
                  <SearchableSelect
                    displayValue={skuLabel(it.skuCode, it.skuName)}
                    options={skuOptions}
                    // Xoá chữ / gõ khác đi thì bỏ SKU đã chọn của dòng (test tay 09/11 điểm 11) - tránh nhìn như chưa chọn mà vẫn lưu SKU cũ.
                    onQueryChange={(text) => {
                      if (it.skuCode && text !== skuLabel(it.skuCode, it.skuName)) {
                        setItem(i, { mfgProductId: '', skuCode: '', skuName: '', wireMaterialId: '', cushionMaterialId: '' })
                      }
                    }}
                    getKey={o => o.id}
                    getSearchText={o => `${o.code} ${o.name} ${o.customerName}`}
                    renderOption={o => <><strong>{o.code}</strong> <span style={{ color: 'var(--text3)' }}>{o.name && o.name !== o.code ? `— ${o.name}` : ''}{o.customerName ? ` · ${o.customerName}` : ''}</span></>}
                    // Đổi SKU thì bỏ lựa chọn dây/nệm cũ - danh sách của SKU mới khác hoàn toàn.
                    onSelect={o => setItem(i, {
                      mfgProductId: o.id, skuCode: o.code, skuName: o.name,
                      wireMaterialId: singlePick(optionsByProduct.get(o.id)?.wireOptions),
                      cushionMaterialId: singlePick(optionsByProduct.get(o.id)?.cushionOptions),
                    })}
                    placeholder="Tìm hoặc chọn SKU đã duyệt *"
                    emptyText={selectedCustomerName ? 'Khách hàng này chưa có SKU đã duyệt' : 'Chọn khách hàng trước để xem SKU của khách đó'}
                  />
                  </div>
                  <div>
                    <DatePicker value={it.deliveryDate} onChange={v => setItem(i, { deliveryDate: v })} title="Hạn giao" placeholder="Hạn giao *" clearable />
                    {it.skuCode.trim() && isPastDelivery(it) && (
                      <div style={{ fontSize: 11, color: 'var(--fg-b45309)', marginTop: 2 }}>Hạn giao đã qua</div>
                    )}
                  </div>
                  <div>
                    <input type="number" min={1} step={1} inputMode="numeric" value={it.totalQty} onChange={e => setItem(i, { totalQty: e.target.value })} placeholder="Tổng số *" />
                    {it.skuCode.trim() && isFractionalQty(it) && (
                      <div style={{ fontSize: 11, color: 'var(--fg-e24b4a)', marginTop: 2 }}>Số bộ phải là số nguyên</div>
                    )}
                  </div>
                  <button onClick={() => removeItem(i)} disabled={form.items.length === 1} style={{ padding: 4, background: 'transparent', border: 'none', cursor: form.items.length === 1 ? 'not-allowed' : 'pointer', opacity: form.items.length === 1 ? 0.3 : 1, display: 'flex' }}>
                    <Trash2 size={13} color="var(--fg-e24b4a)" />
                  </button>
                  <ItemOptionPickers
                    options={optionsByProduct.get(it.mfgProductId)}
                    wireMaterialId={it.wireMaterialId}
                    cushionMaterialId={it.cushionMaterialId}
                    onChange={(patch) => setItem(i, patch)}
                    isMobile={isMobile}
                  />
                </div>
              ))}
            </div>
            <button onClick={addItem} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 10px', fontSize: 12, border: '1px dashed var(--border)', borderRadius: 'var(--radius)', background: 'transparent', cursor: 'pointer', color: 'var(--text2)', marginBottom: 'var(--space-4)' }}>
              <Plus size={12} /> Thêm SKU
            </button>

            {filledItems.length > 0 && missingChoice && (
              <div style={{ fontSize: 12, color: 'var(--fg-b45309)', marginTop: 8 }}>
                SKU có nhiều màu dây/vải nệm - chọn đủ Màu dây và Màu vải (nệm / sofa) cho từng dòng thì mới lưu được.
              </div>
            )}
            {missingFields.length > 0 && (
              <div style={{ fontSize: 12, color: 'var(--fg-b45309)', marginTop: 8 }}>
                Còn thiếu: {missingFields.join(', ')} - điền đủ thì mới lưu được.
              </div>
            )}

            <Field label="Ghi chú">
              <input value={form.note} onChange={e => setForm(f => ({ ...f, note: e.target.value }))} placeholder="Ghi chú" />
            </Field>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: isMobile ? 'var(--space-5)' : 'var(--space-6)' }}>
              <button onClick={() => setShowCreate(false)} style={btnSecondary}>Hủy</button>
              <button onClick={handleSave} disabled={saving || !canSave}
                style={buttonStyle('primary', 'md', saving || !canSave)}>
                {saving ? 'Đang lưu...' : 'Lưu'}
              </button>
            </div>
      </Modal>
      {pastConfirmModal}
    </div>
  )
}

// ── Trang chi tiết: Chi tiết sản xuất + Chi tiết xuất hàng (2 tab riêng) ─────
type DetailTab = 'production' | 'shipping'

function PODetailView({ po, onBack, onDeleted, onUpdated, canWrite }: { po: SalesOrder; onBack: () => void; onDeleted: () => void | Promise<void>; onUpdated: (fresh: SalesOrder) => void; canWrite: boolean }) {
  const [tab, setTab] = useState<DetailTab>('production')
  // LS2 19/11: dòng chưa duyệt sản xuất đổi / bỏ chọn được màu dây, vải nệm (định mức đổi tick sau khi lên đơn).
  const [choiceItem, setChoiceItem] = useState<SalesOrderItem | null>(null)
  // Huỷ lệnh câu 2 (24/11/2026): khách huỷ hẳn thì Sales huỷ dòng đơn.
  const [cancelItem, setCancelItem] = useState<SalesOrderItem | null>(null)
  // 01/12/2026: dòng đơn nào đang mở khối lịch sử huỷ lệnh.
  const [histOpen, setHistOpen] = useState<Record<string, boolean>>({})
  const { ask, confirmModal } = useConfirm()
  const isMobile = useIsMobile()

  const paidExcludingDeposit = po.paidAmount - po.depositAmount
  const remainingAmount = po.totalValue - po.paidAmount

  const TABS: { id: DetailTab; label: string }[] = [
    { id: 'production', label: 'Chi tiết sản xuất' },
    { id: 'shipping', label: 'Chi tiết xuất hàng' },
  ]

  const handleDelete = () => {
    ask(
      {
        title: 'Xoá đơn hàng',
        message: `Xoá đơn hàng ${po.orderCode} — ${po.customerName}? Hành động này không thể hoàn tác.`,
        danger: true,
        confirmLabel: 'Xoá',
      },
      async () => {
        await api.deleteSalesOrder(po.id)
        await onDeleted()
      },
    )
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 'var(--space-4)' }}>
        <button
          onClick={onBack}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '5px 12px', fontSize: 12, fontWeight: 500, border: '1px solid var(--border)', borderRadius: 6, background: 'var(--surface)', cursor: 'pointer', color: 'var(--text2)' }}
        >
          <ChevronLeft size={13} /> Danh sách đơn hàng
        </button>
        {canWrite && (
        <button
          onClick={handleDelete}
          disabled={!!po.deleteBlockedReason}
          title={po.deleteBlockedReason ?? undefined}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 12px', fontSize: 12, fontWeight: 500,
            border: `1px solid ${po.deleteBlockedReason ? 'var(--border)' : 'var(--fg-e24b4a)'}`, borderRadius: 6, background: 'var(--surface)',
            cursor: po.deleteBlockedReason ? 'not-allowed' : 'pointer',
            color: po.deleteBlockedReason ? 'var(--text3)' : 'var(--fg-e24b4a)',
            opacity: po.deleteBlockedReason ? 0.6 : 1,
          }}
        >
          <Trash2 size={13} /> Xoá đơn hàng
        </button>
        )}
      </div>

      <div style={{ marginBottom: 'var(--space-4)' }}>
        <div style={{ fontWeight: 700, fontSize: isMobile ? 17 : 20, wordBreak: 'break-word' }}>{po.orderCode} — {po.customerName}</div>
        <div style={pageSubtitle}>
          Ngày đặt {format(new Date(po.orderDate), 'dd/MM/yyyy')}
          {po.deliveryDate && <> · Hạn giao {format(new Date(po.deliveryDate), 'dd/MM/yyyy')}</>}
        </div>
        {po.attachmentUrl && (
          <a href={po.attachmentUrl} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--blue)', textDecoration: 'none', marginTop: 6, maxWidth: '100%' }}>
            <Paperclip size={12} style={{ flexShrink: 0 }} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{po.attachmentName || 'File đính kèm'}</span>
          </a>
        )}
      </div>

      <div style={{ display: 'flex', borderBottom: '1px solid var(--border)', marginBottom: 'var(--space-6)' }}>
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
              flex: isMobile ? 1 : undefined, whiteSpace: 'nowrap',
              padding: isMobile ? '10px 8px' : '10px 20px', border: 'none',
              borderBottom: tab === t.id ? '2px solid var(--blue)' : '2px solid transparent',
              background: 'transparent',
              color: tab === t.id ? 'var(--blue)' : 'var(--text3)',
              fontWeight: tab === t.id ? 600 : 400,
              fontSize: 13, cursor: 'pointer',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'production' && (
        <div className="card" style={{ padding: isMobile ? 16 : 20 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {po.items.map((item) => (
              <div key={item.id}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 12, marginBottom: 10 }}>
                  <strong>{item.skuCode}</strong>{item.skuName && item.skuName !== item.skuCode ? <span style={{ color: 'var(--text3)' }}> — {item.skuName}</span> : ''}
                  <MaterialChoiceTags wire={item.wireMaterial} cushion={item.cushionMaterial} />
                  <span style={{ color: 'var(--text2)' }}>SL {fmtQty(item.totalQty)}</span>
                  {item.cancelledAt ? (
                    <span title={item.cancelReason ?? undefined} style={{ padding: '2px 8px', borderRadius: 10, fontSize: 11, fontWeight: 600, background: 'var(--bg-fee2e2)', color: 'var(--fg-a32d2d)' }}>
                      Đã huỷ dòng {format(new Date(item.cancelledAt), 'dd/MM/yyyy')}
                    </span>
                  ) : (
                    <StatusBadge status={item.status} />
                  )}
                  {/* 01/12/2026: chip "Từng huỷ lệnh" giữ mãi; bấm mở khối lịch sử bên dưới. */}
                  {cancelChipText(item.cancelHistory) && (
                    <button
                      type="button"
                      onClick={() => setHistOpen(s => ({ ...s, [item.id]: !s[item.id] }))}
                      aria-expanded={!!histOpen[item.id]}
                      title="Bấm để xem lịch sử huỷ lệnh"
                      style={{ padding: '2px 8px', borderRadius: 10, fontSize: 11, fontWeight: 600, border: 'none', cursor: 'pointer', textAlign: 'left', maxWidth: '100%', background: 'var(--bg-fef3c7, #fef3c7)', color: 'var(--fg-92400e, #92400e)' }}
                    >
                      {cancelChipText(item.cancelHistory)}
                    </button>
                  )}
                  {canWrite && !item.cancelledAt && item.status === 'LEN_KE_HOACH' && item.mfgProductId && (
                    <button onClick={() => setChoiceItem(item)} style={{ ...btnSecondary, padding: '3px 10px', fontSize: 11 }}>
                      Đổi màu dây / vải nệm
                    </button>
                  )}
                  {canWrite && !item.cancelledAt && item.shippedQty === 0 && (
                    <button onClick={() => setCancelItem(item)} style={{ ...btnSecondary, padding: '3px 10px', fontSize: 11, color: 'var(--fg-e24b4a)', borderColor: 'var(--fg-e24b4a)' }}>
                      Huỷ dòng
                    </button>
                  )}
                </div>
                {item.cancelledAt ? (
                  <div style={{ fontSize: 12, color: 'var(--text3)' }}>Lý do: {item.cancelReason || '—'}</div>
                ) : (
                  <ProductionStepper status={item.status} vertical={isMobile} />
                )}
                {histOpen[item.id] && item.cancelHistory && item.cancelHistory.length > 0 && (
                  <div style={{ marginTop: 10, padding: '8px 10px', borderRadius: 8, background: 'var(--bg-fef3c7, #fef3c7)', fontSize: 12 }}>
                    <div style={{ fontWeight: 600, marginBottom: 4 }}>Lịch sử huỷ lệnh</div>
                    <div style={{ display: 'grid', gap: 4 }}>
                      {item.cancelHistory.map(h => (
                        <div key={h.requestId} style={{ overflowWrap: 'anywhere' }}>{cancelHistoryLine(h)}</div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'shipping' && (
        <div className="card" style={{ padding: isMobile ? 16 : 20 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 18 }}>
            {po.items.map((item) => {
              const itemRemaining = item.totalQty - item.shippedQty
              return (
                <div key={item.id}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, marginBottom: 8 }}>
                    <strong>{item.skuCode}</strong>{item.skuName && item.skuName !== item.skuCode ? <span style={{ color: 'var(--text3)' }}> — {item.skuName}</span> : ''}
                    <MaterialChoiceTags wire={item.wireMaterial} cushion={item.cushionMaterial} />
                  </div>
                  <div style={{ marginBottom: 8 }}><ContainerLoadHint containerLoad={item.containerLoad} qty={item.totalQty} /></div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: isMobile ? 6 : 10 }}>
                    <StatTile label="Tổng số lượng" value={fmtQty(item.totalQty)} />
                    <StatTile label="Đã xuất hàng" value={fmtQty(item.shippedQty)} />
                    <StatTile label="Còn lại" value={fmtQty(itemRemaining)} />
                  </div>
                </div>
              )
            })}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)', gap: isMobile ? 6 : 10, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
            <StatTile label="Đã thanh toán (trừ cọc)" value={`${fmtMoney(paidExcludingDeposit)}đ`} />
            <StatTile label="Số tiền còn lại" value={`${fmtMoney(remainingAmount)}đ`} color={remainingAmount > 0 ? 'var(--fg-a32d2d)' : 'var(--fg-3b6d11)'} />
          </div>
        </div>
      )}

      {choiceItem && (
        <ItemChoiceModal
          orderId={po.id}
          item={choiceItem}
          onClose={() => setChoiceItem(null)}
          onSaved={(fresh) => { setChoiceItem(null); onUpdated(fresh) }}
        />
      )}
      {cancelItem && (
        <ItemCancelModal
          orderId={po.id}
          item={cancelItem}
          onClose={() => setCancelItem(null)}
          onSaved={(fresh) => { setCancelItem(null); onUpdated(fresh) }}
        />
      )}
      {confirmModal}
    </div>
  )
}

/** Huỷ lệnh câu 2 (nghiệp vụ 24/11/2026): khách huỷ hẳn thì Sales huỷ 1 dòng đơn, bắt buộc ghi lý do. Dòng đang có lệnh sản xuất
 *  thì BE báo để KHSX đề nghị huỷ lệnh (Sếp duyệt) trước - huỷ lệnh không tự huỷ dòng đơn. */
function ItemCancelModal({ orderId, item, onClose, onSaved }: {
  orderId: string
  item: SalesOrderItem
  onClose: () => void
  onSaved: (fresh: SalesOrder) => void
}) {
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const empty = reason.trim() === ''

  const save = async () => {
    if (empty) return
    setSaving(true)
    setError(null)
    try {
      onSaved(await api.cancelSalesOrderItem(orderId, item.id, reason.trim()))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không huỷ được dòng')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open onClose={onClose} maxWidth={520}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-4)' }}>
        <div style={{ fontWeight: 700, fontSize: 16 }}>Huỷ dòng {item.skuCode} — SL {fmtQty(item.totalQty)}</div>
        <button onClick={onClose} style={{ background: 'transparent', border: 'none', cursor: 'pointer' }}><X size={18} /></button>
      </div>
      <div style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 10 }}>
        Dùng khi khách huỷ hẳn dòng này. Dòng đã huỷ không lên lệnh sản xuất, không xếp booking được và không mở lại được.
        Nếu dòng đang có lệnh sản xuất, KHSX cần đề nghị huỷ lệnh (Sếp duyệt) trước.
      </div>
      <label style={{ fontSize: 12, fontWeight: 600 }}>Lý do huỷ *</label>
      <textarea
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        rows={3}
        maxLength={500}
        placeholder="Vd: Khách huỷ đơn"
        style={{ width: '100%', marginTop: 4, padding: 8, fontSize: 13, border: '1px solid var(--border)', borderRadius: 6, boxSizing: 'border-box' }}
      />
      {error && <div style={{ color: 'var(--fg-e24b4a)', fontSize: 12, marginTop: 10 }}>{error}</div>}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 'var(--space-5)' }}>
        <button onClick={onClose} style={btnSecondary}>Đóng</button>
        <button className="primary" onClick={save} disabled={saving || empty}
          style={{ background: 'var(--fg-e24b4a)', borderColor: 'var(--fg-e24b4a)', ...(saving || empty ? { opacity: 0.5, cursor: 'not-allowed' } : null) }}>
          {saving ? 'Đang huỷ...' : 'Huỷ dòng'}
        </button>
      </div>
    </Modal>
  )
}

/** LS2 19/11: đổi màu dây / vải nệm của 1 dòng đơn theo bản định mức đang dùng. Loại nào bản định mức không còn
 *  tick mà dòng vẫn đang chọn thì tự bỏ chọn khi lưu - trước đây không xoá được nên Sếp duyệt bị chặn mãi. */
function ItemChoiceModal({ orderId, item, onClose, onSaved }: {
  orderId: string
  item: SalesOrderItem
  onClose: () => void
  onSaved: (fresh: SalesOrder) => void
}) {
  const isMobile = useIsMobile()
  const [options, setOptions] = useState<SkuOrderOptions | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [wire, setWire] = useState(item.wireMaterial?.materialId ?? '')
  const [cushion, setCushion] = useState(item.cushionMaterial?.materialId ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!item.mfgProductId) return
    api.getSkuOrderOptions(item.mfgProductId)
      .then((o) => {
        setOptions(o)
        // Lựa chọn cũ không còn trong bản định mức thì để trống cho Sales chọn lại; chỉ có 1 lựa chọn thì chọn sẵn.
        const fit = (cur: string, list: SkuMaterialOption[]) =>
          list.some((x) => x.materialId === cur) ? cur : list.length === 1 ? list[0].materialId : ''
        setWire((cur) => fit(cur, o.wireOptions))
        setCushion((cur) => fit(cur, o.cushionOptions))
      })
      .catch((e) => setLoadError(e instanceof Error ? e.message : 'Không tải được lựa chọn của sản phẩm'))
  }, [item.mfgProductId])

  const missing = !!options && ((options.wireOptions.length > 0 && !wire) || (options.cushionOptions.length > 0 && !cushion))
  const dropped = options
    ? [
        options.wireOptions.length === 0 && item.wireMaterial && 'màu dây',
        options.cushionOptions.length === 0 && item.cushionMaterial && 'màu vải nệm',
      ].filter((x): x is string => !!x)
    : []
  const noChoiceAtAll = !!options && options.wireOptions.length === 0 && options.cushionOptions.length === 0

  const save = async () => {
    if (!options || missing) return
    setSaving(true)
    setError(null)
    try {
      const fresh = await api.updateSalesOrderItemChoice(orderId, item.id, {
        wireMaterialId: options.wireOptions.length === 0 ? null : wire,
        cushionMaterialId: options.cushionOptions.length === 0 ? null : cushion,
      })
      onSaved(fresh)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không lưu được')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open onClose={onClose} maxWidth={560}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-4)' }}>
        <div style={{ fontWeight: 700, fontSize: 16 }}>Đổi màu dây / vải nệm — {item.skuCode}</div>
        <button onClick={onClose} style={{ background: 'transparent', border: 'none', cursor: 'pointer' }}><X size={18} /></button>
      </div>
      {loadError && <div style={{ color: 'var(--fg-e24b4a)', fontSize: 12, marginBottom: 10 }}>{loadError}</div>}
      {!options && !loadError && <div style={{ fontSize: 12, color: 'var(--text3)' }}>Đang tải lựa chọn...</div>}
      {options && (
        <div style={{ display: 'grid', gap: 10 }}>
          {noChoiceAtAll && (
            <div style={{ fontSize: 12, color: 'var(--text2)' }}>Định mức hiện tại của sản phẩm không có lựa chọn màu dây / vải nệm.</div>
          )}
          {dropped.length > 0 && (
            <div style={{ fontSize: 12, color: 'var(--fg-a32d2d)' }}>
              Định mức hiện tại không còn lựa chọn {dropped.join(' và ')} - khi lưu sẽ bỏ chọn {dropped.join(' và ')} của dòng này.
            </div>
          )}
          <ItemOptionPickers
            options={options}
            wireMaterialId={wire}
            cushionMaterialId={cushion}
            onChange={(p) => { if (p.wireMaterialId !== undefined) setWire(p.wireMaterialId); if (p.cushionMaterialId !== undefined) setCushion(p.cushionMaterialId) }}
            isMobile={isMobile}
          />
        </div>
      )}
      {error && <div style={{ color: 'var(--fg-e24b4a)', fontSize: 12, marginTop: 10 }}>{error}</div>}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 'var(--space-5)' }}>
        <button onClick={onClose} style={btnSecondary}>Hủy</button>
        <button onClick={save} disabled={saving || !options || missing}
          style={buttonStyle('primary', 'md', saving || !options || missing)}>
          {saving ? 'Đang lưu...' : 'Lưu'}
        </button>
      </div>
    </Modal>
  )
}

/** Hai ô "Loại dây" / "Loại nệm" của 1 dòng đơn - lấy từ tick của định mức đã duyệt. Không hiện gì
 *  khi SKU không có lựa chọn loại nào (hoặc chưa chọn SKU). */
function ItemOptionPickers({ options, wireMaterialId, cushionMaterialId, onChange, isMobile }: {
  options: SkuOrderOptions | undefined
  wireMaterialId: string
  cushionMaterialId: string
  onChange: (patch: { wireMaterialId?: string; cushionMaterialId?: string }) => void
  isMobile: boolean
}) {
  if (!options || (options.wireOptions.length === 0 && options.cushionOptions.length === 0)) return null
  const renderOption = (o: SkuMaterialOption) => (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      {o.imageUrl
        // eslint-disable-next-line @next/next/no-img-element -- URL Cloudinary động (ảnh mẫu vật tư), không hợp với tối ưu tĩnh của next/image
        ? <img src={o.imageUrl} alt="" width={28} height={28} style={{ borderRadius: 4, objectFit: 'cover', flexShrink: 0 }} />
        : <span style={{ width: 28, height: 28, borderRadius: 4, background: 'var(--surface2)', flexShrink: 0 }} />}
      <span><strong>{o.materialCode}</strong> <span style={{ color: 'var(--text3)' }}>— {o.materialName}</span></span>
    </span>
  )
  const picker = (label: string, list: SkuMaterialOption[], value: string, onPick: (id: string) => void) => {
    if (list.length === 0) return null
    const selected = list.find((o) => o.materialId === value)
    return (
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text3)', marginBottom: 4 }}>{label} *</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {/* Ảnh loại đã chọn - bấm để xem lớn (ảnh trong danh sách xổ xuống chỉ để nhận diện lúc chọn). */}
          <ZoomableImage url={selected?.imageUrl} size={40} title={selected ? `${selected.materialCode} — ${selected.materialName}` : undefined} />
          <div style={{ flex: 1, minWidth: 0 }}>
        <SearchableSelect
          displayValue={selected ? `${selected.materialCode} — ${selected.materialName}` : ''}
          options={list}
          getKey={(o) => o.materialId}
          getSearchText={(o) => `${o.materialCode} ${o.materialName} ${o.materialSpec ?? ''}`}
          renderOption={renderOption}
          onSelect={(o) => onPick(o.materialId)}
          placeholder={`Chọn ${label.toLowerCase()} *`}
          emptyText="Không có lựa chọn"
        />
          </div>
        </div>
      </div>
    )
  }
  return (
    <div style={{ gridColumn: '1 / -1', display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 8 }}>
      {picker('Màu dây', options.wireOptions, wireMaterialId, (id) => onChange({ wireMaterialId: id }))}
      {picker('Màu vải (nệm / sofa)', options.cushionOptions, cushionMaterialId, (id) => onChange({ cushionMaterialId: id }))}
    </div>
  )
}

function StatTile({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div style={{ background: 'var(--surface2)', borderRadius: 'var(--radius)', padding: '10px 12px' }}>
      <div style={{ fontSize: 10, color: 'var(--text3)', marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 15, fontWeight: 700, color: color ?? 'var(--text)' }}>{value}</div>
    </div>
  )
}

function ProductionStepper({ status, vertical = false }: { status: SalesOrderStatus; vertical?: boolean }) {
  const doneIndex = status === 'HOAN_THANH' ? SALES_PRODUCTION_STAGES.length : SALES_PRODUCTION_STAGES.indexOf(status)
  // Điện thoại: 6 mốc ngang không đủ chỗ (chỉ hiện được ~2 mốc) - xếp dọc, nhãn nằm cạnh chấm.
  if (vertical) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {SALES_PRODUCTION_STAGES.map((stage, i) => {
          const isDone = i < doneIndex
          const isActive = i === doneIndex
          const isLast = i === SALES_PRODUCTION_STAGES.length - 1
          return (
            <div key={stage} style={{ display: 'flex', gap: 10 }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <div style={{
                  width: 22, height: 22, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: isDone ? 'var(--bg-15803d)' : isActive ? 'var(--bg-1565c0)' : 'var(--surface2)',
                  color: isDone || isActive ? '#fff' : 'var(--text3)',
                  fontSize: 11, fontWeight: 700, flexShrink: 0,
                }}>
                  {isDone ? <Check size={12} /> : i + 1}
                </div>
                {!isLast && <div style={{ width: 2, flex: 1, minHeight: 12, background: isDone ? 'var(--bg-15803d)' : 'var(--border)' }} />}
              </div>
              <div style={{ fontSize: 12, lineHeight: '22px', paddingBottom: isLast ? 0 : 8, color: isActive ? 'var(--fg-1565c0)' : isDone ? 'var(--fg-15803d)' : 'var(--text3)', fontWeight: isActive ? 700 : 500 }}>
                {SALES_ORDER_STATUS_LABEL[stage]}
              </div>
            </div>
          )
        })}
      </div>
    )
  }
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start' }}>
      {SALES_PRODUCTION_STAGES.map((stage, i) => {
        const isDone = i < doneIndex
        const isActive = i === doneIndex
        const isLast = i === SALES_PRODUCTION_STAGES.length - 1
        return (
          <div key={stage} style={{ display: 'flex', alignItems: 'flex-start', flex: isLast ? '0 0 auto' : 1 }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5, minWidth: 66 }}>
              <div style={{
                width: 22, height: 22, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: isDone ? 'var(--bg-15803d)' : isActive ? 'var(--bg-1565c0)' : 'var(--surface2)',
                color: isDone || isActive ? '#fff' : 'var(--text3)',
                fontSize: 11, fontWeight: 700, flexShrink: 0,
              }}>
                {isDone ? <Check size={12} /> : i + 1}
              </div>
              <div style={{ fontSize: 10, color: isActive ? 'var(--fg-1565c0)' : isDone ? 'var(--fg-15803d)' : 'var(--text3)', fontWeight: isActive ? 700 : 500, textAlign: 'center' }}>
                {SALES_ORDER_STATUS_LABEL[stage]}
              </div>
            </div>
            {!isLast && (
              <div style={{ flex: 1, height: 2, background: isDone ? 'var(--bg-15803d)' : 'var(--border)', marginTop: 10 }} />
            )}
          </div>
        )
      })}
    </div>
  )
}

// ── Combobox tìm kiếm dùng chung: nhập để tìm hoặc mở dropdown để chọn ───────
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text2)', display: 'block', marginBottom: 6 }}>{label}</label>
      {children}
    </div>
  )
}
