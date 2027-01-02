import type { ContainerLoad } from './containerLoad';

/** Mảnh và chi tiết giờ là 2 nhánh độc lập, tiến song song (xem Sku.manhForwardedAt/
 *  detailForwardedAt) - status chỉ còn 3 giá trị pipeline thật sự dùng, không còn mã hoá "đang ở
 *  giai đoạn nào" theo thứ tự tuyến tính như trước (WAITING_PARTS/APPROVED_PARTS/WAITING_DETAIL/
 *  APPROVED_DETAIL đã gộp hết vào IN_PROGRESS). 'DRAFT' giữ lại trong union dù BE không bao giờ
 *  set (mirror đúng ghi chú schema.prisma) - nhiều trang kho (KhoChuyenKiemPage, XuatKhoPage...)
 *  đang lọc `status !== 'DRAFT'` như 1 lá chắn phòng thủ, không thuộc phạm vi đổi ở đây. REJECTED
 *  KHÔNG phải giá trị của field này - đó là giá trị của QuotaReviewStatus.status (quyết định
 *  duyệt/từ chối từng nhánh, xem bên dưới). */
export type SkuStatus = 'DRAFT' | 'IN_PROGRESS' | 'WAITING_BOSS_APPROVAL' | 'APPROVED';

export interface SatItem {
  id?: number;
  name: string;
  specifications?: string | null;
  thickness?: number | null;
  chieuDai?: string | null;
  unit?: string | null;
  quantity?: number | null;
  createdAt?: string | null;
}

export interface DaySonItem {
  id?: number;
  /** Việc 2: id thật của Material đứng sau dòng này (BE quan hệ thật, không còn JSON tự do). */
  materialId?: string;
  name: string;
  specifications?: string | null;
  kg?: number | null;
  unit?: string | null;
  imageUrl?: string | null;
  createdAt?: string | null;
}

export interface VatTuPhuKienItem {
  id?: number;
  materialId?: string;
  name: string;
  /** Nệm: quy cách RIÊNG của SKU (nhập ở Định mức chi tiết); phụ kiện khác: lấy từ vật tư. */
  specifications?: string | null;
  /** true = dòng nệm (vật tư phân loại Nệm) - chỉ dòng này nhận quy cách theo SKU. */
  isCushion?: boolean;
  unit?: string | null;
  quantity?: number | null;
  imageUrl?: string | null;
  createdAt?: string | null;
}

export interface BaoBiDongGoiItem {
  id?: number;
  materialId?: string;
  name: string;
  /** SKU có tick "Không nệm": true = chỉ dùng khi đơn chọn có nệm, false = chỉ khi đơn chọn "Không nệm", null = luôn dùng. */
  withCushion?: boolean | null;
  specifications?: string | null;
  unit?: string | null;
  quantity?: number | null;
  imageUrl?: string | null;
  createdAt?: string | null;
}

export interface MaterialType {
  sat: SatItem[];
  daySon: DaySonItem[];
  vatTuPhuKien: VatTuPhuKienItem[];
  baoBiDongGoi: BaoBiDongGoiItem[];
}

/** 7 nhóm vật tư có thể xuất hiện bên trong 1 mảnh — Sắt (`sat`, phân cấp: có segmentSpecId,
 *  chiều dài cắt — nhóm con PHẦN MỀM của Sắt, đi qua solver cắt sắt), Dây/Đinh/Tán rút/Nút nhựa
 *  (phẳng: chỉ materialId + qty, không có khái niệm cắt), `vatTuTP` ("Tự tính" — nhóm con TỰ TÍNH
 *  của Sắt, định mức "1 đơn vị ra N cái" — piecesPerBar, vd tấm sắt lá → "Pat", KHÔNG qua solver,
 *  xem PieceMaterialYield ở BE), và `vatTuThanhPham` ("Vật tư thành phẩm" — nhóm con VẬT TƯ THÀNH
 *  PHẨM của Sắt, 2026-10-01, vd chân nhôm: phẳng như Nút nhựa (materialId + qty +
 *  includeInWeaving), KHÁC `vatTuTP` ở chỗ không tự nó là 1 "mảnh" mà là vật tư GẮN KÈM mảnh khác
 *  cần đan, sản xuất qua MaterialYieldRecipe riêng - xem PieceMaterialItem group=FINISHED_COMPONENT
 *  ở BE). `sat`/`vatTuTP`/`vatTuThanhPham` đều thuộc CÙNG 1 MaterialGroup "Sắt", phân biệt qua
 *  Material.steelSubGroup chứ KHÔNG qua materialGroupId riêng (bài học từ nỗ lực tách nhóm hệ
 *  thống thứ 7 "SAT_TU_TINH" ngày 2026-09-30, đã bị revert cùng ngày). */
