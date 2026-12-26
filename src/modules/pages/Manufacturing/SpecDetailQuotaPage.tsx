import { useEffect, useRef, useState } from 'react'
import { focusAttr } from '../../../utils/notificationLink'
import { format } from 'date-fns'
import { ChevronRight, ChevronLeft, Copy, Pencil, X } from 'lucide-react'
import SkuImageThumb from '../../../components/SkuImageThumb'
import MaterialPicker, { type PickedMaterial } from '../../../components/MaterialPicker'
import SearchableSelect from '../../../components/SearchableSelect'
import Modal from '../../../components/Modal'
import { useFetch } from '../../../hooks/useFetch'
import { useConfirm } from '../../../hooks/useConfirm'
import { buttonStyle } from '../../../components/ui/Button'
import FilterPills from '../../../components/FilterPills'
import { ReopenDiffTable } from '../ProductionPlan/ReopenDiffTable'
import { reopenPhase, phaseRowStatus, pendingChipLabel, isWaitingBoss, type ReopenPhase } from './reopenPhase'
import { QUOTA_LIST_FILTERS, matchQuotaFilter, type QuotaListFilter } from './quotaListFilter'
import { useMaterialGroupIds } from '../../../hooks/useMaterialGroupIds'
import * as api from '../../../services/api'
import { useAuth } from '../../../context/AuthContext'
import { useWorkQueue } from '../../../context/WorkQueueContext'
import SpecAccessoryCatalogPage from './SpecAccessoryCatalogPage'
import type { BaoBiDongGoiItem, DaySonItem, Sku, SkuMaterialOption, VatTuPhuKienItem } from '../../../types/sku'
import MaterialOptionsPanel from '../../../components/MaterialOptionsPanel'
import ContainerLoadEditor from '../../../components/ContainerLoadEditor'
import { isLoadContMissing, showLoadContMissingTag, LOAD_CONT_MISSING_LABEL } from '../../../utils/containerLoad'
import {
  countCushionLinesWithQty, dropBlankTickedCushionLines, hasNoCushionOption, NO_CUSHION_CODE, syncTickedCushionLines, tickedCushionsWithoutQty,
  withCushionLabel,
} from '../../../utils/cushionOptions'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import MobileListCards from '../../../components/MobileListCards'
import { BossPageHeader, Chip } from '../Boss/bossUi'
import LoadingState from '../../../components/LoadingState'
import LoadErrorState from '../../../components/LoadErrorState'
import { useRealtimeRefetch } from '../../../realtime/hooks'

// ─── Types ────────────────────────────────────────────────────────────
// "Định mức chi tiết" (Sơn/Phụ kiện/Bao bì) — 1 account nhập cả 3 nhóm trong 1 trang, gửi
// duyệt 1 lần (giống hệt cơ chế "định mức mảnh" ở SpecSteelPage.tsx, chỉ khác không có khái
// niệm mảnh — đây là danh sách phẳng thẳng theo SKU). Mỗi dòng gắn 1 Material thật qua
// materialId (chọn từ MaterialPicker theo nhóm đang chọn), số lượng quy đổi sang/từ
// DaySonItem (field `kg`) hoặc VatTuPhuKienItem/BaoBiDongGoiItem (field `quantity`) khi đọc/ghi.
type DetailLineGroup = 'daySon' | 'vatTuPhuKien' | 'baoBiDongGoi'
/** `isCushion` = dòng nệm: quy cách (`specs`) nhập tay theo SKU, lưu vào dòng định mức chứ không phải vật tư. */
type DetailLine = { id: number; group: DetailLineGroup; materialId: number; name: string; specs: string; unit: string; soLuong: string; isCushion?: boolean; withCushion?: boolean | null }
type BomItem = { id: string; ten: string; maKhachHang: string; thoiGian: string }

const GROUPS: DetailLineGroup[] = ['daySon', 'vatTuPhuKien', 'baoBiDongGoi']
const GROUP_LABELS: Record<DetailLineGroup, string> = { daySon: 'Sơn', vatTuPhuKien: 'Phụ kiện', baoBiDongGoi: 'Bao bì' }
const GROUP_CODE_LABELS: Record<DetailLineGroup, string> = { daySon: 'Mã sơn', vatTuPhuKien: 'Mã phụ kiện', baoBiDongGoi: 'Mã bao bì' }
const GROUP_QTY_LABELS: Record<DetailLineGroup, string> = { daySon: 'Khối lượng (kg)', vatTuPhuKien: 'Số lượng', baoBiDongGoi: 'Số lượng' }
// Cả 3 tab đều chọn vật tư từ chung 1 nhóm hệ thống "Vật tư khác" — lọc riêng từng tab qua
// Material.detailKind (gán ở Admin > Vật tư), không còn qua nhóm vật tư nữa (xem MaterialPicker.tsx).
// Tab Phụ kiện nhận cả phân loại "Nệm" (nệm vẫn là phụ kiện, có phân loại riêng để Sales chọn theo SKU).
const GROUP_DETAIL_KIND: Record<DetailLineGroup, 'PAINT' | 'ACCESSORY' | 'CUSHION' | 'PACKAGING' | Array<'PAINT' | 'ACCESSORY' | 'CUSHION' | 'PACKAGING'>> = {
  daySon: 'PAINT', vatTuPhuKien: ['ACCESSORY', 'CUSHION'], baoBiDongGoi: 'PACKAGING',
}
const GROUP_BADGE_COLORS: Record<DetailLineGroup, { bg: string; fg: string }> = {
  daySon: { bg: 'var(--bg-eff6ff)', fg: 'var(--fg-1d4ed8)' },
  vatTuPhuKien: { bg: 'var(--bg-ede9fe)', fg: 'var(--fg-6d28d9)' },
  baoBiDongGoi: { bg: 'var(--bg-d1fae5)', fg: 'var(--fg-065f46)' },
}

/** Tên dòng hiển thị: chỉ TÊN vật tư, không hiện mã. Bản nháp lưu từ trước đây ghép sẵn "MÃ — tên" vào `name` nên lọc bỏ phần mã
 *  ở đầu khi hiển thị (dòng tải từ máy chủ và dòng mới thêm giờ chỉ chứa tên). */
const lineLabel = (name: string) => name.replace(/^[A-Z]+-\d+\s+—\s+/, '')

type DetailQuotaPayload = { daySon: DaySonItem[]; vatTuPhuKien: VatTuPhuKienItem[]; baoBiDongGoi: BaoBiDongGoiItem[] }

/** DetailLine[] (state form) -> shape BE nhận ở updateSkuDetailQuota/saveSkuDetailDraft - dùng
 *  chung cho cả nộp thật (submitAll) lẫn tạm lưu (xem "Tạm lưu" dưới) để khỏi lặp logic gom nhóm. */
function toDetailQuotaPayload(lines: DetailLine[]): DetailQuotaPayload {
  const toLine = (l: DetailLine) => ({ materialId: String(l.materialId), name: l.name, unit: l.unit || undefined })
  return {
    daySon: lines.filter(l => l.group === 'daySon').map(l => ({ ...toLine(l), kg: l.soLuong.trim() !== '' ? Number(l.soLuong) : undefined })),
    vatTuPhuKien: lines.filter(l => l.group === 'vatTuPhuKien').map(l => ({
      ...toLine(l),
      ...(l.isCushion ? { isCushion: true, specifications: l.specs.trim() || undefined } : {}),
      quantity: l.soLuong.trim() !== '' ? Number(l.soLuong) : undefined,
    })),
    baoBiDongGoi: lines.filter(l => l.group === 'baoBiDongGoi').map(l => ({
      ...toLine(l),
      ...(typeof l.withCushion === 'boolean' ? { withCushion: l.withCushion } : {}),
      quantity: l.soLuong.trim() !== '' ? Number(l.soLuong) : undefined,
    })),
  }
}

/** Chiều ngược lại - dùng cho cả openBom (từ quotaManagement.materialType đã duyệt/đang chờ)
 *  lẫn khôi phục nháp tạm lưu (từ detailDraft, cùng shape). */
function toDetailLines(mt: DetailQuotaPayload | undefined, startId: number): { lines: DetailLine[]; nextId: number } {
  let id = startId
  const lines: DetailLine[] = [
    ...(mt?.daySon ?? []).map((it): DetailLine => ({ id: id++, group: 'daySon', materialId: Number(it.materialId) || 0, name: it.name, specs: it.specifications ?? '', unit: it.unit ?? '', soLuong: it.kg != null ? String(it.kg) : '' })),
    ...(mt?.vatTuPhuKien ?? []).map((it): DetailLine => ({ id: id++, group: 'vatTuPhuKien', materialId: Number(it.materialId) || 0, name: it.name, specs: it.specifications ?? '', unit: it.unit ?? '', soLuong: it.quantity != null ? String(it.quantity) : '', ...(it.isCushion ? { isCushion: true } : {}) })),
    ...(mt?.baoBiDongGoi ?? []).map((it): DetailLine => ({ id: id++, group: 'baoBiDongGoi', materialId: Number(it.materialId) || 0, name: it.name, specs: it.specifications ?? '', unit: it.unit ?? '', soLuong: it.quantity != null ? String(it.quantity) : '', ...(typeof it.withCushion === 'boolean' ? { withCushion: it.withCushion } : {}) })),
  ]
  return { lines, nextId: id }
}

/** "Sao chép từ SKU khác" phải lấy đúng bản MỚI NHẤT của SKU nguồn - nếu nguồn đang có nháp tạm
 *  lưu mới hơn lần gửi phê duyệt gần nhất (hoặc chưa từng gửi), ưu tiên nháp đó thay vì
 *  quotaManagement.materialType (dữ liệu đã nộp, có thể cũ hơn) - cùng logic resolve đã dùng ở
 *  openBom() cho CHÍNH SKU đang mở, áp dụng lại cho SKU KHÁC khi nó đóng vai trò nguồn copy
 *  (2026-10-19, theo yêu cầu người dùng - trước đó chỉ cho chọn SKU đã GỬI PHÊ DUYỆT làm nguồn). */
function resolveDetailSource(pf: Sku): {
  payload: DetailQuotaPayload | undefined
  cushionOptions: SkuMaterialOption[]
  isDraft: boolean
} {
  const entryAt = pf.quotaManagement?.entryMeta?.enteredAt
  const draftSavedAt = pf.detailDraftSavedAt
  if (draftSavedAt && (!entryAt || new Date(draftSavedAt) > new Date(entryAt))) {
    return { payload: pf.detailDraft, cushionOptions: pf.detailDraft?.cushionOptions ?? [], isDraft: true }
  }
  return {
    payload: pf.quotaManagement?.materialType,
    cushionOptions: pf.quotaManagement?.cushionOptions ?? [],
    isDraft: false,
  }
}

