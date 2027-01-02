/**
 * Adapter SKU: FE ⇄ BE thật (module `skus`).
 * Map ngược đầy đủ về shape `Sku` (types/sku.ts) — quotaManagement.materialType/
 * manhData/manhReviewStatus... — để SKUListPage/SKUDetail/SKUReviewPage
 * không phải sửa lại logic hiển thị + duyệt, chỉ đổi nguồn dữ liệu.
 *
 * Việc 2: BE không còn lưu JSON tự do — `manhData`/`detailQuota` được BE TÁI DỰNG từ dữ liệu
 * quan hệ thật (Piece/SegmentSpec/BomRevision...) mỗi lần đọc, theo shape "tự nhiên" của BE
 * (materialId/materialCode/materialName/cutLengthMm...), KHÔNG còn round-trip y hệt những gì
 * FE gửi lên. Adapter này chịu trách nhiệm map 2 chiều: khi GHI, gửi `materialId` (chọn từ
 * MaterialPicker, không còn gõ tên tự do); khi ĐỌC, dựng lại đúng shape cũ (ManhRow/
 * ManhChildRow/DaySonItem/VatTuPhuKienItem/BaoBiDongGoiItem, field `name` = tên Material) để
 * SKUDetail.tsx và các trang thống kê/kho/kiểm tra vật tư đọc `pf.manhData`/
 * `pf.quotaManagement.materialType` không phải sửa gì thêm.
 */
import { http, withIdempotencyKey } from './core/http';
import { getAllPages } from './core/getAllPages';
import type { AuditLogEntry } from '../types/admin';
import type {
  BaoBiDongGoiItem,
  CreateSkuPayload,
  DaySonItem,
  ManhChildGroup,
  ManhChildRow,
  ManhRow,
  MaterialType,
  ProcessStep,
  Sku,
  SkuMaterialOption,
  QuotaEntryMeta,
  QuotaReviewStatus,
  VatTuPhuKienItem,
} from '../types/sku';
import type { ContainerLoad, UpdateContainerLoadBody } from '../types/containerLoad';

type ReviewDecision = 'APPROVED' | 'REJECTED';

interface BeReview {
  group: string;
  status: ReviewDecision | null;
  reason: string | null;
  enteredBy: string | null;
  enteredAt: string | null;
  reviewedAt: string | null;
}

interface BeSteelSegment {
  id: number;
  segmentSpecId: string;
  materialId: string;
  materialCode: string;
  materialName: string;
  materialSpec: string | null;
  materialUnit: string;
  cutLengthMm: number;
  qtyPerPiece: number;
  processSteps: ProcessStep[];
  note: string | null;
}
interface BeMaterialLine {
  id: number;
  materialId: string;
  materialCode: string;
  materialName: string;
  /** Dòng nệm: quy cách riêng của SKU; còn lại: Material.spec. */
  materialSpec: string | null;
  /** Phân loại vật tư (chỉ có ở dòng phụ kiện/bao bì) - 'CUSHION' = nệm. */
  materialDetailKind?: string | null;
  materialUnit: string;
  qtyPerUnit: number;
  /** Chỉ có ở dòng bao bì - xem BaoBiDongGoiItem.withCushion. */
  withCushion?: boolean | null;
}
/** Dây/Đinh/Tán rút/Nút nhựa của 1 mảnh — vật tư phẳng theo mảnh (PieceMaterialItem ở BE,
 *  KHÔNG phải SegmentSpec: không có khái niệm cắt). */
interface BePieceMaterialLine {
  id: number;
  materialId: string;
  materialCode: string;
  materialName: string;
  materialSpec: string | null;
  materialUnit: string;
  qtyPerPiece: number;
  note: string | null;
  photoUrl: string | null;
  /** Chỉ có ý nghĩa khi group=PLASTIC_BUTTON (Nút nhựa) - xem ManhChildRow.includeInWeaving. */
  includeInWeaving: boolean;
  pieceMaterialKind?: 'WOOD' | 'FABRIC' | 'FOAM' | null;
}
/** Định mức "vật tư thành phẩm" của 1 mảnh (PieceMaterialYield ở BE) — "1 cây ra N cái", vd
 *  thanh nhôm → chân nhôm. Chỉ áp dụng khi needsHan=false. */
