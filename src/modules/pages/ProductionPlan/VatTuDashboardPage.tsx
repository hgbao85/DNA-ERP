'use client'
import { useMemo, useRef, useState } from 'react'

import { format } from 'date-fns'
import { Search, X } from 'lucide-react'
import { useFetch } from '../../../hooks/useFetch'
import * as api from '../../../services/api'
import type { BeMaterial } from '../../../services/materials-api'
import type { BeWarehouse } from '../../../services/warehouses-api'
import type { BeStockQuant } from '../../../services/stock-api'
import { fmtQty as fmtQtyVi } from '../../../utils/numberFormat'
import { tableScrollBox, stickyHeaderRow } from '../../../styles/table'
import Pagination from '../../../components/Pagination'
import MobileListCards from '../../../components/MobileListCards'
import { warehouseFamilyOf } from '../../../utils/warehouseFamily'
import { inWarehouseCatalog } from '../../../utils/warehouseKinds'
import { useIsMobile } from '../../../hooks/useMediaQuery'
import LoadingState from '../../../components/LoadingState'
import LoadErrorState from '../../../components/LoadErrorState'
import EmptyState from '../../../components/EmptyState'
import { BossPageHeader, Chip, Segmented } from '../Boss/bossUi'
import { useRealtimeRefetch } from '../../../realtime/hooks'
import { ghiChuKhoKhac, nhomTonTheoVatTu, tonMoiKhoThat } from './vatTuStock'

// Chưa có dòng tồn kho = tồn 0 - hiện "0" như màn chi tiết kho (2026-10-20, changelog BE 10-08 mục 53; trước hiện "—" nên 2 màn
// cùng vật tư ra 2 ký hiệu khác nhau). Số kiểu Việt, giữ tối đa 3 số lẻ như cũ.
const fmtQty = (n: number | null | undefined) => fmtQtyVi(n ?? 0, 3)

const UNGROUPED = '__ungrouped__'

function groupKeyOf(m: BeMaterial): string {
  return m.materialGroupId != null ? String(m.materialGroupId) : UNGROUPED
}

/** 1 dòng hiển thị trên bảng - thường = 1 vật tư, nhưng ở kho phôi-sơn-hàn (showLengthColumn) có
 *  thể tách thành NHIỀU dòng cho ĐÚNG 1 vật tư (1 dòng/bucket chiều dài còn tồn thật). */
interface DisplayRow {
  key: string
  material: BeMaterial
  stockLengthMm: number | null
  /** Quy cách của bucket tồn (nệm), '' = không quy cách - cùng vật tư khác quy cách là các dòng RIÊNG. */
  spec: string
  qty: number | null
  availableQty: number | null
  /** Xem không theo kho: phần tồn nằm ở kho thật khác kho nhà (đã cộng vào qty) - để ghi chú "gồm … ở …". */
  khoKhac?: { name: string; qty: number }[]
}

interface Props {
  /** Mã kho CHÍNH XÁC (Warehouse.code, vd 'phoi-son-han', 'thanh-pham-1788485485362') đang xem —
   *  dùng để tra TỒN KHO (StockQuant) đúng 1 instance cụ thể, vì các kho cùng "họ" hoạt động độc
   *  lập, số liệu KHÔNG gộp vào nhau. Bỏ trống = xem toàn bộ mọi kho (Boss/Tổng kho). */
  warehouseCode?: string
}

const MOBILE_PAGE_SIZE = 30

/** "Tổng hợp vật tư" — liệt kê thẳng danh mục Vật tư (Material, tạo ở Admin > Vật tư) kèm tồn
 *  kho thật (StockQuant), KHÔNG suy ra từ hoạt động sản xuất/xuất-nhập như bản trước.
 *
 * 2 khái niệm KHÁC NHAU, đừng gộp làm 1 (đúng pattern QLSX "Chọn kho thành phẩm" lúc duyệt lệnh SX
 * + PackagingIssuesService đang dùng - warehouseFamilyOf() định tuyến phạm vi, KHÔNG gộp số):
 * - DANH MỤC vật tư nào dùng được ở đây: Material.warehouseId hầu như luôn trỏ về kho GỐC của 1
 *   họ (Admin cấu hình 1 lần, không đổi theo instance) - nên phải so khớp theo HỌ kho
 *   (warehouseFamilyOf) để "Kho thành phẩm 2" thấy ĐÚNG danh mục vật tư như "Kho thành phẩm" gốc.
 * - SỐ LƯỢNG tồn kho: StockQuant tách riêng theo ĐÚNG 1 warehouseId cụ thể (instance thật ghi
 *   nhận khi xuất/nhập) - so khớp tuyệt đối, không gộp theo họ. */
