import { useState } from 'react'
import { focusAttr } from '../../../utils/notificationLink'
import SkuImageThumb from '../../../components/SkuImageThumb'
import { format } from 'date-fns'
import { ChevronLeft, Pencil } from 'lucide-react'
import GenericStatusBadge from '../../../components/StatusBadge'
import Modal from '../../../components/Modal'
import AuditLogTimeline from '../../../components/AuditLogTimeline'
import RefreshButton from '../../../components/RefreshButton'
import { reviewSkuManhQuota, reviewSkuDetailQuota, getSkuHistory } from '../../../services/sku-api'
import { useAuth } from '../../../context/AuthContext'
import ContainerLoadEditor from '../../../components/ContainerLoadEditor'
import type { ContainerLoad } from '../../../types/containerLoad'
import { isLoadContBlocking, showLoadContMissingTag, LOAD_CONT_MISSING_LABEL, LOAD_CONT_BLOCK_HINT, LOAD_CONT_REMIND_HINT } from '../../../utils/containerLoad'
import { AUDIT_ACTIONS, type AuditLogEntry } from '../../../context/AuditLogContext'
import { useFetch } from '../../../hooks/useFetch'
import type { ManhChildGroup, ManhRow, MaterialType, Sku } from '../../../types/sku'
import { STATUS_MAP } from '../../../constants/skuStatus'
import { PROCESS_STEP_LABELS } from '../../../constants/processSteps'
import { useIsCompact } from '../../../hooks/useMediaQuery'
import { fmtQty } from '../../../utils/numberFormat'
import { buttonStyle } from '../../../components/ui/Button'
import { withCushionLabel } from '../../../utils/cushionOptions'
import { num, Segmented } from '../Boss/bossUi'
import { ReopenDiffTable } from './ReopenDiffTable'

/** Số trong bảng định mức: kiểu Việt (1,1978 · 1.318,2); không phải số thì giữ nguyên chữ. */
function showQty(v: string | number | null | undefined, unit?: string): string {
  if (v == null || v === '') return '—'
  return Number.isFinite(Number(v)) ? fmtQty(v, 4, unit) : String(v)
}

// ─── Status ───────────────────────────────────────────────────────────────────

export { STATUS_MAP }

export function StatusBadge({ status }: { status: string }) {
  return <GenericStatusBadge {...(STATUS_MAP[status] ?? STATUS_MAP.IN_PROGRESS)} />
}

// Mảnh và chi tiết là 2 nhánh độc lập tiến song song (không còn gộp vào 1 vị trí tuyến tính của
// status) - 1 SKU có thể "chờ duyệt mảnh" VÀ "chờ duyệt chi tiết" cùng lúc, nên xét theo tình
// trạng TỪNG nhánh thay vì theo status. Dùng chung cho ô lọc/đếm ở Duyệt SKU và nhãn trạng thái.
// Nhánh đã bị KHSX/Sếp từ chối (reviewStatus.status === 'REJECTED') là đang chờ nhân viên định mức
// sửa, KHÔNG phải chờ duyệt (test tay 09/11 điểm 4) nên không tính vào needsManhReview/needsDetailReview.
export const isManhRejected = (p: Sku) => p.manhReviewStatus?.status === 'REJECTED'
export const isDetailRejected = (p: Sku) => p.quotaManagement?.reviewStatus?.status === 'REJECTED'
export const needsManhReview = (p: Sku) =>
  (p.manhData?.pieces?.length ?? 0) > 0 && !p.manhReviewStatus
export const needsDetailReview = (p: Sku) => {
  const mt = p.quotaManagement?.materialType
  const hasData = !!mt && (mt.daySon.length + mt.vatTuPhuKien.length + mt.baoBiDongGoi.length) > 0
  return hasData && !p.quotaManagement?.reviewStatus
}

/** Nhãn trạng thái của 1 SKU: SKU còn "Đang làm định mức" mà có nhánh đã gửi chờ KHSX duyệt thì hiện
 *  đúng nhánh đang chờ (cùng điều kiện với ô đếm "Chờ duyệt mảnh/chi tiết" ở Duyệt SKU). */
export function SkuStatusBadge({ pf }: { pf: Sku }) {
  if (pf.status === 'IN_PROGRESS') {
    const m = needsManhReview(pf)
    const d = needsDetailReview(pf)
    if (m || d) {
      const label = m && d ? 'Chờ duyệt mảnh + chi tiết' : m ? 'Chờ duyệt mảnh' : 'Chờ duyệt chi tiết'
      const tone = m ? { color: 'var(--fg-c2410c)', bg: 'var(--bg-ffedd5)' } : { color: 'var(--fg-b45309)', bg: 'var(--bg-fef3c7)' }
      return <GenericStatusBadge label={label} {...tone} />
    }
    // Không nhánh nào chờ duyệt nhưng có nhánh bị từ chối -> đang chờ nhân viên định mức sửa (điểm 4).
    // 15/12/2026: nhánh "bị từ chối" do tài khoản định mức tự "Mở lại để sửa" mã đã duyệt - không phải KHSX trả về.
    if (pf.reopened && (isManhRejected(pf) || isDetailRejected(pf))) {
      return <GenericStatusBadge label="Đang sửa lại – chờ nhập" color="var(--fg-3949ab)" bg="var(--bg-eef2ff)" />
    }
    if (isManhRejected(pf) || isDetailRejected(pf)) {
      return <GenericStatusBadge label="Bị từ chối – chờ sửa" color="var(--fg-b45309)" bg="var(--bg-fef3c7)" />
    }
  }
  // 18/12/2026: SKU sửa lại mã đã duyệt đang chờ Sếp duyệt bản sửa - phân biệt với SKU mới chờ Sếp.
  if (pf.status === 'WAITING_BOSS_APPROVAL' && pf.reopened) {
    return <GenericStatusBadge label="Chờ Sếp duyệt (sửa lại)" color="var(--fg-e65100)" bg="var(--bg-fff3e0)" />
  }
  return <StatusBadge status={pf.status} />
}

