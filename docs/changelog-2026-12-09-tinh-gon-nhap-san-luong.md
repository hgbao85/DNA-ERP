# Changelog 09/12/2026 — Tinh gọn luồng thống kê nhập thay (FE)

Sau review trải nghiệm trên bản sao dữ liệu bản demo. Phần BE ở changelog cùng tên của BE. Xây trên
`changelog-2026-12-09-sua-sau-review-thong-ke-nhap.md`.

## Nhập sản lượng (người thống kê)
- Mục "Nhập sản lượng" đứng đầu menu với tài khoản được nhập thay.
- 4 bước chọn gập thành 1 dòng "Xưởng · Tổ · Máy · Công nhân", mỗi phần có nút "Đổi"; chỉ bước chưa chọn mới mở ra.
- Chọn xưởng một lần dùng chung cho cả 3 tab (Nhập theo máy, Nhập tay, Nhận sắt), cùng kiểu nút; tab "Nhập tay" rút tên cho gọn.
- Lệnh / sản phẩm đang tạm dừng hoặc chưa cho làm xếp cuối, mờ, có nhãn "Tạm dừng" / "Chưa cho làm"; mặc định chọn lệnh đang làm được.
- Câu về sắt đúng tình huống: "Kho chưa xuất sắt … - báo thủ kho xuất"; hoặc "Kho đã xuất, xưởng chưa nhận" kèm nút **Nhận ngay**
  (mở tab Nhận sắt, chọn sẵn lô).
- "Việc của máy": mỗi lệnh 1 dòng, chỉ dòng đang chọn mở chi tiết; trên điện thoại chỉ hiện dòng đang chọn + "Xem việc của máy (N)".
- "Lần nhập gần đây": 5 dòng + "Xem thêm".
- Nút lưu ghi "Lưu cho <tên công nhân>".
- Danh sách công nhân trống mà còn công nhân chưa gắn xưởng: "Có N công nhân tổ … chưa gắn xưởng — báo QLSX gắn xưởng ở Sản lượng
  xưởng › Công nhân".
- Trang ngắn lại khoảng 60% (máy tính ~4.900 → ~2.000 px; điện thoại ~5.700 → ~2.500 px).

## QLSX › Sản lượng xưởng › Công nhân
- Form "Thêm công nhân" có ô **Xưởng** (QLSX gắn xưởng: chọn sẵn, khoá; không gắn: bắt chọn với tổ Phôi / Hàn / Sơn).
- Bảng / thẻ công nhân có cột **Xưởng** đổi ngay (hỏi xác nhận, đổi xưởng thì công nhân bị đăng xuất trên mọi máy); công nhân Phôi /
  Hàn / Sơn chưa gắn xưởng có viền vàng.

## Admin
- Người dùng: dòng tài khoản công nhân có nút **Xưởng** (thay "Nhập thay"); cột Chức năng tách dòng "Nhập thay: …" và dòng kho.
- Công tắc "Nhập thay công nhân" theo kho thành phẩm chuyển sang **Quản lý kho**, dưới từng kho thành phẩm đang dùng.

## Kho thành phẩm › Chuyền kiểm / Đóng gói
- Luôn ở chế độ nhập (không còn "chỉ để theo dõi" khi bật quét QR); bảng theo dõi đợt quét QR / đối chiếu đóng gói cũ thành khối gập
  "Xem: …" (chỉ khi bật cờ).
- Chuyền kiểm có **Nhập nhiều mảnh một lần**: mỗi mảnh còn kiểm được 1 ô "Số đạt", chọn công nhân 1 lần (khi kho bật), 1 nút lưu, kết
  quả từng dòng. Mảnh có lỗi vẫn dùng hộp "Kiểm". Lỗi mạng: không cho bấm lại ngay, tự tải lại bảng và báo "Chưa rõ đã lưu chưa - xem
  cột Đã kiểm / Lần nhập gần đây".
- Nút lưu ghi "Lưu cho <tên>" khi đã chọn công nhân.

## Chung
- Băng "Lệnh đang tạm dừng" chỉ còn 1 dòng "N lệnh đang tạm dừng" + nút Xem.
- Màn công nhân: thẻ KCS ghi "tính theo cả tổ - xem ở báo cáo của tổ"; danh sách trống "Chưa có lần nhập nào cho bạn…"; tên tab
  "Sản lượng của tôi".
- Hướng dẫn trong app (Admin, QLSX, kho) cập nhật theo các nút mới.
- Bỏ mã không còn dùng: màn quét báo số cũ của công nhân (ReportTab + 4 form) và màn công nhân tự báo chuyền kiểm / đóng gói.

## Kiểm
- tsc 0 lỗi, eslint không lỗi; vitest 96 file / 1.139 test (StatsEntry, Floor, Admin, InboundWarehouse, Manufacturing, components,
  utils, Guide). Đã xem trên app thử (bản sao dữ liệu bản demo 09/12) ở máy tính và 375 px: Nhập sản lượng, QLSX Công nhân, Admin
  Người dùng + Quản lý kho, Chuyền kiểm nhập nhiều mảnh.