export default function VatTuDashboardPage({ warehouseCode }: Props = {}) {
  const { data: warehouses, error: warehousesError, refetch: refetchWarehouses } = useFetch<BeWarehouse[]>(() => api.getWarehouses(), [])
  const warehousesLoaded = warehouses != null
  const currentWarehouse = warehouseCode ? (warehouses ?? []).find(w => w.code === warehouseCode) ?? null : null

  const { data: materials, isLoading: materialsLoading, error: materialsError, refetch: refetchMaterials } = useFetch<BeMaterial[]>(() => api.getMaterials(), [])

  // Chỉ tra tồn kho ĐÚNG kho đang xem (không gộp theo họ) — bỏ trống = lấy hết mọi kho (view Boss).
  const quantScopeId = currentWarehouse?.id
  const { data: quants, isLoading: quantsLoading, error: quantsError, refetch: refetchQuants } = useFetch<BeStockQuant[]>(
    () => api.getStockQuants(quantScopeId ? { warehouseId: quantScopeId } : undefined),
    [quantScopeId],
  )
  // Realtime: tồn kho đổi (nhập/xuất/chuyển/điều chỉnh) -> làm mới số liệu dashboard.
  useRealtimeRefetch(['stock'], refetchQuants)
  // Khoá GHÉP (materialId:warehouseId), KHÔNG chỉ materialId - GET /stock-quant không scope trả
  // về MỌI dòng (materialId, warehouseId) từng có phát sinh, kể cả các kho ẢO đối ứng bút toán kép
  // (SUPPLIER/PRODUCTION/SCRAP - luôn âm vì hàng luôn CHẢY RA khỏi kho ảo). Khoá đơn theo
  // materialId sẽ bị 1 trong các dòng ảo đó ghi đè ngẫu nhiên lên dòng tồn kho thật (bug thật đã
  // gặp: Boss/KHSX/QLSX xem không-scope thấy "Tồn kho" âm) - cùng pattern composite key
  // MaterialsPage.tsx (Admin > Vật tư) đã dùng cho quantByMaterialId ở đó.
  //
  // PHẢI CỘNG DỒN (không phải lấy dòng cuối) - vật tư Sắt có thể có NHIỀU dòng stock_quant cho
  // ĐÚNG 1 cặp (warehouseId, materialId) khi tồn tại ở nhiều bucket stockLengthMm khác nhau (cây
  // 6m và cây 4m là 2 lô RIÊNG, xem migration 20260829072018_stock_length_bucket + trigger
  // fn_sync_stock_quant ON CONFLICT ("warehouseId","materialId","stockLengthMm")) - nhưng
  // StockQuantResponseDto KHÔNG trả field stockLengthMm ra ngoài, nên GET /stock-quant trông như
  // "2 dòng trùng key" chứ không lộ ra là 2 bucket khác nhau. Nếu chỉ lấy dòng cuối (như
  // MaterialsPage.tsx Admin đang làm - CÙNG lỗi, chưa sửa ở đó) sẽ ÂM THẦM BÁO THIẾU tồn kho thật
  // cho mọi vật tư Sắt có ≥2 chiều dài cây tồn kho cùng lúc.
  const quantByKey = useMemo(() => {
    const map = new Map<string, { qty: number; availableQty: number }>()
    for (const q of quants ?? []) {
      const key = `${q.materialId}:${q.warehouseId}`
      const acc = map.get(key)
      if (acc) { acc.qty += q.qty; acc.availableQty += q.availableQty }
      else map.set(key, { qty: q.qty, availableQty: q.availableQty })
    }
    return map
  }, [quants])
  // Kho để tra tồn cho 1 dòng vật tư: đang xem 1 instance cụ thể thì luôn tra ĐÚNG instance đó
  // (khớp cách StockQuant được fetch ở trên); xem không-scope (Boss) thì tra đúng kho NHÀ của
  // chính vật tư đó (m.warehouseId, cột "Kho" đang hiện trên dòng).
  //
  // 02/12/2026: xem không-scope (Boss/KHSX/QLSX) thì CỘNG MỌI KHO THẬT (bỏ kho ảo), không chỉ kho nhà - phần đã
  // chuyển sang kho khác (sắt sang kho Phôi xưởng làm lệnh, hàng sang Kho thành phẩm…) trước đây bị bỏ sót, màn
  // báo 0 trong khi hàng vẫn còn. Chưa tải xong danh sách kho thì tạm tra kho nhà như cũ.
  const tonTheoVatTu = useMemo(() => {
    if (currentWarehouse || !warehouses) return null
    const khoThat = new Set(warehouses.filter(w => !w.isVirtual).map(w => String(w.id)))
    return nhomTonTheoVatTu(quantByKey, khoThat)
  }, [currentWarehouse, warehouses, quantByKey])
  const tenKho = useMemo(() => new Map((warehouses ?? []).map(w => [String(w.id), w.name])), [warehouses])
  const quantFor = (m: BeMaterial): { qty: number; availableQty: number; khoKhac?: { name: string; qty: number }[] } | undefined => {
    if (tonTheoVatTu) {
      const ton = tonMoiKhoThat(tonTheoVatTu.get(String(m.id)), m.warehouseId != null ? String(m.warehouseId) : null)
      if (!ton) return undefined
      return { ...ton, khoKhac: ton.khoKhac.map(k => ({ name: tenKho.get(k.warehouseId) ?? 'kho khác', qty: k.qty })) }
    }
    const wId = currentWarehouse ? currentWarehouse.id : m.warehouseId
    return wId ? quantByKey.get(`${m.id}:${wId}`) : undefined
  }

  // Cột "Chiều dài" CHỈ hiện ở đúng họ kho phôi-sơn-hàn (nơi vật tư Sắt bán theo chiều dài cây
  // "sống" - họ kho khác không có vật tư Sắt nào) - cùng quyết định đã áp dụng cho
  // MfgWarehousesPage.tsx (Quản lý kho) 14/09/2026.
  const showLengthColumn = !!warehouseCode && warehouseFamilyOf(warehouseCode) === 'phoi-son-han'
  // Dòng thô theo materialId (CHƯA cộng dồn) - chỉ dùng khi showLengthColumn để tách 1 dòng/bucket.
  // `quants` đã được fetch ĐÚNG scope currentWarehouse.id ở trên nên không cần lọc lại warehouseId.
  const bucketsByMaterialId = useMemo(() => {
    const map = new Map<string, BeStockQuant[]>()
    for (const q of quants ?? []) {
      if (!q.materialId) continue
      const arr = map.get(q.materialId)
      if (arr) arr.push(q); else map.set(q.materialId, [q])
    }
    return map
  }, [quants])

  // Danh mục vật tư của 1 kho = HỢP của 2 tập (không phải chỉ lọc theo HỌ kho như bản đầu):
  // (a) catalog cùng HỌ kho (Material.warehouseCode) - để vẫn thấy vật tư "thuộc về" kho này dù
  //     chưa hề nhập hàng (tồn = 0).
  // (b) bất kỳ vật tư nào ĐANG THỰC SỰ có StockQuant tại ĐÚNG kho instance này, dù catalog gốc
  //     thuộc họ khác - đây là trường hợp THẬT của chuỗi chuyển kho nội bộ (phôi-sơn-hàn ->
  //     vật-tư-TP -> thành-phẩm): 1 vật tư (vd nhóm "Vật tư thành phẩm") có thể có Material.
  //     warehouseId trỏ về kho gốc phôi-sơn-hàn, nhưng sau khi WarehouseTransfer được xác nhận,
  //     tồn kho THẬT của nó đã nằm ở kho thành-phẩm - nếu chỉ lọc theo họ, vật tư đó "vô hình"
  //     đúng ở kho đang thực sự giữ nó. Phát hiện qua test sống 14/09 (chuyển 100kg DAY-002 sang
  //     Kho thành phẩm, không hiện trong danh sách dù StockQuant đã có dòng thật).
  //
  // (b) chỉ tính khi CÒN TỒN THẬT (qty > 0) - vật tư "khách" (catalog gốc thuộc họ khác) chỉ nên
  // hiện khi đang thực sự có mặt; hết sạch (chuyển đi tiếp/dùng hết) thì biến mất khỏi danh sách
  // của kho này, không để lại dòng "0" rác (khác hẳn vật tư CHÍNH CHỦ ở (a), luôn hiện kể cả 0 vì
  // đó là danh mục thường trực của kho). fn_sync_stock_quant() (DB trigger) không bao giờ xoá dòng
  // stock_quant, chỉ cộng/trừ qty - nên phải tự lọc qty > 0 ở đây, không thể dựa vào "còn dòng hay
  // không" để suy ra "còn hàng hay không".
  const materialsInScope = useMemo(() => {
    const all = materials ?? []
    if (!warehouseCode) return all
    const family = warehouseFamilyOf(warehouseCode)
    if (!family) return []
    // Đợt 7: kho Phôi/Hàn/Sơn mỗi kho 1 danh mục theo loại kho (inWarehouseCatalog), các nhóm khác như cũ.
    const byFamily = all.filter(m => inWarehouseCatalog(warehouseCode, m.warehouseCode))
    if (!currentWarehouse) return byFamily
    const alreadyIncluded = new Set(byFamily.map(m => String(m.id)))
    const materialById = new Map(all.map(m => [String(m.id), m]))
    // Đọc materialId + tổng qty ĐÃ CỘNG DỒN qua quantByKey (không lọc trực tiếp trên `quants` thô)
    // - 1 vật tư Sắt có thể có nhiều dòng stock_quant tại đúng kho này (nhiều bucket
    // stockLengthMm), lọc thô sẽ vừa tính sai ngưỡng ">0" (mỗi dòng riêng có thể ít nhưng tổng lại
    // nhiều, hoặc ngược lại) vừa tạo TRÙNG DÒNG cho cùng 1 vật tư trong danh sách.
    const suffix = `:${currentWarehouse.id}`
    const extraFromTransfers = Array.from(quantByKey.entries())
      .filter(([key, acc]) => key.endsWith(suffix) && acc.qty > 0)
      .map(([key]) => key.slice(0, -suffix.length))
      .filter(materialId => materialId !== 'null' && !alreadyIncluded.has(materialId))
      .map(materialId => materialById.get(materialId))
      .filter((m): m is BeMaterial => m != null)
    return [...byFamily, ...extraFromTransfers]
  }, [materials, warehouseCode, currentWarehouse, quantByKey])

  // Tab lọc theo Nhóm vật tư — lấy động từ chính vật tư đang có (materialGroupName BE trả sẵn),
  // không hard-code danh sách nhóm cố định.
  const groupTabs = useMemo(() => {
    const seen = new Map<string, string>()
    for (const m of materialsInScope) {
      const key = groupKeyOf(m)
      if (!seen.has(key)) seen.set(key, m.materialGroupName ?? 'Chưa phân nhóm')
    }
    return Array.from(seen.entries())
      .map(([key, label]) => ({ key, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'vi'))
  }, [materialsInScope])

  const [filterGroup, setFilterGroup] = useState('all')
  const [q, setQ] = useState('')
  const [selected, setSelected] = useState<DisplayRow | null>(null)
  const isMobile = useIsMobile()
  const [page, setPage] = useState(1)
  const listTopRef = useRef<HTMLDivElement>(null)

  const filtered = materialsInScope.filter(m => {
    const matchGroup = filterGroup === 'all' || groupKeyOf(m) === filterGroup
    const kw = q.trim().toLowerCase()
    const matchQ = !kw ||
      m.name.toLowerCase().includes(kw) ||
      m.code.toLowerCase().includes(kw) ||
      (m.spec ?? '').toLowerCase().includes(kw)
    return matchGroup && matchQ
  })

  // 1 dòng/vật tư (bản thường) hoặc 1 dòng/bucket chiều dài còn tồn thật (showLengthColumn) -
  // xem giải thích ở JSDoc DisplayRow.
  const displayRows = useMemo((): DisplayRow[] => {
    if (!showLengthColumn) {
      return filtered.flatMap((m): DisplayRow[] => {
        // Nệm khác quy cách là các bucket tồn RIÊNG (2026-10-23): đang xem 1 kho cụ thể và vật tư có tồn ở ít nhất
        // 1 bucket CÓ quy cách thì tách 1 dòng/quy cách (gộp các bucket cùng quy cách) thay vì 1 số tổng gây hiểu nhầm.
        const live = currentWarehouse ? (bucketsByMaterialId.get(String(m.id)) ?? []).filter(b => b.qty !== 0) : []
        if (live.some(b => b.spec)) {
          const bySpec = new Map<string, { qty: number; availableQty: number }>()
          for (const b of live) {
            const acc = bySpec.get(b.spec)
            if (acc) { acc.qty += b.qty; acc.availableQty += b.availableQty }
            else bySpec.set(b.spec, { qty: b.qty, availableQty: b.availableQty })
          }
          return [...bySpec.entries()]
            .sort(([a], [b]) => a.localeCompare(b, 'vi'))
            .map(([spec, v]) => ({ key: `${m.id}-spec-${spec}`, material: m, stockLengthMm: null, spec, qty: v.qty, availableQty: v.availableQty }))
        }
        const quant = quantFor(m)
        return [{ key: String(m.id), material: m, stockLengthMm: null, spec: '', qty: quant?.qty ?? null, availableQty: quant?.availableQty ?? null, khoKhac: quant?.khoKhac }]
      })
    }
    const rows: DisplayRow[] = []
    for (const m of filtered) {
      const buckets = (bucketsByMaterialId.get(String(m.id)) ?? []).filter(b => b.qty !== 0)
      if (buckets.length === 0) {
        // "buckets.length === 0" gộp 2 trường hợp KHÁC NHAU - phải tra lại quantFor() (tổng đã
        // cộng dồn, xem mục 9) để không mất phân biệt "—" (chưa từng phát sinh giao dịch nào) vs
        // "0" (đã từng mua/dùng, các bucket còn lại đều về đúng 0 - dòng stock_quant vẫn tồn tại
        // mãi mãi vì trigger DB không bao giờ xoá, chỉ trừ về 0). Trước đây hard-code null ở đây
        // khiến 1 vật tư Sắt đã hết sạch tồn (từng có giao dịch) hiện nhầm thành "—" giống hệt vật
        // tư chưa hề nhập hàng lần nào - phát hiện khi user hỏi "dùng hết thì mất hay hiện 0".
        const quant = quantFor(m)
        rows.push({ key: String(m.id), material: m, stockLengthMm: null, spec: '', qty: quant?.qty ?? null, availableQty: quant?.availableQty ?? null })
      } else {
        for (const b of buckets) {
          rows.push({ key: `${m.id}-${b.stockLengthMm}`, material: m, stockLengthMm: b.stockLengthMm || null, spec: '', qty: b.qty, availableQty: b.availableQty })
        }
      }
    }
    return rows
    // eslint-disable-next-line react-hooks/exhaustive-deps -- quantFor đóng theo currentWarehouse/quantByKey, đã nằm trong deps riêng
  }, [filtered, showLengthColumn, bucketsByMaterialId])

  // 28/12/2026: điện thoại chia trang - trước vẽ một lúc hơn 400 thẻ. Máy tính giữ bảng cuộn một mạch.
  const mobilePage = Math.min(page, Math.max(1, Math.ceil(displayRows.length / MOBILE_PAGE_SIZE)))
  const mobileRows = displayRows.slice((mobilePage - 1) * MOBILE_PAGE_SIZE, mobilePage * MOBILE_PAGE_SIZE)

  // 26/12/2026: đang xem 1 kho mà tải danh sách kho lỗi thì báo lỗi, không quay "Đang tải" mãi.
  const warehousesFailed = !!warehouseCode && !warehousesLoaded ? warehousesError : null
  // 26/12/2026: số tồn chưa về / lỗi cũng báo như vậy - không được hiện như "chưa từng nhập hàng".
  // Tải lại ngầm mà lỗi thì giữ bảng đang xem.
  const materialsFailed = !materials && materialsError
  const quantsFailed = !quants && quantsError
  const loadError = warehousesFailed || materialsFailed || quantsFailed
  const isLoading = !loadError && (materialsLoading || quantsLoading || (!!warehouseCode && !warehousesLoaded))
  // Cột "Chiều dài" chỉ hiện khi có ít nhất 1 dòng có chiều dài (rà giao diện 11/12/2026) - kho chưa có sắt cây thì khỏi chiếm chỗ.
  const hienCotDai = showLengthColumn && displayRows.some(r => !!r.stockLengthMm)
  // Đang lọc 1 nhóm thì cột Nhóm vật tư giống hệt ở mọi dòng -> ẩn (rà giao diện 14/12/2026, B-51).
  const hienCotNhom = true
  const colCount = (warehouseCode ? 6 : 7) + (hienCotDai ? 1 : 0) - (hienCotNhom ? 0 : 1)
  // Số 0 (kể cả vật tư chưa có dòng tồn) màu xám; số dương = màu chữ thường; đỏ chỉ cho số âm (rà giao diện 11/12, gói 5).
  const availColor = (n: number | null | undefined) => (n == null || n === 0 ? 'var(--text3)' : n < 0 ? 'var(--fg-c62828)' : 'var(--text)')

  return (
    <div>
      <BossPageHeader
        title="Tổng hợp vật tư"
        // Chưa có dữ liệu thì không ghi "Tổng số 0".
        subtitle={isLoading || loadError ? undefined : `${currentWarehouse ? `Kho: ${currentWarehouse.name} · ` : ''}Tổng số ${materialsInScope.length} vật tư`}
      />

      <div style={{ display: 'flex', gap: 12, alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, flexWrap: 'wrap' }}>
        <Segmented<string>
            ariaLabel="Lọc theo nhóm vật tư"
            items={[{ key: 'all', label: 'Tất cả' }, ...groupTabs.map(g => ({ key: g.key, label: g.label }))]}
            value={filterGroup}
            onChange={v => { setFilterGroup(v); setPage(1) }}
          />
        <div style={{ position: 'relative', width: isMobile ? '100%' : 280 }}>
          <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text3)', pointerEvents: 'none' }} />
          <input
            value={q}
            onChange={e => { setQ(e.target.value); setPage(1) }}
            placeholder="Tìm tên hoặc mã vật tư…"
            style={{ width: '100%', height: 36, padding: '0 12px 0 32px', border: '1px solid var(--border)', borderRadius: 'var(--radius)', fontSize: 13, background: 'var(--surface)', color: 'var(--text)', boxSizing: 'border-box', outline: 'none' }}
          />
        </div>
      </div>

      {isLoading ? (
        <LoadingState />
      ) : loadError ? (
        <LoadErrorState error={loadError} onRetry={() => { if (warehousesFailed) refetchWarehouses(); if (materialsFailed) refetchMaterials(); if (quantsFailed) refetchQuants() }} />
      ) : warehouseCode && !currentWarehouse ? (
        <EmptyState message={`Không xác định được kho "${warehouseCode}"`} />
      ) : isMobile ? (
        // Điện thoại: thẻ thay bảng - chạm thẻ mở cùng khung chi tiết như bấm dòng bảng.
        <div ref={listTopRef}>
        <MobileListCards
          emptyText={q.trim() || filterGroup !== 'all' ? 'Không tìm thấy vật tư phù hợp' : 'Không có vật tư nào'}
          metaInline
          items={mobileRows.map(row => {
            const m = row.material
            const note = ghiChuKhoKhac(row.khoKhac)
            return {
              key: row.key,
              onClick: () => setSelected(row),
              title: m.name,
              subtitle: [m.code, row.spec || m.spec].filter(Boolean).join(' · ') + (showLengthColumn && row.stockLengthMm ? ` · ${row.stockLengthMm.toLocaleString('vi-VN')} mm` : ''),
              badge: <Chip tone="neutral">{m.materialGroupName ?? 'Chưa phân nhóm'}</Chip>,
              aside: (
                <>
                  <span style={{ color: row.qty ? undefined : 'var(--text3)' }}>
                    {fmtQty(row.qty)}{m.unit ? <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text2)' }}> {m.unit}</span> : null}
                  </span>
                  <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--text2)', marginTop: 2 }}>
                    Khả dụng <b style={{ color: availColor(row.availableQty) }}>{fmtQty(row.availableQty)}</b>
                  </div>
                </>
              ),
              asideLabel: 'Tồn',
              meta: [
                { label: 'Kho', value: !warehouseCode ? m.warehouseName : null },
              ],
              footer: note ? <div title={note.title} style={{ fontSize: 12, color: 'var(--text2)', wordBreak: 'break-word' }}>Tồn {note.text}</div> : undefined,
            }
          })}
        />
        <Pagination page={mobilePage} pageSize={MOBILE_PAGE_SIZE} total={displayRows.length}
          onPageChange={p => { setPage(p); listTopRef.current?.scrollIntoView({ block: 'start' }) }} />
        </div>
      ) : (
        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, ...tableScrollBox }}>
          {/* 2026-10-20 (changelog BE 10-08 mục 50/51): các cột phụ từng chiếm cố định 700px nên ở màn ~1024px cột "Tên
              vật tư" (cột quan trọng nhất, không đặt độ rộng) chỉ còn 80px ("Sơn E…") và cột "Khả dụng" bị cắt. Thu hẹp
              cột phụ để tên vật tư luôn còn ≥ ~150px ở khung 750px. */}
          <table style={{ width: '100%', minWidth: 800, borderCollapse: 'collapse', fontSize: 13, tableLayout: 'fixed' }}>
            <colgroup>
              <col style={{ width: 116 }} />
              <col />
              <col style={{ width: 170 }} />
              {hienCotNhom && <col style={{ width: 130 }} />}
              {!warehouseCode && <col style={{ width: 180 }} />}
              {hienCotDai && <col style={{ width: 90 }} />}
              <col style={{ width: 100 }} />
              <col style={{ width: 100 }} />
            </colgroup>
            <thead>
              <tr style={{ ...stickyHeaderRow, textAlign: 'left' }}>
                <th style={thStyle}>Mã vật tư</th>
                <th style={thStyle}>Tên vật tư</th>
                <th style={thStyle}>Quy cách</th>
                {hienCotNhom && <th style={thStyle}>Nhóm vật tư</th>}
                {!warehouseCode && <th style={thStyle}>Kho</th>}
                {hienCotDai && <th style={thStyle}>Chiều dài</th>}
                <th style={{ ...thStyle, textAlign: 'right' }}>Tồn kho</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Khả dụng</th>
              </tr>
            </thead>
            <tbody>
              {displayRows.map(row => {
                const m = row.material
                return (
                  <tr
                    key={row.key}
                    onClick={() => setSelected(row)}
                    style={{ borderTop: '1px solid var(--border)', cursor: 'pointer' }}
                    onMouseEnter={e => (e.currentTarget.style.background = 'var(--surface2)')}
                    onMouseLeave={e => (e.currentTarget.style.background = '')}
                  >
                    <td style={{ ...tdStyle, color: 'var(--text2)', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={m.code}>{m.code}</td>
                    <td style={{ ...tdStyle, fontWeight: 500, overflowWrap: 'anywhere' }}>{m.name}</td>
                    <td title={row.spec || m.spec || undefined} style={{ ...tdStyle, color: 'var(--text2)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {row.spec || m.spec || '—'}
                    </td>
                    {hienCotNhom && (
                      <td style={tdStyle}>
                        <Chip tone="neutral">{m.materialGroupName ?? 'Chưa phân nhóm'}</Chip>
                      </td>
                    )}
                    {!warehouseCode && (() => {
                      // 02/12: số tồn đã cộng mọi kho thật - ghi rõ phần nằm ngoài kho nhà ngay dưới tên kho.
                      const note = ghiChuKhoKhac(row.khoKhac)
                      return (
                        <td title={note ? `${m.warehouseName ?? ''} · ${note.title}` : m.warehouseName ?? undefined} style={{ ...tdStyle, color: 'var(--text2)', overflowWrap: 'anywhere' }}>
                          {m.warehouseName ?? '—'}
                          {note && <div style={{ fontSize: 11, color: 'var(--text3)', overflow: 'hidden', textOverflow: 'ellipsis' }}>{note.textKho}</div>}
                        </td>
                      )
                    })()}
                    {hienCotDai && (
                      <td style={{ ...tdStyle, color: 'var(--text2)' }}>
                        {row.stockLengthMm ? `${row.stockLengthMm.toLocaleString('vi-VN')} mm` : '—'}
                      </td>
                    )}
                    <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: row.qty ? undefined : 'var(--text3)', whiteSpace: 'nowrap' }} title={String(row.qty ?? 0)}>
                      {fmtQty(row.qty)}{unitAfter(m.unit)}
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: availColor(row.availableQty), whiteSpace: 'nowrap' }} title={String(row.availableQty ?? 0)}>
                      {fmtQty(row.availableQty)}{unitAfter(m.unit)}
                    </td>
                  </tr>
                )
              })}
              {displayRows.length === 0 && (
                <tr>
                  <td colSpan={colCount} style={{ padding: 32, textAlign: 'center', color: 'var(--text2)' }}>
                    {q.trim() || filterGroup !== 'all' ? 'Không tìm thấy vật tư phù hợp' : 'Không có vật tư nào'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.35)', zIndex: 1000, display: 'flex', alignItems: 'stretch', justifyContent: 'flex-end' }}
          onClick={e => { if (e.target === e.currentTarget) setSelected(null) }}
        >
          <div style={{ background: 'var(--surface)', width: 360, maxWidth: '100%', overflow: 'auto', padding: isMobile ? 18 : 24,
 boxShadow: '-4px 0 32px rgba(0,0,0,.14)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <Chip tone="neutral">{selected.material.materialGroupName ?? 'Chưa phân nhóm'}</Chip>
              <button onClick={() => setSelected(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', padding: 4, borderRadius: 4 }}>
                <X size={18} color="var(--text3)" />
              </button>
            </div>

            <h3 style={{ margin: '0 0 4px', fontSize: 16, fontWeight: 700 }}>{selected.material.name}</h3>
            <div style={{ fontSize: 13, color: 'var(--text3)', marginBottom: 16 }}>{selected.material.code}</div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <InfoRow label="Quy cách" value={selected.spec || selected.material.spec || '—'} />
              <InfoRow label="ĐVT" value={selected.material.unit} />
              <InfoRow label="Kho" value={selected.material.warehouseName ?? '—'} />
              {showLengthColumn && (
                <InfoRow label="Chiều dài" value={selected.stockLengthMm ? `${selected.stockLengthMm.toLocaleString('vi-VN')} mm` : '—'} />
              )}
              {/* fmtQty như cột bảng: trước 02/12 khung này ghi "—" còn bảng ghi "0" cho cùng vật tư chưa có dòng tồn. */}
              <InfoRow label="Tồn kho" value={fmtQty(selected.qty)} />
              {selected.khoKhac && selected.khoKhac.length > 0 && (
                <InfoRow label="Trong đó ở kho khác" value={ghiChuKhoKhac(selected.khoKhac)?.title ?? ''} />
              )}
              <InfoRow label="Khả dụng" value={fmtQty(selected.availableQty)} />
              <InfoRow label="Ngày tạo" value={format(new Date(selected.material.createdAt), 'dd/MM/yyyy')} />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/** Đơn vị ngay sau số (chữ thường khi hiển thị). */
function unitAfter(unit: string | null | undefined) {
  return unit ? <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--text2)' }}> {unit}</span> : null
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, gap: 8 }}>
      <span style={{ color: 'var(--text3)', flexShrink: 0 }}>{label}</span>
      <span style={{ fontWeight: 500, textAlign: 'right', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value}</span>
    </div>
  )
}

const thStyle: React.CSSProperties = { padding: '12px 16px', whiteSpace: 'nowrap', fontWeight: 600, fontSize: 12, color: 'var(--text2)' }
const tdStyle: React.CSSProperties = { padding: '12px 16px' }
