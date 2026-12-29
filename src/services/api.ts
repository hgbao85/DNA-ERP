/**
 * Facade API. Mặc định trỏ mock; các module đã cắt sang BE thật được export ở đây.
 * Giữ nguyên import path `services/api` cho mọi page hiện có.
 *
 * ĐÃ NỐI BE THẬT (phase 2 — danh mục hệ thống):
 *  - auth (loginUser/getProfile/logoutUser — auth-api.ts)
 *  - users (getUsers/createUser/updateUser/deleteUser/... — users-api.ts)
 *  - materials + material-suppliers (materials-api.ts)
 *  - material-groups (material-groups-api.ts)
 *  - suppliers (suppliers-api.ts)
 *  - customers — dùng chung cho CẢ "Khách hàng bán hàng" (SalesCustomersPage) LẪN "Khách hàng
 *    xuất khẩu" (ExportCustomersPage): BE hợp nhất 2 khái niệm này vào 1 bảng `customers` duy
 *    nhất (không có field phân biệt loại) nên export cùng 1 cặp hàm dưới cả 2 tên cũ để không
 *    phải sửa 2 page — xem customers-api.ts. Hệ quả: 1 khách hàng tạo ở page nào cũng hiện ở
 *    page còn lại (đúng theo thiết kế BE, không phải bug).
 *  - defect-reasons (defect-reasons-api.ts)
 *  - weaving-points — CHỈ phần CRUD danh mục cơ bản (weaving-points-api.ts); nghiệp vụ phân bổ/
 *    nhận đan/chuyển kiểm vẫn ở mock (mfg.service.ts) vì BE chưa có API tương ứng.
 *  - system-config (system-config-api.ts)
 *  - products (products-api.ts) — an toàn để nối vì sales-orders/skus bên dưới đã dùng
 *    products thật; không còn "2 nguồn sự thật" như lúc chỉ có Sku mock.
 *  - sales-orders (sales-orders-api.ts) — hợp nhất "salesPOs" (Sales) + "exportOrders" (Mfg)
 *    của mock thành 1 bảng thật duy nhất; `getExportOrders`/`createExportOrder` không còn cần
 *    (BE tự resolve PI khi tạo Sku/duyệt PI item, xem sku-api.ts) nên đã bỏ hẳn.
 *  - skus (sku-api.ts) — toàn bộ state machine duyệt định mức SKU. Field JSON tự
 *    do (manhData/quotaManagement.materialType) round-trip nguyên vẹn qua BE (lưu opaque),
 *    Spec pages (SpecSteelPage...) không cần sửa. `stages`/execution Phôi-Hàn-Sơn-KCS vẫn mock.
 *  - production-invoices (production-invoices-api.ts) — state machine duyệt sản xuất theo
 *    item. Lưu ý: itemId nay là id thật (không phải index như mock) — mọi call site đã cập
 *    nhật để truyền `item.id`.
 *  - warehouses (warehouses-api.ts) — getWarehouses()/createWarehouse()/deleteWarehouse(). Dùng
 *    để resolve code->id thật cho warehouse-transfers bên dưới, và bởi MfgWarehousesPage.tsx
 *    (Tổng hợp kho - nối BE thật, không còn local mock).
 *  - warehouse-transfers (warehouse-transfers-api.ts) — tạo/xác nhận/từ chối phiếu chuyển kho nội
 *    bộ (Phase 3 - Ledger Core). GET list không kèm items như mock cũ, adapter tự fetch chi tiết
 *    từng phiếu để giữ nguyên hợp đồng cũ cho page — xem comment đầu file đó. Không còn `piCode`
 *    (BE không có field này, chỉ có `note` tự do hoặc `planFormId` thật).
 *  - stock (stock-api.ts) — getStockQuants()/getStockLedger() chỉ đọc (GET /stock-quant,
 *    GET /stock-ledger). adjustStock() là ngoại lệ ghi trực tiếp (POST /stock-ledger/adjust) -
 *    dùng cho "Sửa nhanh tồn kho" ở MfgWarehousesPage.tsx và MaterialsPage.tsx (Admin > Vật tư).
 *    Ghi bút toán kho khác vẫn đi qua warehouse-transfers hoặc các flow nghiệp vụ khác.
 *  - notifications (notifications-api.ts) — 2026-09-25: GET list trả "thông báo của TÔI" (BE
 *    fan-out sẵn, không còn lọc audience thủ công); thêm unread-count/read-all/archive/sent
 *    (NotificationCenter + trang "Thông báo chung" của Admin dùng). Vẫn KHÔNG có update/delete cho
 *    announcement.
 *  - audit log (audit-log-api.ts) — 16/11/2026: Admin "Nhật ký hoạt động" + "Tổng quan" đọc thẳng
 *    GET /audit-logs (bảng audit_logs BE tự ghi); lịch sử duyệt SKU đọc GET /skus/:id/history
 *    (sku-api.ts#getSkuHistory). Không còn nhật ký mock nào.
 *  - transfer-check (transfer-check-api.ts) — mốc TRANSFER_CHECK của production-invoices
 *    (KhoChuyenKiemPage), key theo productionInvoiceItemId, resolve qua production-invoice-item.ts.
 *  - packaging (packaging-api.ts) — mốc đóng gói cuối cùng của production-invoices
 *    (KhoDongGoiPage), model PackagingRecord (append-only, SUM-on-read), cùng cách resolve itemId
 *    với transfer-check ở trên.
 *  - weaving-issues (weaving-issues-api.ts) — Phân bổ/nhận hàng đan (KhoXuatDanPage/
 *    KhoNhapDanPage), thay manh.service.ts. Key theo productionOrderId (khác productionInvoiceItemId
 *    ở trên) - resolve qua resolveProductionOrderId() (production-invoice-item.ts). Cùng file:
 *    getWeavingByPoint() — "Quản lý điểm đan" (QuanLyDiemDanPage), flat GET /weaving-issues/by-point
 *    gộp qua mọi PO, thay WeavingService.getByPoint() mock — thêm 2026-08-19.
 *  - material-issues (material-issues-api.ts) — Xuất vật tư tiêu hao Hàn/Sơn
 *    (XuatVatTuTieuHaoPage/PhanPhoiNoiBoPage) + Xác nhận nhận (XacNhanVatTuPage), thay
 *    vat-tu-noi-bo.service.ts. Khác weaving-issues/steel-issues: BE CÓ ghi StockLedger
 *    MATERIAL_ISSUE ngay lúc xuất. 2 phía dùng 2 cách khác nhau (permission khác nhau, rà lại lúc
 *    nối FE): kho key theo productionOrderId (cùng cách resolve với weaving-issues), tổ Hàn/Sơn
 *    KHÔNG có SKU:VIEW/PRODUCTION_ORDER:VIEW nên dùng getMaterialIssuesByStage() (flat, GET
 *    /material-issues?stage=X, không cần resolve PO) — xem comment đầu material-issues-api.ts.
 *  - packaging-issues (packaging-issues-api.ts) — Xuất vật tư đóng gói (WarehouseXuatPage scope
 *    'vat-tu-tp'), thay MOCK. Khác material-issues: KHÔNG có bước "tổ xác nhận nhận" (cả kho
 *    nguồn vat-tu-tp lẫn đích thanh-pham đều là thủ kho) — ghi StockLedger ngay lúc xuất. Định mức
 *    nguồn BomAccessoryItem (kind=PACKAGING), không phải ConsumableBom. Thêm 2026-08-19.
 *
 * Mock tương ứng của các module trên đã bị xoá hẳn (không còn export trùng tên để "ghi đè").
 * Thực thi Phôi/Hàn/Sơn/KCS thật (xuất/nhận sắt, KCS, báo sản lượng) đã cutover hết sang
 * steel-issues-api.ts + production-batches-api.ts (XuatSatPage/LenhSanXuatPhoi/KcsPhoiPage/
 * XacNhanSanLuongPage/KcsStagePage/sanxuat core.tsx) - dọn ngày 2026-08-14, xoá luôn
 * phoi-lenh-sx.service.ts (không còn ai đọc `phoiRows`). "Mục đích xuất" (export-purposes) đã xoá
 * hẳn khỏi Admin ngày 2026-08-19 — không có form/trang nào khác đọc danh mục này, không đáng xây
 * BE cho danh mục chết.
 *
 * Đợt dọn dead-code mock 2026-09-18 (quét mock toàn hệ thống, xem
 * docs/audit-2026-09-18-quet-mock-toan-he-thong.html): xoá hẳn mfg.service.ts (uploadContractFile/
 * getMfgWarehouses/getMfgWarehouseItems — 0 trang nào còn gọi, VatTuDashboardPage đã đổi sang
 * getWarehouses/getMaterials/getStockQuants thật từ đợt rebuild 2026-09-14), manh.service.ts
 * (getManhOrders — cùng lý do), notifications.service.ts (updateNotification/deleteNotification —
 * UI đã bỏ nút sửa/xóa từ trước), phoi-sat.service.ts (getDotXuatSat — chỉ được gọi bởi
 * PhoiScreen, orchestrator 3 tầng mock cũ trong sanxuat/core.tsx mà bản thân nó cũng không còn
 * trang nào import, đã xoá cùng đợt). Còn lại đúng 1 màn hình thật vẫn chủ ý chạy mock — system stats
 * (SystemStatusPage.tsx, tự khai báo với người dùng là dữ liệu mock localStorage) — xem báo cáo
 * trên để biết lý do giữ nguyên. (Nhật ký hoạt động + lịch sử duyệt SKU đã đổi sang BE thật 16/11.)
 */
