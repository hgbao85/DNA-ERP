import { useEffect, useRef, useState } from 'react'
import { focusAttr } from '../../../utils/notificationLink'
import { format } from 'date-fns'
import { ChevronRight, ChevronLeft, Plus, X, Pencil, Upload, Copy } from 'lucide-react'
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
import type { Sku, ManhRow, ManhChildRow, ManhChildGroup, PieceMaterialKind, ProcessStep, SkuMaterialOption } from '../../../types/sku'
import MaterialOptionsPanel from '../../../components/MaterialOptionsPanel'
import ZoomableImage from '../../../components/ZoomableImage'
import {
  countRowsWithQty, dropBlankTickedWireRows, missingTickedWires, syncTickedWireRows, tickedWiresWithoutQty,
} from '../../../utils/wireOptions'
import { PROCESS_STEPS, PROCESS_STEP_LABELS } from '../../../constants/processSteps'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import MobileListCards from '../../../components/MobileListCards'
import { BossPageHeader, Chip, UnderlineTabs } from '../Boss/bossUi'
import LoadingState from '../../../components/LoadingState'
import LoadErrorState from '../../../components/LoadErrorState'
import { useRealtimeRefetch } from '../../../realtime/hooks'

// ─── Types ────────────────────────────────────────────────────────────
// "Định mức mảnh" (Manh/children) đọc/ghi thẳng Sku thật (manhData.pieces) — quy đổi sang/từ
// shape domain dễ đọc trong JSX khi đọc/ghi (xem toManh/toManhRow). Mỗi mảnh giờ chứa vật tư
// từ 5 nhóm (Sắt/Dây/Đinh/Tán rút/Nút nhựa) — chỉ Sắt có khái niệm "đoạn cắt" (cutLengthMm),
// 4 nhóm còn lại chỉ có materialId + số lượng. needsHan/needsSon áp dụng cho CẢ mảnh (Manh),
// không phải từng đoạn cắt riêng lẻ.
type ManChild = {
  id: number
  group: ManhChildGroup
  pieceMaterialKind?: PieceMaterialKind
  materialId: number
  loaiSatName: string
  specs: string
  cutLengthMm: string
  soLuong: string
  note: string
  unit: string
  processSteps: ProcessStep[]
  /** Chỉ dùng khi group='vatTuTP' - số vật tư thành phẩm cắt được từ 1 đơn vị material. */
  piecesPerBar: string
  /** Ảnh đính kèm - UI chỉ mở ô upload cho group='day' hoặc 'vatTuThanhPham' (2026-10-19, theo
   *  yêu cầu người dùng), nhưng field dùng chung được cho mọi nhóm (BE không giới hạn group).
   *  URL THẬT (đã upload Cloudinary) - chỉ có khi: (a) dòng đã có sẵn từ BE, hoặc (b) vừa
   *  upload xong lúc bấm "Gửi phê duyệt" (xem submitManh). */
  photoUrl: string
  /** File ảnh vừa chọn nhưng CHƯA upload - toàn bộ mảnh/vật tư chỉ thật sự ghi lên server lúc
   *  "Gửi phê duyệt" (giống mọi field khác ở trang này), nên ảnh cũng phải hoãn upload tới lúc đó,
   *  tránh rác trên Cloudinary nếu người dùng chọn ảnh rồi hủy/thoát giữa chừng. */
  photoFile: File | null
  /** Preview tại chỗ (blob URL) cho photoFile - tạo 1 lần lúc chọn, không tạo lại mỗi lần render. */
  photoPreview: string
  /** Chỉ dùng khi group='nutNhua' (2026-09-11) - dòng nút nhựa này có "đi kèm mảnh khi xuất đan"
   *  không (checkbox riêng từng dòng). Dây/Đinh luôn tự động đi kèm (xem
   *  WeavingIssuesService.getWovenMaterialLinesByPiece ở BE) nên không cần checkbox cho 2 nhóm đó. */
  includeInWeaving: boolean
}
type Manh = { id: number; tenManh: string; soLuong: string; needsHan: boolean; needsSon: boolean; needsGo: boolean; children: ManChild[] }
type BomItem = { id: string; ten: string; maKhachHang: string; thoiGian: string }

const CHILD_GROUPS: ManhChildGroup[] = ['sat', 'day', 'dinh', 'tanRut', 'nutNhua', 'vatTuTP', 'vatTuThanhPham', 'go']
// Form "Thêm vật tư" (nhập mới dòng vào 1 mảnh) ẩn tab "Tự tính" (vatTuTP) theo yêu cầu người
// dùng, 2026-10-19 - CHỈ ẩn ở đây, không đụng CHILD_GROUPS gốc (vẫn dùng cho tab catalog "Danh
// sách vật tư" và cho editing dòng Tự tính đã có sẵn - startEditChild() không phụ thuộc list này).
// Tab "Dây" cũng ẩn ở đây (2026-10-24): mọi dòng dây BẮT BUỘC là màu đã tick ở khối "Danh sách màu dây
// SKU" - không có "dây cố định" ngoài danh sách. Dòng dây chỉ vào mảnh qua tick (tự thêm) hoặc nút "Thêm
// dây đã tick"; BE cũng chặn dòng dây không tick (SkusService.assertWireLinesAreTicked).
const ADD_CHILD_GROUPS: ManhChildGroup[] = CHILD_GROUPS.filter(g => g !== 'vatTuTP' && g !== 'day')
const GROUP_LABELS: Record<ManhChildGroup, string> = {
  sat: 'Sắt', day: 'Dây', dinh: 'Đinh', tanRut: 'Tán rút', nutNhua: 'Nút nhựa',
  // 2026-10-01: Sắt chia 3 nhóm con - 'sat' = Phần mềm (đi solver), 'vatTuTP' đổi nhãn thành "Tự
  // tính" (tỷ lệ cắt cố định, vd tấm sắt lá -> Pat), 'vatTuThanhPham' là nhóm con MỚI (vd chân
  // nhôm) - cả 3 đều thuộc CÙNG 1 MaterialGroup "Sắt", phân biệt qua Material.steelSubGroup.
  vatTuTP: 'Tự tính', vatTuThanhPham: 'Vật tư thành phẩm',
  // Hàng gỗ/sofa (12/12/2026, quản lý câu 11b): gỗ / vải / mút khai theo từng mảnh gỗ.
  go: 'Gỗ / vải / mút',
}
const PIECE_MATERIAL_KIND_LABELS: Record<PieceMaterialKind, string> = {
  WOOD: 'Gỗ',
  FABRIC: 'Vải',
  FOAM: 'Mút',
}
// Nhóm con Sắt tương ứng từng tab - dùng để lọc MaterialPicker (steelSubGroup prop) và catalog.
const STEEL_SUB_GROUP_OF: Partial<Record<ManhChildGroup, 'SOFTWARE' | 'SELF_CALC' | 'FINISHED_COMPONENT'>> = {
  sat: 'SOFTWARE', vatTuTP: 'SELF_CALC', vatTuThanhPham: 'FINISHED_COMPONENT',
}

// "Mảnh có đan" = phải có cả nhóm Dây VÀ nhóm Đinh (Nút nhựa/Tán rút không bắt buộc, khôi phục lại
// điều kiện Đinh ở 2026-09-11 sau khi từng nới lỏng chỉ cần Dây ở 2026-09-04/09-05, DEC-11) - đúng
// quy tắc BE dùng để set Piece.isWoven (xem SkusService.isPieceWoven). Tính lại ở FE thay vì đọc
// field isWoven từ BE vì trang này còn cho sửa nháp (chưa gửi phê duyệt) - phải phản ánh đúng NGAY
// theo dòng vật tư đang có trên form, không đợi round-trip lưu/tải lại.
const WOVEN_GROUPS: ManhChildGroup[] = ['day', 'dinh']
const wovenStatus = (m: Manh): { isWoven: boolean; missing: ManhChildGroup[] } => {
  const present = new Set(m.children.map(c => c.group))
  const missing = WOVEN_GROUPS.filter(g => !present.has(g))
  return { isWoven: missing.length === 0, missing }
}
const GROUP_BADGE_COLORS: Record<ManhChildGroup, { bg: string; fg: string }> = {
  sat: { bg: 'var(--bg-e3f2fd)', fg: 'var(--fg-1565c0)' },
  day: { bg: 'var(--bg-fff3e0)', fg: 'var(--fg-e65100)' },
  dinh: { bg: 'var(--bg-f3e5f5)', fg: 'var(--fg-7b1fa2)' },
  tanRut: { bg: 'var(--bg-e8f5e9)', fg: 'var(--fg-2e7d32)' },
  nutNhua: { bg: 'var(--bg-fce4ec)', fg: 'var(--fg-ad1457)' },
  vatTuTP: { bg: 'var(--bg-ede7f6)', fg: 'var(--fg-4527a0)' },
  vatTuThanhPham: { bg: 'var(--bg-e0f2f1)', fg: 'var(--fg-00695c)' },
  go: { bg: 'var(--bg-fff3e0)', fg: 'var(--fg-ef6c00)' },
}

const toManh = (r: ManhRow): Manh => ({
  id: r.id, tenManh: r.name, soLuong: r.qtyPerSku ?? '1',
  needsHan: r.needsHan ?? true, needsSon: r.needsSon ?? true, needsGo: r.needsGo ?? false,
  children: r.children.map((c, i) => ({
    // id dòng chỉ là khoá React/thao tác trong form (BE không đọc lại) - đánh lại theo thứ tự trong mảnh vì
    // id từ BE lấy từ 3 bảng khác nhau (PieceBom/PieceMaterialItem/PieceMaterialYield) nên Sắt và Dây có thể
    // trùng id; setChildQty/sửa/xoá khớp theo id sẽ động nhầm cả 2 dòng. Các chỗ cấp id mới (nextId) luôn
    // tính max SAU khi toManh chạy nên không đụng nhau.
    // KHÔNG Number(c.materialId): id BE là bigint-as-string, khai `number` chỉ để khớp interface
    // cũ (xem comment đầu materials-api.ts) - ép qua Number() biến "5" thành 5 thật, làm
    // startEditChild() không bao giờ khớp lại được với materials[].id (vẫn là chuỗi "5"), ô chọn
    // vật tư trống trơn và nút Lưu khoá cứng mỗi khi sửa dòng đã lưu. Giữ nguyên giá trị gốc.
    id: i + 1, group: c.group, pieceMaterialKind: c.pieceMaterialKind, materialId: (c.materialId ?? '') as unknown as number, loaiSatName: c.name,
    specs: c.specs ?? '', cutLengthMm: c.length ?? '', soLuong: c.qty ?? '', note: c.note ?? '', unit: c.unit ?? '',
    processSteps: c.processSteps ?? [], piecesPerBar: c.piecesPerBar ?? '', photoUrl: c.photoUrl ?? '',
    photoFile: null, photoPreview: '', includeInWeaving: c.includeInWeaving ?? false,
  })),
})
const toManhRow = (m: Manh): ManhRow => ({
  id: m.id, name: m.tenManh, qtyPerSku: m.soLuong,
  needsHan: m.needsHan, needsSon: m.needsSon, needsGo: m.needsGo,
  children: m.children.map((c): ManhChildRow => ({
    id: c.id, group: c.group, pieceMaterialKind: c.pieceMaterialKind, materialId: String(c.materialId), name: c.loaiSatName,
    specs: c.specs || undefined, length: c.cutLengthMm || undefined, qty: c.soLuong || undefined,
    note: c.note || undefined, unit: c.unit || undefined, photoUrl: c.photoUrl || undefined,
    processSteps: (c.group === 'sat' || c.group === 'vatTuTP') && c.processSteps.length > 0 ? c.processSteps : undefined,
    piecesPerBar: c.group === 'vatTuTP' ? c.piecesPerBar || undefined : undefined,
    includeInWeaving: (c.group === 'nutNhua' || c.group === 'vatTuThanhPham') ? c.includeInWeaving : undefined,
  })),
})

/** "Sao chép từ SKU khác" (xem applyCopySku) phải lấy đúng bản MỚI NHẤT của SKU nguồn - nếu nguồn
 *  đang có nháp tạm lưu mới hơn lần gửi phê duyệt gần nhất (hoặc chưa từng gửi), ưu tiên nháp đó
 *  thay vì manhData (dữ liệu đã nộp, có thể cũ hơn) - cùng logic resolve đã dùng ở openBom() cho
 *  CHÍNH SKU đang mở, áp dụng lại cho SKU KHÁC khi nó đóng vai trò nguồn copy (2026-10-19, theo
 *  yêu cầu người dùng - trước đó chỉ cho chọn SKU đã GỬI PHÊ DUYỆT làm nguồn). */
function resolveManhSource(pf: Sku): { pieces: ManhRow[]; wireOptions: SkuMaterialOption[]; isDraft: boolean } {
  const entryAt = pf.manhEntryMeta?.enteredAt
  const draftSavedAt = pf.manhDraftSavedAt
  if (draftSavedAt && (!entryAt || new Date(draftSavedAt) > new Date(entryAt))) {
    return { pieces: pf.manhDraft?.pieces ?? [], wireOptions: pf.manhDraft?.wireOptions ?? [], isDraft: true }
  }
  return { pieces: pf.manhData?.pieces ?? [], wireOptions: pf.manhData?.wireOptions ?? [], isDraft: false }
}

