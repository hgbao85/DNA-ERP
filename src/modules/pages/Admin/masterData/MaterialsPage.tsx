'use client'
import { Package } from 'lucide-react'
import { useFetch } from '../../../../hooks/useFetch'
import { useAuth } from '../../../../context/AuthContext'
import { useIsMobile } from '../../../../hooks/useMediaQuery'
import { isCountableUnitIn, useCountableUnits } from '../../../../hooks/useCountableUnits'
import { getMaterials, createMaterial, updateMaterial, deleteMaterial, getMaterialGroups, getWarehouses, getUsers, getStockQuants } from '../../../../services/api'
import { MATERIAL_GROUP_SYSTEM_KEYS } from '../../../../constants/materialGroupSystemKeys'
import AdminEntityPage, { type AdminEntityConfig } from '../shared/AdminEntityPage'
import MaterialsBulkWasteModal from './MaterialsBulkWasteModal'

interface Material {
  id: number
  code: string
  name: string
  unit: string
  spec?: string | null
  materialGroupId?: number | null
  detailKind?: 'PAINT' | 'ACCESSORY' | 'CUSHION' | 'PACKAGING' | null
  /** Nhóm con của Sắt (2026-10-01) - CHỈ có ý nghĩa khi materialGroupId thuộc nhóm systemKey
   *  STEEL_BAR. Xem MaterialsService.resolveSteelSubGroup (BE). */
  steelSubGroup?: 'SOFTWARE' | 'SELF_CALC' | 'FINISHED_COMPONENT' | null
  pieceMaterialKind?: 'WOOD' | 'FABRIC' | 'FOAM' | null
  warehouseId?: string | null
  buyerId?: string | null
  /** CHỈ có ý nghĩa với vật tư nhóm Sắt - ngưỡng hao hụt tối đa khi cắt, gửi xuống solver cắt
   *  sắt. null với mọi nhóm khác - xem MaterialsService.resolveWasteFields (BE). */
  maxCuttingWastePercentage?: number | null
  /** CHỈ có ý nghĩa với vật tư KHÔNG thuộc nhóm Sắt phần mềm - % dự trù cộng thêm vào số lượng
   *  đề xuất mua. null với Sắt phần mềm. */
  purchaseWastePercentage?: number | null
  /** Tri-state (2026-10-10; 22/12 đổi nghĩa ô trống) - ép CÁCH làm tròn khi mua / nhận / xuất. null (để trống) = theo danh sách
   *  "Đơn vị đếm" ở Cấu hình hệ thống (đơn vị trong danh sách thì làm tròn lên, kg/lít/m/mm giữ lẻ); Sắt tự tính luôn ceil nguyên cây/tấm.
   *  true = ép ceil lên nguyên (vd Đinh/Vis/Nút). false = ép GIỮ thập phân (vd Tấm sắt la). */
  purchaseRoundUp?: boolean | null
  /** Số đơn vị trong 1 hộp khi cấp kèm đan (26/12/2026, vd đinh F10: 3358). */
  issuePackQty?: number | null
  /** Xuất dùng chung (28/12/2026): thủ kho xuất theo nhu cầu, không gắn lệnh. */
  sharedIssue?: boolean
  imageUrl?: string | null
  /** Chỉ dùng lúc TẠO MỚI (ghi 1 bút toán OPENING_BALANCE vào StockLedger) - không phải cột
   *  thật trên Material nên không hiện ở bảng, và bị bỏ qua khi sửa vật tư (xem BE update()). */
  openingQty?: number
}

interface MaterialGroup {
  id: number
  name: string
  systemKey: string | null
}

const DETAIL_KIND_OPTIONS = [
  { value: 'PAINT', label: 'Sơn' },
  { value: 'ACCESSORY', label: 'Phụ kiện' },
  { value: 'CUSHION', label: 'Vải nệm' },
  { value: 'PACKAGING', label: 'Bao bì' },
]
const DETAIL_KIND_LABEL: Record<string, string> = { PAINT: 'Sơn', ACCESSORY: 'Phụ kiện', CUSHION: 'Vải nệm', PACKAGING: 'Bao bì' }