interface BePieceMaterialYieldLine {
  id: number;
  materialId: string;
  materialCode: string;
  materialName: string;
  materialSpec: string | null;
  materialUnit: string;
  piecesPerBar: number;
  /** Số vật tư thành phẩm cần dùng cho 1 piece (mảnh) này - vd 1 "pat" gồm 3 miếng sắt lá. Độc
   *  lập với piecesPerBar (đó là tỷ lệ cắt cho Mua hàng, đây là tỷ lệ lắp ráp cho Sản xuất). */
  qtyPerPiece: number;
  processSteps: ProcessStep[];
}
interface BePiece {
  id: number;
  pieceId: string;
  name: string;
  qtyPerUnit: number;
  needsHan: boolean;
  needsSon: boolean;
  needsGo?: boolean;
  steel: BeSteelSegment[];
  wire: BePieceMaterialLine[];
  nail: BePieceMaterialLine[];
  rivet: BePieceMaterialLine[];
  plasticButton: BePieceMaterialLine[];
  /** Vật tư thành phẩm (2026-10-01, vd chân nhôm) - nhóm con FINISHED_COMPONENT của Sắt, phẳng
   *  như plasticButton (PieceMaterialItem), KHÁC materialYields bên dưới (không tự nó là PieceMaterialYield). */
  finishedComponent: BePieceMaterialLine[];
  /** Hàng gỗ/sofa (12/12/2026): gỗ / vải / mút của mảnh gỗ. */
  wood?: BePieceMaterialLine[];
  materialYields: BePieceMaterialYieldLine[];
}

/** Loại dây/nệm tick trong định mức, đúng shape BE trả (SkusService.toOptionRef) - trùng
 *  SkuMaterialOption nên dùng thẳng, không cần map. */
type BeMaterialOption = SkuMaterialOption;

interface BeSku {
  id: string;
  salesOrderId: string | null;
  salesOrderCode: string | null;
  salesOrderDeliveryDate: string | null;
  mfgProductId: string;
  factoryCode: string;
  productName: string;
  customerName: string | null;
  imageUrl: string | null;
  productionInvoiceId: string | null;
  piCode: string | null;
  status: Sku['status'];
  note: string | null;
  origin: string | null;
  /** Phần A YC9: thùng & load cont. */
  containerLoad?: ContainerLoad | null;
  manhData: { pieces: BePiece[]; wireOptions?: BeMaterialOption[] } | null;
  detailQuota: {
    daySon: BeMaterialLine[];
    vatTuPhuKien: BeMaterialLine[];
    baoBiDongGoi: BeMaterialLine[];
    cushionOptions?: BeMaterialOption[];
    /** Vải sofa (12/12/2026): tick CUSHION đến từ dòng vải ở mảnh gỗ - BE tự đồng bộ, KHÔNG nằm trong cushionOptions. */
    woodFabricOptions?: BeMaterialOption[];
  } | null;
  manhForwardedAt: string | null;
  detailForwardedAt: string | null;
  /** 15/12/2026: đang sửa lại mã đã duyệt (bản định mức cũ vẫn chạy tới khi Sếp duyệt bản mới). BE cũ chưa có -> undefined. */
  reopened?: boolean;
  /** Chỉ có ở chi tiết (GET /skus/:id). BE cũ chưa có -> undefined. */
  reopenDiff?: Sku['reopenDiff'];
  bossRejectReason: string | null;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  manhReviews: BeReview[];
  detailReviews: BeReview[];
  /** Nháp tạm lưu - BE lưu/trả nguyên văn JSON FE gửi lên (xem SaveQuotaDraftDto), không tái
   *  dựng như manhData/detailQuota - nên đã đúng sẵn shape ManhRow[]/DaySonItem[]... */
  manhDraft: { pieces: ManhRow[]; wireOptions?: SkuMaterialOption[] } | null;
  manhDraftSavedAt: string | null;
  manhDraftSavedBy: string | null;
  detailDraft: {
    daySon: DaySonItem[];
    vatTuPhuKien: VatTuPhuKienItem[];
    baoBiDongGoi: BaoBiDongGoiItem[];
    cushionOptions?: SkuMaterialOption[];
  } | null;
  detailDraftSavedAt: string | null;
  detailDraftSavedBy: string | null;
}