export * from '../lib/mock/services';
export { getUsers, createUser, updateUser, deleteUser, resetUserPassword, setUserActive, getBuyerMaterials, transferBuyerMaterials } from './users-api';
export type { BuyerMaterials } from './users-api';
export { loginUser, getProfile, logoutUser, changePassword } from './auth-api';
export { getMaterials, createMaterial, updateMaterial, bulkUpdateMaterialWaste, deleteMaterial, getMaterialSuppliers, createMaterialSupplier, updateMaterialSupplier, deleteMaterialSupplier } from './materials-api';
export { getMaterialGroups, createMaterialGroup, updateMaterialGroup, deleteMaterialGroup } from './material-groups-api';
export { getMaterialYieldRecipes, createMaterialYieldRecipe, updateMaterialYieldRecipe, deleteMaterialYieldRecipe } from './material-yield-recipes-api';
export {
  getMaterialYieldRecipeDemand,
  getMaterialYieldRecipeIssuesForInvoice, getMaterialYieldRecipeIssuesByStatus, receiveMaterialYieldRecipeIssue,
  recordMaterialYieldStepBatch, submitMaterialYieldStep, getMaterialYieldStepBundlesForInvoice, getMaterialYieldStepBundles,
  getQcReviewsForMaterialYieldStepBundles, reviewMaterialYieldStepQc,
} from './material-yield-recipe-production-api';
export { getOfficeSupplies, createOfficeSupply, updateOfficeSupply, adjustOfficeSupplyQuantity, deleteOfficeSupply, getOfficeSupplyLedger } from './office-supplies-api';
export { getSuppliers, createSupplier, updateSupplier, deleteSupplier } from './suppliers-api';
export {
  getCustomers as getSalesCustomers, createCustomer as createSalesCustomer, updateCustomer as updateSalesCustomer, deleteCustomer as deleteSalesCustomer,
  getCustomers as getMfgExportCustomers, createCustomer as createMfgExportCustomer, updateCustomer as updateMfgExportCustomer, deleteCustomer as deleteMfgExportCustomer,
} from './customers-api';
export { getDefectReasons, createDefectReason, updateDefectReason, deleteDefectReason } from './defect-reasons-api';
export { getWeavingPoints, createWeavingPoint, updateWeavingPoint, deleteWeavingPoint } from './weaving-points-api';
export { getNetworkInfo, getSystemConfig, updateSystemConfig } from './system-config-api';
export { getMfgProducts, createMfgProduct, findMfgProductByCode } from './products-api';
export { getSalesOrders, createSalesOrder, updateSalesOrder, updateSalesOrderItemChoice, cancelSalesOrderItem, deleteSalesOrder } from './sales-orders-api';
export {
  getSkus, getSku, getSkuOptions, createSku, deleteSkus, updateSku,
  updateSkuManhQuota, updateSkuDetailQuota, getSkuOrderOptions, reviewSkuManhQuota, reviewSkuDetailQuota,
  saveSkuManhDraft, clearSkuManhDraft, saveSkuDetailDraft, clearSkuDetailDraft,
  approvePartsSku, approveDetailSku, rejectSkuByBoss, approveFullSku,
  reopenSkuQuota, cancelSkuReopen,
} from './sku-api';
export {
  getProductionInvoices, getProductionInvoice, updateProductionInvoiceItem, recomputeNonSteelPurchase,
  updateProductionInvoiceItemsDeadlines,
  sendItemToBoss, sendPiToBoss, sendPiToBossByPlanner, returnPiByPlanner,
  approveItemByBoss, rejectProdItem, rejectProdItemByQlsx, rejectPiByQlsx,
  approveBatchByBoss, rejectBatchByBoss,
  getCuttingRecheckPending, confirmCuttingRecheck,
} from './production-invoices-api';
export { getWarehouses, createWarehouse, deleteWarehouse } from './warehouses-api';
export {
  getWarehouseTransfers, getWarehouseTransfer, createWarehouseTransfer,
  confirmWarehouseTransfer, rejectWarehouseTransfer,
  getPieceTransferPlan, createPieceWarehouseTransfer,
} from './warehouse-transfers-api';
export { getStockQuants, getStockLedger, adjustStock } from './stock-api';
export { getSegmentBalances, getSegmentOverages, resolveSegmentOverage, stocktakeSegment } from './segment-stock-api';
export { getPhoiOffcuts, addPhoiOffcuts, countPhoiOffcut } from './phoi-offcuts-api';
export { uploadImage, uploadDocument } from './uploads-api';
export {
  getNotifications,
  createNotification,
  markNotificationRead,
  getUnreadCount,
  markAllNotificationsRead,
  archiveNotification,
  getSentAnnouncements,
} from './notifications-api';
export {
  getTransferCheckPieces, getTransferCheckPiecesBatch, recordTransferCheck,
  getTransferCheckDefects, updateTransferCheckDefectPhoto,
} from './transfer-check-api';
export { getPackaging, getPackagingBatch, recordPackaging } from './packaging-api';
export { getWeavingIssuePlan, getWeavingIssuePlanBatch, receiveWeaving, getWeavingByPoint, getCancelledPendingWeavingReceipt } from './weaving-issues-api';
export { getMaterialIssuePlan, getMaterialIssuesByStage, receiveMaterialIssue } from './material-issues-api';
export {
  getMaterialYieldIssuePlan, getMaterialYieldIssuesForOrder, getMaterialYieldIssuesByStatus,
  receiveMaterialYieldIssue,
} from './material-yield-issues-api';
export { getPackagingIssuePlan } from './packaging-issues-api';
export { getAccessoryIssuePlan } from './accessory-issues-api';
export {
  getProductionBatchesByStage, getProductionBatchesForOrder, reviewProductionBatch,
  listProductionOrdersForStage, getProductionBatchPlan, getProductionBatchPlanBatch, reportProductionBatch,
  recordProductionBatch, finishProductionBatch,
  recordPieceStepBatch,
  startProductionOrderFloor, getProductionOrderFloorStartCheck, pauseProductionOrderFloor, finishProductionOrderFloor, resyncProductionOrderBom,
  getQcReviewsForProductionBatches,
  submitPieceStep, getPieceStepBundlesForOrder, getPieceStepBundles,
  getQcReviewsForPieceStepBundles,
  reviewPieceStepQc,
} from './production-batches-api';
export {
  getSteelIssuePlan, getSteelIssuesForInvoice, getSteelIssuesForInvoiceBatch, getPhoiProgressBatch,
  getSteelIssuesByStatus, getSteelIssue, getCutBundles, receiveSteelIssue,
  recordCutBatch, getPhoiProgress, getStepProgress, recordStepBatch, getPiOrderSummary,
  getQcReviewsForSteelIssues, getAllQcReviews, updateQcReviewPhoto,
  getAllCutBundles, finishCutBundle, reviewCutBundleQc, assignCutBundleOrder, assignStepBundleOrder, reassignCutBundleOrder, reassignStepBundleOrder,
  submitStepBundle, reviewStepBundleQc, getStepBundlesForInvoice, getAllStepBundles,
} from './steel-issues-api';
export { getWorkQueue } from './work-queue-api';