/** Thẻ 1 SKU thay cho dòng bảng trên điện thoại - dùng chung "Danh sách SKU" và "Duyệt SKU". */
export function SkuMobileCard({ pf, onClick, selectable = false, checked = false, note }: {
  pf: Sku
  onClick: () => void
  selectable?: boolean
  checked?: boolean
  note?: React.ReactNode
}) {
  const code = pf.mfgProduct?.factoryCode ?? ''
  const name = pf.mfgProduct?.name ?? ''
  // Tên đã mở đầu bằng đúng mã rồi tới khoảng trắng / gạch (vd 'I69 – Tủ…'): chỉ in tên (rà giao diện 14/12).
  const nameHasCode = !!code && name.startsWith(code) && /^[\s\-–—:]/.test(name.slice(code.length))
  return (
    <div className="card" {...focusAttr('SKU', pf.id)} onClick={onClick}
      style={{ padding: '12px 14px', cursor: 'pointer', display: 'flex', gap: 10, alignItems: 'flex-start', background: checked ? 'var(--bg-fef2f2)' : undefined, borderColor: checked ? 'var(--fg-fca5a5)' : undefined }}>
      {selectable && (
        <input type="checkbox" checked={checked} readOnly style={{ width: 16, height: 16, marginTop: 2, flexShrink: 0, pointerEvents: 'none' }} />
      )}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
          <div style={{ fontWeight: 700, wordBreak: 'break-word' }}>{nameHasCode ? pf.mfgProduct?.name : pf.mfgProduct?.factoryCode}</div>
          <SkuStatusBadge pf={pf} />
        </div>
        {pf.mfgProduct?.name && pf.mfgProduct.name !== pf.mfgProduct.factoryCode && !nameHasCode && (
          <div style={{ fontSize: 13, marginTop: 2, wordBreak: 'break-word' }}>{pf.mfgProduct.name}</div>
        )}
        {note}
        <div style={{ fontSize: 12, color: 'var(--text2)', marginTop: 6, display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <span>{pf.customerName ?? '—'}</span>
          <span>{format(new Date(pf.createdAt), 'dd/MM/yyyy HH:mm')}</span>
        </div>
      </div>
    </div>
  )
}


/** 3 nhóm định mức chi tiết — vẫn dùng để gắn nhãn/lọc hiển thị dù giờ chỉ còn 1 quyết định
 *  duyệt duy nhất cho cả 3 (xem secStatus trong SKUDetail). */
type SecKey = 'daySon' | 'vatTuPhuKien' | 'baoBiDongGoi'

export function SKUDetail({
  pf,
  readOnly = false,
  onBack,
  onApproveDetail,
  onApproveParts,
  onApproveBossRequest,
  onBossReject,
  onRefresh,
  refreshing = false,
  onEdit,
}: {
  pf: Sku
  readOnly?: boolean
  onBack: () => void
  /** KHSX duyệt xong toàn bộ nhóm định mức chi tiết → gửi Sếp duyệt. */
  onApproveDetail?: () => Promise<void>
  /** KHSX duyệt xong toàn bộ nhóm định mức mảnh → gửi bộ phận nhập định mức chi tiết. */
  onApproveParts?: () => Promise<void>
  onApproveBossRequest?: () => Promise<void>
  onBossReject?: (reason?: string) => Promise<void>
  onRefresh?: () => void | Promise<void>
  refreshing?: boolean
  /** Sửa SKU + khách hàng — chỉ hiện nút khi truyền vào VÀ SKU đang IN_PROGRESS (BE chặn mọi
   *  trạng thái khác, xem SkusService.update()). */
  onEdit?: (e: React.MouseEvent) => void
}) {
  const { isBoss, user } = useAuth()
  // Load cont (Phần A YC9): KHSX + Admin nhập được cho SKU cũ chưa có kích thước thùng; lưu ngay vào sản phẩm, không qua duyệt
  // nên không phụ thuộc readOnly/trạng thái SKU. Vai trò khác chỉ xem.
  const canEditContainerLoad = user?.role === 'ADMIN' || !!user?.isProductPlanner
  // Số vừa lưu chỉ giữ cho đúng SKU đang mở - đổi sang SKU khác thì lấy lại số của SKU đó (không dùng useEffect+setState).
  const [savedLoad, setSavedLoad] = useState<{ skuId: string; cl: ContainerLoad } | null>(null)
  const containerLoad = savedLoad?.skuId === pf.id ? savedLoad.cl : (pf.containerLoad ?? null)
  const setContainerLoad = (cl: ContainerLoad) => setSavedLoad({ skuId: pf.id, cl })
  // Lịch sử duyệt THẬT do BE ghi (GET /skus/:id/history). Tải lại mỗi khi `pf` được nạp lại (sau
  // duyệt/từ chối/nộp ở đây hoặc nơi khác qua realtime) - mọi bước làm đổi pf đều sinh 1 dòng lịch sử.
  // Bỏ dòng có `action` FE chưa biết nhãn (BE thêm bước mới trước khi FE kịp cập nhật).
  const { data: historyData } = useFetch<AuditLogEntry[]>(
    () => readOnly
      ? Promise.resolve([])
      : getSkuHistory(pf.id).then(rows => rows.filter((r): r is AuditLogEntry => r.action in AUDIT_ACTIONS)),
    [pf, readOnly],
  )
  const history = historyData ?? []
  // Màn hẹp: cột nhật ký (300px) chuyển xuống dưới nội dung thay vì ép nội dung còn vài chục px.
  const isCompact = useIsCompact()
  const mt = pf.quotaManagement?.materialType
  const manh = pf.manhData

  // Mảnh/chi tiết là 2 nhánh độc lập - "đã forward" (KHSX chốt xong, xem advanceForwardedTrack ở
  // BE) không còn suy ra được từ status (chỉ còn 3 giá trị tổng quát), đọc thẳng 2 mốc thời gian.
  const partsAlreadyApproved = !!pf.manhForwardedAt
  const detailAlreadyApproved = !!pf.detailForwardedAt
  // Việc 6 (Màn Sếp 10/12): nhánh xác nhận SAU (nhánh sẽ gửi Giám đốc) khoá khi chưa có số bộ / cont - báo sớm, BE vẫn là nơi chặn cuối.
  const loadContBlocking = isLoadContBlocking(containerLoad)
  const lockApproveParts = loadContBlocking && detailAlreadyApproved && !partsAlreadyApproved
  const lockApproveDetail = loadContBlocking && partsAlreadyApproved && !detailAlreadyApproved
  const loadContTag = showLoadContMissingTag(pf.status, containerLoad)
  const loadContRemind = loadContBlocking && pf.status === 'IN_PROGRESS' && (!partsAlreadyApproved || !detailAlreadyApproved)
  const approvedEntry = (at?: string) => ({ status: 'APPROVED' as const, at: new Date(at ?? pf.createdAt) })

  type SecEntry = { status: 'APPROVED' | 'REJECTED'; at: Date; reason?: string } | null

  // ── Định mức mảnh (5 nhóm vật tư: Sắt/Dây/Đinh/Tán rút/Nút nhựa — 1 acc Sắt nhập chung,
  // 1 quyết định duyệt duy nhất cho cả mảnh, không còn tách riêng theo từng nhóm như trước) ──
  const [manhSecStatus, setManhSecStatus] = useState<SecEntry>(() => {
    const review = pf.manhReviewStatus
    // Fallback "coi như đã duyệt" chỉ áp dụng cho SKU cũ CHƯA TỪNG có manhReviewStatus (trước khi
    // field này tồn tại) — không áp dụng khi field đã tồn tại nhưng rỗng (vd Sếp vừa từ chối,
    // xóa trắng quyết định cũ để KHSX duyệt lại dù mảnh đã từng forward xong trước đó).
    const fallback = review === undefined && partsAlreadyApproved ? approvedEntry(pf.proposedAt ?? undefined) : null
    return review ? { status: review.status, at: new Date(review.reviewedAt), reason: review.reason } : fallback
  })
  // Mục chưa có nội dung thì nút Duyệt/Từ chối bị disable (xem ManhPiecesSection) — vẫn phải chờ
  // account Sắt nhập dữ liệu thật rồi KHSX mới duyệt được, không có đường tắt nào để coi mục rỗng
  // là "đã xong".
  const manhAllApproved = manhSecStatus?.status === 'APPROVED'
  // Số nhóm vật tư thật sự có dòng trong định mức mảnh (không ghi cứng "cả 5 nhóm" - test tay 09/11 điểm 5).
  const manhGroupCount = new Set((manh?.pieces ?? []).flatMap(p => p.children.map(c => c.group))).size
  const manhAnyRejected = manhSecStatus?.status === 'REJECTED'

  // Modal duyệt/từ chối GIỮ MỞ tới khi biết chắc kết quả (2026-09-11, cùng idiom FinalReviewAction/
  // KcsStagePage.tsx) - đóng ngay rồi alert() lỗi sau dễ hiểu nhầm "đã duyệt xong" dù backend vừa
  // từ chối, nhất là quyết định này "không sửa lại được".
  const [manhApproveModalOpen, setManhApproveModalOpen] = useState(false)
  const [manhApproveBusy, setManhApproveBusy] = useState(false)
  const [manhApproveError, setManhApproveError] = useState<string | null>(null)
  const confirmManhApprove = async () => {
    setManhApproveBusy(true)
    setManhApproveError(null)
    setManhSecStatus({ status: 'APPROVED', at: new Date() })
    try {
      await reviewSkuManhQuota(pf.id, 'APPROVED')
      setManhApproveModalOpen(false)
      void onRefresh?.() // nhãn trạng thái tự cập nhật (test tay 09/11 điểm 5)
    } catch (e: unknown) {
      setManhSecStatus(null)
      setManhApproveError(e instanceof Error ? e.message : 'Không thể duyệt định mức mảnh')
    } finally {
      setManhApproveBusy(false)
    }
  }

  const [manhRejectModalOpen, setManhRejectModalOpen] = useState(false)
  const [manhRejectReason, setManhRejectReason] = useState('')
  const [manhRejectBusy, setManhRejectBusy] = useState(false)
  const [manhRejectError, setManhRejectError] = useState<string | null>(null)
  const confirmManhReject = async () => {
    const reason = manhRejectReason.trim() || undefined
    setManhRejectBusy(true)
    setManhRejectError(null)
    setManhSecStatus({ status: 'REJECTED', at: new Date(), reason })
    try {
      await reviewSkuManhQuota(pf.id, 'REJECTED', reason)
      setManhRejectModalOpen(false)
      void onRefresh?.() // (test tay 09/11 điểm 5)
    } catch (e: unknown) {
      setManhSecStatus(null)
      setManhRejectError(e instanceof Error ? e.message : 'Không thể từ chối định mức mảnh')
    } finally {
      setManhRejectBusy(false)
    }
  }

  // Không còn gate duyệt/từ chối theo nhóm — filter này chỉ để lọc HIỂN THỊ children theo nhóm
  // vật tư bên trong bảng mảnh (xem ManhPiecesSection), không ảnh hưởng quyết định duyệt.
  type ManhSecFilter = 'all' | ManhChildGroup
  const [filterManhSec, setFilterManhSec] = useState<ManhSecFilter>('all')

  const [approvingParts, setApprovingParts] = useState(false)
  const [approvePartsError, setApprovePartsError] = useState<string | null>(null)

  const handleApproveParts = async () => {
    if (!onApproveParts) return
    setApprovingParts(true)
    setApprovePartsError(null)
    try {
      await onApproveParts()
    } catch (e: unknown) {
      setApprovePartsError(e instanceof Error ? e.message : 'Không thể gửi bộ phận Định mức chi tiết')
    } finally {
      setApprovingParts(false)
    }
  }

  // ── Định mức chi tiết (Sơn, Phụ kiện, Bao bì — 1 quyết định duyệt duy nhất cho cả 3 nhóm,
  // Sắt/Đinh đã chuyển sang định mức mảnh) ──────────────────────────────────────────────────
  const [secStatus, setSecStatus] = useState<SecEntry>(() => {
    const review = pf.quotaManagement?.reviewStatus
    // Cùng lý do với fallback của manhSecStatus ở trên — chỉ áp dụng cho SKU cũ chưa từng có
    // reviewStatus, không áp dụng khi field tồn tại nhưng rỗng (vừa bị Sếp từ chối).
    const fallback = review === undefined && detailAlreadyApproved ? approvedEntry(pf.proposedAt ?? undefined) : null
    return review ? { status: review.status, at: new Date(review.reviewedAt), reason: review.reason } : fallback
  })
  // Cùng nguyên tắc với manhAllApproved — mục rỗng không được coi là "đã xong", phải có dữ liệu +
  // được duyệt thật thì mới tính.
  const detailApproved = secStatus?.status === 'APPROVED'
  const detailRejected = secStatus?.status === 'REJECTED'

  // Nút "Xác nhận hoàn tất — Định mức chi tiết" chỉ phụ thuộc CHÍNH nhánh chi tiết - không còn chờ
  // mảnh (2 nhánh độc lập, xem showManhActionBar/showDetailActionBar). Gửi sếp duyệt thật sự chỉ
  // xảy ra khi CẢ HAI nhánh đã forward (server tự kiểm - xem advanceForwardedTrack ở BE).
  const readyToForwardDetail = detailApproved
  const detailBlockedByRejection = detailRejected

  // Duyệt/từ chối định mức chi tiết đều phải qua modal xác nhận, và một khi đã có quyết định
  // thì phần hiển thị tự ẩn 2 nút này — account chuyên trách tự thấy trạng thái "Bị từ chối"
  // (đọc thẳng quotaManagement.reviewStatus) và sửa/nộp lại ngay, không cần KHSX phải bấm nút
  // gửi lại riêng.
  const [approveModalOpen, setApproveModalOpen] = useState(false)
  const [approveSectionBusy, setApproveSectionBusy] = useState(false)
  const [approveSectionError, setApproveSectionError] = useState<string | null>(null)
  const confirmSectionApprove = async () => {
    setApproveSectionBusy(true)
    setApproveSectionError(null)
    setSecStatus({ status: 'APPROVED', at: new Date() })
    try {
      await reviewSkuDetailQuota(pf.id, 'APPROVED')
      setApproveModalOpen(false)
      void onRefresh?.() // (test tay 09/11 điểm 5)
    } catch (e: unknown) {
      setSecStatus(null)
      setApproveSectionError(e instanceof Error ? e.message : 'Không thể duyệt định mức chi tiết')
    } finally {
      setApproveSectionBusy(false)
    }
  }

  const [rejectModalOpen, setRejectModalOpen] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [rejectSectionBusy, setRejectSectionBusy] = useState(false)
  const [rejectSectionError, setRejectSectionError] = useState<string | null>(null)
  const confirmSectionReject = async () => {
    const reason = rejectReason.trim() || undefined
    setRejectSectionBusy(true)
    setRejectSectionError(null)
    setSecStatus({ status: 'REJECTED', at: new Date(), reason })
    try {
      await reviewSkuDetailQuota(pf.id, 'REJECTED', reason)
      setRejectModalOpen(false)
      void onRefresh?.() // (test tay 09/11 điểm 5)
    } catch (e: unknown) {
      setSecStatus(null)
      setRejectSectionError(e instanceof Error ? e.message : 'Không thể từ chối định mức chi tiết')
    } finally {
      setRejectSectionBusy(false)
    }
  }

  // Không còn gate duyệt/từ chối theo nhóm — filter này chỉ để lọc HIỂN THỊ (ẩn/hiện từng bảng
  // Sơn/Phụ kiện/Bao bì), không ảnh hưởng quyết định duyệt.
  type SecFilter = 'all' | SecKey
  const [filterSec, setFilterSec] = useState<SecFilter>('all')

  const [approvingDetail, setApprovingDetail] = useState(false)
  const [confirmApproveDetail, setConfirmApproveDetail] = useState(false)
  const [approveDetailError, setApproveDetailError] = useState<string | null>(null)

  const handleApproveDetail = async () => {
    if (!onApproveDetail) return
    setApprovingDetail(true)
    setApproveDetailError(null)
    try {
      await onApproveDetail()
      setConfirmApproveDetail(false)
    } catch (e: unknown) {
      setApproveDetailError(e instanceof Error ? e.message : 'Không thể gửi sếp duyệt')
    } finally {
      setApprovingDetail(false)
    }
  }

  type DetailTab = 'manh' | 'chitiet'
  // Mảnh và chi tiết là 2 nhánh độc lập, tiến song song - cả 2 tab luôn hiện, không còn tab nào
  // bị khoá chờ nhánh kia xong (chuyên viên chi tiết có thể nhập ngay từ khi tạo SKU).
  const showDetailTab = true
  // Ưu tiên mở tab của nhánh CHƯA forward xong (còn việc cần xử lý) - mảnh trước nếu cả 2 đều
  // chưa xong, tương tự tinh thần cũ nhưng không còn phụ thuộc thứ tự tuyến tính.
  const defaultTab: DetailTab = !partsAlreadyApproved ? 'manh' : !detailAlreadyApproved ? 'chitiet' : 'manh'
  const [detailTab, setDetailTab] = useState<DetailTab>(defaultTab)

  // KHSX được duyệt/từ chối từng mục (mảnh: 1 quyết định cho cả 5 nhóm; chi tiết: Sơn, Phụ kiện,
  // Bao bì) bất kể đang ở giai đoạn pipeline nào — MaterialSection/ManhPiecesSection tự ẩn nút khi mục đã có quyết
  // định hoặc chưa có nội dung, nên không cần khóa cứng theo status ở đây. Nhờ vậy khi Sếp từ
  // chối (xem rejectToDetailReview), nút Duyệt/Từ chối của TẤT CẢ mục tự hiện lại ngay mà không cần
  // chờ đi lại từ đầu qua từng bước, và không bộ phận chuyên trách nào phải nhập lại dữ liệu.
  const canReview = !readOnly && !isBoss
  // Thanh "xác nhận hoàn tất" của mỗi nhánh hiện tới khi nhánh đó CHƯA forward - 2 nhánh độc lập,
  // hiện song song, không còn khoá theo vị trí pipeline của status như trước.
  const showManhActionBar = canReview && !partsAlreadyApproved
  const showDetailActionBar = canReview && !detailAlreadyApproved
  const noop = () => {}

  // Sếp duyệt: xem gộp cả chi tiết + mảnh trên 1 màn hình (không cần chuyển tab) cho tiện duyệt.
  // "Danh sách SKU" (readOnly, chỉ xem lại) vẫn dùng layout tab giống KHSX như bình thường.
  const finalReviewMode = isBoss && !readOnly

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 'var(--space-5)', flexWrap: 'wrap' }}>
        <button
          onClick={onBack}
          style={{ ...buttonStyle('secondary', 'md'), flexShrink: 0 }}
        >
          <ChevronLeft size={16} /> Danh sách
        </button>
        <div style={{ flex: '1 1 200px', minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <h2 style={{ margin: 0, fontSize: isCompact ? 17 : 20, fontWeight: 700, wordBreak: 'break-word' }}>{pf.mfgProduct?.name}</h2>
            {onEdit && pf.status === 'IN_PROGRESS' && (
              <button
                onClick={onEdit}
                title="Sửa SKU"
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, color: 'var(--text3)', display: 'inline-flex' }}
              >
                <Pencil size={15} />
              </button>
            )}
          </div>
          <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text2)' }}>
            Tạo lúc {format(new Date(pf.createdAt), 'dd/MM/yyyy HH:mm')}
          </p>
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
          {/* Trạng thái/dữ liệu có thể đã đổi ở phiên đăng nhập khác (vd bộ phận nhập định mức vừa
              gửi lại sau khi bị từ chối) — cho phép lấy lại bản mới nhất mà không cần tải lại cả trang. */}
          {onRefresh && <RefreshButton onRefresh={onRefresh} loading={refreshing} size="sm" />}
          <SkuStatusBadge pf={pf} />
        </div>
      </div>

      {/* Info strip */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 28px', padding: '10px 16px', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 8, marginBottom: 20, fontSize: 13 }}>
        <SkuImageThumb url={pf.imageUrl} />
        <span><span style={{ color: 'var(--text2)' }}>Mã nhà máy: </span><strong>{pf.mfgProduct?.factoryCode ?? '—'}</strong></span>
        <span><span style={{ color: 'var(--text2)' }}>Khách hàng: </span><strong>{pf.customerName || '—'}</strong></span>
        {pf.proposedAt && <span><span style={{ color: 'var(--text2)' }}>Thời gian tạo: </span><strong>{format(new Date(pf.proposedAt), 'dd/MM/yyyy')}</strong></span>}
      </div>

      <div style={{ marginBottom: 20 }}>
        {loadContTag && (
          <div style={{ display: 'inline-block', marginBottom: 8, padding: '4px 10px', fontSize: 12, fontWeight: 700, borderRadius: 20, background: 'var(--bg-fef3c7)', color: 'var(--fg-b45309)', border: '1px solid var(--fg-d97706)' }}>
            {LOAD_CONT_MISSING_LABEL}
          </div>
        )}
        {loadContRemind && !lockApproveParts && !lockApproveDetail && (
          <div style={{ marginBottom: 8, padding: '8px 12px', fontSize: 13, fontWeight: 600, borderRadius: 8, background: 'var(--bg-fef3c7)', color: 'var(--fg-b45309)', border: '1px solid var(--fg-d97706)' }}>
            {LOAD_CONT_REMIND_HINT}
          </div>
        )}
        <ContainerLoadEditor skuId={pf.id} value={containerLoad} canEdit={canEditContainerLoad} onSaved={setContainerLoad} />
      </div>

      {/* Lý do Sếp từ chối lần gần nhất — BE tự xoá field này khi SKU được duyệt xong (xem
          SkusService.approve), nên chỉ còn hiện khi thật sự đang chờ xử lý lại. Hiện cho cả KHSX
          (người phải sửa) lẫn Sếp (nhắc lại lý do lần trước khi SKU quay lại chờ duyệt). */}
      {pf.bossRejectReason && (
        <div style={{ display: 'flex', gap: 8, marginBottom: 20, padding: '10px 16px', background: 'var(--bg-fef2f2)', border: '1px solid var(--fg-fecaca)', borderRadius: 8, fontSize: 13, color: 'var(--fg-b91c1c)' }}>
          <strong style={{ flexShrink: 0 }}>⚠ Sếp đã từ chối lần gần nhất:</strong>
          <span>{pf.bossRejectReason}</span>
        </div>
      )}

      {/* 15/12/2026: mã ĐÃ DUYỆT được tài khoản định mức "Mở lại để sửa" - nói rõ cho KHSX / Sếp đây là bản sửa, bản cũ vẫn chạy. */}
      {pf.reopened && (
        <div style={{ marginBottom: 20, padding: '10px 16px', background: 'var(--bg-eef2ff)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 13, color: 'var(--text)' }}>
          <strong>Sửa lại mã đã duyệt.</strong>{' '}Định mức cũ vẫn chạy cho lệnh sản xuất và bán hàng tới khi Sếp duyệt bản này. Duyệt xong, lệnh duyệt sau dùng định mức mới; lệnh đang chạy giữ số cũ (QLSX bấm &quot;Nạp lại định mức&quot; nếu muốn đổi).
        </div>
      )}

      {/* 18/12/2026: bảng dòng đổi so với bản đang dùng - cho KHSX (Duyệt SKU) và Sếp (Tổng hợp chờ duyệt) cùng thấy. */}
      <ReopenDiffTable skuId={pf.id} reopened={pf.reopened}
        refreshKey={`${pf.status}|${pf.manhEntryMeta?.enteredAt ?? ''}|${pf.quotaManagement?.entryMeta?.enteredAt ?? ''}`} />

      {/* Dải nhắc đầu trang (test tay 09/11 điểm 7): nhánh đã duyệt đủ nhóm thì nút "Xác nhận hoàn tất"
          bấm được - nhắc ngay ở đầu để KHSX không phải kéo xuống cuối. Dùng cùng hàm xử lý với nút cũ
          ở cuối trang; KHÔNG tự gửi Sếp, KHSX vẫn phải bấm. */}
      {((showManhActionBar && manhAllApproved && !!onApproveParts) || (showDetailActionBar && readyToForwardDetail && !!onApproveDetail)) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 20, padding: '12px 16px', background: 'var(--bg-fef3c7)', border: '1px solid var(--fg-d97706)', borderRadius: 8, fontSize: 13 }}>
          <strong style={{ color: 'var(--fg-b45309)' }}>Bước tiếp theo: bấm nút Xác nhận hoàn tất để chốt phần đã duyệt. Khi cả mảnh và chi tiết đều chốt xong, SKU mới được gửi Sếp.</strong>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {showManhActionBar && manhAllApproved && !!onApproveParts && (
              <button
                onClick={handleApproveParts}
                disabled={approvingParts || lockApproveParts}
                style={{ padding: '8px 18px', minHeight: 36, fontSize: 13, fontWeight: 600, borderRadius: 8, border: 'none', cursor: approvingParts || lockApproveParts ? 'not-allowed' : 'pointer', background: lockApproveParts ? 'var(--bg-e5e7eb)' : 'var(--module-accent-solid, var(--bg-2563eb))', color: lockApproveParts ? 'var(--fg-9ca3af)' : '#fff', opacity: approvingParts ? 0.7 : 1 }}
              >{approvingParts ? 'Đang gửi...' : 'Xác nhận hoàn tất — Định mức mảnh'}</button>
            )}
            {showDetailActionBar && readyToForwardDetail && !!onApproveDetail && (
              <button
                onClick={() => setConfirmApproveDetail(true)}
                disabled={approvingDetail || lockApproveDetail}
                style={{ padding: '8px 18px', minHeight: 36, fontSize: 13, fontWeight: 600, borderRadius: 8, border: 'none', cursor: approvingDetail || lockApproveDetail ? 'not-allowed' : 'pointer', background: lockApproveDetail ? 'var(--bg-e5e7eb)' : 'var(--module-accent-solid, var(--bg-2563eb))', color: lockApproveDetail ? 'var(--fg-9ca3af)' : '#fff', opacity: approvingDetail ? 0.7 : 1 }}
              >{approvingDetail ? 'Đang gửi...' : 'Xác nhận hoàn tất — Định mức chi tiết'}</button>
            )}
          </div>
          {(lockApproveParts || lockApproveDetail) && <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--fg-b45309)', flexBasis: '100%' }}>{LOAD_CONT_BLOCK_HINT}</span>}
          {approvePartsError && <span style={{ fontSize: 12, color: 'var(--fg-c62828)', flexBasis: '100%' }}>{approvePartsError}</span>}
        </div>
      )}

      {/* Thanh nút Sếp ở đầu trang, dính khi cuộn (test tay 09/11 điểm 8) - dùng lại FinalReviewAction
          với đúng handler + hộp xác nhận của bộ nút cuối trang. */}
      {isBoss && !readOnly && pf.status === 'WAITING_BOSS_APPROVAL' && (
        <div style={{ position: 'sticky', top: 0, zIndex: 5, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 20, padding: '10px 16px', background: 'var(--bg-fef3c7)', border: '1px solid var(--fg-d97706)', borderRadius: 8, fontSize: 13 }}>
          <strong style={{ color: 'var(--fg-b45309)' }}>SKU đang chờ Sếp duyệt</strong>
          <div style={{ marginLeft: 'auto' }}>
            <FinalReviewAction
              inline
              active
              buttonLabel="Duyệt"
              confirmTitle="Xác nhận duyệt"
              confirmText="Xác nhận duyệt định mức chi tiết và định mức mảnh của SKU này? Sau khi duyệt, SKU sẽ được thêm vào danh sách."
              confirmLabel="Duyệt"
              onConfirm={onApproveBossRequest}
              onReject={onBossReject}
              rejectConfirmText='Từ chối SKU này? SKU sẽ quay lại cho KHSX duyệt lại từng mục định mức (mảnh + chi tiết). Dữ liệu đã nhập vẫn được giữ nguyên, không bộ phận nào phải nhập lại.'
            />
          </div>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: isCompact ? 'column' : 'row', gap: 20, alignItems: isCompact ? 'stretch' : 'flex-start' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
      {finalReviewMode ? (
        <>
          {/* Sếp duyệt — xem gộp cả 2 phần trên 1 màn hình, không cần chuyển tab. Mảnh hiện
              trước vì đây là bước nhập đầu tiên trong flow hiện tại. */}
          <div style={{ marginBottom: 24 }}>
            <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 12 }}>Định mức mảnh</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <ManhPiecesSection
                readOnly hideStatusBadge entry={manhSecStatus} onApprove={noop} onReject={noop}
                rows={manh?.pieces ?? []}
              />
            </div>
          </div>

          <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 12 }}>Định mức chi tiết</div>
          {mt ? (
            <DetailLinesTable rows={buildDetailRows(mt)} />
          ) : (
            <div style={{ padding: 20, background: 'var(--surface2)', borderRadius: 8, color: 'var(--text3)', fontSize: 13 }}>
              Chưa có thông tin định mức chi tiết
            </div>
          )}
        </>
      ) : (
      <>
      {/* Sub-tabs */}
      {/* 17/12: kẻ đáy bằng bóng inset, tab không lấn -1 px (lấn làm khung cuộn dư 1 px: thanh cuộn dọc thừa, vuốt dọc bị nhích) - như UnderlineTabs. */}
      <div style={{ display: 'flex', gap: 0, boxShadow: 'inset 0 -1px 0 var(--border)', marginBottom: 20, overflowX: 'auto' }}>
        {([
          ['manh', 'Định mức mảnh'],
          ...(showDetailTab ? [['chitiet', 'Định mức chi tiết']] : []),
        ] as [DetailTab, string][]).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setDetailTab(id)}
            style={{
              padding: isCompact ? '8px 14px' : '8px 20px', fontSize: 13, whiteSpace: 'nowrap',
              fontWeight: detailTab === id ? 700 : 500,
              background: 'transparent', border: 'none', cursor: 'pointer',
              color: detailTab === id ? 'var(--module-accent, var(--blue))' : 'var(--text2)',
              borderBottom: detailTab === id ? '2px solid var(--module-accent, var(--blue))' : '2px solid transparent',
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab: Định mức mảnh */}
      {detailTab === 'manh' && (
        <div style={{ marginBottom: 24 }}>
          {/* Section filter */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
            <div style={{ fontWeight: 700, fontSize: 13 }}>Danh sách định mức mảnh</div>
            <Segmented<ManhSecFilter>
              ariaLabel="Lọc nhóm vật tư của mảnh"
              items={[{ key: 'all', label: 'Tất cả' }, { key: 'sat', label: 'Sắt' }, { key: 'day', label: 'Dây' }, { key: 'dinh', label: 'Đinh' }, { key: 'tanRut', label: 'Tán rút' }, { key: 'nutNhua', label: 'Nút nhựa' }]}
              value={filterManhSec}
              onChange={setFilterManhSec}
            />
          </div>

          {/* Manh section — 1 quyết định duyệt duy nhất cho cả các nhóm vật tư */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <ManhPiecesSection
              readOnly={!canReview} entry={manhSecStatus}
              onApprove={() => setManhApproveModalOpen(true)}
              onReject={() => { setManhRejectModalOpen(true); setManhRejectReason('') }}
              rows={manh?.pieces ?? []}
              filterGroup={filterManhSec === 'all' ? undefined : filterManhSec}
            />
          </div>

          {/* Actions */}
          {showManhActionBar && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 10, marginTop: 20, flexWrap: 'wrap' }}>
              {!manhAllApproved && !manhAnyRejected && (
                <span style={{ fontSize: 12, color: 'var(--fg-d97706)' }}>Cần nhập và duyệt đủ tất cả các mục mới được chuyển đến công đoạn tiếp theo</span>
              )}
              {manhAnyRejected && (
                <span style={{ fontSize: 12, color: 'var(--fg-7c3aed)', fontWeight: 600 }}>Có nhóm bị từ chối — đang chờ bộ phận nhập lại</span>
              )}
              {approvePartsError && (
                <span style={{ fontSize: 12, color: 'var(--fg-c62828)', flexBasis: '100%' }}>{approvePartsError}</span>
              )}
              {lockApproveParts && (
                <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--fg-b45309)', flexBasis: '100%', textAlign: 'right' }}>{LOAD_CONT_BLOCK_HINT}</span>
              )}
              <button
                onClick={handleApproveParts}
                disabled={!manhAllApproved || approvingParts || lockApproveParts}
                style={{
                  padding: '8px 18px', minHeight: 36, fontSize: 13, fontWeight: 600, borderRadius: 8, border: 'none',
                  cursor: manhAllApproved && !approvingParts && !lockApproveParts ? 'pointer' : 'not-allowed',
                  background: manhAllApproved && !lockApproveParts ? 'var(--module-accent-solid, var(--bg-2563eb))' : 'var(--bg-e5e7eb)',
                  color: manhAllApproved && !lockApproveParts ? '#fff' : 'var(--fg-9ca3af)',
                  opacity: approvingParts ? 0.7 : 1,
                }}
              >
                {approvingParts ? 'Đang gửi...' : 'Xác nhận hoàn tất — Định mức mảnh'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Tab: Định mức chi tiết */}
      {detailTab === 'chitiet' && (mt ? (
        <div style={{ marginBottom: 24 }}>
          {/* Section filter + 1 quyết định duyệt duy nhất cho cả 3 nhóm */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
            <div style={{ fontWeight: 700, fontSize: 13 }}>Danh sách định mức chi tiết</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <Segmented<SecFilter>
                ariaLabel="Lọc nhóm vật tư chi tiết"
                items={[{ key: 'all', label: 'Tất cả' }, { key: 'daySon', label: 'Sơn' }, { key: 'vatTuPhuKien', label: 'Phụ kiện' }, { key: 'baoBiDongGoi', label: 'Bao bì' }]}
                value={filterSec}
                onChange={setFilterSec}
              />
              {secStatus?.status && <StatusBadge status={secStatus.status} />}
              {canReview && !secStatus?.status && (
                <>
                  {(() => {
                    const totalDetailItems = (Array.isArray(mt.daySon) ? mt.daySon.length : 0)
                      + (Array.isArray(mt.vatTuPhuKien) ? mt.vatTuPhuKien.length : 0)
                      + (Array.isArray(mt.baoBiDongGoi) ? mt.baoBiDongGoi.length : 0)
                    return (
                      <>
                        <button
                          onClick={() => setApproveModalOpen(true)}
                          disabled={totalDetailItems === 0}
                          title={totalDetailItems === 0 ? 'Chưa có dữ liệu để duyệt' : undefined}
                          style={{
                            padding: '4px 12px', fontSize: 12, fontWeight: 600, borderRadius: 6, border: 'none',
                            cursor: totalDetailItems === 0 ? 'not-allowed' : 'pointer',
                            background: 'rgba(22,163,74,0.12)', color: 'var(--fg-16a34a)',
                            opacity: totalDetailItems === 0 ? 0.45 : 1,
                          }}
                        >Duyệt</button>
                        <button
                          onClick={() => { setRejectModalOpen(true); setRejectReason('') }}
                          disabled={totalDetailItems === 0}
                          title={totalDetailItems === 0 ? 'Chưa có dữ liệu để từ chối' : undefined}
                          style={{
                            padding: '4px 12px', fontSize: 12, fontWeight: 600, borderRadius: 6, border: 'none',
                            cursor: totalDetailItems === 0 ? 'not-allowed' : 'pointer',
                            background: 'rgba(220,38,38,0.10)', color: 'var(--fg-dc2626)',
                            opacity: totalDetailItems === 0 ? 0.45 : 1,
                          }}
                        >Từ chối</button>
                      </>
                    )
                  })()}
                </>
              )}
            </div>
          </div>
          {secStatus?.status === 'REJECTED' && secStatus.reason && (
            <div style={{ marginBottom: 12, fontSize: 12, color: 'var(--fg-dc2626)', fontStyle: 'italic' }}>{secStatus.reason}</div>
          )}

          {/* Bảng gộp cả 3 nhóm — quyết định duyệt/từ chối đã chuyển lên header chung phía trên */}
          <DetailLinesTable rows={buildDetailRows(mt).filter(r => filterSec === 'all' || r.group === filterSec)} />

          {/* Actions */}
          {showDetailActionBar && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 10, marginTop: 20, flexWrap: 'wrap' }}>
              {!readyToForwardDetail && !detailBlockedByRejection && (
                <span style={{ fontSize: 12, color: 'var(--fg-d97706)' }}>Cần nhập và duyệt đủ tất cả các mục mới được chuyển đến công đoạn tiếp theo</span>
              )}
              {detailBlockedByRejection && (
                <span style={{ fontSize: 12, color: 'var(--fg-7c3aed)', fontWeight: 600 }}>Có nhóm bị từ chối — đang chờ bộ phận nhập lại</span>
              )}
              {lockApproveDetail && (
                <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--fg-b45309)', flexBasis: '100%', textAlign: 'right' }}>{LOAD_CONT_BLOCK_HINT}</span>
              )}
              <button
                onClick={() => setConfirmApproveDetail(true)}
                disabled={!readyToForwardDetail || approvingDetail || lockApproveDetail}
                style={{
                  padding: '8px 18px', minHeight: 36, fontSize: 13, fontWeight: 600, borderRadius: 8, border: 'none',
                  cursor: readyToForwardDetail && !approvingDetail && !lockApproveDetail ? 'pointer' : 'not-allowed',
                  background: readyToForwardDetail && !lockApproveDetail ? 'var(--module-accent-solid, var(--bg-2563eb))' : 'var(--bg-e5e7eb)',
                  color: readyToForwardDetail && !lockApproveDetail ? '#fff' : 'var(--fg-9ca3af)',
                  opacity: approvingDetail ? 0.7 : 1,
                }}
              >
                {approvingDetail ? 'Đang gửi...' : 'Xác nhận hoàn tất — Định mức chi tiết'}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div style={{ padding: 20, background: 'var(--surface2)', borderRadius: 8, color: 'var(--text3)', fontSize: 13, marginBottom: 24 }}>
          Chưa có thông tin định mức chi tiết
        </div>
      ))}
      </>
      )}

      {/* Cả 2 nhánh đã forward xong (server tự phát hiện, xem advanceForwardedTrack ở BE) - báo
          cho KHSX biết SKU đã sang tay Sếp mà không cần suy ra từ việc 2 nút hành động đã ẩn. */}
      {!isBoss && !readOnly && pf.status === 'WAITING_BOSS_APPROVAL' && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
          <span style={{ fontSize: 12, color: 'var(--fg-16a34a)', fontWeight: 600 }}>✓ Đã gửi sếp duyệt</span>
        </div>
      )}

      {/* Sếp duyệt lần cuối — gộp cả chi tiết + mảnh, không phụ thuộc tab đang xem. Lúc đang chờ Sếp thì
          nút nằm ở thanh dính đầu trang (điểm 8) - không hiện thêm bộ nút thứ 2 ở cuối trang. */}
      {isBoss && !readOnly && pf.status !== 'WAITING_BOSS_APPROVAL' && (
        <FinalReviewAction
          active={false}
          buttonLabel="Duyệt"
          confirmTitle="Xác nhận duyệt"
          confirmText="Xác nhận duyệt định mức chi tiết và định mức mảnh của SKU này? Sau khi duyệt, SKU sẽ được thêm vào danh sách."
          confirmLabel="Duyệt"
          onConfirm={onApproveBossRequest}
          doneActive={pf.status === 'APPROVED'}
          doneLabel="✓ Đã duyệt"
          onReject={onBossReject}
          rejectConfirmText='Từ chối SKU này? SKU sẽ quay lại cho KHSX duyệt lại từng mục định mức (mảnh + chi tiết). Dữ liệu đã nhập vẫn được giữ nguyên, không bộ phận nào phải nhập lại.'
        />
      )}
      </div>

      {!readOnly && (
        <div style={isCompact ? { width: '100%' } : { width: 300, flexShrink: 0, position: 'sticky', top: 20 }}>
          <AuditLogTimeline entries={history} />
        </div>
      )}
      </div>

      {/* Modal xác nhận duyệt định mức mảnh */}
      <Modal open={manhApproveModalOpen} onClose={manhApproveBusy ? undefined : () => { setManhApproveModalOpen(false); setManhApproveError(null) }} maxWidth={420} zIndex={2000}>
            <h3 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 700 }}>Xác nhận duyệt — Định mức mảnh</h3>
            <p style={{ margin: '0 0 20px', fontSize: 13, color: 'var(--text2)' }}>
              Xác nhận duyệt định mức mảnh ({manhGroupCount} nhóm vật tư đang có dữ liệu)? Không thể sửa lại quyết định này sau khi xác nhận.
            </p>
            {manhApproveError && <div style={modalErrorStyle}>{manhApproveError}</div>}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button onClick={() => { setManhApproveModalOpen(false); setManhApproveError(null) }} disabled={manhApproveBusy} style={btnSecondary}>Hủy</button>
              <button onClick={() => void confirmManhApprove()} disabled={manhApproveBusy} style={{ padding: '9px 20px', fontSize: 13, fontWeight: 600, borderRadius: 8, border: 'none', cursor: manhApproveBusy ? 'not-allowed' : 'pointer', background: 'var(--bg-16a34a)', color: '#fff', opacity: manhApproveBusy ? 0.7 : 1 }}>{manhApproveBusy ? 'Đang xử lý...' : 'Xác nhận duyệt'}</button>
            </div>
      </Modal>

      {/* Modal từ chối định mức mảnh */}
      <Modal open={manhRejectModalOpen} onClose={manhRejectBusy ? undefined : () => { setManhRejectModalOpen(false); setManhRejectError(null) }} maxWidth={420} zIndex={2000}>
            <h3 style={{ margin: '0 0 4px', fontSize: 16, fontWeight: 700 }}>Từ chối — Định mức mảnh</h3>
            <p style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--text3)' }}>Nhập lý do từ chối (không bắt buộc)</p>
            <textarea
              value={manhRejectReason}
              onChange={e => setManhRejectReason(e.target.value)}
              placeholder="Vd: Sai kích thước, thiếu mảnh..."
              rows={3}
              autoFocus
              style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 13, resize: 'vertical', boxSizing: 'border-box', fontFamily: 'inherit' }}
            />
            {manhRejectError && <div style={{ ...modalErrorStyle, marginTop: 12 }}>{manhRejectError}</div>}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 16 }}>
              <button onClick={() => { setManhRejectModalOpen(false); setManhRejectError(null) }} disabled={manhRejectBusy} style={btnSecondary}>Hủy</button>
              <button onClick={() => void confirmManhReject()} disabled={manhRejectBusy} style={{ padding: '9px 20px', fontSize: 13, fontWeight: 600, borderRadius: 8, border: 'none', cursor: manhRejectBusy ? 'not-allowed' : 'pointer', background: 'var(--bg-dc2626)', color: '#fff', opacity: manhRejectBusy ? 0.7 : 1 }}>{manhRejectBusy ? 'Đang xử lý...' : 'Xác nhận từ chối'}</button>
            </div>
      </Modal>

      {/* Modal xác nhận duyệt định mức chi tiết */}
      <Modal open={approveModalOpen} onClose={approveSectionBusy ? undefined : () => { setApproveModalOpen(false); setApproveSectionError(null) }} maxWidth={420} zIndex={2000}>
            <h3 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 700 }}>Xác nhận duyệt — Định mức chi tiết</h3>
            <p style={{ margin: '0 0 20px', fontSize: 13, color: 'var(--text2)' }}>
              Xác nhận duyệt định mức chi tiết (cả 3 nhóm Sơn/Phụ kiện/Bao bì)? Không thể sửa lại quyết định này sau khi xác nhận.
            </p>
            {approveSectionError && <div style={modalErrorStyle}>{approveSectionError}</div>}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button onClick={() => { setApproveModalOpen(false); setApproveSectionError(null) }} disabled={approveSectionBusy} style={btnSecondary}>Hủy</button>
              <button onClick={() => void confirmSectionApprove()} disabled={approveSectionBusy} style={{ padding: '9px 20px', fontSize: 13, fontWeight: 600, borderRadius: 8, border: 'none', cursor: approveSectionBusy ? 'not-allowed' : 'pointer', background: 'var(--bg-16a34a)', color: '#fff', opacity: approveSectionBusy ? 0.7 : 1 }}>{approveSectionBusy ? 'Đang xử lý...' : 'Xác nhận duyệt'}</button>
            </div>
      </Modal>

      {/* Modal từ chối định mức chi tiết */}
      <Modal open={rejectModalOpen} onClose={rejectSectionBusy ? undefined : () => { setRejectModalOpen(false); setRejectSectionError(null) }} maxWidth={420} zIndex={2000}>
            <h3 style={{ margin: '0 0 4px', fontSize: 16, fontWeight: 700 }}>Từ chối — Định mức chi tiết</h3>
            <p style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--text3)' }}>Nhập lý do từ chối (không bắt buộc)</p>
            <textarea
              value={rejectReason}
              onChange={e => setRejectReason(e.target.value)}
              placeholder="Vd: Sai quy cách, thiếu thông tin..."
              rows={3}
              autoFocus
              style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 13, resize: 'vertical', boxSizing: 'border-box', fontFamily: 'inherit' }}
            />
            {rejectSectionError && <div style={{ ...modalErrorStyle, marginTop: 12 }}>{rejectSectionError}</div>}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 16 }}>
              <button onClick={() => { setRejectModalOpen(false); setRejectSectionError(null) }} disabled={rejectSectionBusy} style={btnSecondary}>Hủy</button>
              <button onClick={() => void confirmSectionReject()} disabled={rejectSectionBusy} style={{ padding: '9px 20px', fontSize: 13, fontWeight: 600, borderRadius: 8, border: 'none', cursor: rejectSectionBusy ? 'not-allowed' : 'pointer', background: 'var(--bg-dc2626)', color: '#fff', opacity: rejectSectionBusy ? 0.7 : 1 }}>{rejectSectionBusy ? 'Đang xử lý...' : 'Xác nhận từ chối'}</button>
            </div>
      </Modal>

      {/* Modal xác nhận hoàn tất nhánh chi tiết */}
      <Modal open={confirmApproveDetail} onClose={approvingDetail ? undefined : () => { setConfirmApproveDetail(false); setApproveDetailError(null) }} maxWidth={420} zIndex={2000}>
            <h3 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 700 }}>Xác nhận hoàn tất — Định mức chi tiết</h3>
            <p style={{ margin: '0 0 20px', fontSize: 13, color: 'var(--text2)' }}>
              Định mức chi tiết đã được duyệt. Xác nhận chốt xong nhánh này? Khi định mức mảnh cũng
              đã chốt xong, SKU sẽ tự động gửi sếp duyệt.
            </p>
            {approveDetailError && <div style={modalErrorStyle}>{approveDetailError}</div>}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button onClick={() => { setConfirmApproveDetail(false); setApproveDetailError(null) }} disabled={approvingDetail} style={btnSecondary}>Hủy</button>
              <button
                onClick={() => void handleApproveDetail()}
                disabled={approvingDetail}
                style={{ padding: '9px 20px', fontSize: 13, fontWeight: 600, borderRadius: 8, border: 'none', cursor: approvingDetail ? 'not-allowed' : 'pointer', background: 'var(--module-accent-solid, var(--bg-2563eb))', color: '#fff', opacity: approvingDetail ? 0.7 : 1 }}
              >{approvingDetail ? 'Đang xử lý...' : 'Xác nhận gửi'}</button>
            </div>
      </Modal>
    </div>
  )
}

