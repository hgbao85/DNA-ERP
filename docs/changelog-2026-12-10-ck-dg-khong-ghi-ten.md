# Changelog 10/12/2026 — Chuyền kiểm / đóng gói không ghi tên công nhân (FE)

Quản lý xưởng chốt 09/12: chuyền kiểm / đóng gói KHÔNG ghi tên công nhân; thủ kho thành phẩm nhập số như đang chạy, số dùng tính
lương chia cho cả tổ. Ẩn phần giao diện của "thủ kho nhập thay, ghi tên công nhân CK / ĐG" (09/12). Phần BE ở changelog cùng tên của
BE (route bật công tắc theo kho thành phẩm trả 400).

## Đổi
- **Admin › Quản lý kho:** không còn công tắc bật "Nhập thay công nhân" dưới kho thành phẩm. Kho nào đang bật thì chỉ hiện dòng "Kho
  này đang bật nhập thay công nhân - chuyền kiểm / đóng gói không ghi tên (chốt 09/12)" + nút **Tắt** (hỏi xác nhận).
- **QLSX › Sản lượng xưởng › Công nhân:** form "Thêm công nhân" không còn tổ Chuyền kiểm / Đóng gói và ô Kho thành phẩm. "Sửa tổ"
  không đưa CK / ĐG vào lựa chọn, trừ công nhân đang ở đúng tổ đó (giữ hiển thị, đổi sang tổ khác được). KCS chuyền kiểm như cũ
  (chỉ khi bật cờ quét QR chuyền kiểm / đóng gói).
- **Màn kho Chuyền kiểm / Đóng gói:** kho tắt (luôn luôn từ nay) không hiện chữ nào về chọn công nhân; chữ chờ tải đổi thành "Đang
  tải…".
- **Hướng dẫn trong app** (Admin, QLSX, kho): bỏ các bước bật nhập thay theo kho thành phẩm, tạo tài khoản công nhân CK / ĐG, chọn
  "Công nhân đã làm"; thay bằng "thủ kho nhập số cho cả tổ, không ghi tên công nhân".
- Logic ghi tên khi kho bật giữ nguyên (ngủ yên).

## Kiểm
- tsc sạch, eslint sạch; vitest Floor + Manufacturing + Guide + InboundWarehouse 54 file / 710 test đạt.