function totalDetailItems(payload: DetailQuotaPayload | undefined): number {
  return (payload?.daySon.length ?? 0) + (payload?.vatTuPhuKien.length ?? 0) + (payload?.baoBiDongGoi.length ?? 0)
}

function FL({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text3)', marginBottom: 4, textTransform: 'uppercase' as const }}>
      {children}
    </div>
  )
}

const inputStyle: React.CSSProperties = {
  width: '100%', padding: '7px 10px', fontSize: 13,
  border: '1px solid var(--border)', borderRadius: 'var(--radius)',
  background: 'var(--surface)', color: 'var(--text)',
  outline: 'none', boxSizing: 'border-box',
}

// Quy cách chỉ đọc — lấy từ Material.spec (catalog Admin > Vật tư) qua MaterialPicker, không cho gõ tay để tránh
// lệch với vật tư đang chọn. NGOẠI LỆ: nệm - quy cách nhập tay theo từng SKU (xem DetailLine.isCushion).
const specInputStyle: React.CSSProperties = {
  ...inputStyle, background: 'var(--surface2)', color: 'var(--text3)', cursor: 'not-allowed',
}

// ─── Main ─────────────────────────────────────────────────────────────
export default function SpecDetailQuotaPage({ subTab, onSubTabChange }: {
  subTab: 'dinh-muc' | 'catalog'
  onSubTabChange: (t: 'dinh-muc' | 'catalog') => void
}) {
  const { user } = useAuth()
  const { counts: workQueue } = useWorkQueue()
  const missingWithOrderCount = workQueue.specMissingLoadCont ?? 0
  const { ask, confirmModal } = useConfirm()
  // Admin được sửa định mức ngay cả khi KHSX/Sếp đã duyệt (ghi đè trực tiếp, không cần duyệt
  // lại - BE chặn mọi role khác, xem SkusService.resolveNonDraftOrAdminOverride, 2026-10-15).
  const isAdmin = user?.role === 'ADMIN'
  // Điện thoại: bảng dòng vật tư 7 cột -> thẻ; ô nhập form co giãn thay vì rộng cố định.
  const isMobile = useIsMobile()
  const fieldW = (w: number): React.CSSProperties => isMobile ? { flex: '1 1 130px', minWidth: 0 } : { width: w }
  const { data: skusData, isLoading: skusLoading, error: skusError, refetch: refetchSkus, mutate: mutateSkus } = useFetch<Sku[]>(() => api.getSkus(), [])
  // Vá lại đúng 1 dòng SKU trong cache bằng response vừa nhận - không gọi refetchSkus() (tải lại
  // cả danh sách) cho thao tác tạm lưu vì nó chạy mỗi giây lúc đang gõ (xem SpecSteelPage.tsx).
  const patchSku = (updated: Sku) => mutateSkus(prev => prev ? prev.map(s => s.id === updated.id ? updated : s) : prev)
  // Mảnh và chi tiết là 2 nhánh độc lập (tiến song song, không bắt buộc theo thứ tự) - chuyên viên
  // chi tiết thấy SKU ngay khi KHSX tạo, không cần chờ mảnh xong. Cùng điều kiện với SpecSteelPage.tsx.
  const skus = (skusData ?? []).filter(pf => pf.status !== 'DRAFT')
  // Sơn/Phụ kiện/Bao bì đều chọn vật tư từ chung 1 nhóm hệ thống "Vật tư khác" (OTHER) - BE
  // phân biệt 3 tab qua ConsumableBom.stage / BomAccessoryItem.kind, không phải qua nhóm vật tư.
  const { other: otherGroupId } = useMaterialGroupIds()
  const { data: materialsData } = useFetch(() => api.getMaterials(), [])
  // Nệm = vật tư nhóm "Vật tư khác" có Phân loại "Nệm" (gán ở Admin > Vật tư). Nệm vẫn là phụ kiện trong định
  // mức (BomAccessoryItem) nhưng có phân loại riêng để lọc ra đúng các loại nệm, không lẫn hàng trăm phụ kiện khác.
  const cushionCandidates = (materialsData ?? []).filter(m => otherGroupId != null && m.materialGroupId === otherGroupId && m.detailKind === 'CUSHION')

  const findPf = (id: string) => skus.find(pf => pf.id === id)
  // 15/12/2026: mã đã duyệt được tài khoản định mức "Mở lại để sửa" (BE giữ bản đang dùng tới khi Sếp duyệt bản mới).
  const reopenedOf = (id: string) => !!findPf(id)?.reopened
  const [reopenBusy, setReopenBusy] = useState(false)
  const [reopenError, setReopenError] = useState<string | null>(null)
  const reopenDetail = (id: string) => ask({
    title: 'Mở lại mã đã duyệt để sửa?',
    message: 'Định mức chi tiết đang dùng vẫn chạy cho lệnh sản xuất và bán hàng. Sửa xong bấm "Gửi phê duyệt": KHSX duyệt lại phần chi tiết rồi Sếp duyệt - lúc đó định mức mới mới thay định mức cũ (lệnh đang chạy vẫn giữ số cũ). Đổi ý thì bấm "Huỷ sửa lại".',
    confirmLabel: 'Mở lại để sửa',
    cancelLabel: 'Không',
  }, async () => {
    setReopenBusy(true); setReopenError(null)
    try { patchSku(await api.reopenSkuQuota(id, 'detail')) }
    catch (e) { setReopenError(e instanceof Error ? e.message : 'Không mở lại được') }
    finally { setReopenBusy(false) }
  })
  // Đang chờ Sếp duyệt bản sửa mà muốn sửa tiếp: gọi lại đúng API mở lại nhánh (BE cho phép khi chờ Sếp + đang sửa lại).
  const withdrawDetail = (id: string) => ask({
    title: 'Rút bản sửa về để sửa tiếp?',
    message: 'Bản sửa sẽ không còn chờ Sếp duyệt. Sửa xong bấm "Gửi phê duyệt" để KHSX và Sếp duyệt lại. Định mức đang dùng vẫn chạy cho lệnh và bán hàng.',
    confirmLabel: 'Rút về sửa tiếp',
    cancelLabel: 'Không',
  }, async () => {
    setReopenBusy(true); setReopenError(null)
    try { patchSku(await api.reopenSkuQuota(id, 'detail')) }
    catch (e) { setReopenError(e instanceof Error ? e.message : 'Không rút về được') }
    finally { setReopenBusy(false) }
  })
  const cancelReopen = (id: string) => ask({
    title: 'Huỷ sửa lại?',
    // Quản lý chốt 21/12/2026 (câu 7): mỗi người chỉ huỷ được bản sửa của phần mình, Admin huỷ cả mã.
    message: isAdmin
      ? 'Bỏ toàn bộ phần đang sửa (cả mảnh lẫn chi tiết nếu đã mở), mã trở về đã duyệt với định mức đang dùng.'
      : 'Bỏ phần đang sửa của định mức chi tiết, trở về như đang dùng. Định mức mảnh nếu đang có người sửa thì vẫn giữ nguyên.',
    confirmLabel: 'Huỷ sửa lại',
    cancelLabel: 'Không',
    danger: true,
  }, async () => {
    setReopenBusy(true); setReopenError(null)
    try { patchSku(await api.cancelSkuReopen(id)); setSelectedBom(null) }
    catch (e) { setReopenError(e instanceof Error ? e.message : 'Không huỷ được') }
    finally { setReopenBusy(false) }
  })

  const boms: BomItem[] = skus.map(pf => ({
    id: pf.id,
    // Form tạo SKU (SKUReviewPage) gán cùng 1 giá trị cho factoryCode lẫn name - trùng thì chỉ hiện 1 lần.
    ten: [...new Set([pf.mfgProduct?.factoryCode, pf.mfgProduct?.name].filter(Boolean))].join(' — '),
    maKhachHang: pf.customerName ?? '',
    thoiGian: format(new Date(pf.createdAt), 'dd/MM/yyyy'),
  }))
  // Định mức chi tiết giờ chỉ còn 1 quyết định duyệt duy nhất cho cả 3 nhóm (không còn tách
  // riêng Sơn/Phụ kiện/Bao bì như trước).
  const totalItemsOf = (pf?: Sku) => {
    const mt = pf?.quotaManagement?.materialType
    return (mt?.daySon.length ?? 0) + (mt?.vatTuPhuKien.length ?? 0) + (mt?.baoBiDongGoi.length ?? 0)
  }
  const isApprovedMissingLoadCont = (bomId: string) => {
    const pf = findPf(bomId)
    return pf?.status === 'APPROVED' && isLoadContMissing(pf.containerLoad)
  }
  // Giai đoạn tính chung ở reopenPhase.ts: xét cả status của SKU + cờ reopened (SKU sửa lại đang chờ Sếp KHÔNG phải "đã duyệt").
  const phaseOf = (bomId: string): ReopenPhase => {
    const pf = findPf(bomId)
    return reopenPhase({
      status: pf?.status,
      reopened: pf?.reopened,
      review: pf?.quotaManagement?.reviewStatus?.status,
      hasItems: totalItemsOf(pf) > 0,
    })
  }
  const bomStatus = (bomId: string): 'approved' | 'pending' | 'rejected' | 'canInput' => phaseRowStatus(phaseOf(bomId))

  const [selectedBom, setSelectedBom] = useState<BomItem | null>(null)
  // SKU mới/đổi từ phòng khác: tự tải lại NGẦM, không cần banner/bấm tay (2026-10-17, cùng đổi với
  // SpecSteelPage.tsx - xem comment đầy đủ ở đó). `lines` (state đang gõ) chỉ được set trong
  // openBom()/discardDraft() (hành động bấm tay), không có effect nào đồng bộ lại từ skusData, nên
  // refetch ngầm không xoá nội dung đang nhập. Khung sửa chỉ khoá (isSubmitted) khi CHÍNH người
  // đang xem tự bấm "Gửi phê duyệt" (submitAll() tự refetchSkus() ngay sau, không phải bị người
  // khác âm thầm đổi dưới tay) - đã xác nhận lại với user trước khi đổi.
  useRealtimeRefetch(['skus'], () => { void refetchSkus() }, {
    filter: payload => selectedBom == null || payload.entityId === selectedBom.id,
  })
  const [lines, setLines] = useState<DetailLine[]>([])
  // Các loại nệm (phụ kiện) Sales được chọn khi lên đơn cho SKU đang mở - tick xong tự có sẵn 1 dòng
  // Phụ kiện cho từng loại (xem changeCushionOptions). Lưu cùng lines (nháp + gửi duyệt).
  const [cushionOptions, setCushionOptions] = useState<SkuMaterialOption[]>([])
  // Mốc nội dung "đã khớp server" - cùng lý do SpecSteelPage.savedSnapshot: chỉ tự lưu khi người dùng sửa
  // khác mốc, không để chính lần nạp/huỷ nháp/gửi duyệt của code ghi ra bản nháp mới hơn lần nộp.
  const savedSnapshot = useRef<string | null>(null)
  const snapshotOf = (l: DetailLine[], c: SkuMaterialOption[]) => JSON.stringify({ l: toDetailQuotaPayload(l), c })
  const [nextId, setNextId] = useState(1)
  const [savingDetail, setSavingDetail] = useState(false)
  const [submitDetailError, setSubmitDetailError] = useState<string | null>(null)
  const [group, setGroup] = useState<DetailLineGroup>('daySon')
  const [material, setMaterial] = useState<PickedMaterial | null>(null)
  const [spec, setSpec] = useState('')
  const [unit, setUnit] = useState('')
  const [soLuong, setSoLuong] = useState('')
  // Dòng đang sửa (đổ ngược vào form thêm) - null = form đang ở chế độ thêm mới.
  const [editingId, setEditingId] = useState<number | null>(null)
  const [bomSearch, setBomSearch] = useState('')
  const [bomListFilter, setBomListFilter] = useState<QuotaListFilter>('all')
  // Việc 6 (Màn Sếp 10/12, Q5): SKU đã duyệt mà còn trống số bộ / cont - người làm định mức chi tiết nhập bù; lọc riêng + số đếm.
  const [onlyMissingLoadCont, setOnlyMissingLoadCont] = useState(false)
  // Tạm lưu (nháp trên server, CHƯA gửi phê duyệt) - cùng cơ chế với "định mức mảnh"
  // (SpecSteelPage.tsx): khôi phục được khi đổi máy/trình duyệt, mất mạng hay sập nguồn giữa
  // chừng. Không có khái niệm ảnh ở trang này nên không cần resolvePendingPhotos.
  const [draftRestoredAt, setDraftRestoredAt] = useState<string | null>(null)
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null)
  const [savingDraft, setSavingDraft] = useState(false)
  // Sao chép định mức chi tiết từ 1 SKU KHÁC đã có sẵn dữ liệu - cùng cơ chế với "định mức mảnh"
  // (SpecSteelPage.tsx), dùng cho case nhiều SKU cùng mẫu sản phẩm, chỉ khác khách hàng/số lượng.
  const [showCopySkuModal, setShowCopySkuModal] = useState(false)
  const [copySkuSource, setCopySkuSource] = useState<{ id: string; ten: string } | null>(null)
  // Nguồn tính từ quotaManagement.materialType (đã gửi phê duyệt) HOẶC detailDraft (mới tạm lưu,
  // chưa gửi) - lấy đúng bản mới nhất qua resolveDetailSource(), KHÁC totalItemsOf() (chỉ đọc dữ
  // liệu đã nộp thật, dùng cho bomStatus() ở trên - không đổi, vẫn phải phản ánh đúng trạng thái
  // duyệt thật).
  const copySkuCandidates = skus
    .filter(pf => pf.id !== selectedBom?.id)
    .map(pf => ({ pf, source: resolveDetailSource(pf) }))
    .filter(({ source }) => totalDetailItems(source.payload) > 0)
    .map(({ pf, source }) => ({
      id: pf.id,
      ten: [...new Set([pf.mfgProduct?.factoryCode, pf.mfgProduct?.name].filter(Boolean))].join(' — '),
      maKhachHang: pf.customerName ?? '',
      itemCount: totalDetailItems(source.payload),
      isDraft: source.isDraft,
    }))

  // Giữ nguyên tab (nhóm) đang dùng - thêm xong 1 dòng ở Bao bì thì ô nhập vẫn ở Bao bì.
  const resetForm = () => {
    setMaterial(null); setSpec(''); setUnit(''); setSoLuong(''); setEditingId(null)
  }

  const openBom = (item: BomItem) => {
    const pf = findPf(item.id)
    setSelectedBom(item)
    setGroup('daySon')
    resetForm()
    setSubmitDetailError(null)
    setLastSavedAt(null)
    setDraftRestoredAt(null)

    // Bản nháp tạm lưu chỉ còn giá trị nếu mới hơn lần "Gửi phê duyệt" gần nhất - tránh ghi đè
    // dữ liệu đã nộp thật bằng nháp cũ còn sót (vd nộp thật từ máy khác sau khi tạm lưu ở đây).
    const entryAt = pf?.quotaManagement?.entryMeta?.enteredAt
    const draftSavedAt = pf?.detailDraftSavedAt
    if (draftSavedAt && (!entryAt || new Date(draftSavedAt) > new Date(entryAt))) {
      const { lines: draftLines, nextId: draftNextId } = toDetailLines(pf?.detailDraft, 1)
      savedSnapshot.current = snapshotOf(draftLines, pf?.detailDraft?.cushionOptions ?? [])
      setLines(draftLines); setNextId(draftNextId)
      setCushionOptions(pf?.detailDraft?.cushionOptions ?? [])
      setDraftRestoredAt(draftSavedAt)
    } else {
      const { lines: existing, nextId: id } = toDetailLines(pf?.quotaManagement?.materialType, 1)
      savedSnapshot.current = snapshotOf(existing, pf?.quotaManagement?.cushionOptions ?? [])
      setLines(existing); setNextId(id)
      setCushionOptions(pf?.quotaManagement?.cushionOptions ?? [])
    }
  }

  // Bỏ bản nháp, quay về đúng dữ liệu đã nộp thật gần nhất - vá cache bằng patchSku() thay vì
  // chờ refetchSkus() round-trip mạng (xem SpecSteelPage.discardDraft).
  const discardDraft = () => {
    if (!selectedBom) return
    void api.clearSkuDetailDraft(selectedBom.id).then(patchSku).catch(() => {})
    const { lines: existing, nextId: id } = toDetailLines(findPf(selectedBom.id)?.quotaManagement?.materialType, 1)
    savedSnapshot.current = snapshotOf(existing, findPf(selectedBom.id)?.quotaManagement?.cushionOptions ?? [])
    setLines(existing); setNextId(id)
    setCushionOptions(findPf(selectedBom.id)?.quotaManagement?.cushionOptions ?? [])
    setDraftRestoredAt(null)
    resetForm()
  }

  const saveDraftNow = async (currentLines: DetailLine[]) => {
    if (!selectedBom) return
    const updated = await api.saveSkuDetailDraft(selectedBom.id, toDetailQuotaPayload(currentLines), user?.name ?? 'Không rõ', cushionOptions)
    savedSnapshot.current = snapshotOf(currentLines, cushionOptions)
    setLastSavedAt(updated.detailDraftSavedAt ?? new Date().toISOString())
    patchSku(updated)
  }

  const manualSaveDraft = async () => {
    if (!selectedBom) return
    setSavingDraft(true)
    try {
      await saveDraftNow(lines)
    } catch {
      // Tạm lưu lỗi mạng - best-effort, không chặn luồng nhập liệu chính (vẫn còn trong RAM).
    } finally {
      setSavingDraft(false)
    }
  }

  // Hỏi lại trước khi bỏ bản nháp / tạm lưu - cùng nội dung với "định mức mảnh" (SpecSteelPage): bỏ nháp là xoá dữ
  // liệu đang nhập, tạm lưu ghi đè bản nháp trên máy chủ nên đều cần xác nhận.
  const confirmDiscardDraft = () => ask({
    title: 'Bỏ bản nháp?',
    message: 'Bản nháp hiện tại sẽ bị xóa và dữ liệu đã gửi phê duyệt gần nhất sẽ được khôi phục. Bạn có chắc muốn tiếp tục?',
    confirmLabel: 'Bỏ bản nháp',
    cancelLabel: 'Quay lại',
    danger: true,
  }, discardDraft)

  const confirmSaveDraft = () => ask({
    title: 'Tạm lưu định mức?',
    message: 'Dữ liệu hiện tại sẽ được lưu thành bản nháp và chưa được gửi phê duyệt. Bạn có muốn tiếp tục?',
    confirmLabel: 'Tạm lưu',
    cancelLabel: 'Hủy',
  }, manualSaveDraft)

  // Chép toàn bộ dòng Sơn/Phụ kiện/Bao bì của 1 SKU khác vào form đang mở - cấp id mới cho mọi
  // dòng (không giữ id thật của SKU nguồn). Kết quả chỉ là NHÁP trong RAM, giống hệt vừa gõ tay.
  const applyCopySku = (sourceId: string) => {
    const pf = findPf(sourceId)
    const source = pf ? resolveDetailSource(pf) : null
    const { lines: copied, nextId: id } = toDetailLines(source?.payload, nextId)
    if (copied.length === 0) return
    setLines(copied)
    // Chép luôn danh sách loại nệm đã tick - các dòng Phụ kiện vừa chép đã khớp với tick này.
    setCushionOptions(source?.cushionOptions ?? [])
    setNextId(id)
    resetForm()
    setDraftRestoredAt(null)
    setShowCopySkuModal(false)
    setCopySkuSource(null)
  }

  // Đã có dòng đang nhập dở thì hỏi lại trước khi ghi đè hẳn - tránh bấm nhầm mất dữ liệu đang có.
  const confirmCopySku = (sourceId: string) => {
    if (lines.length === 0) { applyCopySku(sourceId); return }
    ask({
      title: 'Ghi đè dữ liệu đang có?',
      message: 'SKU này đang có dữ liệu chi tiết (chưa gửi phê duyệt) - sao chép sẽ THAY THẾ TOÀN BỘ bằng dữ liệu của SKU được chọn, dữ liệu hiện tại sẽ mất. Bạn có chắc muốn tiếp tục?',
      confirmLabel: 'Ghi đè, sao chép',
      cancelLabel: 'Hủy',
      danger: true,
    }, () => applyCopySku(sourceId))
  }

  // Tự động tạm lưu mỗi khi dữ liệu đổi (debounce 1s) - bảo vệ cả khi người dùng quên bấm nút.
  useEffect(() => {
    if (!selectedBom) return
    const st = bomStatus(selectedBom.id)
    if ((st === 'pending' || st === 'approved') && !isAdmin) return
    if (snapshotOf(lines, cushionOptions) === savedSnapshot.current) return
    if (lines.length === 0 && cushionOptions.length === 0) {
      // Xoá hết dòng (dọn sạch form) - xoá luôn nháp trên server, không thì lần mở sau sẽ bị
      // "sống lại" đúng những dòng vừa xoá (đè lên form rỗng người dùng cố ý để lại). Còn tick nệm
      // mà chưa có dòng nào thì vẫn là dữ liệu cần giữ.
      savedSnapshot.current = snapshotOf(lines, cushionOptions)
      void api.clearSkuDetailDraft(selectedBom.id).then(patchSku).catch(() => {})
      return
    }
    const snap = snapshotOf(lines, cushionOptions)
    const t = setTimeout(() => {
      if (snap === savedSnapshot.current) return
      void saveDraftNow(lines).catch(() => {})
    }, 1000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, cushionOptions, selectedBom?.id])

  // Vật tư đang chọn ở form thêm là nệm -> ô Quy cách nhập tay (theo SKU), không lấy từ vật tư.
  const isCushionPick = material?.detailKind === 'CUSHION'

  // Quy cách của vật tư thường KHÔNG được lưu theo dòng (BE chỉ lưu quy cách riêng cho nệm) nên dòng tải
  // từ nháp/dữ liệu đã nộp có `specs` rỗng - đọc lại từ catalog vật tư (Admin > Vật tư) để hiển thị.
  const catalogById = new Map((materialsData ?? []).map(m => [String(m.id), m]))
  const specOf = (l: DetailLine) => l.isCushion ? l.specs : (catalogById.get(String(l.materialId))?.spec ?? l.specs)

  const addLine = () => {
    if (!material) return
    const built = {
      group, materialId: material.id, name: material.name, specs: spec, unit, soLuong,
      ...(isCushionPick ? { isCushion: true } : {}),
    }
    if (editingId != null) {
      // Sửa tại chỗ: giữ nguyên id + vị trí dòng (không có isCushion thì phải bỏ cờ cũ nếu đổi sang vật tư không phải nệm).
      setLines(ls => ls.map(l => l.id === editingId ? { id: l.id, ...built, ...(group === 'baoBiDongGoi' && l.withCushion != null ? { withCushion: l.withCushion } : {}) } : l))
    } else {
      setLines(ls => [...ls, { id: nextId, ...built }])
      setNextId(n => n + 1)
    }
    resetForm()
  }

  const startEdit = (l: DetailLine) => {
    const cat = catalogById.get(String(l.materialId))
    setGroup(l.group)
    setMaterial({
      id: l.materialId, code: cat?.code ?? '', name: l.name, unit: l.unit, spec: cat?.spec ?? (l.specs || null),
      detailKind: cat?.detailKind ?? (l.isCushion ? 'CUSHION' : null),
    })
    setSpec(specOf(l)); setUnit(l.unit); setSoLuong(l.soLuong)
    setEditingId(l.id)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const deleteLine = (id: number) => {
    if (id === editingId) resetForm()
    setLines(ls => ls.filter(l => l.id !== id))
  }

  const submitAll = async () => {
    if (!selectedBom || lines.length === 0 || cushionsMissingQty.length > 0 || unlistedCushions.length > 0 || rulesWithoutNoCushion.length > 0) return
    setSavingDetail(true)
    setSubmitDetailError(null)
    try {
      // Dòng của loại nệm đã tick mà chưa nhập số lượng không gửi lên (BE từ chối số lượng <= 0).
      const linesToSend = dropBlankTickedCushionLines(lines, cushionIdSet)
      // Đang nộp chính nội dung này - huỷ lượt tự lưu nháp còn chờ (sửa rồi bấm Gửi trong vòng 1s).
      savedSnapshot.current = snapshotOf(lines, cushionOptions)
      await api.updateSkuDetailQuota(selectedBom.id, toDetailQuotaPayload(linesToSend), user?.name ?? 'Không rõ', cushionOptions)
      // Nộp thật thành công - BE đã tự xoá detailDraft (xem SkusService.updateDetailQuota).
      setDraftRestoredAt(null)
      setLastSavedAt(null)
      await refetchSkus()
    } catch (e) {
      setSubmitDetailError(e instanceof Error ? e.message : 'Không thể gửi phê duyệt')
    } finally {
      setSavingDetail(false)
    }
  }

  // ── Tick loại nệm Sales được chọn ───────────────────────────────────────
  const cushionIdSet = new Set(cushionOptions.map(c => c.materialId))
  // "Không nệm" chỉ để tick, không thêm được thành dòng.
  const realCushionIdSet = new Set(cushionOptions.filter(c => c.materialCode !== NO_CUSHION_CODE).map(c => c.materialId))
  const woodFabricOptions = (selectedBom ? findPf(selectedBom.id)?.quotaManagement?.woodFabricOptions : undefined) ?? []
  const woodFabricIds = new Set(woodFabricOptions.map(o => o.materialId))
  const isTickedCushion = (l: DetailLine) => l.group === 'vatTuPhuKien' && cushionIdSet.has(String(l.materialId))
  // Loại nệm đã tick nhưng chưa có số lượng > 0: Sales chọn được mà định mức không có số liệu -> mua
  // thiếu nệm. Chặn gửi duyệt cho tới khi nhập.
  const cushionsMissingQty = tickedCushionsWithoutQty(lines, cushionOptions)
  // Dòng nệm nằm NGOÀI danh sách tick (dòng cũ / bản nháp cũ từ thời còn "nệm cố định"): BE từ chối, nên chặn
  // luôn ở đây và chỉ rõ tên để người nhập tick màu đó hoặc xoá dòng.
  const unlistedCushions = [...new Set(
    lines
      .filter(l => l.group === 'vatTuPhuKien' && l.isCushion && !cushionIdSet.has(String(l.materialId)))
      .map(l => lineLabel(l.name)),
  )]
  // SKU có tick "Không nệm": mỗi dòng bao bì chọn được luôn dùng / chỉ khi có nệm / chỉ khi không nệm (vd 2 cỡ thùng).
  const canPickNoCushion = hasNoCushionOption(cushionOptions)
  const showRuleOf = (l: DetailLine) => l.group === 'baoBiDongGoi' && (l.withCushion != null || (canPickNoCushion && !isSubmitted))
  // Bỏ tick "Không nệm" mà dòng bao bì còn đặt theo nệm: BE từ chối, chỉ rõ tên dòng.
  const rulesWithoutNoCushion = canPickNoCushion
    ? []
    : lines.filter(l => l.group === 'baoBiDongGoi' && l.withCushion != null).map(l => lineLabel(l.name))
  // Cảnh báo hiện TÊN nệm (không hiện mã) - util trả mã nên đổi lại theo danh sách nệm đã tick.
  const cushionNameOf = (code: string) => cushionOptions.find(c => c.materialCode === code)?.materialName ?? code

  const buildCushionLine = (c: SkuMaterialOption, id: number): DetailLine => ({
    id, group: 'vatTuPhuKien', materialId: c.materialId as unknown as number,
    // Nệm: quy cách nhập tay theo SKU, không lấy từ vật tư.
    name: c.materialName, specs: '', unit: c.materialUnit ?? '', soLuong: '', isCushion: true,
  })
  const applyCushionOptions = (next: SkuMaterialOption[]) => {
    let id = nextId
    setLines(syncTickedCushionLines(lines, cushionOptions, next, c => buildCushionLine(c, id++)))
    setNextId(id)
    setCushionOptions(next)
  }
  const changeCushionOptions = (next: SkuMaterialOption[]) => {
    const nextIds = new Set(next.map(c => c.materialId))
    const removedIds = cushionOptions.filter(c => !nextIds.has(c.materialId)).map(c => c.materialId)
    const lost = countCushionLinesWithQty(lines, removedIds)
    if (lost === 0) { applyCushionOptions(next); return }
    ask({
      title: 'Bỏ màu vải nệm đã nhập số lượng?',
      message: `Có ${lost} dòng vải nệm đã nhập số lượng thuộc các màu vừa bỏ tick - những dòng này sẽ bị xoá. Bạn có chắc muốn tiếp tục?`,
      confirmLabel: 'Bỏ tick, xoá dòng',
      cancelLabel: 'Hủy',
      danger: true,
    }, () => applyCushionOptions(next))
  }
  const setLineQty = (id: number, value: string) => setLines(ls => ls.map(l => l.id === id ? { ...l, soLuong: value } : l))
  const setLineRule = (id: number, value: boolean | null) => setLines(ls => ls.map(l => l.id === id ? { ...l, withCushion: value } : l))
  const setLineSpec = (id: number, value: string) => setLines(ls => ls.map(l => l.id === id ? { ...l, specs: value } : l))

  const bomSt = selectedBom ? bomStatus(selectedBom.id) : 'canInput'
  const bomPhase: ReopenPhase = selectedBom ? phaseOf(selectedBom.id) : 'canInput'
  // Admin không bị khoá ở đây - vẫn sửa/nộp lại được dù KHSX/Sếp đã duyệt xong (xem isAdmin).
  const isSubmitted = (bomSt === 'pending' || bomSt === 'approved') && !isAdmin

  // ─── Render ────────────────────────────────────────────────────────────
  // Gate CHỈ áp cho subTab 'dinh-muc' (cần skus) - 'catalog' (SpecAccessoryCatalogPage) không đụng
  // gì tới skus, không được chặn theo trạng thái tải của nhánh khác.
  if (subTab === 'dinh-muc' && skusLoading) return <LoadingState />
  if (subTab === 'dinh-muc' && (skusError || !skusData)) return <LoadErrorState error={skusError ?? 'Không rõ nguyên nhân'} onRetry={refetchSkus} />

  return (
    <div>
      {/* Page header - chuông "đã duyệt định mức" cục bộ (NotifBell, không nối BE, F5 mất trạng
          thái đã xem) đã gỡ 2026-09-25: thông báo thật cho luồng duyệt SKU/định mức thuộc Phase 3
          (nối sự kiện theo luồng) của changelog notification 2026-09-25, chưa có ở BE - xem
          NotificationCenter ở app shell (MfgApp) cho thông báo chung hiện có. */}
      {/* D-05: tiêu đề = nhãn menu "Định mức mới"; mục "Tổng hợp vật tư" tự có tiêu đề riêng trong SpecAccessoryCatalogPage (không còn 2 tiêu đề chồng nhau). */}
      {subTab === 'dinh-muc' && (
        <BossPageHeader title="Định mức mới" subtitle="Nhập định mức chi tiết theo SKU — Sơn, Phụ kiện, Bao bì" />
      )}

      {/* ══ ĐỊNH MỨC: LIST ══ */}
      {subTab === 'dinh-muc' && !selectedBom && (
        <div>
          <div style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <FilterPills options={QUOTA_LIST_FILTERS} active={bomListFilter} onChange={setBomListFilter}
              countFor={k => boms.filter(b => matchQuotaFilter(bomStatus(b.id), k)).length} />
            <input
              value={bomSearch}
              onChange={e => setBomSearch(e.target.value)}
              placeholder="Tìm theo tên SKU, mã khách hàng…"
              style={{ width: '100%', maxWidth: 280, padding: '7px 10px', fontSize: 13, border: '1px solid var(--border)', borderRadius: 'var(--radius)', background: 'var(--surface)', color: 'var(--text)', outline: 'none' }}
            />
            {(() => {
              const hasMissing = boms.some(b => isApprovedMissingLoadCont(b.id))
              if (!hasMissing && !onlyMissingLoadCont) return null
              return (
                <button
                  type="button"
                  onClick={() => setOnlyMissingLoadCont(v => !v)}
                  style={{ minHeight: 36, padding: '6px 12px', fontSize: 13, fontWeight: 600, borderRadius: 'var(--radius)', cursor: 'pointer', border: '1px solid var(--fg-d97706)', background: onlyMissingLoadCont ? 'var(--bg-fef3c7)' : 'var(--surface)', color: 'var(--fg-b45309)' }}
                >
                  Lọc SKU thiếu số bộ / cont{onlyMissingLoadCont ? ' ✓' : ''}
                </button>
              )
            })()}
            {missingWithOrderCount > 0 && (
              <span style={{ fontSize: 12, color: 'var(--fg-b45309)' }}>
                {missingWithOrderCount} SKU đang có lệnh chưa xong cần nhập số bộ / cont
              </span>
            )}
          </div>
          {onlyMissingLoadCont && (
            <div style={{ marginBottom: 12, fontSize: 12, color: 'var(--text2)' }}>
              Đang hiện {boms.filter(b => isApprovedMissingLoadCont(b.id)).length} SKU đã duyệt còn trống số bộ / cont (gồm cả SKU không còn lệnh)
            </div>
          )}
          {isMobile ? (
            <MobileListCards
              emptyText="Không có SKU nào."
              items={boms.filter(b => `${b.ten} ${b.maKhachHang}`.toLowerCase().includes(bomSearch.toLowerCase()) && (onlyMissingLoadCont ? isApprovedMissingLoadCont(b.id) : matchQuotaFilter(bomStatus(b.id), bomListFilter))).map(item => {
                const st = bomStatus(item.id)
                const rejectReason = st === 'rejected' && !reopenedOf(item.id) ? findPf(item.id)?.quotaManagement?.reviewStatus?.reason : undefined
                const draft = (() => { const pf = findPf(item.id); return !!pf && resolveDetailSource(pf).isDraft })()
                return {
                  key: item.id,
                  onClick: () => openBom(item),
                  title: <span {...focusAttr('SKU', item.id)} style={{ fontWeight: 600 }}>{item.ten}</span>,
                  subtitle: <>
                    {[item.maKhachHang || '—', item.thoiGian].filter(Boolean).join(' · ')}
                    {(() => { const pf = findPf(item.id); return !!pf && showLoadContMissingTag(pf.status, pf.containerLoad) })() && (
                      <div style={{ marginTop: 4 }}><span style={{ display: 'inline-block', padding: '2px 8px', fontSize: 11, fontWeight: 700, borderRadius: 20, background: 'var(--bg-fef3c7)', color: 'var(--fg-b45309)', border: '1px solid var(--fg-d97706)', whiteSpace: 'nowrap' }}>{LOAD_CONT_MISSING_LABEL}</span></div>
                    )}
                    {rejectReason && <div style={{ color: 'var(--fg-c62828)', fontStyle: 'italic' }}>{rejectReason}</div>}
                  </>,
                  badge: st === 'approved' ? <Chip tone="ok">{isAdmin ? '✓ Đã duyệt (Admin ghi đè)' : '✓ Đã duyệt'}</Chip>
                    : st === 'pending' ? <Chip tone="warn">{pendingChipLabel(phaseOf(item.id))}</Chip>
                    : st === 'rejected' && reopenedOf(item.id) ? <Chip tone="info">Đang sửa lại</Chip>
                    : st === 'rejected' ? <Chip tone="danger">✕ Bị từ chối</Chip>
                    : <Chip tone="info">{draft ? 'Đang nhập (nháp)' : 'Chờ nhập'}</Chip>,
                  aside: <ChevronRight size={16} color="var(--text3)" />,
                }
              })}
            />
          ) : (
          <div style={{ background: 'var(--surface)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border)', overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: 'var(--surface2)', borderBottom: '1px solid var(--border)' }}>
                  {['SKU', 'Khách hàng', 'Thời gian', 'Trạng thái', ''].map(h => (
                    <th key={h} style={{ padding: '10px 14px', textAlign: 'left', fontWeight: 600, color: 'var(--text2)', whiteSpace: 'nowrap' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {boms.filter(b => `${b.ten} ${b.maKhachHang}`.toLowerCase().includes(bomSearch.toLowerCase()) && (onlyMissingLoadCont ? isApprovedMissingLoadCont(b.id) : matchQuotaFilter(bomStatus(b.id), bomListFilter))).map(item => {
                  const st = bomStatus(item.id)
                  const rejectReason = st === 'rejected' && !reopenedOf(item.id) ? findPf(item.id)?.quotaManagement?.reviewStatus?.reason : undefined
                  return (
                  <tr key={item.id} {...focusAttr('SKU', item.id)}
                    onClick={() => openBom(item)}
                    style={{ borderBottom: '1px solid var(--border)', cursor: 'pointer', transition: 'background .1s' }}
                    onMouseEnter={e => (e.currentTarget.style.background = 'var(--surface2)')}
                    onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                  >
                    <td style={{ padding: '12px 14px', fontWeight: 600, color: 'var(--text)' }}>
                      {item.ten}
                      {(() => { const pf = findPf(item.id); return !!pf && showLoadContMissingTag(pf.status, pf.containerLoad) })() && (
                        <div style={{ marginTop: 4 }}><span style={{ display: 'inline-block', padding: '2px 8px', fontSize: 11, fontWeight: 700, borderRadius: 20, background: 'var(--bg-fef3c7)', color: 'var(--fg-b45309)', border: '1px solid var(--fg-d97706)', whiteSpace: 'nowrap' }}>{LOAD_CONT_MISSING_LABEL}</span></div>
                      )}
                      {rejectReason && (
                        <div style={{ marginTop: 2, fontSize: 11, fontWeight: 400, color: 'var(--fg-c62828)', fontStyle: 'italic' }}>{rejectReason}</div>
                      )}
                    </td>
                    <td style={{ padding: '12px 14px', color: 'var(--text2)' }}>{item.maKhachHang || '—'}</td>
                    <td style={{ padding: '12px 14px', color: 'var(--text2)' }}>{item.thoiGian}</td>
                    <td style={{ padding: '12px 14px' }}>
                      {st === 'approved'
                        ? <span style={{ background: 'var(--bg-e8f5e9)', color: 'var(--fg-2e7d32)', padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600 }}>{isAdmin ? '✓ Đã duyệt (Admin ghi đè)' : '✓ Đã duyệt'}</span>
                        : st === 'pending'
                        ? <span style={{ background: 'var(--bg-fff3e0)', color: 'var(--fg-e65100)', padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600 }}>{pendingChipLabel(phaseOf(item.id))}</span>
                        : st === 'rejected' && reopenedOf(item.id)
                        ? <span style={{ background: 'var(--bg-eef2ff)', color: 'var(--fg-3949ab)', padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600 }}>Đang sửa lại</span>
                        : st === 'rejected'
                        ? <span style={{ background: 'var(--bg-ffebee)', color: 'var(--fg-c62828)', padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600 }}>✕ Bị từ chối</span>
                        : <span style={{ background: 'var(--bg-eef2ff)', color: 'var(--fg-3949ab)', padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600 }}>{(() => { const pf = findPf(item.id); return !!pf && resolveDetailSource(pf).isDraft })() ? 'Đang nhập (nháp)' : 'Chờ nhập'}</span>
                      }
                    </td>
                    <td style={{ padding: '12px 14px' }}><ChevronRight size={16} color="var(--text3)" /></td>
                  </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          )}
        </div>
      )}

      {/* ══ ĐỊNH MỨC: DETAIL ══ */}
      {subTab === 'dinh-muc' && selectedBom && (
        <div>
          {/* Back */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
            <button onClick={() => setSelectedBom(null)} style={{
              display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', flexShrink: 0, whiteSpace: 'nowrap',
              background: 'var(--surface)', border: '1px solid var(--border)',
              borderRadius: 'var(--radius)', cursor: 'pointer', fontSize: 13, color: 'var(--text2)',
            }}><ChevronLeft size={14} /> Quay lại</button>
            <SkuImageThumb url={findPf(selectedBom.id)?.imageUrl} size={56} />
            <div>
              <span style={{ fontWeight: 700, fontSize: 15 }}>{selectedBom.ten}</span>
              {selectedBom.maKhachHang && (
                <span style={{ marginLeft: 10, fontSize: 12, fontWeight: 600, color: 'var(--text2)', background: 'var(--surface2)', border: '1px solid var(--border)', padding: '2px 8px', borderRadius: 20 }}>Khách hàng: {selectedBom.maKhachHang}</span>
              )}
              <span style={{ marginLeft: 10, fontSize: 12, color: 'var(--text3)' }}>{selectedBom.thoiGian}</span>
            </div>
            {!isSubmitted && (
              <button onClick={() => setShowCopySkuModal(true)} style={{
                marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', flexShrink: 0, whiteSpace: 'nowrap',
                background: 'var(--surface)', border: '1px solid var(--border)',
                borderRadius: 'var(--radius)', cursor: 'pointer', fontSize: 13, color: 'var(--text2)', fontWeight: 600,
              }}><Copy size={14} /> Sao chép từ SKU khác</button>
            )}
          </div>

          <Modal open={showCopySkuModal} onClose={() => { setShowCopySkuModal(false); setCopySkuSource(null) }}>
            <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 4 }}>Sao chép định mức chi tiết từ SKU khác</div>
            <div style={{ fontSize: 13, color: 'var(--text3)', marginBottom: 14 }}>
              Chọn 1 SKU đã có sẵn định mức Sơn/Phụ kiện/Bao bì (đã gửi phê duyệt, hoặc đang có bản nháp tạm lưu — đánh dấu &quot;NHÁP, chưa gửi&quot;) — toàn bộ dòng của SKU đó sẽ được chép vào đây dưới dạng nháp, có thể sửa lại trước khi gửi phê duyệt.
            </div>
            <FL>SKU nguồn</FL>
            <SearchableSelect
              displayValue={copySkuSource?.ten ?? ''}
              options={copySkuCandidates}
              getKey={s => s.id}
              getSearchText={s => `${s.ten} ${s.maKhachHang}`}
              renderOption={s => (
                <span>
                  <strong>{s.ten}</strong> <span style={{ color: 'var(--text3)' }}>— {s.maKhachHang || '—'} · {s.itemCount} vật tư</span>
                  {s.isDraft && (
                    <span style={{ marginLeft: 6, fontSize: 10, fontWeight: 700, color: 'var(--fg-8d6e00)', background: 'var(--bg-fff8e1)', borderRadius: 4, padding: '1px 6px' }}>NHÁP, chưa gửi</span>
                  )}
                </span>
              )}
              onSelect={s => setCopySkuSource({ id: s.id, ten: s.ten })}
              placeholder="Tìm theo tên SKU, mã khách hàng…"
              emptyText="Chưa có SKU nào khác từng nhập định mức chi tiết"
            />
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 24 }}>
              <button onClick={() => { setShowCopySkuModal(false); setCopySkuSource(null) }} style={{
                padding: '7px 14px', border: '1px solid var(--border)', borderRadius: 'var(--radius)',
                background: 'var(--surface)', cursor: 'pointer', fontSize: 13, color: 'var(--text2)',
              }}>Hủy</button>
              <button
                onClick={() => {
                  if (!copySkuSource) return
                  const sourceId = copySkuSource.id
                  setShowCopySkuModal(false)
                  setCopySkuSource(null)
                  confirmCopySku(sourceId)
                }}
                disabled={!copySkuSource}
                style={{
                  padding: '7px 16px', border: 'none', borderRadius: 'var(--radius)',
                  background: copySkuSource ? 'var(--bg-1565c0)' : 'var(--bg-cccccc)',
                  color: '#fff', fontWeight: 700, fontSize: 13,
                  cursor: copySkuSource ? 'pointer' : 'not-allowed',
                }}
              >Sao chép</button>
            </div>
          </Modal>

          {findPf(selectedBom.id)?.quotaManagement?.entryMeta && (
            <div style={{ fontSize: 12, color: 'var(--text3)', marginBottom: 12 }}>
              Đã nhập bởi <strong>{findPf(selectedBom.id)!.quotaManagement!.entryMeta!.enteredBy}</strong> lúc {new Date(findPf(selectedBom.id)!.quotaManagement!.entryMeta!.enteredAt).toLocaleString('vi-VN')}
            </div>
          )}

          {bomSt === 'rejected' && reopenedOf(selectedBom.id) && (
            <div style={{ padding: '10px 16px', background: 'var(--bg-eef2ff)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', marginBottom: 16, fontSize: 13, color: 'var(--text)' }}>
              <strong>Đang sửa lại mã đã duyệt.</strong>{' '}Sửa xong bấm &quot;Gửi phê duyệt&quot; - KHSX rồi Sếp duyệt lại. Tới lúc đó định mức cũ vẫn chạy cho lệnh và bán hàng.
            </div>
          )}

          {bomSt === 'rejected' && !reopenedOf(selectedBom.id) && (
            <div style={{ padding: '10px 16px', background: 'var(--bg-fff5f5)', border: '1px solid var(--fg-fca5a5)', borderRadius: 'var(--radius-lg)', marginBottom: 16 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--fg-dc2626)' }}>⚠ KHSX đã từ chối — vui lòng chỉnh sửa và gửi lại</div>
              {findPf(selectedBom.id)?.quotaManagement?.reviewStatus?.reason && (
                <div style={{ fontSize: 12, color: 'var(--fg-dc2626)', fontStyle: 'italic', marginTop: 2 }}>{findPf(selectedBom.id)!.quotaManagement!.reviewStatus!.reason}</div>
              )}
            </div>
          )}

          {draftRestoredAt && (
            <div style={{ padding: '10px 16px', background: 'var(--bg-fff8e1)', border: '1px solid var(--fg-ffca28)', borderRadius: 'var(--radius-lg)', marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 13, color: 'var(--fg-8d6e00)' }}>
                Đã khôi phục bản nháp tạm lưu lúc {new Date(draftRestoredAt).toLocaleString('vi-VN')} (chưa gửi phê duyệt).
              </span>
              <button onClick={confirmDiscardDraft} style={{
                padding: '5px 10px', border: '1px solid var(--fg-ffca28)', borderRadius: 'var(--radius)',
                background: 'var(--surface)', cursor: 'pointer', fontSize: 12, fontWeight: 600, color: 'var(--fg-8d6e00)',
              }}>Bỏ bản nháp</button>
            </div>
          )}

          {/* Tick các loại nệm Sales được chọn khi lên đơn cho SKU này */}
          <MaterialOptionsPanel
            title="Danh sách màu vải nệm SKU"
            noun="vải nệm"
            candidates={cushionCandidates.filter(m => !woodFabricIds.has(String(m.id)))}
            selected={cushionOptions}
            onChange={changeCushionOptions}
            disabled={isSubmitted}
          />
          {/* Vải sofa (12/12/2026): màu vải khai ở mảnh gỗ (Định mức mảnh) tự thành lựa chọn màu vải của Sales - chỉ hiện để biết. */}
          {woodFabricOptions.length > 0 && (
            <div style={{ fontSize: 12, color: 'var(--text2)', margin: '-6px 0 14px' }}>
              Màu vải sofa (khai ở mảnh gỗ, Định mức mảnh): <b>{woodFabricOptions.map(o => o.materialName).join(', ')}</b> - Sales chọn 1 màu vải cho từng dòng đơn cùng danh sách trên; không cần dòng Phụ kiện.
            </div>
          )}

          {/* Thùng & load cont (Phần A YC9) - thuộc bao bì nhưng KHÔNG đi qua nháp / gửi phê duyệt: lưu thẳng vào sản phẩm
              và sửa được cả khi định mức đã nộp/duyệt, nên đứng riêng ngoài khung nhập dòng (khung đó ẩn khi đã nộp). */}
          <div style={{ marginBottom: 14 }}>
            <ContainerLoadEditor
              skuId={selectedBom.id}
              value={findPf(selectedBom.id)?.containerLoad ?? null}
              canEdit
              onSaved={cl => mutateSkus(prev => prev ? prev.map(s => s.id === selectedBom.id ? { ...s, containerLoad: cl } : s) : prev)}
            />
            <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 4 }}>Thùng & load cont thuộc bao bì: lưu ngay vào sản phẩm, không cần gửi phê duyệt.</div>
          </div>

          {/* Add line */}
          {!isSubmitted && (
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: isMobile ? 12 : '14px 16px', marginBottom: 14 }}>
              {/* Chọn nhóm vật tư — quyết định materialGroupId lọc MaterialPicker + nhãn form. */}
              <div style={{ display: 'flex', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
                {GROUPS.map(g => (
                  <button key={g}
                    onClick={() => { setGroup(g); setMaterial(null) }}
                    style={{
                      padding: '5px 12px', borderRadius: 'var(--radius)', cursor: 'pointer', fontSize: 12, fontWeight: 700,
                      border: `1px solid ${group === g ? GROUP_BADGE_COLORS[g].fg : 'var(--border)'}`,
                      background: group === g ? GROUP_BADGE_COLORS[g].bg : 'var(--surface)',
                      color: group === g ? GROUP_BADGE_COLORS[g].fg : 'var(--text2)',
                    }}
                  >{GROUP_LABELS[g]}</button>
                ))}
              </div>
              {editingId != null && (
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--fg-1d4ed8)', margin: '-4px 0 12px' }}>
                  Đang sửa dòng #{lines.findIndex(l => l.id === editingId) + 1} — chỉnh xong bấm &quot;Cập nhật&quot; (hoặc &quot;Hủy&quot; để bỏ qua).
                </div>
              )}
              {group === 'vatTuPhuKien' && (
                <div style={{ fontSize: 12, color: 'var(--text3)', margin: '-4px 0 12px' }}>
                  Vải nệm chỉ chọn được màu đã tick ở khối &quot;Danh sách màu vải nệm SKU&quot; phía trên (tick xong dòng vải nệm tự xuất hiện).
                  Muốn thêm một dòng nữa của cùng màu nhưng khác quy cách thì chọn lại đúng màu đó ở đây.
                </div>
              )}
              <div style={{ display: 'flex', gap: isMobile ? 12 : 25, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: isMobile ? '100%' : 220 }}>
                  <FL>{GROUP_CODE_LABELS[group]}</FL>
                  <MaterialPicker
                    hideCodeInValue
                    value={material}
                    onSelect={m => { setMaterial(m); setSpec(m?.detailKind === 'CUSHION' ? '' : (m?.spec ?? '')); setUnit(m?.unit ?? '') }}
                    materialGroupId={otherGroupId}
                    detailKind={GROUP_DETAIL_KIND[group]}
                    // Nệm chỉ chọn được màu đã tick (không có "nệm cố định" ngoài danh sách) - muốn thêm 1 dòng nữa
                    // của cùng màu nhưng khác quy cách thì chọn lại đúng màu đó ở đây.
                    filter={m => m.detailKind !== 'CUSHION' || realCushionIdSet.has(String(m.id))}
                    placeholder={`Chọn ${GROUP_CODE_LABELS[group].toLowerCase()}…`}
                  />
                </div>
                <div style={fieldW(150)}>
                  <FL>Quy cách</FL>
                  {isCushionPick ? (
                    <input placeholder="VD: Đôi 870x450x50 (tuỳ chọn)" value={spec} maxLength={200}
                      onChange={e => setSpec(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && addLine()}
                      style={inputStyle} />
                  ) : (
                    <input placeholder="Theo vật tư đã chọn" value={spec}
                      disabled
                      style={specInputStyle} />
                  )}
                </div>
                <div style={fieldW(110)}>
                  <FL>Đơn vị tính</FL>
                  <input placeholder="VD: kg" value={unit}
                    onChange={e => setUnit(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && addLine()}
                    style={inputStyle} />
                </div>
                <div style={fieldW(140)}>
                  <FL>{GROUP_QTY_LABELS[group]}</FL>
                  <input type="number" min={0} placeholder="0" value={soLuong}
                    onChange={e => setSoLuong(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && addLine()}
                    style={inputStyle} />
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {editingId != null && (
                    <button onClick={resetForm} style={{
                      padding: '7px 14px', border: '1px solid var(--border)', borderRadius: 'var(--radius)',
                      background: 'var(--surface)', color: 'var(--text2)', fontWeight: 600, fontSize: 13, cursor: 'pointer',
                    }}>Hủy</button>
                  )}
                  <button onClick={addLine} disabled={!material} style={{
                    padding: '7px 16px', border: 'none', borderRadius: 'var(--radius)',
                    background: material ? 'var(--bg-1565c0)' : 'var(--bg-cccccc)',
                    color: '#fff', fontWeight: 700, fontSize: 13,
                    cursor: material ? 'pointer' : 'not-allowed',
                  }}>{editingId != null ? 'Cập nhật' : '+ Thêm'}</button>
                </div>
              </div>
            </div>
          )}

          {/* Empty state */}
          {lines.length === 0 && (
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: '40px', textAlign: 'center', color: 'var(--text3)', fontSize: 14 }}>
              Chưa có vật tư nào.
            </div>
          )}

          {/* Combined lines: thẻ trên điện thoại, bảng trên màn rộng */}
          {lines.length > 0 && isMobile && (
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
              {lines.map((l, i) => {
                const badge = GROUP_BADGE_COLORS[l.group]
                return (
                  <div key={l.id} style={{ borderTop: i > 0 ? '1px solid var(--border)' : undefined, padding: '10px 12px', fontSize: 13 }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: badge.fg, background: badge.bg, borderRadius: 4, padding: '2px 7px', whiteSpace: 'nowrap', flexShrink: 0 }}>{GROUP_LABELS[l.group]}</span>
                      <div style={{ flex: 1, minWidth: 0, fontWeight: 500, wordBreak: 'break-word' }}>{lineLabel(l.name)}</div>
                      {!isSubmitted && !isTickedCushion(l) && (
                        <button onClick={() => startEdit(l)} aria-label="Sửa" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text3)', padding: 6, flexShrink: 0 }}><Pencil size={15} /></button>
                      )}
                      {!isSubmitted && (
                        <button onClick={() => deleteLine(l.id)} aria-label="Xóa" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text3)', padding: 6, flexShrink: 0 }}><X size={16} /></button>
                      )}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', marginTop: 6, fontSize: 12, color: 'var(--text3)' }}>
                      {l.isCushion && !isSubmitted ? (
                        <span>Quy cách: <input value={l.specs} maxLength={200} placeholder="Tuỳ chọn"
                          onChange={e => setLineSpec(l.id, e.target.value)}
                          style={{ ...inputStyle, width: 160, padding: '3px 6px', display: 'inline-block' }} /></span>
                      ) : (
                        specOf(l) && <span>Quy cách: <b style={{ color: 'var(--text2)', fontWeight: 600 }}>{specOf(l)}</b></span>
                      )}
                      {isTickedCushion(l) && !isSubmitted ? (
                        <span>{GROUP_QTY_LABELS[l.group]}: <input type="number" min={0} step="any" value={l.soLuong} placeholder="Nhập SL"
                          onChange={e => setLineQty(l.id, e.target.value)}
                          style={{ ...inputStyle, width: 96, padding: '3px 6px', display: 'inline-block' }} /> {l.unit}</span>
                      ) : (
                        <span>{GROUP_QTY_LABELS[l.group]}: <b style={{ color: 'var(--text)', fontWeight: 700 }}>{l.soLuong || '—'}</b> {l.unit}</span>
                      )}
                      {showRuleOf(l) && (isSubmitted
                        ? <span style={{ fontSize: 11, color: 'var(--text3)' }}>{withCushionLabel(l.withCushion)}</span>
                        : (
                          <select aria-label="Dùng khi" value={l.withCushion == null ? '' : l.withCushion ? 'co' : 'khong'}
                            onChange={e => setLineRule(l.id, e.target.value === '' ? null : e.target.value === 'co')}
                            style={{ ...inputStyle, width: 'auto', padding: '3px 6px', fontSize: 12 }}>
                            <option value="">Luôn dùng</option>
                            <option value="co">{withCushionLabel(true)}</option>
                            <option value="khong">{withCushionLabel(false)}</option>
                          </select>
                        ))}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
          {lines.length > 0 && !isMobile && (
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', overflowX: 'auto' }}>
              <table style={{ width: '100%', minWidth: 640, borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ background: 'var(--surface2)' }}>
                    <th style={{ width: 36, padding: '7px', textAlign: 'center', fontWeight: 600, color: 'var(--text2)', fontSize: 11 }}>#</th>
                    <th style={{ width: 90, padding: '7px 14px', textAlign: 'left', fontWeight: 600, color: 'var(--text2)', fontSize: 11 }}>Nhóm</th>
                    <th style={{ padding: '7px 14px', textAlign: 'left', fontWeight: 600, color: 'var(--text2)', fontSize: 11 }}>Vật tư</th>
                    <th style={{ padding: '7px 14px', textAlign: 'left', fontWeight: 600, color: 'var(--text2)', fontSize: 11 }}>Quy cách</th>
                    <th style={{ width: 120, padding: '7px 14px', textAlign: 'right', fontWeight: 600, color: 'var(--text2)', fontSize: 11 }}>Số lượng</th>
                    <th style={{ width: 70, padding: '7px 14px', textAlign: 'left', fontWeight: 600, color: 'var(--text2)', fontSize: 11 }}>ĐVT</th>
                    {!isSubmitted && <th style={{ width: 64 }}></th>}
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l, i) => {
                    const badge = GROUP_BADGE_COLORS[l.group]
                    return (
                      <tr key={l.id} style={{ borderTop: '1px solid var(--border)', background: l.id === editingId ? 'var(--bg-eff6ff)' : undefined }}>
                        <td style={{ textAlign: 'center', color: 'var(--text3)', fontSize: 12, padding: '9px 7px' }}>{i + 1}</td>
                        <td style={{ padding: '9px 14px' }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: badge.fg, background: badge.bg, borderRadius: 4, padding: '2px 7px', whiteSpace: 'nowrap' }}>
                            {GROUP_LABELS[l.group]}
                          </span>
                        </td>
                        <td style={{ padding: '9px 14px', color: 'var(--text)', fontWeight: 500 }}>
                          {lineLabel(l.name)}
                          {showRuleOf(l) && (isSubmitted
                            ? <span style={{ fontSize: 11, color: 'var(--text3)', display: 'block', marginTop: 4 }}>{withCushionLabel(l.withCushion)}</span>
                            : (
                              <select aria-label="Dùng khi" value={l.withCushion == null ? '' : l.withCushion ? 'co' : 'khong'}
                                onChange={e => setLineRule(l.id, e.target.value === '' ? null : e.target.value === 'co')}
                                style={{ ...inputStyle, width: 'auto', padding: '3px 6px', fontSize: 12, display: 'block', marginTop: 4 }}>
                                <option value="">Luôn dùng</option>
                                <option value="co">{withCushionLabel(true)}</option>
                                <option value="khong">{withCushionLabel(false)}</option>
                              </select>
                            ))}
                        </td>
                        <td style={{ padding: '9px 14px', color: 'var(--text3)' }}>
                          {l.isCushion && !isSubmitted ? (
                            <input value={l.specs} maxLength={200} placeholder="Tuỳ chọn - vd Đôi 870x450x50"
                              onChange={e => setLineSpec(l.id, e.target.value)}
                              style={{ ...inputStyle, minWidth: 180, padding: '4px 6px' }} />
                          ) : (specOf(l) || '—')}
                        </td>
                        <td style={{ padding: '9px 14px', textAlign: 'right', fontFamily: 'monospace', color: 'var(--text)' }}>
                          {isTickedCushion(l) && !isSubmitted ? (
                            <input type="number" min={0} step="any" value={l.soLuong} placeholder="Nhập SL"
                              onChange={e => setLineQty(l.id, e.target.value)}
                              style={{ ...inputStyle, width: 100, padding: '4px 6px', textAlign: 'right' }} />
                          ) : (l.soLuong || '—')}
                        </td>
                        <td style={{ padding: '9px 14px', color: 'var(--text3)' }}>{l.unit || '—'}</td>
                        {!isSubmitted && (
                          <td style={{ textAlign: 'center', padding: '4px', whiteSpace: 'nowrap' }}>
                            {!isTickedCushion(l) && (
                              <button onClick={() => startEdit(l)} title="Sửa dòng này" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text3)', padding: 4 }}>
                                <Pencil size={14} />
                              </button>
                            )}
                            <button onClick={() => deleteLine(l.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text3)', padding: 4 }}>
                              <X size={14} />
                            </button>
                          </td>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div style={{ marginTop: 16 }}>
            <ReopenDiffTable skuId={selectedBom.id} reopened={findPf(selectedBom.id)?.reopened} branch="DETAIL" refreshKey={`${findPf(selectedBom.id)?.status}|${findPf(selectedBom.id)?.quotaManagement?.entryMeta?.enteredAt ?? ''}`} />
          </div>

          {/* Submit bar */}
          {lines.length > 0 && (
            <div style={{
              marginTop: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10,
              padding: '12px 16px', background: 'var(--surface)',

              border: `1px solid ${
                bomSt === 'approved' && !isAdmin ? 'var(--fg-a5d6a7)'
                : bomSt === 'pending' && !isAdmin ? 'var(--fg-ffe082)'
                : 'var(--border)'
              }`,
              borderRadius: 'var(--radius-lg)',
            }}>
              {bomPhase === 'approvedInRevision' && !isAdmin ? (
                <>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: '1 1 220px', minWidth: 0 }}>
                    <span style={{ fontSize: 13, color: 'var(--fg-2e7d32)', fontWeight: 600 }}>✓ Nhánh này đã duyệt — mã đang sửa lại nhánh khác, chưa gửi Sếp</span>
                    <span style={{ fontSize: 12, color: 'var(--text2)' }}>Lệnh và bán hàng vẫn dùng định mức đang chạy tới khi Sếp duyệt.</span>
                  </div>
                  {reopenError && <span style={{ fontSize: 12, color: 'var(--fg-c62828)', flex: '1 1 100%' }}>{reopenError}</span>}
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button onClick={() => setSelectedBom(null)} style={buttonStyle('secondary', 'md')}>Quay lại danh sách</button>
                    <button onClick={() => reopenDetail(selectedBom.id)} disabled={reopenBusy}
                      style={buttonStyle('primary', 'md', reopenBusy)}>{reopenBusy ? 'Đang mở...' : 'Mở lại để sửa'}</button>
                    <button onClick={() => cancelReopen(selectedBom.id)} disabled={reopenBusy}
                      style={{ ...buttonStyle('ghost', 'md', reopenBusy), color: 'var(--fg-c62828)' }}>Huỷ sửa lại</button>
                  </div>
                </>
              ) : isWaitingBoss(bomPhase) && !isAdmin ? (
                <>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: '1 1 220px', minWidth: 0 }}>
                    <span style={{ fontSize: 13, color: 'var(--fg-e65100)', fontWeight: 600 }}>
                      {bomPhase === 'waitingBossRevision' ? '⏳ Chờ Sếp duyệt bản sửa' : '⏳ Chờ Sếp duyệt'}
                    </span>
                    {bomPhase === 'waitingBossRevision' && (
                      <span style={{ fontSize: 12, color: 'var(--text2)' }}>Lệnh và bán hàng vẫn dùng định mức đang chạy tới khi Sếp duyệt.</span>
                    )}
                  </div>
                  {reopenError && <span style={{ fontSize: 12, color: 'var(--fg-c62828)', flex: '1 1 100%' }}>{reopenError}</span>}
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button onClick={() => setSelectedBom(null)} style={buttonStyle('secondary', 'md')}>Quay lại danh sách</button>
                    {bomPhase === 'waitingBossRevision' && (
                      <>
                        <button onClick={() => withdrawDetail(selectedBom.id)} disabled={reopenBusy}
                          style={buttonStyle('secondary', 'md', reopenBusy)}>Rút về sửa tiếp</button>
                        <button onClick={() => cancelReopen(selectedBom.id)} disabled={reopenBusy}
                          style={{ ...buttonStyle('ghost', 'md', reopenBusy), color: 'var(--fg-c62828)' }}>Huỷ sửa lại</button>
                      </>
                    )}
                  </div>
                </>
              ) : bomPhase === 'approved' && !isAdmin ? (
                <>
                  <span style={{ fontSize: 13, color: 'var(--fg-2e7d32)', fontWeight: 600 }}>✓ Đã được duyệt</span>
                  {reopenError && <span style={{ fontSize: 12, color: 'var(--fg-c62828)', flex: '1 1 100%' }}>{reopenError}</span>}
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button onClick={() => setSelectedBom(null)} style={buttonStyle('secondary', 'md')}>Quay lại danh sách</button>
                    <button
                      onClick={() => reopenDetail(selectedBom.id)}
                      disabled={reopenBusy}
                      title="Thêm màu nệm / sửa định mức chi tiết của mã đã duyệt - KHSX và Sếp duyệt lại"
                      style={buttonStyle('primary', 'md', reopenBusy)}
                    >{reopenBusy ? 'Đang mở...' : 'Mở lại để sửa'}</button>
                  </div>
                </>
              ) : bomSt === 'pending' && !isAdmin ? (
                <>
                  <span style={{ fontSize: 13, color: 'var(--fg-e65100)', fontWeight: 600 }}>⏳ Đã gửi phê duyệt — chờ KHSX duyệt{reopenedOf(selectedBom.id) ? ' (sửa lại mã đã duyệt — định mức cũ vẫn chạy tới khi Sếp duyệt)' : ''}</span>
                  {reopenError && <span style={{ fontSize: 12, color: 'var(--fg-c62828)', flex: '1 1 100%' }}>{reopenError}</span>}
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button onClick={() => setSelectedBom(null)} style={buttonStyle('secondary', 'md')}>Quay lại danh sách</button>
                    {reopenedOf(selectedBom.id) && (
                      <button onClick={() => cancelReopen(selectedBom.id)} disabled={reopenBusy}
                        style={{ ...buttonStyle('ghost', 'md', reopenBusy), color: 'var(--fg-c62828)' }}>Huỷ sửa lại</button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  {submitDetailError && (
                    <span style={{ fontSize: 12, color: 'var(--fg-c62828)', flex: '1 1 100%' }}>{submitDetailError}</span>
                  )}
                  {reopenedOf(selectedBom.id) && (
                    <span style={{ fontSize: 12, color: 'var(--text2)', flex: '1 1 100%', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      Đang sửa lại mã đã duyệt — định mức cũ vẫn chạy cho lệnh và bán hàng tới khi KHSX + Sếp duyệt bản này.
                      <button onClick={() => cancelReopen(selectedBom.id)} disabled={reopenBusy}
                        style={{ ...buttonStyle('ghost', 'sm', reopenBusy), color: 'var(--fg-c62828)' }}>Huỷ sửa lại</button>
                    </span>
                  )}
                  {reopenError && <span style={{ fontSize: 12, color: 'var(--fg-c62828)', flex: '1 1 100%' }}>{reopenError}</span>}
                  {/* Admin chỉ ghi đè thẳng khi SKU ĐÃ DUYỆT (bản định mức đang dùng). SKU đang chờ duyệt / đang sửa lại thì Admin gửi
                      cũng đi luồng duyệt thường (BE resolveNonDraftOrAdminOverride) - không hiện cảnh báo ghi đè. */}
                  {isAdmin && bomSt === 'approved' && findPf(selectedBom.id)?.status === 'APPROVED' && (
                    <span style={{ fontSize: 12, color: 'var(--fg-e65100)', flex: '1 1 100%' }}>
                      ⚠ SKU này đã được duyệt — sửa và gửi sẽ ghi đè trực tiếp, không cần duyệt lại.
                    </span>
                  )}
                  {cushionsMissingQty.length > 0 && (
                    <span style={{ fontSize: 12, color: 'var(--fg-b45309)', flex: '1 1 100%' }}>
                      Màu vải nệm {cushionsMissingQty.map(cushionNameOf).join(', ')} đã tick nhưng chưa nhập số lượng - nhập số lượng (hoặc bỏ tick) rồi mới gửi phê duyệt được.
                    </span>
                  )}
                  {rulesWithoutNoCushion.length > 0 && (
                    <span style={{ fontSize: 12, color: 'var(--fg-b45309)', flex: '1 1 100%' }}>
                      {`Bao bì ${rulesWithoutNoCushion.join(', ')} đang đặt theo có / không nệm nhưng SKU chưa tick "Không nệm" - tick thêm ở khối "Danh sách màu vải nệm SKU" hoặc đổi dòng về "Luôn dùng", rồi mới gửi phê duyệt được.`}
                    </span>
                  )}
                  {unlistedCushions.length > 0 && (
                    <span style={{ fontSize: 12, color: 'var(--fg-b45309)', flex: '1 1 100%' }}>
                      Vải nệm {unlistedCushions.join(', ')} chưa nằm trong danh sách màu vải nệm của SKU - tick màu đó ở khối &quot;Danh sách màu vải nệm SKU&quot; hoặc xoá dòng nệm này, rồi mới gửi phê duyệt được.
                    </span>
                  )}
                  <span style={{ fontSize: 13, color: 'var(--text2)' }}>{lines.length} vật tư</span>
                  {/* Giờ tạm lưu + 2 nút gom sát nhau 1 cụm (thay vì rải đều theo space-between
                      của cha) - theo yêu cầu người dùng, dễ liên hệ "tạm lưu" với "gửi phê duyệt". */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    {lastSavedAt && (
                      <span style={{ fontSize: 11, color: 'var(--text3)' }}>Đã tạm lưu lúc {new Date(lastSavedAt).toLocaleTimeString('vi-VN')}</span>
                    )}
                    <button
                      onClick={confirmSaveDraft}
                      disabled={savingDraft}
                      title="Lưu tạm trên máy chủ - chưa gửi phê duyệt, mở lại trang (kể cả máy khác) là thấy lại ngay"
                      style={{
                        padding: '7px 16px', border: '1px solid var(--border)', borderRadius: 'var(--radius)',
                        background: 'var(--surface)', color: 'var(--text2)', fontWeight: 600, fontSize: 13,
                        cursor: savingDraft ? 'not-allowed' : 'pointer', opacity: savingDraft ? 0.7 : 1,
                      }}
                    >{savingDraft ? 'Đang lưu...' : 'Tạm lưu'}</button>
                    <button
                      onClick={submitAll}
                      disabled={savingDetail || cushionsMissingQty.length > 0 || unlistedCushions.length > 0 || rulesWithoutNoCushion.length > 0}
                      style={{
                        padding: '7px 20px', border: 'none', borderRadius: 'var(--radius)',
                        background: cushionsMissingQty.length > 0 || unlistedCushions.length > 0 || rulesWithoutNoCushion.length > 0 ? 'var(--bg-cccccc)' : 'var(--bg-1565c0)', color: '#fff', fontWeight: 700, fontSize: 13,
                        cursor: savingDetail || cushionsMissingQty.length > 0 || unlistedCushions.length > 0 || rulesWithoutNoCushion.length > 0 ? 'not-allowed' : 'pointer', opacity: savingDetail ? 0.7 : 1,
                      }}
                    >{savingDetail ? 'Đang gửi...' : (bomSt === 'approved' && isAdmin && findPf(selectedBom.id)?.status === 'APPROVED') ? 'Ghi đè định mức →' : 'Gửi phê duyệt →'}</button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* ══ DANH SÁCH VẬT TƯ (gộp Sơn + Phụ kiện + Bao bì) ══ */}
      {subTab === 'catalog' && <SpecAccessoryCatalogPage />}
      {confirmModal}
    </div>
  )
}