// ─── FinalReviewAction ────────────────────────────────────────────────────────
// Nút hành động + modal xác nhận cho bước duyệt gộp cuối (Sếp duyệt) — hiện nút khi active, xác
// nhận qua modal, gọi onConfirm, rồi hiện nhãn "đã xong" khi doneActive. Truyền thêm onReject để
// hiện kèm nút "Từ chối" (modal riêng, có ô nhập lý do): trả SKU về bước nhập định mức mảnh (bước
// đầu tiên).

function FinalReviewAction({
  active, buttonLabel, confirmTitle, confirmText, confirmLabel, onConfirm, doneActive = false, doneLabel,
  onReject, rejectConfirmText, inline = false,
}: {
  /** Bản đặt ở thanh đầu trang: bỏ khoảng cách trên (điểm 8). */
  inline?: boolean
  active: boolean
  buttonLabel: string
  confirmTitle: string
  confirmText: string
  confirmLabel: string
  onConfirm?: () => Promise<void>
  doneActive?: boolean
  doneLabel?: string
  onReject?: (reason?: string) => Promise<void>
  rejectConfirmText?: string
}) {
  const [confirming, setConfirming] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [rejecting, setRejecting] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [rejectProcessing, setRejectProcessing] = useState(false)
  const [rejectError, setRejectError] = useState<string | null>(null)

  // Giữ modal MỞ cho tới khi biết chắc thành công (2026-09-11, cùng idiom KcsStagePage.tsx) - đóng
  // ngay rồi alert() lỗi vài trăm ms sau dễ khiến hiểu nhầm "đã duyệt xong" dù backend vừa từ chối.
  const handleConfirm = async () => {
    if (!onConfirm) return
    setProcessing(true)
    setConfirmError(null)
    try {
      await onConfirm()
      setConfirming(false)
    } catch (e) {
      setConfirmError(e instanceof Error ? e.message : 'Không thể duyệt')
    } finally {
      setProcessing(false)
    }
  }

  const handleReject = async () => {
    if (!onReject) return
    setRejectProcessing(true)
    setRejectError(null)
    try {
      await onReject(rejectReason.trim() || undefined)
      setRejecting(false)
      setRejectReason('')
    } catch (e) {
      setRejectError(e instanceof Error ? e.message : 'Không thể từ chối')
    } finally {
      setRejectProcessing(false)
    }
  }

  return (
    <>
      {active && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: inline ? 0 : 16, flexWrap: 'wrap' }}>
          {onReject && (

            <button
              onClick={() => setRejecting(true)}
              disabled={rejectProcessing}
              style={{
                padding: '8px 18px', fontSize: 13, fontWeight: 600, borderRadius: 8,
                border: '1px solid var(--fg-dc2626)', background: 'var(--bg-fff5f5)', color: 'var(--fg-dc2626)',
                cursor: rejectProcessing ? 'default' : 'pointer', opacity: rejectProcessing ? 0.7 : 1,
              }}
            >{rejectProcessing ? 'Đang xử lý...' : 'Từ chối'}</button>
          )}
          <button
            onClick={() => setConfirming(true)}
            disabled={processing}
            style={{
              padding: '8px 18px', fontSize: 13, fontWeight: 600, borderRadius: 8, border: 'none',
              cursor: processing ? 'default' : 'pointer',
              background: 'var(--bg-16a34a)', color: '#fff', opacity: processing ? 0.7 : 1,
            }}
          >{processing ? 'Đang xử lý...' : buttonLabel}</button>
        </div>
      )}
      {doneActive && doneLabel && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
          <span style={{ fontSize: 12, color: 'var(--fg-16a34a)', fontWeight: 600 }}>{doneLabel}</span>
        </div>
      )}
      <Modal open={confirming} onClose={processing ? undefined : () => { setConfirming(false); setConfirmError(null) }} maxWidth={420} zIndex={2000}>
        <h3 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 700 }}>{confirmTitle}</h3>
        <p style={{ margin: '0 0 20px', fontSize: 13, color: 'var(--text2)' }}>{confirmText}</p>
        {confirmError && <div style={modalErrorStyle}>{confirmError}</div>}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button onClick={() => { setConfirming(false); setConfirmError(null) }} disabled={processing} style={btnSecondary}>Hủy</button>
          <button
            onClick={() => void handleConfirm()}
            disabled={processing}
            style={{ padding: '9px 20px', fontSize: 13, fontWeight: 600, borderRadius: 8, border: 'none', cursor: processing ? 'not-allowed' : 'pointer', background: 'var(--bg-16a34a)', color: '#fff', opacity: processing ? 0.7 : 1 }}
          >{processing ? 'Đang xử lý...' : confirmLabel}</button>
        </div>
      </Modal>
      {onReject && (
        <Modal open={rejecting} onClose={rejectProcessing ? undefined : () => { setRejecting(false); setRejectError(null) }} maxWidth={420} zIndex={2000}>
          <h3 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 700 }}>Từ chối SKU</h3>
          <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--text2)' }}>{rejectConfirmText}</p>
          <textarea
            value={rejectReason}
            onChange={e => setRejectReason(e.target.value)}
            placeholder="Lý do từ chối (không bắt buộc)"
            rows={3}
            style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 13, resize: 'vertical', boxSizing: 'border-box', fontFamily: 'inherit' }}
          />
          {rejectError && <div style={{ ...modalErrorStyle, marginTop: 12, marginBottom: 0 }}>{rejectError}</div>}
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 16 }}>
            <button onClick={() => { setRejecting(false); setRejectError(null) }} disabled={rejectProcessing} style={btnSecondary}>Hủy</button>
            <button
              onClick={() => void handleReject()}
              disabled={rejectProcessing}
              style={{ padding: '9px 20px', fontSize: 13, fontWeight: 600, borderRadius: 8, border: 'none', cursor: rejectProcessing ? 'not-allowed' : 'pointer', background: 'var(--bg-dc2626)', color: '#fff', opacity: rejectProcessing ? 0.7 : 1 }}
            >{rejectProcessing ? 'Đang xử lý...' : 'Xác nhận từ chối'}</button>
          </div>
        </Modal>
      )}
    </>
  )
}