/** Mảnh giờ luôn nhập/duyệt 1 lần duy nhất (group SAT ở BE, không còn DAY/DINH riêng). */
const MANH_REVIEW_GROUP = 'SAT';
/** Định mức chi tiết giờ luôn nhập/duyệt 1 lần duy nhất (group DAY_SON ở BE làm sentinel, không
 *  còn tách VAT_TU_PHU_KIEN/BAO_BI_DONG_GOI riêng). */
const DETAIL_REVIEW_GROUP = 'DAY_SON';

/** 5 nhóm vật tư "phẳng theo mảnh" cạnh Sắt - khớp PIECE_MATERIAL_LINE_GROUPS ở BE. "Tự tính"
 *  (vatTuTP) đi qua materialYields riêng (piecesPerBar, không phải qtyPerPiece) - không có mặt ở
 *  map này. vatTuThanhPham (2026-10-01, Vật tư thành phẩm) KHÁC 4 nhóm còn lại: không có
 *  MaterialGroup riêng (nằm lồng trong Sắt qua Material.steelSubGroup), nhưng vẫn gửi qua
 *  materialLines[] như nhóm phẳng bình thường - xem SkusService.assertOrAssignSteelSubGroup. */
const CHILD_GROUP_TO_BE: Record<Exclude<ManhChildGroup, 'sat' | 'vatTuTP'>, string> = {
  day: 'WIRE',
  dinh: 'NAIL',
  tanRut: 'RIVET',
  nutNhua: 'PLASTIC_BUTTON',
  vatTuThanhPham: 'FINISHED_COMPONENT',
  go: 'WOOD',
};

function toManhRow(p: BePiece): ManhRow {
  const steelChildren: ManhChildRow[] = p.steel.map((s) => ({
    id: s.id,
    group: 'sat',
    segmentSpecId: s.segmentSpecId,
    materialId: s.materialId,
    name: s.materialName,
    specs: s.materialSpec ?? undefined,
    length: String(s.cutLengthMm),
    qty: String(s.qtyPerPiece),
    processSteps: s.processSteps ?? [],
    note: s.note ?? undefined,
    unit: s.materialUnit,
  }));
  const lineChildren = (
    lines: BePieceMaterialLine[],
    group: Exclude<ManhChildGroup, 'sat' | 'vatTuTP'>,
  ): ManhChildRow[] =>
    lines.map((l) => ({
      id: l.id,
      group,
      materialId: l.materialId,
      name: l.materialName,
      specs: l.materialSpec ?? undefined,
      qty: String(l.qtyPerPiece),
      note: l.note ?? undefined,
      unit: l.materialUnit,
      photoUrl: l.photoUrl ?? undefined,
      includeInWeaving: l.includeInWeaving,
      pieceMaterialKind: l.pieceMaterialKind ?? undefined,
    }));
  const yieldChildren: ManhChildRow[] = p.materialYields.map((y) => ({
    id: y.id,
    group: 'vatTuTP',
    materialId: y.materialId,
    name: y.materialName,
    specs: y.materialSpec ?? undefined,
    piecesPerBar: String(y.piecesPerBar),
    qty: String(y.qtyPerPiece),
    unit: y.materialUnit,
    processSteps: y.processSteps ?? [],
  }));
  return {
    id: p.id,
    pieceId: p.pieceId,
    name: p.name,
    qtyPerSku: String(p.qtyPerUnit),
    needsHan: p.needsHan,
    needsSon: p.needsSon,
    needsGo: p.needsGo ?? false,
    children: [
      ...steelChildren,
      ...lineChildren(p.wire, 'day'),
      ...lineChildren(p.nail, 'dinh'),
      ...lineChildren(p.rivet, 'tanRut'),
      ...lineChildren(p.plasticButton, 'nutNhua'),
      ...lineChildren(p.finishedComponent, 'vatTuThanhPham'),
      ...lineChildren(p.wood ?? [], 'go'),
      ...yieldChildren,
    ],
  };
}