// ─── Tạm lưu (nháp) ───────────────────────────────────────────────────
// Trang này chỉ ghi thật lên server lúc "Gửi phê duyệt" (xem submitManh) - nếu đổi máy/trình
// duyệt, mất mạng hay sập nguồn giữa chừng thì toàn bộ mảnh đang nhập (chưa gửi) sẽ mất, vì chỉ
// tồn tại trong React state. Lưu định kỳ lên server (PlanForm.manhDraft, qua
// api.saveSkuManhDraft) để khôi phục lại được DÙ ĐỔI MÁY - vừa tự động (debounce mỗi lần đổi)
// vừa có nút "Tạm lưu" thủ công (yêu cầu thực tế từ account Sắt, 2026-10-16). Dùng lại đúng
// shape ManhRow[] (qua toManh/toManhRow) đã có sẵn cho manhData thật - server không parse, chỉ
// lưu/trả nguyên văn.
//
// Ảnh Dây chọn tại chỗ (blob, chưa upload Cloudinary) được upload thật NGAY lúc tạm lưu (khác
// submitManh - vốn hoãn upload tới lúc gửi phê duyệt) để bản nháp đồng bộ được qua máy khác;
// đánh đổi là ảnh có thể "mồ côi" trên Cloudinary nếu sau đó người dùng đổi/xoá ảnh trước khi
// gửi phê duyệt thật (chấp nhận được, dọn sau nếu cần).
async function resolvePendingPhotos(manhs: Manh[]): Promise<Manh[]> {
  return Promise.all(manhs.map(async (m) => ({
    ...m,
    children: await Promise.all(m.children.map(async (c) => {
      if (!c.photoFile) return c
      const photoUrl = await api.uploadImage(c.photoFile)
      return { ...c, photoUrl, photoFile: null }
    })),
  })))
}