// ─── DetailLinesTable ─────────────────────────────────────────────────────────
// Định mức chi tiết (Sơn/Phụ kiện/Bao bì) hiện gộp thành 1 bảng duy nhất (cột "Nhóm" badge)
// — giống hệt kiểu bảng gộp bên trang nhập (SpecDetailQuotaPage.tsx) — thay vì 3 khối riêng
// như MaterialSection cũ, vì 3 nhóm giờ chỉ còn 1 quyết định duyệt duy nhất (xem secStatus).

type DetailRow = { id: string; group: SecKey; name: string; specs: string | null; qty: string | null; unit: string | null }

const DETAIL_GROUP_LABELS: Record<SecKey, string> = { daySon: 'Sơn', vatTuPhuKien: 'Phụ kiện', baoBiDongGoi: 'Bao bì' }
const DETAIL_GROUP_BADGE: Record<SecKey, { bg: string; fg: string }> = {
  daySon: { bg: 'var(--bg-eff6ff)', fg: 'var(--fg-1d4ed8)' },
  vatTuPhuKien: { bg: 'var(--bg-ede9fe)', fg: 'var(--fg-6d28d9)' },
  baoBiDongGoi: { bg: 'var(--bg-d1fae5)', fg: 'var(--fg-065f46)' },
}