function toDaySonItem(l: BeMaterialLine): DaySonItem {
  return { id: l.id, materialId: l.materialId, name: l.materialName, specifications: l.materialSpec ?? undefined, kg: l.qtyPerUnit, unit: l.materialUnit };
}

function toAccessoryLine(l: BeMaterialLine): VatTuPhuKienItem | BaoBiDongGoiItem {
  return {
    id: l.id, materialId: l.materialId, name: l.materialName, specifications: l.materialSpec ?? undefined,
    isCushion: l.materialDetailKind === 'CUSHION' || undefined,
    quantity: l.qtyPerUnit, unit: l.materialUnit,
    ...(typeof l.withCushion === 'boolean' ? { withCushion: l.withCushion } : {}),
  };
}

/** Mảnh/Định mức chi tiết chỉ còn 1 quyết định duyệt duy nhất (không còn Record theo nhóm như
 *  Sắt/Dây/Đinh hay Sơn/Phụ kiện/Bao bì cũ) - `sentinelGroup` là group cố định dùng làm đại
 *  diện cho cả nhóm gộp (xem MANH_REVIEW_GROUP/DETAIL_REVIEW_GROUP). */
function toSingleReviewStatus(reviews: BeReview[], sentinelGroup: string): QuotaReviewStatus | undefined {
  const row = reviews.find((r) => r.group === sentinelGroup);
  return row && row.status ? { status: row.status, reason: row.reason ?? undefined, reviewedAt: row.reviewedAt ?? '' } : undefined;
}

function toSingleEntryMeta(reviews: BeReview[], sentinelGroup: string): QuotaEntryMeta | undefined {
  const row = reviews.find((r) => r.group === sentinelGroup);
  return row?.enteredBy ? { enteredBy: row.enteredBy, enteredAt: row.enteredAt ?? '' } : undefined;
}