// 3 nhóm con của Sắt (2026-10-01) - KHÔNG phải nhóm vật tư ngang hàng (xem comment enum
// SteelSubGroup, schema.prisma BE): Phần mềm (đi qua solver cắt sắt), Tự tính (tỷ lệ cắt cố định,
// vd sắt lá -> Pat), Vật tư thành phẩm (gia công từ nguyên liệu mua, không gắn piece, vd chân nhôm).
const STEEL_SUB_GROUP_OPTIONS = [
  { value: 'SOFTWARE', label: 'Phần mềm (cắt qua phần mềm)' },
  { value: 'SELF_CALC', label: 'Tự tính (tỷ lệ cắt cố định)' },
  { value: 'FINISHED_COMPONENT', label: 'Vật tư thành phẩm' },
]
const STEEL_SUB_GROUP_LABEL: Record<string, string> = {
  SOFTWARE: 'Phần mềm', SELF_CALC: 'Tự tính', FINISHED_COMPONENT: 'Vật tư thành phẩm',
}
const PIECE_MATERIAL_KIND_OPTIONS = [
  { value: 'WOOD', label: 'Gỗ' },
  { value: 'FABRIC', label: 'Vải' },
  { value: 'FOAM', label: 'Mút' },
]
const PIECE_MATERIAL_KIND_LABEL: Record<string, string> = {
  WOOD: 'Gỗ', FABRIC: 'Vải', FOAM: 'Mút',
}

interface Warehouse {
  id: string
  code: string
  name: string
  isVirtual: boolean
}

interface Purchaser {
  id: number
  name: string
  isPurchaser?: boolean
}

interface QuantRow {
  materialId: string | null
  warehouseId: string
  /** Quy cách của bucket tồn (nệm), '' = không quy cách - xem BeStockQuant.spec. */
  spec?: string
  qty: number
  /** Vấn đề #13 audit 26/08 - tồn còn dùng được (đã trừ phần giữ chỗ cắt sắt/chuyển kho), BE tính
   *  sẵn qua getAvailableQty() dùng chung với màn Xuất sắt - xem stock-api.ts. */
  availableQty: number
}