function buildDetailRows(mt: MaterialType): DetailRow[] {
  return [
    ...(Array.isArray(mt.daySon) ? mt.daySon : []).map((it, i): DetailRow => ({
      id: `daySon-${it.id ?? i}`, group: 'daySon', name: it.name, specs: it.specifications ?? null,
      qty: it.kg != null ? showQty(it.kg) : null, unit: it.unit ?? null,
    })),
    ...(Array.isArray(mt.vatTuPhuKien) ? mt.vatTuPhuKien : []).map((it, i): DetailRow => ({
      id: `vatTuPhuKien-${it.id ?? i}`, group: 'vatTuPhuKien', name: it.name, specs: it.specifications ?? null,
      qty: it.quantity != null ? showQty(it.quantity) : null, unit: it.unit ?? null,
    })),
    ...(Array.isArray(mt.baoBiDongGoi) ? mt.baoBiDongGoi : []).map((it, i): DetailRow => ({
      id: `baoBiDongGoi-${it.id ?? i}`, group: 'baoBiDongGoi', name: it.withCushion == null ? it.name : `${it.name} (${withCushionLabel(it.withCushion).toLowerCase()})`, specs: it.specifications ?? null,
      qty: it.quantity != null ? showQty(it.quantity) : null, unit: it.unit ?? null,
    })),
  ]
}