function toSku(pf: BeSku): Sku {
  return {
    id: pf.id,
    exportOrderId: pf.salesOrderId,
    mfgProductId: pf.mfgProductId,
    status: pf.status,
    note: pf.note,
    manhForwardedAt: pf.manhForwardedAt,
    detailForwardedAt: pf.detailForwardedAt,
    reopened: pf.reopened ?? false,
    reopenDiff: pf.reopenDiff ?? null,
    bossRejectReason: pf.bossRejectReason,
    customerName: pf.customerName,
    imageUrl: pf.imageUrl,
    piCode: pf.piCode ?? '',
    productionInvoiceId: pf.productionInvoiceId ?? undefined,
    origin: (pf.origin as 'PRODUCTION_CONFIRM' | undefined) ?? undefined,
    containerLoad: pf.containerLoad ?? null,
    createdAt: pf.createdAt,
    exportOrder:
      pf.salesOrderId != null
        ? { id: pf.salesOrderId, poNumber: pf.salesOrderCode ?? '', deliveryDate: pf.salesOrderDeliveryDate ?? undefined }
        : undefined,
    mfgProduct: { id: pf.mfgProductId, factoryCode: pf.factoryCode, name: pf.productName },
    quotaManagement: {
      id: pf.id,
      materialType: {
        sat: [],
        daySon: (pf.detailQuota?.daySon ?? []).map(toDaySonItem),
        vatTuPhuKien: (pf.detailQuota?.vatTuPhuKien ?? []).map(toAccessoryLine) as MaterialType['vatTuPhuKien'],
        baoBiDongGoi: (pf.detailQuota?.baoBiDongGoi ?? []).map(toAccessoryLine) as MaterialType['baoBiDongGoi'],
      },
      entryMeta: toSingleEntryMeta(pf.detailReviews, DETAIL_REVIEW_GROUP),
      reviewStatus: toSingleReviewStatus(pf.detailReviews, DETAIL_REVIEW_GROUP),
      cushionOptions: pf.detailQuota?.cushionOptions ?? [],
      woodFabricOptions: pf.detailQuota?.woodFabricOptions ?? [],
    },
    manhData: {
      pieces: (pf.manhData?.pieces ?? []).map(toManhRow),
      wireOptions: pf.manhData?.wireOptions ?? [],
    },
    manhEntryMeta: toSingleEntryMeta(pf.manhReviews, MANH_REVIEW_GROUP),
    manhReviewStatus: toSingleReviewStatus(pf.manhReviews, MANH_REVIEW_GROUP),
    manhDraft: pf.manhDraft ?? undefined,
    manhDraftSavedAt: pf.manhDraftSavedAt ?? undefined,
    manhDraftSavedBy: pf.manhDraftSavedBy ?? undefined,
    detailDraft: pf.detailDraft ?? undefined,
    detailDraftSavedAt: pf.detailDraftSavedAt ?? undefined,
    detailDraftSavedBy: pf.detailDraftSavedBy ?? undefined,
  };
}

export async function getSkus(): Promise<Sku[]> {
  const list = await getAllPages<BeSku>('/skus');
  return list.map(toSku);
}

export async function getSku(id: number | string): Promise<Sku> {
  return toSku(await http.get<BeSku>(`/skus/${id}`));
}

/** Lưu thùng & load cont của SKU (Phần A YC9) - lưu ngay vào sản phẩm, không qua nháp/phê duyệt, sửa được cả khi
 *  định mức đã nộp/duyệt. Bỏ field = giữ nguyên, null = xoá. */
export async function updateSkuContainerLoad(
  skuId: number | string,
  body: UpdateContainerLoadBody,
): Promise<ContainerLoad> {
  return http.patch<ContainerLoad>(`/skus/${skuId}/container-load`, body);
}

/** mfgProducts để chọn khi tạo SKU mới — SKU không còn bắt buộc gắn Sales Order (xem
 *  ghi chú CreateSkuPayload.exportOrderId), nên không cần lấy exportOrders nữa. */
export async function getSkuOptions(): Promise<{
  mfgProducts: { id: string; factoryCode: string; name: string }[];
}> {
  const productList = await getAllPages<{ id: string; factoryCode: string; name: string }>('/products');
  return { mfgProducts: productList };
}

/** Loại dây/nệm Sales chọn được cho 1 sản phẩm - lấy từ bản định mức ĐÃ DUYỆT (ACTIVE) của nó.
 *  Rỗng ở loại nào nghĩa là SKU không có lựa chọn loại đó (dòng đơn không cần/không được chọn). */
export interface SkuOrderOptions {
  bomRevisionId: string | null;
  wireOptions: SkuMaterialOption[];
  cushionOptions: SkuMaterialOption[];
}

export async function getSkuOrderOptions(mfgProductId: string): Promise<SkuOrderOptions> {
  return http.get<SkuOrderOptions>(`/skus/order-options?mfgProductId=${encodeURIComponent(mfgProductId)}`);
}

export async function createSku(payload: CreateSkuPayload): Promise<Sku> {
  const created = await http.post<BeSku>('/skus', {
    salesOrderId: payload.exportOrderId || undefined,
    mfgProductId: payload.mfgProductId,
    note: payload.note,
    customerName: payload.customerName,
    imageUrl: payload.imageUrl,
  });
  return toSku(created);
}

