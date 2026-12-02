# 02/12/2026 - Sửa chữ trong app cho khớp code (phía FE)

Nguồn: đợt review tài liệu hệ thống 01/12 đối chiếu với code, thấy vài câu người dùng đọc trên màn tả sai cách hệ thống chạy thật.
Chỉ đổi chữ, không đổi logic, API hay quyền. BE cùng ngày: `DNA-ERP-BE/docs/changelog-2026-12-02-sua-chu-lech-code.md` (2 ghi chú code).

## 1. Hộp xác nhận khi nhận hàng đan về (thủ kho Thành phẩm)
- `InboundWarehouse/KhoNhapDanPage.tsx`: câu "Tồn kho thành phẩm sẽ được cộng ngay" thành "Số này dùng để đối chiếu với điểm đan, tồn kho
  thành phẩm chưa thay đổi". BE `weaving-issues.service.ts` hàm `receive()` không ghi sổ kho với lệnh đang chạy.
- Nhánh SKU đã huỷ giữ nguyên câu cũ (vốn đúng: khung vào tồn khung đan kho Thành phẩm).
- Hướng dẫn trong app (`Guide/content/warehouse.ts`, bài `wh-nhap-dan`, bước 2) sửa theo cùng ý.

## 2. Hộp xác nhận "Reset dữ liệu demo" (Admin › Tình trạng hệ thống)
- `Admin/SystemStatusPage.tsx`: bỏ câu "Toàn bộ dữ liệu hiện tại … sẽ bị xóa … không thể hoàn tác". Nút chỉ gọi `mockStore.reset()`
  (dữ liệu mẫu trong trình duyệt), nên câu mới ghi rõ dữ liệu thật trên máy chủ không bị đụng tới.
- Hướng dẫn Admin (`Guide/content/admin.ts`, dòng "Reset dữ liệu demo") bỏ vế "dù dòng xác nhận … như thể sẽ mất toàn bộ".

## 3. Dòng nhắc ở màn Lệnh sản xuất của Phôi / Hàn / Sơn
- `Phoi/LenhSanXuatPhoi.tsx`, `Han/LenhSanXuatHan.tsx`, `Son/LenhSanXuatSon.tsx`: "QLSX hủy lần báo sai ở Sản lượng xưởng" thành
  "báo sai số thì KCS sửa bằng "Thực có" lúc chấm". Từ 23/11 BE trả 403 cho route huỷ lần báo của QLSX (`floor.controller.ts`,
  `REVERSE_REMOVED_MESSAGE`).

## 4. Hướng dẫn Admin: Nhật ký hoạt động
- `Guide/content/admin.ts` (bảng "Bốn màn và giới hạn"): bỏ câu "dữ liệu lưu trong trình duyệt hiện tại, không đồng bộ giữa các máy".
  Màn này đọc nhật ký từ máy chủ (`services/audit-log-api.ts`).

## 5. Chú thích bảng "Số cây/bó theo quy cách" (Admin › Cấu hình hệ thống › Máy cắt)
- `Admin/systemConfig/mcFields.ts` (`MC_SPEC_MORE`): thêm trường hợp chế độ "MC Laser + MC Tự động" (01/12): quy cách ngoài bảng không bị
  chặn, loại sắt đó cắt hết bằng MC Laser. Chế độ MC Tự động thường vẫn chặn như cũ.

## 6. Câu nhắc nhập tồn ban đầu ở màn Vật tư (thêm chiều 02/12, sau khi rà lại tài liệu)
- `Admin/masterData/MaterialsPage.tsx`: câu nhắc "nhờ thủ kho nhập ở Quản lý kho > Sửa tồn" thành "nhờ Admin nhập ở Quản trị > Quản lý
  kho (bấm vào số tồn để sửa)". Câu nhắc sắt phần mềm cũng ghi rõ là Admin nhập. Lý do: màn Quản lý kho chỉ Admin ghi được
  (`Manufacturing/mfgWarehousesModel.ts`, `canWrite: isAdmin`); thủ kho không có màn này, cũng không mở được màn Vật tư.
- Hướng dẫn trong app (`Guide/content/materialsShared.ts`, 3 dòng xử lý sự cố về "Tồn kho ban đầu"): bỏ "nhờ thủ kho kho đó", chỉ còn
  nhờ Admin.

## Kiểm
- Mục 6: `npx eslint` 2 file sạch, `npx tsc --noEmit` sạch, `vitest` `Guide/search.test.ts` 18/18 đạt. App thử, tài khoản Quản lý vật tư
  bấm *Thêm vật tư* rồi chọn Kho: câu mới hiện, câu cũ hết, ở 1366 px và 375 px.
- `npx tsc --noEmit`: sạch. `npx eslint` 8 file đổi: sạch. `vitest` `Admin/systemConfig/validate.test.ts` + `Guide/search.test.ts`:
  33/33 đạt. Không có test nào kiểm câu cũ.
- App thử ở máy (bản sao DB, BE `f1be33a` + 2 ghi chú): 7 màn hiện chữ mới, chữ cũ hết, ở 1366 px và 375 px (trừ 2 màn Admin chỉ kiểm
  desktop); console không lỗi. Ở 375 px có tràn ngang 7 px ở mọi màn, kể cả màn không sửa: có từ trước, không do đợt này.
- Commit + push 02/12/2026 (tự deploy).