/** 'go' (12/12/2026): gỗ / vải / mút của mảnh gỗ (hàng gỗ/sofa) - vật tư nhóm "Vật tư khác", BE group WOOD. */
export type ManhChildGroup = 'sat' | 'day' | 'dinh' | 'tanRut' | 'nutNhua' | 'vatTuTP' | 'vatTuThanhPham' | 'go';
export type PieceMaterialKind = 'WOOD' | 'FABRIC' | 'FOAM';

/** 7 công đoạn phôi chi tiết có thể áp dụng cho 1 thanh sắt (group='sat') - đa chọn, vd 1 thanh
 *  vừa tán vừa dập. Khớp enum ProcessStep ở BE (schema.prisma). */
export type ProcessStep = 'CAT' | 'UON' | 'DAP' | 'DUC_LO' | 'TAN' | 'TOP_DAU' | 'XE' | 'NHAN';

/** Ai nhập 1 nhóm định mức (chi tiết hoặc mảnh) và khi nào — phục vụ luồng account chuyên trách nhập liệu. */
export interface QuotaEntryMeta {
  enteredBy: string;
  enteredAt: string;
}

/** Kết quả KHSX duyệt/từ chối 1 nhóm định mức chi tiết — để account chuyên trách biết cần nhập lại. */
export interface QuotaReviewStatus {
  status: 'APPROVED' | 'REJECTED';
  reason?: string;
  reviewedAt: string;
}

/** 1 dòng vật tư thuộc 1 trong 5 nhóm của 1 mảnh — nhập sau bước "Tạo mảnh". `length` chỉ có
 *  ý nghĩa khi `group==='sat'` (đoạn cắt); 4 nhóm còn lại chỉ dùng `materialId` + `qty`. */
export interface ManhChildRow {
  id: number;
  group: ManhChildGroup;
  /** Phân loại con của dòng Gỗ / Vải / Mút (group='go'). */
  pieceMaterialKind?: PieceMaterialKind;
  /** Việc 2: id thật của SegmentSpec (group='sat', Material nhóm Sắt + chiều dài cắt) đứng
   *  sau dòng này; các nhóm còn lại không có SegmentSpec (đi qua PieceMaterialItem ở BE). */
  segmentSpecId?: string;
  materialId?: string;
  name: string;
  specs?: string | null;
  /** Chỉ dùng khi group='sat'. */
  length?: string | null;
  qty?: string | null;
  /** Chỉ dùng khi group='sat'. */
  processSteps?: ProcessStep[];
  /** Chỉ dùng khi group='vatTuTP' - số vật tư thành phẩm cắt được từ 1 đơn vị material (vd 1
   *  cây thanh nhôm = 12 chân). */
  piecesPerBar?: string | null;
  note?: string | null;
  unit?: string | null;
  /** Ảnh đính kèm cho dòng vật tư (upload qua uploadImage()) - hiện chỉ mở ở UI cho group='day'. */
  photoUrl?: string | null;
  /** Chỉ dùng khi group='nutNhua' hoặc 'vatTuThanhPham' (2026-09-11, mở rộng 2026-10-01) - dòng
   *  này có "đi kèm mảnh khi xuất đan" không (checkbox riêng từng dòng). Dây/Đinh luôn tự động đi
   *  kèm, không cần cờ này. */
  includeInWeaving?: boolean;
}

/** Loại dây (mã SHT) hoặc loại nệm được tick trong định mức của SKU - Sales chọn 1 loại dây + 1
 *  loại nệm cho mỗi dòng đơn trong số này (xem getSkuOrderOptions, sku-api.ts). `imageUrl` là ảnh
 *  mẫu của vật tư (Material.imageUrl) để người chọn nhận ra đúng mẫu. */
export interface SkuMaterialOption {
  materialId: string;
  materialCode: string;
  materialName: string;
  materialSpec?: string | null;
  materialUnit?: string;
  imageUrl?: string | null;
}

/** Loại dây/nệm Sales đã chọn cho 1 dòng đơn / 1 lệnh sản xuất - đủ để hiển thị (mã SHT, tên, ảnh mẫu). */
export type MaterialChoice = Pick<SkuMaterialOption, 'materialId' | 'materialCode' | 'materialName' | 'imageUrl'>;

/** 1 mảnh phôi (vd "Mảnh tựa", "Chân ghế") gồm vật tư con thuộc 5 nhóm (Sắt/Dây/Đinh/Tán
 *  rút/Nút nhựa) — do account Sắt nhập theo 2 bước: tạo mảnh -> nhập vật tư. `needsHan`/
 *  `needsSon` áp dụng cho CẢ mảnh (không phải từng thanh sắt riêng lẻ). */