/**
 * Xoá nhiều SKU. 20/11/2026 (XOA-SKU): chạy hết cả danh sách (Promise.allSettled) - trước đây Promise.all dừng ở lỗi đầu tiên
 * nên người dùng không biết SKU nào đã xoá. Có SKU không xoá được thì ném lỗi "Đã xoá x/y SKU" kèm câu của BE từng SKU.
 */
export async function deleteSkus(ids: (number | string)[]): Promise<void> {
  const results = await Promise.allSettled(ids.map((id) => http.del(`/skus/${id}`)));
  const reasons = results
    .filter((r): r is PromiseRejectedResult => r.status === 'rejected')
    .map((r) => (r.reason instanceof Error ? r.reason.message : 'Không xoá được'));
  if (reasons.length === 0) return;
  const uniq = [...new Set(reasons)];
  throw new Error(`Đã xoá ${ids.length - reasons.length}/${ids.length} SKU. ${uniq.join(' · ')}`);
}

/** Sửa tên/mã SKU (MfgProduct.factoryCode/name) và/hoặc khách hàng — chỉ BE cho phép khi SKU
 *  còn IN_PROGRESS; đổi tên còn bị chặn thêm nếu sản phẩm đang dùng chung với SKU/PO/PI khác
 *  (xem SkusService.update()). Field nào không truyền thì giữ nguyên. */
export async function updateSku(
  id: number | string,
  payload: { factoryCode?: string; name?: string; customerName?: string },
): Promise<Sku> {
  return toSku(await http.patch<BeSku>(`/skus/${id}`, payload));
}

/**
 * Mảnh giờ chứa cả 5 nhóm vật tư trong 1 lần gửi duy nhất - mỗi `ManhRow.children` được tách
 * theo `group`: `group==='sat'` build `segments[]` (đoạn cắt, materialId chọn từ MaterialPicker
 * nhóm Sắt); 4 nhóm còn lại (day/dinh/tanRut/nutNhua) build `materialLines[]` phẳng (materialId
 * chọn từ MaterialPicker nhóm tương ứng, không có khái niệm cắt).
 */
export async function updateSkuManhQuota(
  id: number | string,
  rows: ManhRow[],
  enteredBy: string,
  /** Loại dây (mã SHT) tick cho SKU. Bỏ trống (undefined) = BE giữ nguyên danh sách cũ; [] = xoá
   *  hết tick. */
  wireOptions?: SkuMaterialOption[],
): Promise<Sku> {
  const body = {
    wireOptions: wireOptions?.map((o) => o.materialId),
    pieces: rows.map((r) => ({
      name: r.name,
      qtyPerUnit: Number(r.qtyPerSku) || 1,
      needsHan: r.needsGo ? false : r.needsHan,
      needsSon: r.needsGo ? false : r.needsSon,
      needsGo: r.needsGo ?? false,
      segments: r.children
        .filter((c) => c.group === 'sat')
        .map((c) => ({
          materialId: String(c.materialId ?? ''),
          cutLengthMm: Number(c.length) || 0,
          qtyPerPiece: Number(c.qty) || 0,
          processSteps: c.processSteps ?? [],
          note: c.note || undefined,
        })),
      materialLines: r.children
        .filter(
          (c): c is ManhChildRow & { group: Exclude<ManhChildGroup, 'sat' | 'vatTuTP'> } =>
            c.group !== 'sat' && c.group !== 'vatTuTP',
        )
        .map((c) => ({
          group: CHILD_GROUP_TO_BE[c.group],
          materialId: String(c.materialId ?? ''),
          qtyPerPiece: Number(c.qty) || 0,
          note: c.note || undefined,
          photoUrl: c.photoUrl || undefined,
          // Chỉ có ý nghĩa với nhóm Nút nhựa - BE tự ép false với nhóm khác dù có gửi kèm
          // (xem SkusService.replacePieces), gửi luôn cho gọn thay vì lọc riêng ở đây.
          includeInWeaving: c.includeInWeaving,
          pieceMaterialKind: c.group === 'go' ? c.pieceMaterialKind : undefined,
        })),
      materialYields: r.children
        .filter((c) => c.group === 'vatTuTP')
        .map((c) => ({
          materialId: String(c.materialId ?? ''),
          piecesPerBar: Number(c.piecesPerBar) || 0,
          qtyPerPiece: Number(c.qty) || 1,
          processSteps: c.processSteps ?? [],
        })),
    })),
    enteredBy,
  };
  const updated = await http.post<BeSku>(`/skus/${id}/manh-quota`, body);
  return toSku(updated);
}

