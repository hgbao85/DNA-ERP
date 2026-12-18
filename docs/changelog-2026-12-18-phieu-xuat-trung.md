# Changelog 18/12/2026 — Chặn lập 2 phiếu XK cho cùng một số vật tư (FE)

Nguyên nhân, luật và phần BE xem changelog BE cùng ngày (`docs/changelog-2026-12-18-phieu-xuat-trung.md` ở repo BE).

**Triệu chứng:** lập phiếu XK xong, cột "Còn xuất" vẫn giữ số cũ, nên lập được phiếu thứ 2 cho cùng số. Màn vật tư Hàn / Sơn / vật tư TP
còn ghi "đã xuất đủ" trong khi hàng mới nằm trên phiếu chờ ký.

**Sửa:**
- BE trả `remainingToIssue` đã trừ phần chờ ký, kèm trường `pendingSlipQty`. Đã thêm trường vào kiểu ở `packaging-issues-api`,
  `accessory-issues-api`, `material-issues-api`, `material-yield-issues-api`.
- `WarehouseXuatPage` (đóng gói / phụ kiện):
  - Lập phiếu xong thì tải lại danh sách, trước đây chỉ xoá ô nhập.
  - Cột "Còn xuất" ghi thêm "N chờ ký".
- `XuatVatTuTieuHaoPage` (Hàn / Sơn) và `XuatVatTuThanhPhamPage`:
  - Cột "Còn phải xuất" ghi thêm "N chờ ký".
  - Phần còn lại đang nằm trên phiếu chờ ký thì cột Xuất ghi "đã lập phiếu, chờ ký" thay vì "đã xuất đủ".
- `accessoryIssueModel.ts`: dòng phụ kiện mang `pendingSlipQty`.
- Số "Còn xuất" / "Còn phải xuất" hiển thị từ 0. BE cố ý trả số thật, có thể âm khi phiếu chờ ký vượt định mức: định mức giảm sau khi lập
  phiếu, hoặc phiếu lập trước bản sửa. Khi đó màn hiện thêm dòng đỏ "Phiếu chờ ký vượt N … - huỷ bớt phiếu".
- Đóng gói / phụ kiện: dòng hết số do đã lập phiếu thì cột Xuất ghi "Đã lập phiếu, chờ ký" thay vì "Hết hàng".

**Kiểm:**
- Thử trên giao diện với thủ kho thành phẩm: lập phiếu 8 thùng carton. Màn tải lại ngay, hiện "Thực có 0 · 8 chờ ký" và "Đã lập phiếu,
  chờ ký".
- Giảm số bộ lệnh trên bản sao để phiếu chờ ký vượt định mức: màn Hàn hiện 0, "10 chờ ký" và dòng đỏ "vượt 4".
- tsc, eslint, toàn bộ vitest đều qua.
- Thử trên giao diện với thủ kho Hàn: lập phiếu 6 cuộn dây hàn. Quay lại màn thì hiện "Còn phải xuất 0 · 10 chờ ký" và "đã lập phiếu,
  chờ ký".

## Sửa sau QA (cùng ngày)

- **Huỷ (hoặc xác nhận) phiếu chờ ký ở bảng "Phiếu chờ ký" của màn xuất đóng gói / phụ kiện thì "Còn xuất" không trả lại cho tới khi F5.**
  - Sửa: `WarehouseXuatPage` nghe realtime `issue-slips` và tải lại danh sách đóng gói / phụ kiện.
  - Thử trên giao diện: huỷ phiếu 8 thùng, "Thực có" về 8 ngay.
- Phần BE (khoá chết, phiếu theo công thức) xem changelog BE.