export interface ManhRow {
  id: number;
  /** Việc 2: id thật của Piece đứng sau mảnh này. */
  pieceId?: string;
  name: string;
  /** Số lượng mảnh này trên 1 SKU (vd 1 SKU cần 2 "Mảnh tay") */
  qtyPerSku?: string | null;
  needsHan?: boolean;
  needsSon?: boolean;
  /** Hàng gỗ/sofa (11/12/2026): mảnh do tổ gỗ làm - không cắt sắt, không Hàn/Sơn. */
  needsGo?: boolean;
  children: ManhChildRow[];
}

/** 18/12/2026: 1 dòng khác nhau giữa bản định mức đang dùng và bản sửa (SKU "Mở lại để sửa"). oldQty null = dòng mới thêm;
 *  newQty null = dòng bị bỏ. Chỉ có ở chi tiết SKU (GET /skus/:id), không có ở danh sách. */
export interface ReopenDiffLine {
  branch: 'MANH' | 'DETAIL';
  group: string;
  item: string;
  unit: string | null;
  oldQty: number | null;
  newQty: number | null;
}

export interface ReopenDiff {
  activeRevisionId: string | null;
  draftRevisionId: string | null;
  lines: ReopenDiffLine[];
}

export interface Sku {
  /** bigint-as-string thật từ BE — KHÔNG ép Number(). Khác id lồng trong manhData/quotaManagement
   *  (ManhRow.id, DaySonItem.id...) — BE tự ép Number() cho các id đó (an toàn, không phải PK cần
   *  tra chéo qua nhiều bảng), xem skus.service.ts toMaterialLine/toPiece. */
  id: string;
  /** SKU độc lập với Sales Order — null khi SKU chưa (hoặc không bao giờ) gắn đơn hàng nào. */
  exportOrderId: string | null;
  mfgProductId: string;
  status: SkuStatus;
  /** KHSX đã "chốt xong" nhánh mảnh/chi tiết chưa - null = chưa. 2 nhánh độc lập, tiến song song;
   *  khi CẢ HAI khác null thì status tự chuyển WAITING_BOSS_APPROVAL (xem SKUDetail.tsx). */
  manhForwardedAt?: string | null;
  detailForwardedAt?: string | null;
  /** 15/12/2026: đang sửa lại mã đã duyệt ("Mở lại để sửa") - bản định mức cũ vẫn dùng cho lệnh / bán hàng tới khi Sếp
   *  duyệt bản mới. Nhánh đang mở có review REJECTED với lý do mở lại. */
  reopened?: boolean;
  /** Bảng thay đổi so với bản đang dùng - chỉ có ở getSku (chi tiết); null khi không sửa lại. */
  reopenDiff?: ReopenDiff | null;
  /** Lý do Sếp từ chối ở lần gần nhất — null nếu chưa từng bị từ chối hoặc đã duyệt xong sau đó. */
  bossRejectReason?: string | null;
  note?: string | null;
  customerName?: string | null;
  /** Ảnh sản phẩm (Cloudinary URL) — null khi tạo SKU không kèm ảnh. */
  imageUrl?: string | null;
  /** Mã lệnh sản xuất (PI) — 1 SKU trong 1 PO chỉ có đúng 1 PI, luôn trỏ tới ProductionInvoice
   *  cùng exportOrderId+mfgProductId (xem skus.service.ts create) để "Bảng thống kê"
   *  hiện đúng dữ liệu của SKU đó. */
  piCode: string;
  productionInvoiceId?: string;
  /** CHỈ có trên dòng dựng từ 1 lệnh sản xuất cụ thể (expandSkusByProductionOrder(),
   *  production-invoice-item.ts) - BE không trả 2 field này. 1 sản phẩm chạy nhiều PI cùng lúc thì
   *  mỗi lệnh là 1 dòng riêng mang đúng id lệnh của nó, để các hàm resolve*() không phải đoán lệnh
   *  theo mfgProductId (luôn ra lệnh đầu tiên trong danh sách, sai với mọi lệnh còn lại). */
  productionOrderId?: string;
  /** Trạng thái lệnh SX của dòng (ProductionOrder.status) - 'CANCELLED' = SKU đã huỷ (huỷ lệnh theo SKU 23/11/2026). */
  productionOrderStatus?: string;
  productionInvoiceItemId?: string;
  /** Loại dây (mã SHT)/nệm Sales đã chọn cho lệnh sản xuất này - CHỈ có trên dòng dựng từ lệnh cụ thể
   *  (expandSkusByProductionOrder), để phân biệt 2 lệnh cùng SKU khác dây/nệm. */
  wireMaterial?: MaterialChoice | null;
  cushionMaterial?: MaterialChoice | null;
  /** Thùng & load cont của SKU (Phần A YC9) - null = chưa có kích thước/số nhập tay. */
  containerLoad?: ContainerLoad | null;
  /** Sku tạo tự động khi PM xác nhận sản xuất 1 SKU trong PI (LenhSXPage) — chỉ phục vụ
   *  "Lệnh kiểm tra vật tư" (prodmgr@demo.com), không phải SKU do KHSX tạo nên phải ẩn khỏi
   *  "Danh sách SKU" / "Duyệt SKU". */
  origin?: 'PRODUCTION_CONFIRM';
  createdAt: string;
  proposedAt?: string | null;
  exportOrder?: { id: string; poNumber: string; deliveryDate?: string };
  mfgProduct?: { id: string; factoryCode: string; name: string };
  createdBy?: { id: string; name: string };
  quotaManagement?: {
    id: string;
    materialType: MaterialType;
    /** Ai/khi nào nhập định mức chi tiết (nhập 1 lần cho cả 3 nhóm Sơn/Phụ kiện/Bao bì). */
    entryMeta?: QuotaEntryMeta;
    /** KHSX duyệt/từ chối định mức chi tiết — 1 quyết định duy nhất cho cả 3 nhóm. */
    reviewStatus?: QuotaReviewStatus;
    /** Các loại nệm (phụ kiện) tick cho SKU - rỗng = SKU không có lựa chọn nệm. */
    cushionOptions?: SkuMaterialOption[];
    /** Vải sofa (12/12/2026): màu vải khai ở mảnh gỗ (Định mức mảnh) - cũng là lựa chọn "màu vải" của Sales theo dòng đơn, BE tự
     *  đồng bộ; màn định mức chi tiết chỉ hiện để biết, không sửa. */
    woodFabricOptions?: SkuMaterialOption[];
  };
  /** Định mức mảnh — nhánh ĐỘC LẬP với định mức chi tiết (xem quotaManagement), không còn bắt
   *  buộc theo thứ tự nào. Danh sách mảnh, mỗi mảnh gồm children thuộc 5 nhóm vật tư (Sắt/Dây/
   *  Đinh/Tán rút/Nút nhựa), do 1 acc Sắt nhập chung 1 lần và gửi duyệt 1 lần. */
  manhData?: {
    pieces: ManhRow[];
    /** Các loại dây (mã SHT) tick cho SKU - rỗng = SKU không có lựa chọn dây. */
    wireOptions?: SkuMaterialOption[];
  };
  /** Ai/khi nào nhập định mức mảnh (nhập 1 lần cho cả 5 nhóm). */
  manhEntryMeta?: QuotaEntryMeta;
  /** KHSX duyệt/từ chối định mức mảnh — tách biệt khỏi status vì status không còn phân biệt được
   *  "đang ở nhánh mảnh" hay "đang ở nhánh chi tiết" (2 nhánh độc lập, xem manhForwardedAt). */
  manhReviewStatus?: QuotaReviewStatus;
  /** Nháp tạm lưu mảnh (CHƯA gửi phê duyệt) - lưu trên server (PlanForm.manhDraft) để khôi phục
   *  được khi đổi máy/trình duyệt, mất mạng hay sập nguồn giữa chừng (xem SpecSteelPage.tsx). */
  manhDraft?: { pieces: ManhRow[]; wireOptions?: SkuMaterialOption[] };
  manhDraftSavedAt?: string;
  manhDraftSavedBy?: string;
  /** Nháp tạm lưu định mức chi tiết (Sơn/Phụ kiện/Bao bì) - cùng cơ chế với manhDraft (xem
   *  SpecDetailQuotaPage.tsx). */
  detailDraft?: {
    daySon: DaySonItem[];
    vatTuPhuKien: VatTuPhuKienItem[];
    baoBiDongGoi: BaoBiDongGoiItem[];
    cushionOptions?: SkuMaterialOption[];
  };
  detailDraftSavedAt?: string;
  detailDraftSavedBy?: string;
}

export interface CreateSkuPayload {
  /** Tuỳ chọn — SKU có thể tạo mà không gắn Sales Order nào. */
  exportOrderId?: string;
  mfgProductId: string;
  note?: string;
  customerName?: string;
  imageUrl?: string;
  origin?: 'PRODUCTION_CONFIRM';
  /** Khi đã biết chắc PI nào ứng với SKU này (vd LenhSXPage duyệt xong 1 SKU), truyền thẳng id để
   *  tái dùng đúng PI đó thay vì service phải dò theo exportOrderId+SKU. */
  productionInvoiceId?: string;
}