/**
 * Định mức chi tiết giờ chứa cả 3 nhóm (Sơn/Phụ kiện/Bao bì) trong 1 lần gửi duy nhất - mỗi
 * mảng được tag `group` tương ứng (DAY_SON/VAT_TU_PHU_KIEN/BAO_BI_DONG_GOI) trước khi gộp
 * thành `detailLines[]` gửi lên. `materialId` trên mỗi dòng chọn từ MaterialPicker (nhóm Sơn/
 * Phụ kiện/Bao bì tương ứng).
 */
export async function updateSkuDetailQuota(
  id: number | string,
  payload: { daySon: DaySonItem[]; vatTuPhuKien: VatTuPhuKienItem[]; baoBiDongGoi: BaoBiDongGoiItem[] },
  enteredBy: string,
  /** Loại nệm (phụ kiện) tick cho SKU - cùng quy ước với wireOptions ở updateSkuManhQuota. */
  cushionOptions?: SkuMaterialOption[],
): Promise<Sku> {
  const detailLines = [
    ...payload.daySon.map((it) => ({ group: 'DAY_SON', materialId: String(it.materialId ?? ''), qtyPerUnit: it.kg ?? 0 })),
    // Quy cách riêng theo SKU chỉ gửi cho dòng nệm (BE cũng bỏ qua ở vật tư khác).
    ...payload.vatTuPhuKien.map((it) => ({
      group: 'VAT_TU_PHU_KIEN', materialId: String(it.materialId ?? ''), qtyPerUnit: it.quantity ?? 0,
      spec: it.isCushion ? (it.specifications?.trim() || undefined) : undefined,
    })),
    ...payload.baoBiDongGoi.map((it) => ({
      group: 'BAO_BI_DONG_GOI', materialId: String(it.materialId ?? ''), qtyPerUnit: it.quantity ?? 0,
      ...(typeof it.withCushion === 'boolean' ? { withCushion: it.withCushion } : {}),
    })),
  ]
  const updated = await http.post<BeSku>(`/skus/${id}/detail-quota`, {
    detailLines,
    enteredBy,
    cushionOptions: cushionOptions?.map((o) => o.materialId),
  });
  return toSku(updated);
}

/**
 * Nháp tạm lưu (CHƯA gửi phê duyệt) - lưu trên server để khôi phục được khi đổi máy/trình
 * duyệt, mất mạng hay sập nguồn giữa chừng (xem SpecSteelPage.tsx/SpecDetailQuotaPage.tsx).
 * Gửi nguyên `rows`/`payload` (shape ManhRow[]/DaySonItem[]...) làm `data` - BE không parse,
 * chỉ lưu lại y nguyên rồi trả về đúng shape đó ở `pf.manhDraft`/`pf.detailDraft`.
 */
export async function saveSkuManhDraft(
  id: number | string,
  rows: ManhRow[],
  savedBy: string,
  wireOptions?: SkuMaterialOption[],
): Promise<Sku> {
  const updated = await http.patch<BeSku>(`/skus/${id}/manh-quota/draft`, {
    data: { pieces: rows, wireOptions },
    savedBy,
  });
  return toSku(updated);
}

export async function clearSkuManhDraft(id: number | string): Promise<Sku> {
  return toSku(await http.del<BeSku>(`/skus/${id}/manh-quota/draft`));
}