function DetailLinesTable({ rows }: { rows: DetailRow[] }) {
  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, overflowX: 'auto' }}>
      <table style={{ width: '100%', minWidth: 560, borderCollapse: 'collapse', fontSize: 13 }}>
        <thead>
          <tr style={{ background: 'var(--surface2)' }}>
            <th style={{ width: 36, padding: '7px', textAlign: 'center', fontWeight: 600, color: 'var(--text2)', fontSize: 12 }}>#</th>
            <th style={{ width: 90, padding: '7px 14px', textAlign: 'left', fontWeight: 600, color: 'var(--text2)', fontSize: 12 }}>Nhóm</th>
            <th style={{ padding: '7px 14px', textAlign: 'left', fontWeight: 600, color: 'var(--text2)', fontSize: 12 }}>Vật tư</th>
            <th style={{ padding: '7px 14px', textAlign: 'left', fontWeight: 600, color: 'var(--text2)', fontSize: 12 }}>Quy cách</th>
            <th style={{ width: 100, padding: '7px 14px', textAlign: 'right', fontWeight: 600, color: 'var(--text2)', fontSize: 12 }}>Số lượng</th>
            <th style={{ width: 70, padding: '7px 14px', textAlign: 'left', fontWeight: 600, color: 'var(--text2)', fontSize: 12 }}>ĐVT</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={6} style={{ padding: '10px 14px', fontSize: 13, color: 'var(--text3)', textAlign: 'center', fontStyle: 'italic' }}>Đang chờ NV Định mức chi tiết nhập</td>
            </tr>
          ) : rows.map((r, i) => {
            const badge = DETAIL_GROUP_BADGE[r.group]
            return (
              <tr key={r.id} style={{ borderTop: '1px solid var(--border)' }}>
                <td style={{ textAlign: 'center', color: 'var(--text3)', fontSize: 12, padding: '9px 7px' }}>{i + 1}</td>
                <td style={{ padding: '9px 14px' }}>
                  <span style={{ fontSize: 11, fontWeight: 700, color: badge.fg, background: badge.bg, borderRadius: 4, padding: '2px 7px', whiteSpace: 'nowrap' }}>
                    {DETAIL_GROUP_LABELS[r.group]}
                  </span>
                </td>
                <td style={{ padding: '9px 14px', color: 'var(--text)', fontWeight: 500 }}>{r.name}</td>
                <td style={{ padding: '9px 14px', color: 'var(--text3)' }}>{r.specs || '—'}</td>
                <td style={{ padding: '9px 14px', textAlign: 'right', ...num, color: 'var(--text)' }}>{r.qty ?? '—'}</td>
                <td style={{ padding: '9px 14px', color: 'var(--text3)' }}>{r.unit || '—'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// ─── ManhPiecesSection ────────────────────────────────────────────────────────
// Bản "mảnh -> vật tư con" của MaterialSection ngay bên trên — cùng khung header/màu/nút
// duyệt-từ chối (1 quyết định DUY NHẤT cho cả mảnh), chỉ khác phần thân: mỗi mảnh 1 card chứa
// bảng vật tư con thuộc 5 nhóm (Sắt/Dây/Đinh/Tán rút/Nút nhựa) — không phải bảng phẳng. Nút
// duyệt/từ chối luôn xét trên TOÀN BỘ children (mọi nhóm), `filterGroup` chỉ lọc HIỂN THỊ.

const CHILD_GROUP_LABELS: Record<ManhChildGroup, string> = {
  sat: 'Sắt', day: 'Dây', dinh: 'Đinh', tanRut: 'Tán rút', nutNhua: 'Nút nhựa',
  vatTuTP: 'Tự tính', vatTuThanhPham: 'Vật tư thành phẩm', go: 'Gỗ / vải / mút',
}
// Nhãn nhóm chỉ là chữ (không tô màu theo nhóm) - rà giao diện 14/12/2026.
const CHILD_GROUP_NEUTRAL = { bg: 'transparent', fg: 'var(--text2)' }
const CHILD_GROUP_BADGE: Record<ManhChildGroup, { bg: string; fg: string }> = {
  sat: CHILD_GROUP_NEUTRAL, day: CHILD_GROUP_NEUTRAL, dinh: CHILD_GROUP_NEUTRAL, tanRut: CHILD_GROUP_NEUTRAL,
  nutNhua: CHILD_GROUP_NEUTRAL, vatTuTP: CHILD_GROUP_NEUTRAL, vatTuThanhPham: CHILD_GROUP_NEUTRAL, go: CHILD_GROUP_NEUTRAL,
}
// Chip công đoạn (Hàn / Sơn / Mảnh gỗ / Có đan): 1 kiểu trung tính.
const STAGE_CHIP: React.CSSProperties = { fontSize: 11, fontWeight: 500, color: 'var(--text2)', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 4, padding: '2px 7px', whiteSpace: 'nowrap' }

// "Mảnh có đan" = phải có cả nhóm Dây VÀ nhóm Đinh (Nút nhựa/Tán rút không bắt buộc, khôi phục lại
// điều kiện Đinh ở 2026-09-11 sau khi từng nới lỏng chỉ cần Dây ở 2026-09-04/09-05, DEC-11) - đúng
// quy tắc BE dùng để set Piece.isWoven (xem SkusService.isPieceWoven). Tính trên TOÀN BỘ r.children
// (không phải `children` đã lọc theo filterGroup) - lọc theo nhóm chỉ ảnh hưởng hiển thị bảng bên
// dưới, không được đổi câu trả lời "mảnh này có đan không".
const WOVEN_GROUPS: ManhChildGroup[] = ['day', 'dinh']
const wovenStatus = (r: ManhRow): { isWoven: boolean; missing: ManhChildGroup[] } => {
  const present = new Set(r.children.map(c => c.group))
  const missing = WOVEN_GROUPS.filter(g => !present.has(g))
  return { isWoven: missing.length === 0, missing }
}

function ManhPiecesSection({
  rows, entry, readOnly = false, hideStatusBadge = false, onApprove, onReject, filterGroup,
}: {
  rows: ManhRow[]
  entry: { status: 'APPROVED' | 'REJECTED'; at: Date; reason?: string } | null
  readOnly?: boolean
  hideStatusBadge?: boolean
  onApprove: () => void
  onReject: () => void
  filterGroup?: ManhChildGroup
}) {
  const status = entry?.status ?? null
  const totalChildren = rows.reduce((s, r) => s + r.children.length, 0)
  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
      <div style={{ background: 'var(--surface2)', padding: '8px 14px', borderBottom: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
          <span style={{ color: 'var(--text)', fontWeight: 700, fontSize: 12 }}>
            Định mức mảnh <span style={{ fontWeight: 400, opacity: 0.7 }}>({rows.length} mảnh · {totalChildren} dòng vật tư)</span>
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {status && !hideStatusBadge && <StatusBadge status={status} />}
            {/* Chưa có vật tư con nào thì vẫn hiện nút nhưng disable — báo rõ đang chặn vì thiếu
                dữ liệu, thay vì âm thầm coi mục này là "đã xong". Xét trên TOÀN BỘ children (mọi
                nhóm), không phụ thuộc filterGroup đang lọc hiển thị gì. */}
            {!readOnly && !status && (
              <>
                <button
                  onClick={onApprove}
                  disabled={totalChildren === 0}
                  title={totalChildren === 0 ? 'Chưa có dữ liệu để duyệt' : undefined}
                  style={{
                    padding: '3px 10px', fontSize: 11, fontWeight: 600, borderRadius: 6, border: 'none',
                    cursor: totalChildren === 0 ? 'not-allowed' : 'pointer',
                    background: 'rgba(22,163,74,0.12)', color: 'var(--fg-16a34a)',
                    opacity: totalChildren === 0 ? 0.45 : 1,
                  }}
                >Duyệt</button>
                <button
                  onClick={onReject}
                  disabled={totalChildren === 0}
                  title={totalChildren === 0 ? 'Chưa có dữ liệu để từ chối' : undefined}
                  style={{
                    padding: '3px 10px', fontSize: 11, fontWeight: 600, borderRadius: 6, border: 'none',
                    cursor: totalChildren === 0 ? 'not-allowed' : 'pointer',
                    background: 'rgba(220,38,38,0.10)', color: 'var(--fg-dc2626)',
                    opacity: totalChildren === 0 ? 0.45 : 1,
                  }}
                >Từ chối</button>
              </>
            )}
          </div>
        </div>
        {status === 'REJECTED' && entry?.reason && (
          <div style={{ marginTop: 4, fontSize: 11, color: 'var(--fg-dc2626)', fontStyle: 'italic' }}>{entry.reason}</div>
        )}
      </div>
      {rows.length === 0 ? (
        <div style={{ padding: '10px 14px', fontSize: 13, color: 'var(--text3)' }}>—</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 10 }}>
          {rows.map(r => {
            const children = filterGroup ? r.children.filter(c => c.group === filterGroup) : r.children
            return (
            <div key={r.id} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
              <div style={{
                display: 'flex', alignItems: 'center', gap: '6px 12px', padding: '8px 14px', flexWrap: 'wrap',
                background: 'var(--surface2)', borderBottom: children.length > 0 ? '1px solid var(--border)' : 'none',
              }}>
                <span style={{ fontWeight: 700, fontSize: 13, color: 'var(--text)' }}>{r.name}</span>
                {r.qtyPerSku && (
                  <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--fg-e65100)', background: 'var(--bg-fff3e0)', borderRadius: 4, padding: '2px 7px' }}>×{r.qtyPerSku} / SKU</span>
                )}
                <span style={{ fontSize: 12, color: 'var(--text3)' }}>{children.length} dòng vật tư</span>
                <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10 }}>
                  {r.needsHan && <span style={STAGE_CHIP}>Hàn</span>}
                  {r.needsSon && <span style={STAGE_CHIP}>Sơn</span>}
                  {r.needsGo && <span style={STAGE_CHIP}>Mảnh gỗ</span>}
                  {(() => {
                    const { isWoven, missing } = wovenStatus(r)
                    return isWoven ? (
                      <span style={{ ...STAGE_CHIP, color: 'var(--fg-2e7d32)' }}>✓ Có đan</span>
                    ) : (
                      <span
                        title={missing.length < WOVEN_GROUPS.length ? `Thiếu ${missing.map(g => CHILD_GROUP_LABELS[g]).join(', ')}` : undefined}
                        style={{ fontSize: 12, color: 'var(--text3)' }}
                      >
                        Không đan
                      </span>
                    )
                  })()}
                </div>
              </div>
              {children.length > 0 && (
                <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', minWidth: 940, borderCollapse: 'collapse', fontSize: 13, tableLayout: 'fixed' }}>
                  <thead>
                    <tr style={{ background: 'var(--surface2)' }}>
                      <th style={{ width: 36, padding: '7px', textAlign: 'center', fontWeight: 600, color: 'var(--text2)', fontSize: 12 }}>#</th>
                      <th style={{ width: 90, padding: '7px 14px', textAlign: 'left', fontWeight: 600, color: 'var(--text2)', fontSize: 12 }}>Nhóm</th>
                      <th style={{ width: '26%', padding: '7px 14px', textAlign: 'left', fontWeight: 600, color: 'var(--text2)', fontSize: 12 }}>Vật tư</th>
                      <th style={{ width: '12%', padding: '7px 14px', textAlign: 'left', fontWeight: 600, color: 'var(--text2)', fontSize: 12 }}>Quy cách</th>
                      <th style={{ width: 110, padding: '7px 14px', textAlign: 'right', fontWeight: 600, color: 'var(--text2)', fontSize: 12 }}>Chiều dài / Số lượng/ĐVT</th>
                      <th style={{ width: 130, padding: '7px 14px', textAlign: 'left', fontWeight: 600, color: 'var(--text2)', fontSize: 12 }}>Công đoạn phôi</th>
                      <th style={{ width: 90, padding: '7px 14px', textAlign: 'right', fontWeight: 600, color: 'var(--text2)', fontSize: 12 }}>Số lượng</th>
                      <th style={{ width: 60, padding: '7px 14px', textAlign: 'left', fontWeight: 600, color: 'var(--text2)', fontSize: 12 }}>ĐVT</th>
                      <th style={{ width: 60, padding: '7px 14px', textAlign: 'left', fontWeight: 600, color: 'var(--text2)', fontSize: 12 }}>Ảnh</th>
                    </tr>
                  </thead>
                  <tbody>
                    {children.map((c, i) => {
                      const badge = CHILD_GROUP_BADGE[c.group]
                      return (
                      <tr key={c.id} style={{ borderTop: '1px solid var(--border)' }}>
                        <td style={{ textAlign: 'center', color: 'var(--text3)', fontSize: 12, padding: '9px 7px' }}>{i + 1}</td>
                        <td style={{ padding: '9px 14px' }}>
                          <span style={{ fontSize: 12, fontWeight: 600, color: badge.fg, whiteSpace: 'nowrap' }}>
                            {CHILD_GROUP_LABELS[c.group]}
                          </span>
                        </td>
                        <td style={{ padding: '9px 14px', color: 'var(--text)', fontWeight: 500 }}>
                          {c.name}
                          {c.note && <span style={{ color: 'var(--text3)', fontWeight: 400 }}> ({c.note})</span>}
                          {c.group === 'nutNhua' && c.includeInWeaving && (
                            <span style={{ marginLeft: 6, fontSize: 10, fontWeight: 700, color: 'var(--fg-2e7d32)', background: 'var(--bg-e8f5e9)', borderRadius: 4, padding: '1px 6px', whiteSpace: 'nowrap' }}>
                              ✓ Đi kèm xuất đan
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '9px 14px', color: 'var(--text3)', fontSize: 12 }}>{c.specs || '—'}</td>
                        <td style={{ padding: '9px 14px', textAlign: 'right', ...num, color: 'var(--text3)', whiteSpace: 'nowrap' }}>
                          {c.group === 'sat' ? (c.length ? showQty(c.length, 'mm') : '—') : c.group === 'vatTuTP' ? showQty(c.piecesPerBar) : '—'}
                        </td>
                        <td style={{ padding: '9px 14px' }}>
                          {(c.group === 'sat' || c.group === 'vatTuTP') && c.processSteps && c.processSteps.length > 0 ? (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                              {c.processSteps.map(s => (
                                <span
                                  key={s}
                                  style={s === 'CAT'
                                    ? { fontSize: 12, color: 'var(--text2)', whiteSpace: 'nowrap', padding: '2px 0' }
                                    : {
                                      fontSize: 11, fontWeight: 500, color: 'var(--text2)', background: 'var(--surface2)',
                                      border: '1px solid var(--border)', borderRadius: 4, padding: '2px 7px', whiteSpace: 'nowrap',
                                    }}
                                >
                                  {PROCESS_STEP_LABELS[s]}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span style={{ color: 'var(--text3)', fontSize: 12 }}>—</span>
                          )}
                        </td>
                        <td style={{ padding: '9px 14px', textAlign: 'right', ...num, color: 'var(--text)' }}>{showQty(c.qty)}</td>
                        <td style={{ padding: '9px 14px', color: 'var(--text3)', fontSize: 12 }}>{c.unit || '—'}</td>
                        <td style={{ padding: '9px 14px' }}>
                          {c.photoUrl ? (
                            // KHSX cần xem ảnh để duyệt đúng (vd ảnh mẫu Dây/Vật tư thành phẩm) - trước đây
                            // bảng này không có cột Ảnh dù SpecSteelPage.tsx đã cho upload từ lâu (2026-10-19).
                            <a href={c.photoUrl} target="_blank" rel="noopener noreferrer" title="Bấm để xem ảnh cỡ lớn">
                              <img src={c.photoUrl} alt={c.name} style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 4, border: '1px solid var(--border)', cursor: 'zoom-in', display: 'block' }} />
                            </a>
                          ) : (
                            <span style={{ color: 'var(--text3)', fontSize: 12 }}>—</span>
                          )}
                        </td>
                      </tr>
                      )
                    })}
                  </tbody>
                </table>
                </div>
              )}
            </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const btnSecondary: React.CSSProperties = { padding: '9px 20px', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 8, cursor: 'pointer', fontSize: 13, fontWeight: 600 }
const modalErrorStyle: React.CSSProperties = { padding: '8px 12px', fontSize: 12.5, color: 'var(--fg-c62828)', background: 'rgba(198,40,40,.08)', border: '1px solid rgba(198,40,40,.3)', borderRadius: 8, marginBottom: 16 }