// ─── FieldLabel ───────────────────────────────────────────────────────
// Dòng sắt đếm theo đoạn cắt - ĐVT của vật tư (mm) không phải đơn vị của số lượng.
function childUnitLabel(c: { group: string; unit: string }) {
  return c.group === 'sat' ? 'đoạn' : c.unit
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

// Quy cách chỉ đọc — luôn lấy từ Material.spec (catalog Admin > Vật tư) qua MaterialPicker,
// không cho gõ tay để tránh lệch với vật tư đang chọn.
const specInputStyle: React.CSSProperties = {
  ...inputStyle, background: 'var(--surface2)', color: 'var(--text3)', cursor: 'not-allowed',
}

// ─── Main ─────────────────────────────────────────────────────────────
export default function SpecSteelPage({ subTab }: {
  subTab: 'dinh-muc' | 'catalog'
}) {
  const { user } = useAuth()
  const { ask, confirmModal } = useConfirm()
  // Admin được sửa định mức ngay cả khi KHSX/Sếp đã duyệt (ghi đè trực tiếp, không cần duyệt
  // lại - BE chặn mọi role khác bằng BomRevisionsService/SkusService.resolveNonDraftOrAdminOverride,
  // xem backend 2026-10-15). Dưới đây chỉ là mở lại UI cho đúng role này, BE vẫn tự kiểm độc lập.
  const isAdmin = user?.role === 'ADMIN'
  // Điện thoại: bảng vật tư con 10 cột -> thẻ; ô nhập form thêm vật tư co giãn thay vì rộng cố định.
  const isMobile = useIsMobile()
  const fieldW = (w: number): React.CSSProperties => isMobile ? { flex: '1 1 130px', minWidth: 0 } : { width: w }
  const { data: skusData, isLoading: skusLoading, error: skusError, refetch: refetchSkus, mutate: mutateSkus } = useFetch<Sku[]>(() => api.getSkus(), [])
  // Vá lại đúng 1 dòng SKU trong cache bằng response vừa nhận - KHÔNG gọi refetchSkus() (tải lại
  // cả danh sách) cho thao tác tạm lưu vì nó chạy mỗi giây lúc đang gõ, sẽ rất tốn mạng. Thiếu
  // bước này là nguyên nhân bug thật (2026-10-16): tạm lưu xong, quay lại danh sách rồi mở lại
  // CÙNG PHIÊN (chưa reload trang) sẽ đọc phải `skus` cũ tải lúc mở trang - không thấy nháp vừa lưu.
  const patchSku = (updated: Sku) => mutateSkus(prev => prev ? prev.map(s => s.id === updated.id ? updated : s) : prev)
  const skus = (skusData ?? []).filter(pf => pf.status !== 'DRAFT')
  const { data: materialsData } = useFetch(() => api.getMaterials(), [])
  const materials = materialsData ?? []
  const {
    steel: steelGroupId, wire: wireGroupId, nail: nailGroupId,
    rivet: rivetGroupId, plasticButton: plasticButtonGroupId, other: otherGroupId,
  } = useMaterialGroupIds()
  // 2026-10-01: sat/vatTuTP/vatTuThanhPham đều thuộc CÙNG 1 MaterialGroup "Sắt" (3 nhóm con,
  // không phải 3 nhóm ngang hàng) - phân biệt thêm qua steelSubGroupOf() truyền cho MaterialPicker.
  const groupIdOf = (g: ManhChildGroup): number | undefined => {
    if (g === 'sat' || g === 'vatTuTP' || g === 'vatTuThanhPham') return steelGroupId
    if (g === 'day') return wireGroupId
    if (g === 'dinh') return nailGroupId
    if (g === 'tanRut') return rivetGroupId
    if (g === 'go') return otherGroupId
    return plasticButtonGroupId
  }
  const steelSubGroupOf = (g: ManhChildGroup) => STEEL_SUB_GROUP_OF[g]

  const findPf = (id: string) => skus.find(pf => pf.id === id)
  // 15/12/2026: mã đã duyệt được tài khoản định mức "Mở lại để sửa" (BE giữ bản đang dùng tới khi Sếp duyệt bản mới).
  const reopenedOf = (id: string) => !!findPf(id)?.reopened
  const [reopenBusy, setReopenBusy] = useState(false)
  const [reopenError, setReopenError] = useState<string | null>(null)
  const reopenManh = (id: string) => ask({
    title: 'Mở lại mã đã duyệt để sửa?',
    message: 'Định mức mảnh đang dùng vẫn chạy cho lệnh sản xuất và bán hàng. Sửa xong bấm "Gửi phê duyệt": KHSX duyệt lại phần mảnh rồi Sếp duyệt - lúc đó định mức mới mới thay định mức cũ (lệnh đang chạy vẫn giữ số cũ). Đổi ý thì bấm "Huỷ sửa lại".',
    confirmLabel: 'Mở lại để sửa',
    cancelLabel: 'Không',
  }, async () => {
    setReopenBusy(true); setReopenError(null)
    try { patchSku(await api.reopenSkuQuota(id, 'manh')) }
    catch (e) { setReopenError(e instanceof Error ? e.message : 'Không mở lại được') }
    finally { setReopenBusy(false) }
  })
  // Đang chờ Sếp duyệt bản sửa mà muốn sửa tiếp: gọi lại đúng API mở lại nhánh (BE cho phép khi chờ Sếp + đang sửa lại).
  const withdrawManh = (id: string) => ask({
    title: 'Rút bản sửa về để sửa tiếp?',
    message: 'Bản sửa sẽ không còn chờ Sếp duyệt. Sửa xong bấm "Gửi phê duyệt" để KHSX và Sếp duyệt lại. Định mức đang dùng vẫn chạy cho lệnh và bán hàng.',
    confirmLabel: 'Rút về sửa tiếp',
    cancelLabel: 'Không',
  }, async () => {
    setReopenBusy(true); setReopenError(null)
    try { patchSku(await api.reopenSkuQuota(id, 'manh')) }
    catch (e) { setReopenError(e instanceof Error ? e.message : 'Không rút về được') }
    finally { setReopenBusy(false) }
  })
  const cancelReopen = (id: string) => ask({
    title: 'Huỷ sửa lại?',
    // Quản lý chốt 21/12/2026 (câu 7): mỗi người chỉ huỷ được bản sửa của phần mình, Admin huỷ cả mã.
    message: isAdmin
      ? 'Bỏ toàn bộ phần đang sửa (cả mảnh lẫn chi tiết nếu đã mở), mã trở về đã duyệt với định mức đang dùng.'
      : 'Bỏ phần đang sửa của định mức mảnh, trở về như đang dùng. Định mức chi tiết nếu đang có người sửa thì vẫn giữ nguyên.',
    confirmLabel: 'Huỷ sửa lại',
    cancelLabel: 'Không',
    danger: true,
  }, async () => {
    setReopenBusy(true); setReopenError(null)
    try { patchSku(await api.cancelSkuReopen(id)); setSelectedBom(null) }
    catch (e) { setReopenError(e instanceof Error ? e.message : 'Không huỷ được') }
    finally { setReopenBusy(false) }
  })

  // ── Định mức (mảnh) — Sku thật (manhData.pieces / manhEntryMeta / manhReviewStatus) ────────
  // Mảnh là bước nhập đầu tiên trong flow hiện tại nên hiện luôn cho mọi SKU chưa DRAFT.
  const manhBoms: BomItem[] = skus.map(pf => ({
    id: pf.id,
    // Form tạo SKU (SKUReviewPage) gán cùng 1 giá trị cho factoryCode lẫn name - trùng thì chỉ hiện 1 lần.
    ten: [...new Set([pf.mfgProduct?.factoryCode, pf.mfgProduct?.name].filter(Boolean))].join(' — '),
    maKhachHang: pf.customerName ?? '',
    thoiGian: format(new Date(pf.createdAt), 'dd/MM/yyyy'),
  }))
  // Mảnh giờ chỉ còn 1 quyết định duyệt duy nhất cho cả 5 nhóm vật tư (không còn tách riêng
  // theo Sắt/Dây/Đinh như trước) — account Sắt nhập hết, KHSX duyệt 1 lần.
  // Giai đoạn tính chung ở reopenPhase.ts: xét cả status của SKU + cờ reopened (SKU sửa lại đang chờ Sếp KHÔNG phải "đã duyệt").
  const manhPhaseOf = (bomId: string): ReopenPhase => {
    const pf = findPf(bomId)
    return reopenPhase({
      status: pf?.status,
      reopened: pf?.reopened,
      review: pf?.manhReviewStatus?.status,
      hasItems: (pf?.manhData?.pieces?.length ?? 0) > 0,
    })
  }
  const manhBomStatus = (bomId: string): 'approved' | 'pending' | 'rejected' | 'canInput' => phaseRowStatus(manhPhaseOf(bomId))
  const [selectedBom, setSelectedBom] = useState<BomItem | null>(null)
  // SKU mới/đổi từ phòng khác: tự tải lại NGẦM, không cần banner/bấm tay (2026-10-17, đổi từ
  // useRealtimeChangeNotice sang useRealtimeRefetch theo yêu cầu người dùng). Trang này KHÔNG đụng
  // `manhs` (state đang gõ) khi refetchSkus() chạy - `manhs` chỉ được set lại trong openBom() (bấm
  // chọn SKU), không có effect nào đồng bộ lại từ skusData - nên refetch ngầm không xoá nội dung
  // đang nhập. Rủi ro còn lại: nếu refetch trùng đúng lúc submit khiến `isSubmitted` chuyển true,
  // khung thêm/sửa sẽ ẩn đi - nhưng việc này chỉ xảy ra khi CHÍNH người đang xem bấm "Gửi phê
  // duyệt" (tự mình refetchSkus() ngay sau, xem submitManh) hoặc 1 tài khoản khác cùng sửa đúng
  // SKU đó - cả 2 đều là ca hiếm, đã xác nhận lại với người dùng trước khi đổi.
  // Đang ở màn DANH SÁCH (selectedBom null) thì SKU nào đổi cũng đáng tải lại; đang mở CHI TIẾT 1
  // SKU thì chỉ tải lại khi ĐÚNG SKU đang mở đổi.
  useRealtimeRefetch(['skus'], () => { void refetchSkus() }, {
    filter: payload => selectedBom == null || payload.entityId === selectedBom.id,
  })
  const [manhs, setManhs] = useState<Manh[]>([])
  // Các loại dây (mã SHT) Sales được chọn khi lên đơn cho SKU đang mở - tick xong mỗi mảnh "có thể
  // đan" tự có sẵn 1 dòng Dây cho từng loại (xem changeWireOptions). Lưu cùng manhs (nháp + gửi duyệt).
  const [wireOptions, setWireOptions] = useState<SkuMaterialOption[]>([])
  // Mốc nội dung "đã khớp server" (vừa nạp / vừa nộp / vừa huỷ nháp / vừa tạm lưu). Tự lưu chỉ chạy khi
  // người dùng sửa KHÁC mốc này - trước đây chính các lần setManhs của code (mở SKU, huỷ nháp, gửi duyệt)
  // cũng kích tự lưu, ghi ra 1 bản nháp mới hơn lần nộp ("nháp sống lại").
  const savedSnapshot = useRef<string | null>(null)
  const snapshotOf = (m: Manh[], w: SkuMaterialOption[]) => JSON.stringify({ r: m.map(toManhRow), w })
  const [nextId, setNextId] = useState(1)
  const [savingManh, setSavingManh] = useState(false)
  const [submitManhError, setSubmitManhError] = useState<string | null>(null)
  const [showManhForm, setShowManhForm] = useState(false)
  const [copyingFrom, setCopyingFrom] = useState<Manh | null>(null)
  const [formTenManh, setFormTenManh] = useState('')
  const [formSoLuong, setFormSoLuong] = useState('1')
  const [formNeedsHan, setFormNeedsHan] = useState(true)
  const [formNeedsSon, setFormNeedsSon] = useState(true)
  // Hàng gỗ/sofa (11/12/2026): mảnh tổ gỗ làm - không Hàn/Sơn, không khai sắt.
  const [formNeedsGo, setFormNeedsGo] = useState(false)
  const [addingTo, setAddingTo] = useState<number | null>(null)
  const [childGroup, setChildGroup] = useState<ManhChildGroup>('sat')
  const [childPieceMaterialKind, setChildPieceMaterialKind] = useState<PieceMaterialKind>('WOOD')
  const [childMaterial, setChildMaterial] = useState<PickedMaterial | null>(null)
  const [childSpec, setChildSpec] = useState('')
  const [childCutLengthMm, setChildCutLengthMm] = useState('')
  const [childSoLuong, setChildSoLuong] = useState('')
  const [childNote, setChildNote] = useState('')
  const [childProcessSteps, setChildProcessSteps] = useState<ProcessStep[]>([])
  const [childPiecesPerBar, setChildPiecesPerBar] = useState('')
  const [childPhotoUrl, setChildPhotoUrl] = useState('')
  const [childPhotoFile, setChildPhotoFile] = useState<File | null>(null)
  const [childPhotoPreview, setChildPhotoPreview] = useState('')
  const [childIncludeInWeaving, setChildIncludeInWeaving] = useState(false)
  const [editingChild, setEditingChild] = useState<{ manhId: number; childId: number } | null>(null)
  const [manhBomSearch, setManhBomSearch] = useState('')
  const [manhListFilter, setManhListFilter] = useState<QuotaListFilter>('all')
  const [catalogSearch, setCatalogSearch] = useState('')
  const [catalogGroup, setCatalogGroup] = useState<ManhChildGroup>('sat')
  // Tạm lưu (nháp trên server) - xem saveDraftNow/resolvePendingPhotos phía trên.
  const [draftRestoredAt, setDraftRestoredAt] = useState<string | null>(null)
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null)
  const [savingDraft, setSavingDraft] = useState(false)
  // Sao chép mảnh từ 1 SKU KHÁC đã có sẵn định mức (khác hẳn "Sao chép" ở startCopyManh - cái đó
  // nhân bản 1 mảnh TRONG CÙNG SKU đang mở). Dùng cho case nhiều SKU cùng mẫu sản phẩm, chỉ khác
  // khách hàng/số lượng - copy nhanh hơn gõ lại từ đầu (yêu cầu thực tế từ account Sắt, 2026-10-19).
  const [showCopySkuModal, setShowCopySkuModal] = useState(false)
  const [copySkuSource, setCopySkuSource] = useState<{ id: string; ten: string } | null>(null)
  // Chỉ gợi ý SKU KHÁC (không phải chính nó) và có sẵn ít nhất 1 mảnh - từ manhData (đã gửi phê
  // duyệt) HOẶC manhDraft (mới tạm lưu, chưa gửi) đều tính, lấy đúng bản mới nhất qua
  // resolveManhSource() - copy 1 SKU rỗng chẳng để làm gì.
  const copySkuCandidates = skus
    .filter(pf => pf.id !== selectedBom?.id)
    .map(pf => ({ pf, source: resolveManhSource(pf) }))
    .filter(({ source }) => source.pieces.length > 0)
    .map(({ pf, source }) => ({
      id: pf.id,
      ten: [...new Set([pf.mfgProduct?.factoryCode, pf.mfgProduct?.name].filter(Boolean))].join(' — '),
      maKhachHang: pf.customerName ?? '',
      pieceCount: source.pieces.length,
      isDraft: source.isDraft,
    }))

  // ── BOM helpers (mảnh) ─────────────────────────────────────────────────
  const openBom = (item: BomItem) => {
    const existing = (findPf(item.id)?.manhData?.pieces ?? []).map(toManh)
    const maxId = existing.flatMap(m => [m.id, ...m.children.map(c => c.id)]).reduce((a, b) => Math.max(a, b), 0)
    setSelectedBom(item)
    setShowManhForm(false); setFormTenManh('')
    setAddingTo(null); resetChildForm()
    setSubmitManhError(null)
    setLastSavedAt(null)
    setDraftRestoredAt(null)

    // Bản nháp tạm lưu (trên server) chỉ còn giá trị nếu mới hơn lần "Gửi phê duyệt" gần nhất
    // (nếu chưa từng gửi thì mọi bản nháp đều mới hơn) - tránh ghi đè dữ liệu đã nộp thật bằng
    // nháp cũ còn sót (vd nộp thật từ máy khác sau khi tạm lưu trên máy này).
    const pf = findPf(item.id)
    const entryAt = pf?.manhEntryMeta?.enteredAt
    const draftSavedAt = pf?.manhDraftSavedAt
    if (draftSavedAt && (!entryAt || new Date(draftSavedAt) > new Date(entryAt))) {
      const draftManhs = (pf?.manhDraft?.pieces ?? []).map(toManh)
      const draftMaxId = draftManhs.flatMap(m => [m.id, ...m.children.map(c => c.id)]).reduce((a, b) => Math.max(a, b), 0)
      savedSnapshot.current = snapshotOf(draftManhs, pf?.manhDraft?.wireOptions ?? [])
      setManhs(draftManhs)
      setWireOptions(pf?.manhDraft?.wireOptions ?? [])
      setNextId(Math.max(maxId, draftMaxId) + 1)
      setDraftRestoredAt(draftSavedAt)
    } else {
      savedSnapshot.current = snapshotOf(existing, pf?.manhData?.wireOptions ?? [])
      setManhs(existing)
      setWireOptions(pf?.manhData?.wireOptions ?? [])
      setNextId(maxId + 1)
    }
  }

  // Bỏ bản nháp, quay về đúng dữ liệu đã nộp thật gần nhất (manhData, không đổi khi xoá nháp) -
  // vá cache bằng patchSku() thay vì chờ refetchSkus() round-trip mạng.
  const discardDraft = async () => {
    if (!selectedBom) return
    const updated = await api.clearSkuManhDraft(selectedBom.id)
    patchSku(updated)
    const existing = (findPf(selectedBom.id)?.manhData?.pieces ?? []).map(toManh)
    const maxId = existing.flatMap(m => [m.id, ...m.children.map(c => c.id)]).reduce((a, b) => Math.max(a, b), 0)
    savedSnapshot.current = snapshotOf(existing, findPf(selectedBom.id)?.manhData?.wireOptions ?? [])
    setManhs(existing)
    setWireOptions(findPf(selectedBom.id)?.manhData?.wireOptions ?? [])
    setNextId(maxId + 1)
    setDraftRestoredAt(null)
    // Bản nháp bị thay hẳn - đóng mọi form đang mở dở (Thêm mảnh/Thêm vật tư) vì có thể đang trỏ
    // tới 1 mảnh chỉ có trong nháp, không còn trong `existing` vừa load lại.
    setShowManhForm(false); setFormTenManh(''); setFormSoLuong('1'); setFormNeedsHan(true); setFormNeedsSon(true)
    setAddingTo(null); resetChildForm()
  }

  const saveDraftNow = async (current: Manh[]) => {
    if (!selectedBom) return
    // Chỉ upload lại khi thật sự có ảnh mới chọn (photoFile) - resolvePendingPhotos() luôn tạo
    // object mới dù không đổi gì, setManhs vô điều kiện sẽ làm effect tự lưu bên dưới chạy lại
    // vô hạn (mảng manhs đổi identity -> effect chạy -> saveDraftNow -> setManhs -> effect...).
    const hasPendingPhoto = current.some(m => m.children.some(c => c.photoFile))
    const resolved = hasPendingPhoto ? await resolvePendingPhotos(current) : current
    if (hasPendingPhoto) setManhs(resolved)
    const updated = await api.saveSkuManhDraft(selectedBom.id, resolved.map(toManhRow), user?.name ?? 'Không rõ', wireOptions)
    savedSnapshot.current = snapshotOf(resolved, wireOptions)
    setLastSavedAt(updated.manhDraftSavedAt ?? new Date().toISOString())
    patchSku(updated)
  }

  const manualSaveDraft = async () => {
    if (!selectedBom) return
    setSavingDraft(true)
    try {
      await saveDraftNow(manhs)
    } finally {
      setSavingDraft(false)
    }
  }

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

  // Chép toàn bộ mảnh (kèm vật tư) của 1 SKU khác vào form đang mở - cấp id mới cho mọi
  // mảnh/dòng vật tư (không giữ id thật của SKU nguồn, tránh đụng nhầm khi submit sau này).
  // Kết quả chỉ là NHÁP trong RAM, giống hệt vừa gõ tay - vẫn phải Tạm lưu/Gửi phê duyệt như
  // bình thường, không tự động lưu gì thêm ở đây.
  const applyCopySku = (sourceId: string) => {
    const pf = findPf(sourceId)
    const source = pf ? resolveManhSource(pf) : null
    const sourcePieces = source?.pieces ?? []
    if (sourcePieces.length === 0) return
    let id = nextId
    const copied: Manh[] = sourcePieces.map(toManh).map(m => ({
      ...m,
      id: id++,
      children: m.children.map(c => ({ ...c, id: id++ })),
    }))
    setManhs(copied)
    // Chép luôn danh sách loại dây đã tick - các dòng dây trong mảnh vừa chép đã khớp với tick này.
    setWireOptions(source?.wireOptions ?? [])
    setNextId(id)
    setShowManhForm(false); setCopyingFrom(null); setFormTenManh(''); setFormSoLuong('1'); setFormNeedsHan(true); setFormNeedsSon(true)
    setAddingTo(null); resetChildForm()
    setDraftRestoredAt(null)
    setShowCopySkuModal(false)
    setCopySkuSource(null)
  }

  // Đã có mảnh đang nhập dở thì hỏi lại trước khi ghi đè hẳn - tránh bấm nhầm mất dữ liệu đang có.
  const confirmCopySku = (sourceId: string) => {
    if (manhs.length === 0) { applyCopySku(sourceId); return }
    ask({
      title: 'Ghi đè mảnh đang có?',
      message: 'SKU này đang có dữ liệu mảnh (chưa gửi phê duyệt) - sao chép sẽ THAY THẾ TOÀN BỘ bằng dữ liệu của SKU được chọn, dữ liệu hiện tại sẽ mất. Bạn có chắc muốn tiếp tục?',
      confirmLabel: 'Ghi đè, sao chép',
      cancelLabel: 'Hủy',
      danger: true,
    }, () => applyCopySku(sourceId))
  }

  // Tự động tạm lưu mỗi khi dữ liệu đổi (debounce 1s) - bảo vệ cả khi người dùng quên bấm nút.
  // Tính "đã nộp" trực tiếp ở đây (không dùng isSubmitted khai báo phía dưới) vì effect này đứng
  // trước trong thứ tự khai báo của component.
  useEffect(() => {
    if (!selectedBom) return
    const st = manhBomStatus(selectedBom.id)
    if ((st === 'pending' || st === 'approved') && !isAdmin) return
    // Nội dung chưa khác lần nạp/lưu gần nhất (vd vừa mở SKU, vừa huỷ nháp, vừa gửi duyệt) - không có gì để lưu.
    if (snapshotOf(manhs, wireOptions) === savedSnapshot.current) return
    if (manhs.length === 0 && wireOptions.length === 0) {
      // Xoá hết mảnh (dọn sạch form) - xoá luôn nháp trên server, không thì lần mở sau sẽ bị
      // "sống lại" đúng những mảnh vừa xoá (đè lên form rỗng người dùng cố ý để lại). Còn tick dây
      // mà chưa có mảnh nào thì vẫn là dữ liệu cần giữ (người nhập có thể tick trước, thêm mảnh sau).
      savedSnapshot.current = snapshotOf(manhs, wireOptions)
      void api.clearSkuManhDraft(selectedBom.id).then(patchSku).catch(() => {})
      return
    }
    const snap = snapshotOf(manhs, wireOptions)
    const t = setTimeout(() => {
      // Bấm Gửi phê duyệt trong lúc chờ (mốc đã bị đặt lại) thì bỏ lượt tự lưu này.
      if (snap === savedSnapshot.current) return
      void saveDraftNow(manhs).catch(() => {})
    }, 1000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manhs, wireOptions, selectedBom?.id])

  const submitManh = async () => {
    if (!selectedBom || totalChildren === 0 || wiresMissingQty.length > 0 || unlistedWires.length > 0) return
    setSavingManh(true)
    setSubmitManhError(null)
    // Đang nộp chính nội dung này - huỷ lượt tự lưu nháp còn chờ (sửa rồi bấm Gửi trong vòng 1s).
    savedSnapshot.current = snapshotOf(manhs, wireOptions)
    try {
      // Ảnh Dây chỉ được chọn tại chỗ (blob preview), CHƯA lên Cloudinary - upload thật ngay
      // trước khi gửi, để khớp đúng nguyên tắc "mọi thứ ở trang này chỉ ghi lên server lúc Gửi
      // phê duyệt". Giữ lại state đã upload (setManhs) để gửi lại lần 2 (vd sau khi KHSX từ chối)
      // không upload trùng file cũ.
      const resolvedManhs = await resolvePendingPhotos(manhs)
      // Đây là dữ liệu sắp NỘP, không phải sửa mới - không để setManhs kích tự lưu nháp song song với lần nộp.
      savedSnapshot.current = snapshotOf(resolvedManhs, wireOptions)
      setManhs(resolvedManhs)
      // Dòng của loại dây đã tick mà chưa nhập số lượng nghĩa là "mảnh này không dùng loại dây đó" -
      // không gửi lên (BE từ chối số lượng <= 0). Giữ nguyên trên form để còn nhập tiếp lần sau.
      const rowsToSend = dropBlankTickedWireRows(resolvedManhs, wireIdSet)
      await api.updateSkuManhQuota(selectedBom.id, rowsToSend.map(toManhRow), user?.name ?? 'Không rõ', wireOptions)
      // Nộp thật thành công - BE đã tự xoá manhDraft (xem SkusService.updateManhQuota).
      setDraftRestoredAt(null)
      setLastSavedAt(null)
      await refetchSkus()
    } catch (e: unknown) {
      setSubmitManhError(e instanceof Error ? e.message : 'Không thể gửi phê duyệt')
    } finally {
      setSavingManh(false)
    }
  }

  const addManh = () => {
    if (!formTenManh.trim() || !selectedBom) return
    const sl = String(Math.max(1, Math.floor(Number(formSoLuong)) || 1))
    const copiedChildren = copyingFrom?.children.map((child, index) => ({
      ...child,
      id: nextId + index + 1,
      processSteps: [...child.processSteps],
    })) ?? []
    setManhs(m => [...m, {
      id: nextId,
      tenManh: formTenManh.trim(),
      soLuong: sl,
      needsHan: formNeedsGo ? false : formNeedsHan,
      needsSon: formNeedsGo ? false : formNeedsSon,
      needsGo: formNeedsGo,
      children: copiedChildren,
    }])
    setNextId(n => n + 1 + copiedChildren.length)
    setShowManhForm(false); setCopyingFrom(null); setFormTenManh(''); setFormSoLuong('1'); setFormNeedsHan(true); setFormNeedsSon(true); setFormNeedsGo(false)
  }

  const startCopyManh = (source: Manh) => {
    setCopyingFrom(source)
    setFormTenManh(`${source.tenManh} (bản sao)`)
    setFormSoLuong(source.soLuong)
    setFormNeedsHan(source.needsHan)
    setFormNeedsSon(source.needsSon)
    setFormNeedsGo(source.needsGo)
    setShowManhForm(true)
    setAddingTo(null)
    resetChildForm()
  }

  const startNewManh = () => {
    setCopyingFrom(null)
    setFormTenManh('')
    setFormSoLuong('1')
    setFormNeedsHan(true)
    setFormNeedsSon(true)
    setFormNeedsGo(false)
    setShowManhForm(true)
  }

  const cancelManhForm = () => {
    setShowManhForm(false)
    setCopyingFrom(null)
    setFormTenManh('')
    setFormSoLuong('1')
    setFormNeedsHan(true)
    setFormNeedsSon(true)
    setFormNeedsGo(false)
  }

  const toggleManhFlag = (manhId: number, flag: 'needsHan' | 'needsSon' | 'needsGo') => {
    setManhs(ms => ms.map(m => {
      if (m.id !== manhId) return m
      // Tick Mảnh gỗ thì bỏ Hàn/Sơn (tổ gỗ làm, không qua tổ sắt).
      if (flag === 'needsGo') return !m.needsGo ? { ...m, needsGo: true, needsHan: false, needsSon: false } : { ...m, needsGo: false }
      return { ...m, [flag]: !m[flag] }
    }))
  }

  const resetChildForm = () => {
    setChildGroup('sat')
    setChildPieceMaterialKind('WOOD')
    setChildMaterial(null); setChildSpec(''); setChildCutLengthMm(''); setChildSoLuong(''); setChildNote('')
    // Tick sẵn "Cắt" (2026-10-01, theo yêu cầu người dùng) - mọi vật tư nhóm Sắt/Tự tính đều phải
    // qua Phôi cắt trước, đỡ phải tự bấm mỗi lần thêm mới.
    setChildProcessSteps(['CAT']); setChildPiecesPerBar(''); setChildPhotoUrl(''); setChildPhotoFile(null)
    setChildPhotoPreview(''); setChildIncludeInWeaving(false); setEditingChild(null)
  }

  const toggleChildProcessStep = (step: ProcessStep) => {
    setChildProcessSteps(steps => steps.includes(step) ? steps.filter(s => s !== step) : [...steps, step])
  }

  // Chỉ xem trước tại chỗ (blob URL) - CHƯA upload lên Cloudinary. Toàn bộ mảnh/vật tư ở trang
  // này chỉ thật sự ghi lên server lúc "Gửi phê duyệt" (xem submitManh), nên ảnh cũng phải hoãn
  // upload tới lúc đó - chọn ảnh rồi hủy/thoát giữa chừng sẽ không để lại rác trên Cloudinary.
  const onPickChildPhoto = (file?: File) => {
    if (!file) return
    setChildPhotoUrl('') // bỏ URL thật cũ (nếu đang sửa dòng đã có ảnh) - ảnh mới sẽ thay thế hẳn
    setChildPhotoFile(file)
    setChildPhotoPreview(URL.createObjectURL(file))
  }

  // Vừa dùng để thêm dòng vật tư mới, vừa dùng để lưu lại dòng đang sửa (editingChild) —
  // tránh bắt người dùng xóa rồi nhập lại từ đầu chỉ để chỉnh 1 trường. Chiều dài cắt chỉ bắt
  // buộc khi nhóm = Sắt (đoạn cắt); số chân/cây chỉ bắt buộc khi nhóm = Vật tư thành phẩm;
  // 3 nhóm còn lại chỉ cần vật tư + số lượng.
  const saveChild = (manhId: number) => {
    if (!childMaterial) return
    if (childGroup === 'sat' && !childCutLengthMm.trim()) return
    if (childGroup === 'vatTuTP' && !childPiecesPerBar.trim()) return
    const editing = editingChild && editingChild.manhId === manhId ? editingChild : null
    setManhs(ms => ms.map(m => {
      if (m.id !== manhId) return m
      const built: ManChild = {
        id: editing ? editing.childId : nextId,
        group: childGroup,
        pieceMaterialKind: childGroup === 'go' ? childPieceMaterialKind : undefined,
        materialId: childMaterial.id,
        loaiSatName: `${childMaterial.code} — ${childMaterial.name}`,
        specs: childSpec,
        cutLengthMm: childGroup === 'sat' ? childCutLengthMm : '',
        soLuong: childSoLuong,
        note: childNote.trim(),
        unit: childMaterial.unit,
        processSteps: (childGroup === 'sat' || childGroup === 'vatTuTP') ? childProcessSteps : [],
        piecesPerBar: childGroup === 'vatTuTP' ? childPiecesPerBar : '',
        photoUrl: (childGroup === 'day' || childGroup === 'vatTuThanhPham') ? childPhotoUrl : '',
        photoFile: (childGroup === 'day' || childGroup === 'vatTuThanhPham') ? childPhotoFile : null,
        photoPreview: (childGroup === 'day' || childGroup === 'vatTuThanhPham') ? childPhotoPreview : '',
        includeInWeaving: (childGroup === 'nutNhua' || childGroup === 'vatTuThanhPham') ? childIncludeInWeaving : false,
      }
      if (editing) {
        return { ...m, children: m.children.map(c => c.id === editing.childId ? built : c) }
      }
      return { ...m, children: [...m.children, built] }
    }))
    if (!editing) setNextId(n => n + 1)
    resetChildForm()
    // Mảnh gỗ không có nhóm Sắt - thêm xong thì form về lại nhóm Gỗ / vải / mút (resetChildForm mặc định Sắt).
    if (manhs.find(m => m.id === manhId)?.needsGo) setChildGroup('go')
  }

  const startEditChild = (manhId: number, child: ManChild) => {
    const mat = materials.find(s => s.id === child.materialId)
    setAddingTo(manhId)
    setEditingChild({ manhId, childId: child.id })
    setChildGroup(child.group)
    setChildPieceMaterialKind(child.pieceMaterialKind ?? 'WOOD')
    setChildMaterial(mat ? { id: mat.id, code: mat.code, name: mat.name, unit: mat.unit, spec: mat.spec, pieceMaterialKind: mat.pieceMaterialKind } : null)
    setChildSpec(child.specs)
    setChildCutLengthMm(child.cutLengthMm)
    setChildSoLuong(child.soLuong)
    setChildNote(child.note)
    setChildProcessSteps(child.processSteps ?? [])
    setChildPiecesPerBar(child.piecesPerBar ?? '')
    setChildPhotoUrl(child.photoUrl ?? '')
    setChildPhotoFile(child.photoFile ?? null)
    setChildPhotoPreview(child.photoPreview ?? '')
    setChildIncludeInWeaving(child.includeInWeaving ?? false)
  }

  const deleteChild = (manhId: number, childId: number) => {
    setManhs(ms => ms.map(m => m.id === manhId ? { ...m, children: m.children.filter(c => c.id !== childId) } : m))
    if (editingChild && editingChild.manhId === manhId && editingChild.childId === childId) resetChildForm()
  }

  const deleteManh = (manhId: number) => {
    setManhs(ms => ms.filter(m => m.id !== manhId))
    if (addingTo === manhId) setAddingTo(null)
    if (editingChild && editingChild.manhId === manhId) resetChildForm()
  }

  // ── Tick loại dây Sales được chọn ───────────────────────────────────────
  const wireIdSet = new Set(wireOptions.map(w => w.materialId))
  const isTickedWire = (c: ManChild) => c.group === 'day' && wireIdSet.has(String(c.materialId))
  // Loại dây đã tick nhưng không mảnh nào có số lượng > 0: Sales chọn được mà định mức không có
  // dòng nào -> mua/xuất đan thiếu dây. Chặn gửi duyệt cho tới khi nhập.
  const wiresMissingQty = tickedWiresWithoutQty(manhs, wireOptions)
  // Dòng dây nằm NGOÀI danh sách tick (dòng cũ / bản nháp cũ từ thời còn "dây cố định"): BE từ chối, nên
  // chặn luôn ở đây và chỉ rõ tên để người nhập tick màu đó hoặc xoá dòng.
  const unlistedWires = [...new Set(
    manhs.flatMap(m => m.children)
      .filter(c => c.group === 'day' && !wireIdSet.has(String(c.materialId)))
      .map(c => c.loaiSatName.replace(/^[A-Z]+-\d+\s+—\s+/, '')),
  )]
  // Cảnh báo hiện TÊN dây (không hiện mã) - util trả mã nên đổi lại theo danh sách dây đã tick.
  const wireNameOf = (code: string) => wireOptions.find(w => w.materialCode === code)?.materialName ?? code
  // Ảnh hiển thị của 1 dòng: ảnh riêng của dòng (đã/đang upload) nếu có, không thì ảnh mẫu của chính vật
  // tư trong danh mục - dòng dây tự thêm từ tick chưa có ảnh riêng nhưng phải thấy được mẫu dây.
  const rowImage = (c: ManChild): string =>
    c.photoUrl || c.photoPreview || (materials.find(m => String(m.id) === String(c.materialId))?.imageUrl ?? '')
  // Tên hiển thị của dòng: MỌI nhóm chỉ hiện TÊN (vd "Dây xám bông SHT01", "Sắt vuông 6zem") - mã nội bộ (DAY-xxx,
  // SAT-xxx...) không có ý nghĩa với người nhập, tên mới là thứ họ nhận ra. loaiSatName vẫn giữ nguyên "mã — tên"
  // làm dữ liệu (dòng mới thêm); dòng tải từ máy chủ chỉ có tên nên lọc không làm đổi gì. Chỉ cắt phần mã dạng
  // "ABC-123 — " ở đầu để không chặt nhầm tên có chứa dấu "—".
  const rowLabel = (c: ManChild): string => c.loaiSatName.replace(/^[A-Z]+-\d+\s+—\s+/, '')
  const wireCandidates = materials.filter(m => wireGroupId != null && m.materialGroupId === wireGroupId)

  const buildWireRow = (w: SkuMaterialOption, id: number): ManChild => ({
    id, group: 'day', materialId: w.materialId as unknown as number,
    loaiSatName: `${w.materialCode} — ${w.materialName}`,
    specs: w.materialSpec ?? '', cutLengthMm: '', soLuong: '', note: '', unit: w.materialUnit ?? '',
    processSteps: [], piecesPerBar: '', photoUrl: '', photoFile: null, photoPreview: '', includeInWeaving: false,
  })

  const applyWireOptions = (next: SkuMaterialOption[]) => {
    let id = nextId
    setManhs(syncTickedWireRows(manhs, wireOptions, next, w => buildWireRow(w, id++)))
    setNextId(id)
    setWireOptions(next)
  }
  const changeWireOptions = (next: SkuMaterialOption[]) => {
    const nextIds = new Set(next.map(w => w.materialId))
    const removedIds = wireOptions.filter(w => !nextIds.has(w.materialId)).map(w => w.materialId)
    const lost = countRowsWithQty(manhs, removedIds)
    if (lost === 0) { applyWireOptions(next); return }
    ask({
      title: 'Bỏ màu dây đã nhập số lượng?',
      message: `Có ${lost} dòng dây đã nhập số lượng thuộc các màu vừa bỏ tick - những dòng này sẽ bị xoá khỏi các mảnh. Bạn có chắc muốn tiếp tục?`,
      confirmLabel: 'Bỏ tick, xoá dòng',
      cancelLabel: 'Hủy',
      danger: true,
    }, () => applyWireOptions(next))
  }
  // Mảnh chưa đan (chưa có Đinh/Dây) không được tự thêm dây lúc tick - nút này thêm tay các loại còn thiếu.
  const addTickedWiresTo = (manhId: number) => {
    // Tính id ngay trên `manhs` hiện tại (như applyWireOptions), KHÔNG cấp id trong updater của setManhs:
    // updater chạy trễ nên setNextId(id) bên dưới đọc id CHƯA tăng -> nextId không nhích, lần tick/thêm
    // sau cấp lại đúng id đó -> 2 dòng dây cùng id, sửa SL dòng này thì dòng kia đổi theo.
    let id = nextId
    setManhs(manhs.map(m => {
      if (m.id !== manhId) return m
      const missing = missingTickedWires(m, wireOptions)
      return missing.length === 0 ? m : { ...m, children: [...m.children, ...missing.map(w => buildWireRow(w, id++))] }
    }))
    setNextId(id)
  }
  const setChildQty = (manhId: number, childId: number, value: string) => {
    setManhs(ms => ms.map(m => m.id === manhId
      ? { ...m, children: m.children.map(c => c.id === childId ? { ...c, soLuong: value } : c) }
      : m))
  }

  const totalChildren = manhs.reduce((s, m) => s + m.children.length, 0)
  const manhSt = selectedBom ? manhBomStatus(selectedBom.id) : 'canInput'
  const manhPhase: ReopenPhase = selectedBom ? manhPhaseOf(selectedBom.id) : 'canInput'
  // Bị từ chối vẫn phải cho sửa/nộp lại — chỉ khoá khi đã nộp và đang chờ duyệt hoặc đã duyệt.
  // Admin không bị khoá ở đây (xem isAdmin) - vẫn sửa/nộp lại được dù KHSX/Sếp đã duyệt xong.
  const isSubmitted = (manhSt === 'pending' || manhSt === 'approved') && !isAdmin

  const catalogGroupId = groupIdOf(catalogGroup)
  const catalogSteelSubGroup = steelSubGroupOf(catalogGroup)
  const catalogMaterials = materials.filter(m =>
    catalogGroupId != null && m.materialGroupId === catalogGroupId
    && (catalogSteelSubGroup == null || m.steelSubGroup === catalogSteelSubGroup
        || (catalogSteelSubGroup === 'SOFTWARE' && m.steelSubGroup == null))
  )

  // ─── Render ────────────────────────────────────────────────────────────
  // Gate CHỈ áp cho subTab 'dinh-muc' (cần skus) - 'catalog' không đụng skus, không được chặn
  // theo trạng thái tải của nhánh khác.
  if (subTab === 'dinh-muc' && skusLoading) return <LoadingState />
  if (subTab === 'dinh-muc' && (skusError || !skusData)) return <LoadErrorState error={skusError ?? 'Không rõ nguyên nhân'} onRetry={refetchSkus} />

  return (
    <div>
      {/* Page header - chuông "đã duyệt định mức" cục bộ (NotifBell, không nối BE, F5 mất trạng
          thái đã xem) đã gỡ 2026-09-25: thông báo thật cho luồng duyệt SKU/định mức thuộc Phase 3
          (nối sự kiện theo luồng) của changelog notification 2026-09-25, chưa có ở BE - xem
          NotificationCenter ở app shell (MfgApp) cho thông báo chung hiện có. */}
      {/* D-05: 1 tiêu đề cho mỗi mục menu, trùng nhãn menu (Định mức mảnh / Tổng hợp vật tư). */}
      <BossPageHeader
        title={subTab === 'catalog' ? 'Tổng hợp vật tư' : 'Định mức mảnh'}
        subtitle={subTab === 'catalog' ? undefined : 'Nhập định mức mảnh theo SKU — Sắt, Dây, Đinh, Tán rút, Nút nhựa'}
      />

      {/* ══ ĐỊNH MỨC: LIST ══ */}
      {subTab === 'dinh-muc' && !selectedBom && (
        <div>
          <div style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <FilterPills options={QUOTA_LIST_FILTERS} active={manhListFilter} onChange={setManhListFilter}
              countFor={k => manhBoms.filter(b => matchQuotaFilter(manhBomStatus(b.id), k)).length} />
            <input
              value={manhBomSearch}
              onChange={e => setManhBomSearch(e.target.value)}
              placeholder="Tìm theo tên SKU, mã khách hàng…"
              style={{ width: '100%', maxWidth: 280, padding: '7px 10px', fontSize: 13, border: '1px solid var(--border)', borderRadius: 'var(--radius)', background: 'var(--surface)', color: 'var(--text)', outline: 'none' }}
            />
          </div>
          {isMobile ? (
            <MobileListCards
              emptyText="Không có SKU nào."
              items={manhBoms.filter(b => `${b.ten} ${b.maKhachHang}`.toLowerCase().includes(manhBomSearch.toLowerCase()) && matchQuotaFilter(manhBomStatus(b.id), manhListFilter)).map(item => {
                const st = manhBomStatus(item.id)
                const rejectReason = st === 'rejected' && !reopenedOf(item.id) ? findPf(item.id)?.manhReviewStatus?.reason : undefined
                const draft = (() => { const pf = findPf(item.id); return !!pf && resolveManhSource(pf).isDraft })()
                return {
                  key: item.id,
                  onClick: () => openBom(item),
                  title: <span {...focusAttr('SKU', item.id)} style={{ fontWeight: 600 }}>{item.ten}</span>,
                  subtitle: <>
                    {[item.maKhachHang || '—', item.thoiGian].filter(Boolean).join(' · ')}
                    
                    {rejectReason && <div style={{ color: 'var(--fg-c62828)', fontStyle: 'italic' }}>{rejectReason}</div>}
                  </>,
                  badge: st === 'approved' ? <Chip tone="ok">{isAdmin ? '✓ Đã duyệt (Admin ghi đè)' : '✓ Đã duyệt'}</Chip>
                    : st === 'pending' ? <Chip tone="warn">{pendingChipLabel(manhPhaseOf(item.id))}</Chip>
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
                {manhBoms.filter(b => `${b.ten} ${b.maKhachHang}`.toLowerCase().includes(manhBomSearch.toLowerCase()) && matchQuotaFilter(manhBomStatus(b.id), manhListFilter)).map(item => {
                  const st = manhBomStatus(item.id)
                  const rejectReason = st === 'rejected' && !reopenedOf(item.id) ? findPf(item.id)?.manhReviewStatus?.reason : undefined
                  return (
                  <tr key={item.id} {...focusAttr('SKU', item.id)}
                    onClick={() => openBom(item)}
                    style={{ borderBottom: '1px solid var(--border)', cursor: 'pointer', transition: 'background .1s' }}
                    onMouseEnter={e => (e.currentTarget.style.background = 'var(--surface2)')}
                    onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                  >
                    <td style={{ padding: '12px 14px', fontWeight: 600, color: 'var(--text)' }}>
                      {item.ten}
                      {rejectReason && (
                        <div style={{ marginTop: 2, fontSize: 12, fontWeight: 400, color: 'var(--fg-c62828)', fontStyle: 'italic' }}>{rejectReason}</div>
                      )}
                    </td>
                    <td style={{ padding: '12px 14px', color: 'var(--text2)' }}>{item.maKhachHang || '—'}</td>
                    <td style={{ padding: '12px 14px', color: 'var(--text2)' }}>{item.thoiGian}</td>
                    <td style={{ padding: '12px 14px' }}>
                      {st === 'approved'
                        ? <span style={{ background: 'var(--bg-e8f5e9)', color: 'var(--fg-2e7d32)', padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600 }}>{isAdmin ? '✓ Đã duyệt (Admin ghi đè)' : '✓ Đã duyệt'}</span>
                        : st === 'pending'
                        ? <span style={{ background: 'var(--bg-fff3e0)', color: 'var(--fg-e65100)', padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600 }}>{pendingChipLabel(manhPhaseOf(item.id))}</span>
                        : st === 'rejected' && reopenedOf(item.id)
                        ? <span style={{ background: 'var(--bg-eef2ff)', color: 'var(--fg-3949ab)', padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600 }}>Đang sửa lại</span>
                        : st === 'rejected'
                        ? <span style={{ background: 'var(--bg-ffebee)', color: 'var(--fg-c62828)', padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600 }}>✕ Bị từ chối</span>
                        : <span style={{ background: 'var(--bg-eef2ff)', color: 'var(--fg-3949ab)', padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600 }}>{(() => { const pf = findPf(item.id); return !!pf && resolveManhSource(pf).isDraft })() ? 'Đang nhập (nháp)' : 'Chờ nhập'}</span>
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
            <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 4 }}>Sao chép mảnh từ SKU khác</div>
            <div style={{ fontSize: 13, color: 'var(--text3)', marginBottom: 14 }}>
              Chọn 1 SKU đã có sẵn định mức mảnh (đã gửi phê duyệt, hoặc đang có bản nháp tạm lưu) — toàn bộ mảnh và vật tư của SKU đó sẽ được chép vào đây dưới dạng nháp, có thể sửa lại trước khi gửi phê duyệt.
            </div>
            <FL>SKU nguồn</FL>
            <SearchableSelect
              displayValue={copySkuSource?.ten ?? ''}
              options={copySkuCandidates}
              getKey={s => s.id}
              getSearchText={s => `${s.ten} ${s.maKhachHang}`}
              renderOption={s => (
                <span>
                  <strong>{s.ten}</strong> <span style={{ color: 'var(--text3)' }}>— {s.maKhachHang || '—'} · {s.pieceCount} mảnh</span>
                  {s.isDraft && (
                    <span style={{ marginLeft: 6, fontSize: 10, fontWeight: 700, color: 'var(--fg-8d6e00)', background: 'var(--bg-fff8e1)', borderRadius: 4, padding: '1px 6px' }}>NHÁP, chưa gửi</span>
                  )}
                </span>
              )}
              onSelect={s => setCopySkuSource({ id: s.id, ten: s.ten })}
              placeholder="Tìm theo tên SKU, mã khách hàng…"
              emptyText="Chưa có SKU nào khác từng nhập định mức mảnh"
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

          {findPf(selectedBom.id)?.manhEntryMeta && (
            <div style={{ fontSize: 12, color: 'var(--text3)', marginBottom: 12 }}>
              Đã nhập bởi <strong>{findPf(selectedBom.id)!.manhEntryMeta!.enteredBy}</strong> lúc {new Date(findPf(selectedBom.id)!.manhEntryMeta!.enteredAt).toLocaleString('vi-VN')}
            </div>
          )}

          {manhSt === 'rejected' && reopenedOf(selectedBom.id) && (
            <div style={{ padding: '10px 16px', background: 'var(--bg-eef2ff)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', marginBottom: 16, fontSize: 13, color: 'var(--text)' }}>
              <strong>Đang sửa lại mã đã duyệt.</strong>{' '}Sửa xong bấm &quot;Gửi phê duyệt&quot; - KHSX rồi Sếp duyệt lại. Tới lúc đó định mức cũ vẫn chạy cho lệnh và bán hàng.
            </div>
          )}

          {manhSt === 'rejected' && !reopenedOf(selectedBom.id) && (
            <div style={{ padding: '10px 16px', background: 'var(--bg-fff5f5)', border: '1px solid var(--fg-fca5a5)', borderRadius: 'var(--radius-lg)', marginBottom: 16 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--fg-dc2626)' }}>⚠ KHSX đã từ chối — vui lòng chỉnh sửa và gửi lại</div>
              {findPf(selectedBom.id)?.manhReviewStatus?.reason && (
                <div style={{ fontSize: 12, color: 'var(--fg-dc2626)', fontStyle: 'italic', marginTop: 2 }}>{findPf(selectedBom.id)!.manhReviewStatus!.reason}</div>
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

          {/* Tick các loại dây Sales được chọn khi lên đơn cho SKU này */}
          <MaterialOptionsPanel
            title="Danh sách màu dây SKU"
            noun="dây"
            candidates={wireCandidates}
            selected={wireOptions}
            onChange={changeWireOptions}
            disabled={isSubmitted}
          />

          {/* Form tạo mảnh */}
          {showManhForm && (
            <div style={{ background: 'var(--bg-e3f2fd)', border: '1px solid var(--fg-90caf9)', borderRadius: 'var(--radius-lg)', padding: '14px 16px', marginBottom: 14 }}>
              <div style={{ fontWeight: 700, color: 'var(--fg-1565c0)', marginBottom: 10, fontSize: 14 }}>
                {copyingFrom ? `Sao chép mảnh: ${copyingFrom.tenManh}` : 'Tạo mảnh mới'}
              </div>
              {copyingFrom && (
                <div style={{ fontSize: 12, color: 'var(--text2)', marginBottom: 10 }}>
                  Đã sao chép {copyingFrom.children.length} dòng vật tư và thuộc tính mảnh. Có thể đổi tên hoặc chỉnh sửa sau khi tạo.
                </div>
              )}
              <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <div>
                  <FL>SKU</FL>
                  <div style={{ padding: '7px 12px', background: 'var(--bg-d6e8fb)', border: '1px solid var(--fg-90caf9)', borderRadius: 'var(--radius)', fontSize: 13, fontWeight: 700, color: 'var(--fg-1565c0)' }}>
                    {selectedBom.ten}
                  </div>
                </div>
                <div style={{ flex: 1, minWidth: isMobile ? '100%' : 200 }}>
                  <FL>Tên mảnh <span style={{ color: 'var(--fg-e53935)' }}>*</span></FL>
                  <input autoFocus placeholder="Mảnh tựa, Mảnh tay…" value={formTenManh}
                    onChange={e => setFormTenManh(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && addManh()}
                    style={inputStyle} />
                </div>
                <div style={{ width: 110 }}>
                  <FL>Số lượng / SKU</FL>
                  <input type="number" min={1} placeholder="1" value={formSoLuong}
                    onChange={e => setFormSoLuong(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && addManh()}
                    style={inputStyle} />
                </div>
                <div>
                  <FL>Routing</FL>
                  <div style={{ display: 'flex', gap: 10, paddingTop: 4 }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, color: 'var(--text2)', cursor: 'pointer' }}>
                      <input type="checkbox" checked={formNeedsHan && !formNeedsGo} disabled={formNeedsGo} onChange={e => setFormNeedsHan(e.target.checked)} />
                      Cần Hàn
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, color: 'var(--text2)', cursor: 'pointer' }}>
                      <input type="checkbox" checked={formNeedsSon && !formNeedsGo} disabled={formNeedsGo} onChange={e => setFormNeedsSon(e.target.checked)} />
                      Cần Sơn
                    </label>
                    <label title="Mảnh tổ gỗ làm (mặt bàn gỗ, chân gỗ, nệm...) - không cắt sắt, không qua Hàn / Sơn" style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, color: 'var(--text2)', cursor: 'pointer' }}>
                      <input type="checkbox" checked={formNeedsGo} onChange={e => setFormNeedsGo(e.target.checked)} />
                      Mảnh gỗ
                    </label>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button onClick={addManh} disabled={!formTenManh.trim()} style={{
                    padding: '7px 16px', border: 'none', borderRadius: 'var(--radius)',
                    background: formTenManh.trim() ? 'var(--bg-1565c0)' : 'var(--bg-cccccc)',
                    color: '#fff', fontWeight: 700, fontSize: 13,
                    cursor: formTenManh.trim() ? 'pointer' : 'not-allowed',
                  }}>{copyingFrom ? 'Tạo bản sao' : 'Tạo mảnh'}</button>
                  <button onClick={cancelManhForm} style={{
                    padding: '7px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius)',
                    background: 'var(--surface)', cursor: 'pointer', fontSize: 13, color: 'var(--text2)',
                  }}>Hủy</button>
                </div>
              </div>
            </div>
          )}

          {/* Empty state */}
          {manhs.length === 0 && !showManhForm && (
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: '40px', textAlign: 'center', color: 'var(--text3)', fontSize: 14 }}>
              Chưa có mảnh nào —{' '}
              <button onClick={startNewManh} style={{ background: 'none', border: 'none', color: 'var(--fg-1565c0)', fontWeight: 700, cursor: 'pointer', fontSize: 14 }}>
                + Nhập mảnh đầu tiên
              </button>
            </div>
          )}

          {/* Mảnh list */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {manhs.map(m => (
              <div key={m.id} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)' }}>
                {/* Header */}
                <div style={{
                  display: 'flex', alignItems: 'center', gap: '8px 12px', padding: isMobile ? '10px 12px' : '10px 16px', flexWrap: 'wrap',
                  background: 'var(--surface2)',
                  borderBottom: m.children.length > 0 || addingTo === m.id ? '1px solid var(--border)' : 'none',
                }}>
                  {/* Tên SKU lặp lại ở mọi mảnh - trên điện thoại đã có ở đầu trang, bỏ cho đỡ chật. */}
                  {!isMobile && (
                  <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--fg-1565c0)', background: 'var(--bg-e3f2fd)', borderRadius: 4, padding: '2px 7px' }}>
                    {selectedBom?.ten}
                  </span>
                  )}
                  <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--text)' }}>{m.tenManh}</span>
                  <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--fg-e65100)', background: 'var(--bg-fff3e0)', borderRadius: 4, padding: '2px 7px' }}>×{m.soLuong} / SKU</span>
                  <span style={{ fontSize: 12, color: 'var(--text3)' }}>{m.children.length} dòng vật tư</span>
                  <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '8px 12px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    {(() => {
                      const { isWoven, missing } = wovenStatus(m)
                      return isWoven ? (
                        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--fg-2e7d32)' }}>✓ Có đan</span>
                      ) : (
                        <span
                          title={missing.length < WOVEN_GROUPS.length ? `Thiếu ${missing.map(g => GROUP_LABELS[g]).join(', ')}` : undefined}
                          style={{ fontSize: 12, color: 'var(--text3)' }}
                        >
                          Không đan
                        </span>
                      )
                    })()}
                    {isSubmitted ? (
                      <div style={{ display: 'flex', gap: 8 }}>
                        {m.needsHan && <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--fg-ef6c00)', background: 'var(--bg-fff3e0)', borderRadius: 4, padding: '2px 7px' }}>Hàn</span>}
                        {m.needsSon && <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--fg-00695c)', background: 'var(--bg-e0f2f1)', borderRadius: 4, padding: '2px 7px' }}>Sơn</span>}
                        {m.needsGo && <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--fg-4527a0)', background: 'var(--bg-ede7f6)', borderRadius: 4, padding: '2px 7px' }}>Mảnh gỗ</span>}
                      </div>
                    ) : (
                      <div style={{ display: 'flex', gap: 10 }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, color: 'var(--text2)', cursor: 'pointer' }}>
                          <input type="checkbox" checked={m.needsHan} disabled={m.needsGo} onChange={() => toggleManhFlag(m.id, 'needsHan')} />
                          Hàn
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, color: 'var(--text2)', cursor: 'pointer' }}>
                          <input type="checkbox" checked={m.needsSon} disabled={m.needsGo} onChange={() => toggleManhFlag(m.id, 'needsSon')} />
                          Sơn
                        </label>
                        <label title="Mảnh tổ gỗ làm - không cắt sắt, không qua Hàn / Sơn" style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, color: 'var(--text2)', cursor: 'pointer' }}>
                          <input type="checkbox" checked={m.needsGo} onChange={() => toggleManhFlag(m.id, 'needsGo')} />
                          Mảnh gỗ
                        </label>
                      </div>
                    )}
                    {!isSubmitted && (
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button
                          onClick={() => addingTo === m.id ? (setAddingTo(null), resetChildForm()) : (setAddingTo(m.id), resetChildForm(), m.needsGo && setChildGroup('go'))}
                          style={{
                            display: 'flex', alignItems: 'center', gap: 4, padding: '5px 10px',
                            border: '1px solid var(--border)', borderRadius: 'var(--radius)',
                            background: addingTo === m.id ? 'var(--bg-e3f2fd)' : 'var(--surface)',
                            color: addingTo === m.id ? 'var(--fg-1565c0)' : 'var(--text2)',
                            cursor: 'pointer', fontSize: 12, fontWeight: 600,
                          }}>
                          <Plus size={13} /> Thêm vật tư
                        </button>
                        {wireOptions.length > 0 && missingTickedWires(m, wireOptions).length > 0 && (
                          <button onClick={() => addTickedWiresTo(m.id)} title="Thêm dòng cho các màu dây đã tick mà mảnh này chưa có" style={{
                            display: 'flex', alignItems: 'center', gap: 4, padding: '5px 10px',
                            border: '1px solid var(--border)', borderRadius: 'var(--radius)',
                            background: 'var(--surface)', color: 'var(--fg-e65100)',
                            cursor: 'pointer', fontSize: 12, fontWeight: 600,
                          }}>
                            <Plus size={13} /> Thêm dây đã tick
                          </button>
                        )}
                        <button onClick={() => startCopyManh(m)} style={{
                          display: 'flex', alignItems: 'center', gap: 4, padding: '5px 10px',
                          border: '1px solid var(--border)', borderRadius: 'var(--radius)',
                          background: 'var(--surface)', color: 'var(--text2)',
                          cursor: 'pointer', fontSize: 12, fontWeight: 600,
                        }}>
                          <Copy size={13} /> Sao chép
                        </button>
                        <button onClick={() => deleteManh(m.id)} style={{
                          padding: '5px 10px', border: '1px solid var(--fg-ffcdd2)', borderRadius: 'var(--radius)',
                          background: 'var(--bg-fff8f8)', color: 'var(--fg-c62828)', cursor: 'pointer', fontSize: 12, fontWeight: 600,
                        }}>Xóa mảnh</button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Children: thẻ trên điện thoại (10 cột không vừa), bảng trên màn rộng */}
                {m.children.length > 0 && isMobile && (
                  <div>
                    {m.children.map((c, i) => {
                      const isEditingThis = editingChild?.manhId === m.id && editingChild.childId === c.id
                      const badge = GROUP_BADGE_COLORS[c.group]
                      const lenOrPerBar = c.group === 'sat' ? c.cutLengthMm : c.group === 'vatTuTP' ? c.piecesPerBar : ''
                      return (
                        <div key={c.id} style={{ borderTop: i > 0 ? '1px solid var(--border)' : undefined, padding: '10px 12px', background: isEditingThis ? 'var(--bg-e3f2fd)' : undefined, fontSize: 13 }}>
                          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                            <span style={{ fontSize: 11, fontWeight: 700, color: badge.fg, background: badge.bg, borderRadius: 4, padding: '2px 7px', whiteSpace: 'nowrap', flexShrink: 0 }}>{GROUP_LABELS[c.group]}</span>
                            <div style={{ flex: 1, minWidth: 0, fontWeight: 500, wordBreak: 'break-word' }}>
                              {rowLabel(c)}
                              {c.note && <span style={{ color: 'var(--text3)', fontWeight: 400 }}> ({c.note})</span>}
                            </div>
                            {!isSubmitted && (
                              <div style={{ display: 'flex', flexShrink: 0 }}>
                                <button onClick={() => startEditChild(m.id, c)} aria-label="Sửa" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text3)', padding: 6 }}><Pencil size={15} /></button>
                                <button onClick={() => deleteChild(m.id, c.id)} aria-label="Xóa" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text3)', padding: 6 }}><X size={16} /></button>
                              </div>
                            )}
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', marginTop: 6, fontSize: 12, color: 'var(--text3)' }}>
                            {c.specs && <span>Quy cách: <b style={{ color: 'var(--text2)', fontWeight: 600 }}>{c.specs}</b></span>}
                            {lenOrPerBar && <span>{c.group === 'sat' ? 'Dài' : 'SL/đơn vị'}: <b style={{ color: 'var(--text2)', fontWeight: 600 }}>{lenOrPerBar}{c.group === 'sat' ? ' mm' : ''}</b></span>}
                            {isTickedWire(c) && !isSubmitted ? (
                              <span>SL: <input type="number" min={0} step="any" value={c.soLuong} placeholder="Nhập SL"
                                onChange={e => setChildQty(m.id, c.id, e.target.value)}
                                style={{ ...inputStyle, width: 96, padding: '3px 6px', display: 'inline-block' }} /> {c.unit}</span>
                            ) : (
                              <span>SL: <b style={{ color: 'var(--text)', fontWeight: 700 }}>{c.soLuong || '—'}</b> {childUnitLabel(c)}</span>
                            )}
                          </div>
                          {((c.group === 'sat' || c.group === 'vatTuTP') && c.processSteps.length > 0 || ((c.group === 'nutNhua' || c.group === 'vatTuThanhPham') && c.includeInWeaving) || rowImage(c)) && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4, marginTop: 6 }}>
                              {(c.group === 'sat' || c.group === 'vatTuTP') && c.processSteps.map(step => (
                                <span key={step} style={{ fontSize: 11, fontWeight: 600, color: 'var(--fg-5e35b1)', background: 'var(--bg-ede7f6)', borderRadius: 4, padding: '2px 6px' }}>{PROCESS_STEP_LABELS[step]}</span>
                              ))}
                              {(c.group === 'nutNhua' || c.group === 'vatTuThanhPham') && c.includeInWeaving && (
                                <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--fg-2e7d32)', background: 'var(--bg-e8f5e9)', borderRadius: 4, padding: '1px 6px' }}>✓ Đi kèm xuất đan</span>
                              )}
                              {rowImage(c) && (
                                <ZoomableImage url={rowImage(c)} alt={rowLabel(c)} title={rowLabel(c)} height={32} />
                              )}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
                {m.children.length > 0 && !isMobile && (
                  <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', minWidth: 820, borderCollapse: 'collapse', fontSize: 13 }}>
                    <thead>
                      <tr style={{ background: 'var(--surface2)' }}>
                        <th style={{ width: 36, padding: '7px', textAlign: 'center', fontWeight: 600, color: 'var(--text2)', fontSize: 11 }}>#</th>
                        <th style={{ width: 80, padding: '7px 14px', textAlign: 'left', fontWeight: 600, color: 'var(--text2)', fontSize: 11 }}>Nhóm</th>
                        <th style={{ padding: '7px 14px', textAlign: 'left', fontWeight: 600, color: 'var(--text2)', fontSize: 11 }}>Vật tư</th>
                        <th style={{ padding: '7px 14px', textAlign: 'left', fontWeight: 600, color: 'var(--text2)', fontSize: 11 }}>Quy cách</th>
                        <th style={{ width: 110, padding: '7px 14px', textAlign: 'right', fontWeight: 600, color: 'var(--text2)', fontSize: 11 }}>Chiều dài (mm) / Số lượng/ĐVT</th>
                        <th style={{ width: 150, padding: '7px 14px', textAlign: 'left', fontWeight: 600, color: 'var(--text2)', fontSize: 11 }}>Công đoạn phôi</th>
                        <th style={{ width: 100, padding: '7px 14px', textAlign: 'right', fontWeight: 600, color: 'var(--text2)', fontSize: 11 }}>Số lượng</th>
                        <th style={{ width: 70, padding: '7px 14px', textAlign: 'left', fontWeight: 600, color: 'var(--text2)', fontSize: 11 }}>ĐVT</th>
                        <th style={{ width: 60, padding: '7px 14px', textAlign: 'left', fontWeight: 600, color: 'var(--text2)', fontSize: 11 }}>Ảnh</th>
                        {!isSubmitted && <th style={{ width: 64 }}></th>}
                      </tr>
                    </thead>
                    <tbody>
                      {m.children.map((c, i) => {
                        const isEditingThis = editingChild?.manhId === m.id && editingChild.childId === c.id
                        const badge = GROUP_BADGE_COLORS[c.group]
                        return (
                          <tr key={c.id} style={{ borderTop: '1px solid var(--border)', background: isEditingThis ? 'var(--bg-e3f2fd)' : undefined }}>
                            <td style={{ textAlign: 'center', color: 'var(--text3)', fontSize: 12, padding: '9px 7px' }}>{i + 1}</td>
                            <td style={{ padding: '9px 14px' }}>
                              <span style={{ fontSize: 11, fontWeight: 700, color: badge.fg, background: badge.bg, borderRadius: 4, padding: '2px 7px', whiteSpace: 'nowrap' }}>
                                {GROUP_LABELS[c.group]}
                              </span>
                            </td>
                            <td style={{ padding: '9px 14px', color: 'var(--text)', fontWeight: 500 }}>
                              {rowLabel(c)}
                              {c.note && <span style={{ color: 'var(--text3)', fontWeight: 400 }}> ({c.note})</span>}
                              {(c.group === 'nutNhua' || c.group === 'vatTuThanhPham') && c.includeInWeaving && (
                                <span style={{ marginLeft: 6, fontSize: 10, fontWeight: 700, color: 'var(--fg-2e7d32)', background: 'var(--bg-e8f5e9)', borderRadius: 4, padding: '1px 6px', whiteSpace: 'nowrap' }}>
                                  ✓ Đi kèm xuất đan
                                </span>
                              )}
                            </td>
                            <td style={{ padding: '9px 14px', color: 'var(--text3)' }}>{c.specs || '—'}</td>
                            <td style={{ padding: '9px 14px', textAlign: 'right', fontFamily: 'monospace', color: 'var(--text3)' }}>
                              {c.group === 'sat' ? (c.cutLengthMm || '—') : c.group === 'vatTuTP' ? (c.piecesPerBar || '—') : '—'}
                            </td>
                            <td style={{ padding: '9px 14px' }}>
                              {(c.group === 'sat' || c.group === 'vatTuTP') && c.processSteps.length > 0 ? (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                                  {c.processSteps.map(step => (
                                    <span key={step} style={{ fontSize: 11, fontWeight: 600, color: 'var(--fg-5e35b1)', background: 'var(--bg-ede7f6)', borderRadius: 4, padding: '2px 6px', whiteSpace: 'nowrap' }}>
                                      {PROCESS_STEP_LABELS[step]}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span style={{ color: 'var(--text3)' }}>—</span>
                              )}
                            </td>
                            <td style={{ padding: '9px 14px', textAlign: 'right', fontFamily: 'monospace', color: 'var(--text)' }}>
                              {isTickedWire(c) && !isSubmitted ? (
                                <input type="number" min={0} step="any" value={c.soLuong} placeholder="Nhập SL"
                                  onChange={e => setChildQty(m.id, c.id, e.target.value)}
                                  style={{ ...inputStyle, width: 84, padding: '4px 6px', textAlign: 'right' }} />
                              ) : (c.soLuong || '—')}
                            </td>
                            <td style={{ padding: '9px 14px', color: 'var(--text3)' }}>{childUnitLabel(c) || '—'}</td>
                            <td style={{ padding: '9px 14px' }}>
                              {rowImage(c) ? (
                                <ZoomableImage url={rowImage(c)} alt={rowLabel(c)} title={rowLabel(c)} height={28} />
                              ) : (
                                <span style={{ color: 'var(--text3)' }}>—</span>
                              )}
                            </td>
                            {!isSubmitted && (
                              <td style={{ textAlign: 'center', padding: '4px', whiteSpace: 'nowrap' }}>
                                <button onClick={() => startEditChild(m.id, c)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text3)', padding: 4 }}>
                                  <Pencil size={13} />
                                </button>
                                <button onClick={() => deleteChild(m.id, c.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text3)', padding: 4 }}>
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

                {/* Add child inline */}
                {addingTo === m.id && (
                  <div style={{ padding: isMobile ? '12px' : '12px 16px', borderTop: m.children.length > 0 ? '1px dashed var(--border)' : 'none' }}>
                    {/* Chọn nhóm vật tư — quyết định materialGroupId lọc MaterialPicker và có hiện
                        Chiều dài cắt hay không (chỉ nhóm Sắt có khái niệm đoạn cắt). */}
                    <div style={{ display: 'flex', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
                      {ADD_CHILD_GROUPS.filter(g => m.needsGo ? g !== 'sat' && g !== 'vatTuTP' : g !== 'go').map(g => (
                        <button key={g}
                          onClick={() => { setChildGroup(g); setChildMaterial(null); setChildSpec(''); setChildCutLengthMm(''); setChildProcessSteps((g === 'sat' || g === 'vatTuTP') ? ['CAT'] : []); setChildPiecesPerBar(''); setChildSoLuong(''); setChildPhotoUrl(''); setChildPhotoFile(null); setChildPhotoPreview(''); setChildIncludeInWeaving(false) }}
                          style={{
                            padding: '5px 12px', borderRadius: 'var(--radius)', cursor: 'pointer', fontSize: 12, fontWeight: 700,
                            border: `1px solid ${childGroup === g ? GROUP_BADGE_COLORS[g].fg : 'var(--border)'}`,
                            background: childGroup === g ? GROUP_BADGE_COLORS[g].bg : 'var(--surface)',
                            color: childGroup === g ? GROUP_BADGE_COLORS[g].fg : 'var(--text2)',
                          }}
                        >{GROUP_LABELS[g]}</button>
                      ))}
                    </div>
                    {childGroup === 'go' && (
                      <>
                        <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                          {(Object.keys(PIECE_MATERIAL_KIND_LABELS) as PieceMaterialKind[]).map(kind => (
                            <button
                              key={kind}
                              type="button"
                              onClick={() => {
                                setChildPieceMaterialKind(kind)
                                setChildMaterial(null)
                                setChildSpec('')
                              }}
                              style={{
                                padding: '5px 12px',
                                borderRadius: 'var(--radius)',
                                cursor: 'pointer',
                                fontSize: 12,
                                fontWeight: 700,
                                border: `1px solid ${childPieceMaterialKind === kind ? 'var(--fg-ef6c00)' : 'var(--border)'}`,
                                background: childPieceMaterialKind === kind ? 'var(--bg-fff3e0)' : 'var(--surface)',
                                color: childPieceMaterialKind === kind ? 'var(--fg-ef6c00)' : 'var(--text2)',
                              }}
                            >
                              {PIECE_MATERIAL_KIND_LABELS[kind]}
                            </button>
                          ))}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text3)', marginBottom: 8 }}>
                          Vải sofa nhiều màu: khai MỖI MÀU 1 dòng. Các màu đó tự thành lựa chọn &quot;Màu vải&quot; Sales chọn theo từng dòng đơn.
                        </div>
                      </>
                    )}
                    <div style={{ display: 'flex', gap: isMobile ? 12 : 25, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                      <div style={isMobile ? { width: '100%' } : { width: 240 }}>
                        <FL>Vật tư (nhóm {GROUP_LABELS[childGroup]})</FL>
                        <MaterialPicker
                          hideCodeInValue
                          value={childMaterial}
                          onSelect={m => { setChildMaterial(m); setChildSpec(m?.spec ?? '') }}
                          materialGroupId={groupIdOf(childGroup)}
                          steelSubGroup={steelSubGroupOf(childGroup)}
                          pieceMaterialKind={childGroup === 'go' ? childPieceMaterialKind : undefined}
                          placeholder={`Chọn ${childGroup === 'go' ? PIECE_MATERIAL_KIND_LABELS[childPieceMaterialKind].toLowerCase() : GROUP_LABELS[childGroup].toLowerCase()}…`}
                        />
                      </div>
                      <div style={fieldW(150)}>
                        <FL>Quy cách</FL>
                        <input placeholder="Theo vật tư đã chọn" value={childSpec}
                          disabled
                          style={specInputStyle} />
                      </div>
                      {childGroup === 'sat' && (
                        <div style={fieldW(120)}>
                          <FL>Chiều dài cắt (mm)</FL>
                          <input type="number" min={1} step={0.1} placeholder="930" value={childCutLengthMm}
                            onChange={e => setChildCutLengthMm(e.target.value)}
                            onKeyDown={e => e.key === 'Enter' && saveChild(m.id)}
                            style={inputStyle} />
                        </div>
                      )}
                      {childGroup === 'vatTuTP' && (
                        <div style={fieldW(120)}>
                          <FL>Số lượng/{childMaterial?.unit || 'đơn vị'}</FL>
                          <input type="number" min={1} step={1} placeholder="12" value={childPiecesPerBar}
                            onChange={e => setChildPiecesPerBar(e.target.value)}
                            onKeyDown={e => e.key === 'Enter' && saveChild(m.id)}
                            style={inputStyle} />
                        </div>
                      )}
                      {(childGroup === 'sat' || childGroup === 'vatTuTP') && (
                        <div style={{ flex: '1 1 auto', minWidth: isMobile ? '100%' : 260 }}>
                          <FL>Công đoạn phôi</FL>
                          <div style={{ display: 'flex', gap: 10, rowGap: 6, paddingTop: 4, flexWrap: 'wrap' }}>
                            {PROCESS_STEPS.map(step => (
                              <label key={step} style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, color: 'var(--text2)', cursor: 'pointer', whiteSpace: 'nowrap' }}>
                                <input type="checkbox" checked={childProcessSteps.includes(step)}
                                  onChange={() => toggleChildProcessStep(step)} />
                                {PROCESS_STEP_LABELS[step]}
                              </label>
                            ))}
                          </div>
                        </div>
                      )}
                      <div style={fieldW(100)}>
                        <FL>{childGroup === 'vatTuTP' ? 'Số lượng/mảnh' : childGroup === 'day' ? 'Số lượng (KG)' : 'Số lượng'}</FL>
                        <input placeholder="0" value={childSoLuong}
                          onChange={e => setChildSoLuong(e.target.value)}
                          onKeyDown={e => e.key === 'Enter' && saveChild(m.id)}
                          style={inputStyle} />
                      </div>
                      <div style={fieldW(160)}>
                        <FL>Ghi chú</FL>
                        <input placeholder="VD: uốn, tán,..." value={childNote}
                          onChange={e => setChildNote(e.target.value)}
                          onKeyDown={e => e.key === 'Enter' && saveChild(m.id)}
                          style={inputStyle} />
                      </div>
                      {(childGroup === 'nutNhua' || childGroup === 'vatTuThanhPham') && (
                        <div>
                          <FL>Xuất đan</FL>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, color: 'var(--text2)', cursor: 'pointer', paddingTop: 4, whiteSpace: 'nowrap' }}>
                            <input type="checkbox" checked={childIncludeInWeaving} onChange={e => setChildIncludeInWeaving(e.target.checked)} />
                            Đan
                          </label>
                        </div>
                      )}
                      {(childGroup === 'day' || childGroup === 'vatTuThanhPham') && (
                        <div>
                          <FL>Hình ảnh</FL>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <label style={{
                              display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 12px',
                              border: '1px solid var(--border)', borderRadius: 'var(--radius)',
                              background: 'var(--surface)', color: 'var(--text2)', cursor: 'pointer',
                              fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap',
                            }}>
                              <Upload size={13} /> Chọn ảnh
                              <input type="file" accept="image/*" hidden onChange={e => onPickChildPhoto(e.target.files?.[0])} />
                            </label>
                            {(childPhotoUrl || childPhotoPreview) && (
                              <a href={childPhotoUrl || childPhotoPreview} target="_blank" rel="noopener noreferrer" title="Bấm để xem ảnh cỡ lớn">
                                {/* eslint-disable-next-line @next/next/no-img-element -- URL Cloudinary/blob động (ảnh vừa chọn/đã upload), không hợp với tối ưu tĩnh của next/image */}
                                <img src={childPhotoUrl || childPhotoPreview} alt={GROUP_LABELS[childGroup]} style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 4, border: '1px solid var(--border)', cursor: 'zoom-in', display: 'block' }} />
                              </a>
                            )}
                            {/* {childPhotoPreview && !childPhotoUrl && (
                              <span style={{ fontSize: 11, color: 'var(--text3)', fontStyle: 'italic' }}>Chưa tải lên - tải khi &quot;Gửi phê duyệt&quot;</span>
                            )} */}
                          </div>
                        </div>
                      )}
                      <div style={{ display: 'flex', gap: 6 }}>
                        {(() => {
                          const childValid = !!childMaterial
                            && (childGroup !== 'sat' || childCutLengthMm.trim() !== '')
                            && (childGroup !== 'vatTuTP' || childPiecesPerBar.trim() !== '')
                          return (
                            <button onClick={() => saveChild(m.id)} disabled={!childValid} style={{
                              padding: '7px 14px', border: 'none', borderRadius: 'var(--radius)',
                              background: childValid ? 'var(--bg-1565c0)' : 'var(--bg-cccccc)',
                              color: '#fff', fontWeight: 600, fontSize: 13,
                              cursor: childValid ? 'pointer' : 'not-allowed',
                            }}>{editingChild?.manhId === m.id ? 'Lưu' : '+ Thêm'}</button>
                          )
                        })()}
                        <button onClick={() => { setAddingTo(null); resetChildForm() }} style={{
                          padding: '7px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius)',
                          background: 'var(--surface)', cursor: 'pointer', fontSize: 13, color: 'var(--text2)',
                        }}>{editingChild?.manhId === m.id ? 'Hủy' : 'Đóng'}</button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}

            {/* Thêm mảnh mới */}
            {!isSubmitted && !showManhForm && manhs.length > 0 && (
              <button onClick={startNewManh} style={{
                display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '10px 16px',
                background: 'var(--surface)', border: '1px dashed var(--border)',
                borderRadius: 'var(--radius-lg)', cursor: 'pointer', color: 'var(--text2)', fontWeight: 600, fontSize: 13,
              }}
                onMouseEnter={e => (e.currentTarget.style.background = 'var(--surface2)')}
                onMouseLeave={e => (e.currentTarget.style.background = 'var(--surface)')}
              >
                <Plus size={15} /> Thêm mảnh mới
              </button>
            )}
          </div>

          <div style={{ marginTop: 16 }}>
            <ReopenDiffTable skuId={selectedBom.id} reopened={findPf(selectedBom.id)?.reopened} branch="MANH" refreshKey={`${findPf(selectedBom.id)?.status}|${findPf(selectedBom.id)?.manhEntryMeta?.enteredAt ?? ''}`} />
          </div>

          {/* Submit bar */}
          {manhs.length > 0 && (
            <div style={{
              marginTop: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10,
              padding: '12px 16px', background: 'var(--surface)',
              border: `1px solid ${
                manhSt === 'approved' && !isAdmin ? 'var(--fg-a5d6a7)'
                : manhSt === 'pending' && !isAdmin ? 'var(--fg-ffe082)'
                : 'var(--border)'
              }`,
              borderRadius: 'var(--radius-lg)',
            }}>
              {manhPhase === 'approvedInRevision' && !isAdmin ? (
                <>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: '1 1 220px', minWidth: 0 }}>
                    <span style={{ fontSize: 13, color: 'var(--fg-2e7d32)', fontWeight: 600 }}>✓ Nhánh này đã duyệt — mã đang sửa lại nhánh khác, chưa gửi Sếp</span>
                    <span style={{ fontSize: 12, color: 'var(--text2)' }}>Lệnh và bán hàng vẫn dùng định mức đang chạy tới khi Sếp duyệt.</span>
                  </div>
                  {reopenError && <span style={{ fontSize: 12, color: 'var(--fg-c62828)', flex: '1 1 100%' }}>{reopenError}</span>}
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button onClick={() => setSelectedBom(null)} style={buttonStyle('secondary', 'md')}>Quay lại danh sách</button>
                    <button onClick={() => reopenManh(selectedBom.id)} disabled={reopenBusy}
                      style={buttonStyle('primary', 'md', reopenBusy)}>{reopenBusy ? 'Đang mở...' : 'Mở lại để sửa'}</button>
                    <button onClick={() => cancelReopen(selectedBom.id)} disabled={reopenBusy}
                      style={{ ...buttonStyle('ghost', 'md', reopenBusy), color: 'var(--fg-c62828)' }}>Huỷ sửa lại</button>
                  </div>
                </>
              ) : isWaitingBoss(manhPhase) && !isAdmin ? (
                <>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: '1 1 220px', minWidth: 0 }}>
                    <span style={{ fontSize: 13, color: 'var(--fg-e65100)', fontWeight: 600 }}>
                      {manhPhase === 'waitingBossRevision' ? '⏳ Chờ Sếp duyệt bản sửa' : '⏳ Chờ Sếp duyệt'}
                    </span>
                    {manhPhase === 'waitingBossRevision' && (
                      <span style={{ fontSize: 12, color: 'var(--text2)' }}>Lệnh và bán hàng vẫn dùng định mức đang chạy tới khi Sếp duyệt.</span>
                    )}
                  </div>
                  {reopenError && <span style={{ fontSize: 12, color: 'var(--fg-c62828)', flex: '1 1 100%' }}>{reopenError}</span>}
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button onClick={() => setSelectedBom(null)} style={buttonStyle('secondary', 'md')}>Quay lại danh sách</button>
                    {manhPhase === 'waitingBossRevision' && (
                      <>
                        <button onClick={() => withdrawManh(selectedBom.id)} disabled={reopenBusy}
                          style={buttonStyle('secondary', 'md', reopenBusy)}>Rút về sửa tiếp</button>
                        <button onClick={() => cancelReopen(selectedBom.id)} disabled={reopenBusy}
                          style={{ ...buttonStyle('ghost', 'md', reopenBusy), color: 'var(--fg-c62828)' }}>Huỷ sửa lại</button>
                      </>
                    )}
                  </div>
                </>
              ) : manhPhase === 'approved' && !isAdmin ? (
                <>
                  <span style={{ fontSize: 13, color: 'var(--fg-2e7d32)', fontWeight: 600 }}>
                    ✓ Đã được duyệt
                  </span>
                  {reopenError && <span style={{ fontSize: 12, color: 'var(--fg-c62828)', flex: '1 1 100%' }}>{reopenError}</span>}
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button onClick={() => setSelectedBom(null)} style={buttonStyle('secondary', 'md')}>Quay lại danh sách</button>
                    <button
                      onClick={() => reopenManh(selectedBom.id)}
                      disabled={reopenBusy}
                      title="Thêm màu dây / sửa định mức mảnh của mã đã duyệt - KHSX và Sếp duyệt lại"
                      style={buttonStyle('primary', 'md', reopenBusy)}
                    >{reopenBusy ? 'Đang mở...' : 'Mở lại để sửa'}</button>
                  </div>
                </>
              ) : manhSt === 'pending' && !isAdmin ? (
                <>
                  <span style={{ fontSize: 13, color: 'var(--fg-e65100)', fontWeight: 600 }}>
                    ⏳ Đã gửi phê duyệt — chờ KHSX duyệt{reopenedOf(selectedBom.id) ? ' (sửa lại mã đã duyệt — định mức cũ vẫn chạy tới khi Sếp duyệt)' : ''}
                  </span>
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
                  {submitManhError && (
                    <span style={{ fontSize: 12, color: 'var(--fg-c62828)', flex: '1 1 100%' }}>{submitManhError}</span>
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
                  {isAdmin && manhSt === 'approved' && findPf(selectedBom.id)?.status === 'APPROVED' && (
                    <span style={{ fontSize: 12, color: 'var(--fg-e65100)', flex: '1 1 100%' }}>
                      ⚠ SKU này đã được duyệt — sửa và gửi sẽ ghi đè trực tiếp, không cần duyệt lại.
                    </span>
                  )}
                  {wiresMissingQty.length > 0 && (
                    <span style={{ fontSize: 12, color: 'var(--fg-b45309)', flex: '1 1 100%' }}>
                      Màu dây {wiresMissingQty.map(wireNameOf).join(', ')} đã tick nhưng chưa nhập số lượng ở mảnh nào - nhập số lượng (hoặc bỏ tick) rồi mới gửi phê duyệt được.
                    </span>
                  )}
                  {unlistedWires.length > 0 && (
                    <span style={{ fontSize: 12, color: 'var(--fg-b45309)', flex: '1 1 100%' }}>
                      Dây {unlistedWires.join(', ')} chưa nằm trong danh sách màu dây của SKU - tick màu đó ở khối &quot;Danh sách màu dây SKU&quot; hoặc xoá dòng dây này, rồi mới gửi phê duyệt được.
                    </span>
                  )}
                  <span style={{ fontSize: 13, color: 'var(--text2)' }}>
                    {manhs.length} mảnh · {totalChildren} dòng vật tư
                  </span>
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
                      onClick={submitManh}
                      disabled={totalChildren === 0 || savingManh || wiresMissingQty.length > 0 || unlistedWires.length > 0}
                      style={{
                        padding: '7px 20px', border: 'none', borderRadius: 'var(--radius)',
                        background: totalChildren > 0 && wiresMissingQty.length === 0 && unlistedWires.length === 0 ? 'var(--bg-1565c0)' : 'var(--bg-cccccc)',
                        color: '#fff', fontWeight: 700, fontSize: 13,
                        cursor: totalChildren > 0 && !savingManh && wiresMissingQty.length === 0 && unlistedWires.length === 0 ? 'pointer' : 'not-allowed',
                        opacity: savingManh ? 0.7 : 1,
                      }}
                    >{savingManh ? 'Đang gửi...' : (manhSt === 'approved' && isAdmin && findPf(selectedBom.id)?.status === 'APPROVED') ? 'Ghi đè định mức →' : 'Gửi phê duyệt →'}</button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* ══ CATALOG VẬT TƯ (Material thật, 5 nhóm — quản lý ở Admin > Vật tư) ══ */}
      {subTab === 'catalog' && (
        <div>
          {/* Tab nhóm vật tư: UnderlineTabs (1 hàng, cuộn ngang trên điện thoại) */}
          <UnderlineTabs ariaLabel="Nhóm vật tư" value={catalogGroup} onChange={(g) => { setCatalogGroup(g); setCatalogSearch('') }}
            items={CHILD_GROUPS.map(g => ({ key: g, label: GROUP_LABELS[g] }))} />
          <div style={{ marginBottom: 16 }}>
            <input
              value={catalogSearch}
              onChange={e => setCatalogSearch(e.target.value)}
              placeholder="Tìm theo mã hoặc tên vật tư…"
              style={{ width: '100%', maxWidth: 320, padding: '7px 10px', fontSize: 13, border: '1px solid var(--border)', borderRadius: 'var(--radius)', background: 'var(--surface)', color: 'var(--text)', outline: 'none' }}
            />
          </div>
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: 'var(--surface2)', borderBottom: '1px solid var(--border)' }}>
                  {['Mã vật tư', 'Tên vật tư', 'Quy cách', 'ĐVT'].map((h, i) => (

                    <th key={i} style={{ padding: '8px 14px', textAlign: 'left', fontWeight: 600, color: 'var(--text2)', fontSize: 12 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {catalogMaterials.filter(s => {
                  const q = catalogSearch.toLowerCase()
                  return s.code.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)
                }).map((s) => (
                  <tr key={s.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '10px 14px', fontWeight: 600 }}>{s.code}</td>
                    <td style={{ padding: '10px 14px', color: 'var(--text)' }}>{s.name}</td>
                    <td style={{ padding: '10px 14px', color: 'var(--text3)' }}>{s.spec || '—'}</td>
                    <td style={{ padding: '10px 14px', color: 'var(--text2)' }}>{s.unit}</td>
                  </tr>
                ))}
                {catalogMaterials.filter(s => {
                  const q = catalogSearch.toLowerCase()
                  return s.code.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)
                }).length === 0 && (
                  <tr>
                    <td colSpan={4} style={{ padding: 40, textAlign: 'center', color: 'var(--text3)', fontSize: 14 }}>
                      {catalogSearch ? 'Không tìm thấy kết quả.' : `Chưa có vật tư nhóm ${GROUP_LABELS[catalogGroup]} nào — thêm ở Admin > Vật tư.`}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {confirmModal}
    </div>
  )
}