export async function saveSkuDetailDraft(
  id: number | string,
  payload: { daySon: DaySonItem[]; vatTuPhuKien: VatTuPhuKienItem[]; baoBiDongGoi: BaoBiDongGoiItem[] },
  savedBy: string,
  cushionOptions?: SkuMaterialOption[],
): Promise<Sku> {
  const updated = await http.patch<BeSku>(`/skus/${id}/detail-quota/draft`, {
    data: { ...payload, cushionOptions },
    savedBy,
  });
  return toSku(updated);
}

export async function clearSkuDetailDraft(id: number | string): Promise<Sku> {
  return toSku(await http.del<BeSku>(`/skus/${id}/detail-quota/draft`));
}

export async function reviewSkuManhQuota(
  id: number | string,
  status: ReviewDecision,
  reason?: string,
): Promise<Sku> {
  const updated = await http.post<BeSku>(`/skus/${id}/manh-quota/review`, { status, reason });
  return toSku(updated);
}

export async function reviewSkuDetailQuota(
  id: number | string,
  status: ReviewDecision,
  reason?: string,
): Promise<Sku> {
  const updated = await http.post<BeSku>(`/skus/${id}/detail-quota/review`, { status, reason });
  return toSku(updated);
}

/** 1 bước trong lịch sử duyệt SKU - BE GET /skus/:id/history (SkuHistoryEntryDto, 16/11/2026). */
interface BeSkuHistoryEntry {
  id: string;
  event: string;
  note: string | null;
  actorId: string | null;
  actorName: string;
  at: string;
}

/**
 * Lịch sử duyệt SKU THẬT (BE tự ghi ở từng bước nộp/duyệt/từ chối, cũ trước) - thay bản mock
 * localStorage (mỗi trình duyệt chỉ thấy thao tác của chính nó). Trả đúng shape AuditLogEntry để
 * AuditLogTimeline dùng lại; `action` là key AUDIT_ACTIONS (sku.*).
 */
export async function getSkuHistory(id: number | string): Promise<AuditLogEntry[]> {
  const rows = await http.get<BeSkuHistoryEntry[]>(`/skus/${id}/history`);
  return rows.map((r) => ({
    id: r.id,
    entityType: 'PlanForm',
    entityId: String(id),
    action: r.event,
    actorName: r.actorName,
    at: r.at,
    note: r.note ?? undefined,
  }));
}

/** 15/12/2026: tài khoản định mức mở lại mã ĐÃ DUYỆT để sửa 1 nhánh - sửa xong KHSX + Sếp duyệt lại; bản đang dùng vẫn
 *  chạy tới khi Sếp duyệt bản mới. */
export async function reopenSkuQuota(id: number | string, track: 'manh' | 'detail'): Promise<Sku> {
  return toSku(await http.post<BeSku>(`/skus/${id}/${track}-quota/reopen`));
}

/** Huỷ sửa lại: bỏ bản đang sửa, mã về đã duyệt với định mức đang dùng. */
export async function cancelSkuReopen(id: number | string): Promise<Sku> {
  return toSku(await http.post<BeSku>(`/skus/${id}/reopen/cancel`));
}

export async function approvePartsSku(id: number | string): Promise<Sku> {
  return toSku(await http.post<BeSku>(`/skus/${id}/approve-parts`));
}

export async function approveDetailSku(id: number | string): Promise<Sku> {
  return toSku(await http.post<BeSku>(`/skus/${id}/approve-detail`));
}

export async function rejectSkuByBoss(id: number | string, reason?: string): Promise<Sku> {
  return toSku(await http.post<BeSku>(`/skus/${id}/reject-boss`, { reason }));
}

export async function approveFullSku(id: number | string): Promise<Sku> {
  // BE bắt buộc header này (BadRequestException nếu thiếu, SkusController.approve()) - trước đây
  // hàm này gọi thiếu, khiến nút "Duyệt" cuối của Sếp luôn 400.
  return toSku(await http.post<BeSku>(`/skus/${id}/approve`, undefined, withIdempotencyKey()));
}
