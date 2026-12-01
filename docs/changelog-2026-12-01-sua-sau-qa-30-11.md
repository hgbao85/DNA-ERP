# 01/12/2026 - Sửa sau đợt QA toàn hệ thống 30/11 (phía FE)

Nguồn: quản lý trả lời 8 câu hỏi sau đợt QA giao diện 30/11. BE cùng ngày: `DNA-ERP-BE/docs/changelog-2026-12-01-sua-sau-qa-30-11.md`.
FE tương thích BE cũ (trường mới không có thì hiện như cũ).

## 1. App công nhân - báo cắt / Uốn / Dập: "theo phương án N" (câu 1)
- Dòng tiến độ cỡ đoạn thành "Đã cắt 0/20 · theo phương án 21 · còn báo được 21" khi phương án cắt ra dư (`planSurplus` > 0) và cỡ chưa
  đủ. Không đổi cách tính, không đổi câu chặn đỏ. Hàm thuần `segmentPlanText` (`Floor/scan/scanModel.ts`) + test. Hướng dẫn trong app
  (manufacturing) thêm câu giải thích.

## 2. Hộp Giám đốc duyệt huỷ: dòng lỗi riêng (câu 2, L-04)
- `CancelImpactPanel`: dòng `kind = FAILED` (đoạn lỗi / KCS ghi thiếu) xuống dòng riêng, nền đỏ nhạt; `PENDING` chữ xám; chú thích
  "KCS đạt = số KCS đã chấm đạt; đoạn / mảnh lỗi ghi riêng" chỉ hiện khi có dòng lỗi.

## 3. Đơn hàng của Sales: nhãn "Từng huỷ lệnh" (câu 3)
- Chi tiết đơn, tab Sản xuất: chip "Từng huỷ lệnh <lệnh> · <ngày> · <lý do>" (lần mới nhất, "+N lần khác" nếu nhiều lần); bấm mở khối
  "Lịch sử huỷ lệnh" (lệnh, ngày, số lượng, lý do, ghi chú Giám đốc). Chip giữ mãi, không hiện ở thẻ danh sách ngoài.
  Model thuần `Sales/cancelHistoryModel.ts` + test.

## 4. Xuất sắt trong phôi: không cho đổi chiều dài lệch phương án (câu 4 phần làm ngay, L-02)
- Phương án có chiều dài cây: ô "Dài cây" thành ô chọn trong các chiều dài của phương án (khoá khi chỉ 1 chiều dài); thêm cây lệch chiều
  dài bị chặn ngay tại chỗ, không đợi BE 400. Phương án cũ không có chiều dài: nhập tay như cũ.
- Cột Tồn kho: "chưa có cây Xmm, chờ mua về" (cây lẻ kho Phôi: "chưa có cây Xmm trong kho Phôi - báo người lập kế hoạch tính lại phương
  án"); có tồn chiều dài khác thì thêm "Kho đang có: ... (không dùng cho lệnh này)".
- Điện thoại: cột Tồn kho rộng tối thiểu 170 px khi có dòng "Kho đang có" (trước bị ép còn ~45 px, chữ dựng đứng).
- Đổi lệnh thì chiều dài / số cây đã chọn ở lệnh trước được xoá (sửa lỗi QA review: chiều dài dính sang lệnh khác).
- Model thuần `InboundWarehouse/steelIssueModel.ts` + test.

## 5. Giám đốc chỉ xem và duyệt (câu 7, DG-02 / L-03)
- Helper `utils/writeAccess.ts`: "Giám đốc thuần" = BOSS không kiêm Sales / Mua hàng / KHSX / QL vật tư / Điều phối đan / kho. Giám đốc
  kiêm vai nào giữ quyền ghi của vai đó.
- Ẩn nút / form ghi với Giám đốc thuần: Kho đầu vào (chuyền kiểm, đóng gói, chuyển kho - ẩn form lập phiếu, nhập kho - xem danh sách và chi
  tiết, ẩn nhận / xác nhận / từ chối; ẩn tab Xuất theo đơn hàng), Bán hàng (booking, khách hàng), Mua hàng (lệnh mua, đơn đặt hàng, theo
  dõi, file duyệt - giữ Xem file), Nhà cung cấp, Kế hoạch SX (Tối ưu cắt sắt chỉ xem kết quả, không tự chọn / không gọi tính thử; Hàng SKU
  huỷ). Mọi nút Duyệt / Từ chối của Giám đốc giữ nguyên. Dòng phụ "Giám đốc chỉ xem" ở Chuyển kho, Nhập kho, Tối ưu cắt sắt; Chuyền kiểm / Đóng gói ghi "(chỉ xem)" ở dòng hướng dẫn đầu trang.
- `?m=` trên địa chỉ: chỉ Giám đốc thuần được mở phân hệ khác phân hệ mặc định (trừ Quản trị / QL vật tư - gõ `?m=admin` thì ở nguyên phân hệ đang mở, không vào Quản trị); tài
  khoản khác chỉ nhận phân hệ mặc định như trước. Badge "Tối ưu cắt sắt" chỉ hiện với người được tính.
- Khách hàng: lưu lỗi (vd 403) nay hiện câu báo trong hộp, áp mọi vai (trước nuốt lỗi).
- Hướng dẫn trong app (boss) thêm đoạn "Giám đốc chỉ xem và duyệt".

## 6. Khung hàn (Hàn) và Mảnh chờ đan (Sơn): ghi lệnh + PO từng dòng (câu 8)
- Mỗi dòng sản phẩm có dòng phụ "Lệnh … · PO … · N loại mảnh" (mã PI đổi sang số lệnh qua bảng mã lệnh có sẵn); trang chi tiết có "Lệnh …
  · PO …" dưới tên. Chú thích đầu bảng: cùng sản phẩm nhiều dòng là khác lệnh / PO. Model thuần `Han/khoKhungModel.ts` + test.

## 7. Hướng dẫn trong app khớp code (rà tài liệu chiều 01/12)
- Quản trị > Cấu hình hệ thống: khung gộp ngày (mặc định 5) chỉ để xếp gợi ý gộp, không còn chặn từ 24/11; tối đa SKU mỗi lệnh gộp vẫn chặn (trước ghi "luật cứng").
- Kế hoạch SX: cây mua cuối chỉ chạy khi IT bật quản đoạn theo lệnh (hiện chưa bật) - khớp `last_bar_fill: isSegmentStockEnabled()` phía BE.
- Giám đốc (duyệt huỷ) và Sản xuất (báo cắt, Tổng kết cắt, Sắt SKU đã huỷ, KCS): "đoạn vào phần dư kho Phôi" và "(+N có sẵn trong kho)" ghi rõ chỉ khi bật quản đoạn theo lệnh; đoạn dư theo phương án không còn gắn với "khúc thừa cây mua cuối".
- Chỉ đổi chữ (`Guide/content/admin.ts`, `productionPlan.ts`, `boss.ts`, `manufacturing.ts`), không đổi luồng.

## Kiểm tra
- vitest toàn bộ: 97 bộ / 1.140 test đạt; tsc sạch; eslint 0 lỗi.
