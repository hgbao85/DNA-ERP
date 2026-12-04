# Changelog 04/12/2026 — Số mua sắt khi tính lại phương án cắt (FE)

Đi cùng changelog cùng tên của BE (sửa cách tính số cây sắt phải mua khi tính lại phương án cắt; 2 loại thông báo mới "đã xuất dư"
và "lượt tính cắt sắt bị ngắt"). Giao diện không đổi màn nào: thông báo mới hiện ở chuông như các loại khác, nút "Đã xử lý" hiện
theo cờ `manualResolvable` của máy chủ.

## Thay đổi
- **Hướng dẫn** (`Guide/content/journey.ts`, mục thông báo): thêm "lượt tính cắt sắt bị ngắt" vào danh sách thông báo có nút
  "Đã xử lý".

## Kiểm
- `tsc` sạch, eslint file đổi sạch.