export default function MaterialsPage() {
  const { data: groups } = useFetch<MaterialGroup[]>(getMaterialGroups)
  const groupList = groups ?? []
  // Danh sách đơn vị đếm (Cấu hình hệ thống) - để cột "% hao hụt" hiện kết quả thật khi ô "Làm tròn khi mua" để trống.
  const countableUnits = useCountableUnits()
  const groupName = (id?: number | null) => groupList.find((g) => g.id === id)?.name ?? '—'
  // Sơn/Phụ kiện/Bao bì (trang Định mức chi tiết) dùng chung nhóm "Vật tư khác" (systemKey
  // OTHER) - field "Phân loại" chỉ hiện/bắt buộc khi đang chọn đúng nhóm này (xem
  // MaterialsService.resolveDetailKind bên BE cho ràng buộc tương ứng).
  const otherGroupId = groupList.find((g) => g.systemKey === MATERIAL_GROUP_SYSTEM_KEYS.OTHER)?.id
  const isOtherGroup = (v: Partial<Material>) => otherGroupId != null && String(v.materialGroupId) === String(otherGroupId)
  // % hao hụt mang 2 nghĩa ngược chiều tuỳ nhóm (xem comment field ở Material interface) - field
  // nào hiện phụ thuộc đúng nhóm đang chọn, mirror cách isOtherGroup làm cho detailKind ở trên.
  const steelGroupId = groupList.find((g) => g.systemKey === MATERIAL_GROUP_SYSTEM_KEYS.STEEL_BAR)?.id
  const isSteelGroup = (v: Partial<Material>) => steelGroupId != null && String(v.materialGroupId) === String(steelGroupId)
  // 2026-10-01: trong 3 nhóm con của Sắt, CHỈ "Phần mềm" (mặc định khi chưa chọn) là không có %
  // hao hụt mua - Tự tính/Vật tư thành phẩm vẫn là vật tư MUA về như nhóm thường, mirror
  // MaterialsService.resolveWasteFields's isSoftwareSteel (BE).
  const isSoftwareSteel = (v: Partial<Material>) => isSteelGroup(v) && (v.steelSubGroup ?? 'SOFTWARE') === 'SOFTWARE'
  const { data: warehouses } = useFetch<Warehouse[]>(getWarehouses)
  const warehouseList = warehouses ?? []
  const warehouseName = (id?: string | null) => warehouseList.find((w) => w.id === id)?.name ?? '—'
  // Kho ảo (SUPPLIER/PRODUCTION/SCRAP/OPENING_BALANCE...) chỉ là điểm đối ứng cho bút toán kho,
  // không phải nơi vật tư thật sự nằm - loại khỏi dropdown chọn Kho để tránh gán nhầm.
  const realWarehouseOptions = warehouseList.filter((w) => !w.isVirtual)
  // 20/11 (IT báo): tồn kho ban đầu là 1 bút toán ghi tồn - BE chỉ cho Admin / Giám đốc ghi mọi kho, còn lại chỉ đúng kho mình
  // phụ trách (MaterialsService.assertCanWriteOpeningStock). Ẩn ô với kho khác để không chặn oan cả lần tạo vật tư (vd Quản lý
  // vật tư không gán kho điền ô này thì bị 403 "chưa được gán kho phụ trách").
  const { user } = useAuth()
  const isMobile = useIsMobile()
  const canWriteOpeningAt = (warehouseId: unknown) => {
    if (!user) return false
    if (user.role === 'ADMIN' || user.role === 'BOSS') return true
    const wh = realWarehouseOptions.find((w) => String(w.id) === String(warehouseId))
    return !!wh && !!user.warehouseScope && wh.code === user.warehouseScope
  }
  const { data: users } = useFetch<Purchaser[]>(getUsers)
  const buyerList = (users ?? []).filter((u) => u.isPurchaser)
  const buyerName = (id?: string | null) => buyerList.find((u) => String(u.id) === id)?.name ?? '—'

  // Riêng cho modal "Sửa hao hụt hàng loạt" (toolbarExtra) - AdminEntityPage tự fetch danh sách
  // vật tư cho bảng chính nhưng không lộ ra ngoài cho trang cha dùng lại, nên phải fetch thêm 1
  // lần ở đây (useFetch không cache theo key, gọi getMaterials() 2 lần = 2 request GET riêng -
  // chấp nhận được, bảng chỉ ~100 dòng). Modal không hiện cột % hao hụt nên không cần refetch
  // lại sau khi lưu - chỉ AdminEntityPage.refetch (bảng chính) mới cần.
  const { data: materialsForBulk } = useFetch<Material[]>(getMaterials)

  const { data: quants } = useFetch<QuantRow[]>(getStockQuants)
  // CỘNG DỒN theo key, KHÔNG lấy dòng cuối - vật tư Sắt có thể có NHIỀU dòng stock_quant cho ĐÚNG
  // 1 cặp (kho, vật tư) khi tồn ở nhiều bucket stockLengthMm khác nhau (cây 6m/4m là 2 lô RIÊNG,
  // unique index 3 cột warehouseId+materialId+stockLengthMm - xem fn_sync_stock_quant). API
  // GET /stock-quant không trả field stockLengthMm ra ngoài nên các dòng này trông như trùng key -
  // Map ghi đè dòng cuối (bản cũ) sẽ ÂM THẦM BÁO THIẾU tồn cho vật tư Sắt đa-bucket (bug thật, xác
  // nhận qua SAT-003/SAT-005 có 2 dòng tồn kho tại Kho Phôi Sơn Hàn - xem VatTuDashboardPage.tsx
  // cùng lỗi đã sửa 14/09/2026).
  const quantByMaterialId = new Map<string, { qty: number; availableQty: number }>()
  for (const q of (quants ?? []).filter((q) => q.materialId)) {
    const key = `${q.materialId}:${q.warehouseId}`
    const acc = quantByMaterialId.get(key)
    if (acc) { acc.qty += q.qty; acc.availableQty += q.availableQty }
    else quantByMaterialId.set(key, { qty: q.qty, availableQty: q.availableQty })
  }
  // Tồn tách theo QUY CÁCH của từng (kho, vật tư) - chỉ để hiện dòng chú thích dưới số tổng (nệm cùng màu khác quy cách
  // là các bucket tồn riêng, số tổng ở trên cộng dồn nên dễ gây hiểu nhầm). Bucket cùng quy cách (khác chiều dài) gộp lại.
  const specBreakdownByKey = new Map<string, Map<string, number>>()
  for (const q of (quants ?? []).filter((q) => q.materialId && q.qty !== 0)) {
    const key = `${q.materialId}:${q.warehouseId}`
    const bySpec = specBreakdownByKey.get(key) ?? new Map<string, number>()
    bySpec.set(q.spec ?? '', (bySpec.get(q.spec ?? '') ?? 0) + q.qty)
    specBreakdownByKey.set(key, bySpec)
  }
  /** null khi vật tư không có tồn theo quy cách nào (đa số vật tư) - không hiện thêm gì. */
  const specBreakdownOf = (m: Material): { label: string; qty: number }[] | null => {
    const bySpec = m.warehouseId ? specBreakdownByKey.get(`${m.id}:${m.warehouseId}`) : undefined
    if (!bySpec || ![...bySpec.keys()].some((k) => k !== '')) return null
    return [...bySpec.entries()]
      .sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b, 'vi')))
      .map(([spec, qty]) => ({ label: spec || 'không quy cách', qty }))
  }
  const stockQtyOf = (m: Material): number | null =>
    m.warehouseId ? quantByMaterialId.get(`${m.id}:${m.warehouseId}`)?.qty ?? 0 : null
  const availableQtyOf = (m: Material): number | null =>
    m.warehouseId ? quantByMaterialId.get(`${m.id}:${m.warehouseId}`)?.availableQty ?? 0 : null

  const config: AdminEntityConfig<Material> = {
    title: 'Vật tư',
    icon: <Package size={18} color="var(--fg-3949ab)" />,
    searchFields: ['code', 'name'],
    searchPlaceholder: 'Tìm theo mã hoặc tên vật tư...',
    emptyMessage: 'Chưa có vật tư nào',
    addLabel: 'Thêm vật tư',
    pageSize: 10,
    // Điện thoại: tên làm tiêu đề, "mã · đơn vị · kho" làm dòng phụ, Khả dụng làm số chính góc phải.
    mobileTitle: (m) => m.name || m.code,
    mobileSubtitle: (m) => [m.name ? m.code : '', m.unit, m.warehouseId ? warehouseName(m.warehouseId) : ''].filter(Boolean).join(' · '),
    columns: [
      // D-07 / I-04: cột Tên vật tư rộng tối thiểu 260 px (bảng chia đều từng làm tên gãy 5-6 dòng); mã / đơn vị / số gọn lại.
      // E-01 / H-02: mọi cột khai độ rộng - chữ không còn đè sang cột bên (Quy cách 1 dòng, cắt '…', đủ chuỗi trong title).
      { key: 'code', label: 'Mã vật tư', width: 76, mobile: 'hidden' },
      { key: 'name', label: 'Tên vật tư', width: 150, mobile: 'hidden' },
      { key: 'unit', label: 'Đơn vị', width: 48, mobile: 'hidden' },
      {
        key: 'spec', label: 'Quy cách', width: 96,
        render: (m) => isMobile
          ? <span>{m.spec || '—'}</span>
          : <span style={{ overflowWrap: 'anywhere' }}>{m.spec || '—'}</span>,
      },
      { key: 'materialGroupId', label: 'Nhóm vật tư', width: 90, render: (m) => groupName(m.materialGroupId) },
      { key: 'detailKind', label: 'Phân loại', width: 72, render: (m) => m.detailKind ? DETAIL_KIND_LABEL[m.detailKind] : '—' },
      {
        key: 'steelSubGroup', label: 'Nhóm con Sắt', width: 72,
        render: (m) => isSteelGroup(m) && m.steelSubGroup ? STEEL_SUB_GROUP_LABEL[m.steelSubGroup] : '—',
      },
      {
        key: 'pieceMaterialKind', label: 'Gỗ / Vải / Mút', width: 72,
        render: (m) => m.pieceMaterialKind ? PIECE_MATERIAL_KIND_LABEL[m.pieceMaterialKind] : '—',
      },
      {
        key: 'warehouseId', label: 'Kho', width: 90, mobile: 'hidden',
        render: (m) => <span style={{ overflowWrap: 'anywhere' }}>{warehouseName(m.warehouseId)}{m.sharedIssue && <span style={{ color: 'var(--text2)', fontSize: 11 }}> · xuất dùng chung</span>}</span>,
      },
      {
        // Chỉ đọc - "Sửa nhanh tồn kho" đã chuyển hẳn sang Admin > Quản lý kho (2026-09-14, theo
        // yêu cầu trực tiếp: gộp việc sửa tồn về đúng 1 nơi duy nhất thay vì rải rác 2 màn cùng
        // sửa 1 dữ liệu). Trang này chỉ hiển thị để tham khảo nhanh khi quản lý danh mục vật tư.
        key: 'stockQty', label: 'Tồn kho', align: 'right', width: 80,
        render: (m) => {
          const qty = stockQtyOf(m)
          if (qty == null) return <span style={{ color: 'var(--text3)' }}>—</span>
          const breakdown = specBreakdownOf(m)
          if (isMobile) {
            // Thẻ điện thoại: dòng gộp inline nên trả toàn bộ nội dung inline (không block / div).
            return (
              <span>
                <span style={{ fontWeight: 700, color: qty <= 0 ? 'var(--fg-c62828)' : 'var(--text)' }}>{qty.toLocaleString('vi-VN')}</span>
                {breakdown && <span style={{ fontSize: 11, color: 'var(--text2)' }}> ({breakdown.map((b) => `${b.label}: ${b.qty.toLocaleString('vi-VN')}`).join(', ')})</span>}
              </span>
            )
          }
          return (
            <div>
              <span style={{ fontWeight: 700, color: qty <= 0 ? 'var(--fg-c62828)' : 'var(--text)' }}>{qty.toLocaleString('vi-VN')}</span>
              {breakdown && (
                <div style={{ fontSize: 11, color: 'var(--text2)', lineHeight: 1.4, marginTop: 2 }}>
                  {breakdown.map((b) => (
                    <div key={b.label} style={{ whiteSpace: 'nowrap' }}>{b.label}: {b.qty.toLocaleString('vi-VN')}</div>
                  ))}
                </div>
              )}
            </div>
          )
        },
      },
      {
        // Vấn đề #13 audit 26/08 - "Tồn kho" ở trên là tồn thực tế; cột này là phần CÒN DÙNG
        // ĐƯỢC sau khi trừ giữ chỗ (cắt sắt/chuyển kho nội bộ ACTIVE).
        key: 'availableQty', label: 'Khả dụng', align: 'right', width: 76, mobile: 'aside',
        render: (m) => {
          const qty = availableQtyOf(m)
          if (qty == null) return <span style={{ color: 'var(--text3)' }}>—</span>
          return <span style={{ fontWeight: 700, color: qty <= 0 ? 'var(--fg-c62828)' : 'var(--fg-2563eb)' }}>{qty.toLocaleString('vi-VN')}</span>
        },
      },
      { key: 'buyerId', label: 'Nhân viên mua hàng', width: 90, render: (m) => buyerName(m.buyerId) },
      {
        // % dự trù hao hụt khi MUA. Nhóm Sắt (STEEL_BAR) không có % hao hụt ở đây: ngưỡng hao hụt khi
        // CẮT do KHSX quyết định ở "Tối ưu cắt sắt" (2026-09-30) - nên cột này luôn "—" với Sắt.
        key: 'wastePercentage', label: '% hao hụt', align: 'right', width: 70,
        render: (m) => {
          if (m.purchaseWastePercentage == null) return '—'
          // Ô để trống: theo danh sách đơn vị đếm (đơn vị trong danh sách thì làm tròn lên).
          const roundUpNote = m.purchaseRoundUp === true ? ' · làm tròn'
            : m.purchaseRoundUp === false ? ' · giữ lẻ'
              : isCountableUnitIn(m.unit, countableUnits) ? ' · làm tròn (theo đơn vị)' : ''
          return <span>{m.purchaseWastePercentage}% <span style={{ color: 'var(--text3)', fontSize: 11 }}>· mua{roundUpNote}</span></span>
        },
      },
    ],
    filters: groupList.map((g) => ({ key: String(g.id), label: g.name, predicate: (m: Material) => m.materialGroupId === g.id })),
    // Không validate gì ở form này (theo yêu cầu) - kể cả Mã/Tên/Đơn vị cũng không bắt buộc
    // nữa. Nhóm vật tư để trống thì vật tư đó sẽ vô hình ở mọi picker Spec cho đến khi được
    // gán nhóm sau (ở đây hoặc lúc nhập định mức - xem skus.service.ts bên BE).
    formFields: [
      { name: 'code', label: 'Mã vật tư', type: 'text', placeholder: 'Để trống sẽ tự sinh theo Nhóm vật tư' },
      { name: 'name', label: 'Tên vật tư', type: 'text' },
      { name: 'unit', label: 'Đơn vị tính', type: 'text' },
      // Nệm KHÔNG có quy cách ở danh mục vật tư (2026-10-23): quy cách nệm linh hoạt theo từng SKU, nhập ở Định mức chi tiết.
      { name: 'spec', label: 'Quy cách', type: 'text', placeholder: 'VD: 10x29x0.8', showIf: (v) => v.detailKind !== 'CUSHION' },
      {
        name: 'materialGroupId', label: 'Nhóm vật tư', type: 'select',
        options: groupList.map((g) => ({ value: String(g.id), label: g.name })),
      },
      {
        name: 'detailKind', label: 'Phân loại', type: 'select', required: true,
        showIf: isOtherGroup,
        options: DETAIL_KIND_OPTIONS,
      },
      {
        name: 'steelSubGroup', label: 'Nhóm con Sắt', type: 'select', required: true,
        showIf: isSteelGroup,
        options: STEEL_SUB_GROUP_OPTIONS,
      },
      {
        name: 'pieceMaterialKind', label: 'Gỗ / Vải / Mút', type: 'select',
        showIf: isOtherGroup,
        options: PIECE_MATERIAL_KIND_OPTIONS,
      },
      {
        name: 'warehouseId', label: 'Kho', type: 'select',
        options: realWarehouseOptions.map((w) => ({ value: w.id, label: w.name })),
      },
      {
        name: 'openingQty', label: 'Tồn kho ban đầu', type: 'number',
        placeholder: 'Số lượng đã có sẵn ở Kho vừa chọn (nếu có)',
        // Chỉ ghi nhận lúc TẠO MỚI (v.id == null) — sửa vật tư không chỉnh tồn kho qua field
        // này (BE update() không đọc openingQty). Cần chọn Kho trước.
        // Sắt phần mềm: tồn tính theo chiều dài cây, ô này sẽ ghi vào ô chiều dài 0 - ẩn, thay bằng câu nhắc bên dưới
        // (field ẩn thì AdminEntityPage gửi null, BE bỏ qua openingQty).
        showIf: (v) => v.id == null && !!v.warehouseId && !isSoftwareSteel(v) && canWriteOpeningAt(v.warehouseId),
      },
      {
        name: 'openingQtyScopeHint', label: 'Tồn kho ban đầu', type: 'custom', excludeFromPayload: true,
        showIf: (v) => v.id == null && !!v.warehouseId && !isSoftwareSteel(v) && !canWriteOpeningAt(v.warehouseId),
        Render: () => (
          <div style={{ fontSize: 13, color: 'var(--text3)' }}>
            Bạn không nhập được tồn ban đầu cho kho này. Tạo vật tư xong, nhờ Admin nhập ở Quản trị &gt; Quản lý kho (bấm vào số tồn để sửa).
          </div>
        ),
      },
      {
        name: 'openingQtySteelHint', label: 'Tồn kho ban đầu', type: 'custom', excludeFromPayload: true,
        showIf: (v) => v.id == null && !!v.warehouseId && isSoftwareSteel(v),
        Render: () => (
          <div style={{ fontSize: 13, color: 'var(--text3)' }}>
            Tồn sắt do Admin nhập ở Quản trị &gt; Quản lý kho (bấm vào số tồn để sửa, chọn chiều dài cây).
          </div>
        ),
      },
      {
        name: 'buyerId', label: 'Nhân viên mua hàng', type: 'select',
        options: buyerList.map((u) => ({ value: String(u.id), label: u.name })),
      },
      // % dự trù hao hụt khi mua - ẨN với nhóm con "Phần mềm" của Sắt (2026-09-30: ngưỡng hao hụt
      // khi cắt do KHSX quyết ở "Tối ưu cắt sắt", Admin không đặt riêng theo vật tư). Tự tính/Vật
      // tư thành phẩm vẫn nhập được như nhóm thường (2026-10-01).
      {
        name: 'purchaseWastePercentage', label: '% dự trù hao hụt khi mua', type: 'number',
        showIf: (v) => !isSoftwareSteel(v),
        placeholder: 'Để trống nếu vật tư không có hao hụt',
      },
      // Tri-state (2026-10-10) - 3 lựa chọn rõ nghĩa hơn checkbox 2 trạng thái, vì field này ÉP
      // CÁCH làm tròn theo CẢ 2 CHIỀU. 22/12: để trống (chọn "— Không —") = theo danh sách đơn vị đếm ở Cấu hình hệ thống.
      {
        name: 'purchaseRoundUp', label: 'Làm tròn khi mua (để trống = theo danh sách đơn vị đếm)', type: 'select',
        emptyOptionLabel: '— Theo danh sách đơn vị đếm —',
        showIf: (v) => !isSoftwareSteel(v),
        options: [
          { value: 'true', label: 'Ép làm tròn LÊN số nguyên (đơn vị chưa có trong danh sách đếm)' },
          { value: 'false', label: 'Ép GIỮ số thập phân (vd Tấm sắt la)' },
        ],
      },
      {
        name: 'issuePackQty', label: 'Số lượng mỗi hộp (cấp kèm đan theo hộp)', type: 'number',
        showIf: (v) => !isSoftwareSteel(v),
        placeholder: 'Vd đinh F10: 3358. Để trống nếu không cấp theo hộp',
      },
      {
        name: 'sharedIssue', label: 'Cách xuất kho', type: 'select',
        emptyOptionLabel: 'Theo lệnh sản xuất',
        showIf: (v) => !isSteelGroup(v),
        options: [{ value: 'true', label: 'Dùng chung, không gắn lệnh (vd bánh đá, màng PE, băng keo)' }],
      },
      { name: 'imageUrl', label: 'Ảnh vật tư', type: 'image' },
    ],
    deleteConfirm: (m) => ({
      title: 'Xóa vật tư',
      message: `Xóa vật tư "${m.name}" (${m.code})? Hành động này không thể hoàn tác.`,
    }),
    bulkDelete: { label: (m) => `${m.code} — ${m.name}` },
    // Chặn lưu nếu chưa tải được danh sách nhóm vật tư - nếu không, isSteelGroup/isOtherGroup
    // đều trả false (groupList rỗng) -> CẢ 2 field hao hụt lẫn detailKind bị showIf ẩn hết ->
    // form gửi null cho toàn bộ, xoá sạch ngưỡng Sếp đã đặt ở bất kỳ vật tư nào bị sửa lúc đó.
    guardSave: () => (groups == null ? 'Chưa tải được danh sách Nhóm vật tư - thử lại' : undefined),
    api: {
      list: getMaterials,
      create: (data) => createMaterial(data),
      update: (id, data) => updateMaterial(id, data),
      remove: (id) => deleteMaterial(id),
    },
    toolbarExtra: ({ refetch }) => (
      <MaterialsBulkWasteModal
        materials={materialsForBulk ?? []}
        groups={groupList}
        onDone={() => {
          void refetch()
        }}
      />
    ),
  }

  return <AdminEntityPage config={config} />
}
