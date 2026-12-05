# Changelog 05/12/2026 — Thông báo + số đỏ menu, mức Vừa (FE)

Đi cùng changelog cùng tên của BE (`view=action`, `actionCount`, `adminCuttingNeedsAction`, `salesReadyToShip` = số đơn).

## Thay đổi
- **Chuông thông báo, tab "Cần xử lý"** (`services/notifications-api.ts`, `hooks/useNotifications.ts`, `components/NotificationCenter.tsx`):
  lấy `GET /notifications?view=action` = việc đang chờ bạn làm (còn tới khi xong, kể cả đã đọc) + cảnh báo mức Cảnh báo / Khẩn chưa
  đọc (đọc xong thì rời tab, vẫn ở "Tất cả"). Đọc 1 tin / "Đọc tất cả" thì tab tự tải lại. Số trên tab lấy `actionCount` (dự phòng số
  cũ nếu máy chủ chưa có). Hướng dẫn (`Guide/content/journey.ts`) sửa câu tab "Cần xử lý".
- **Link mở màn trắng** (`Manufacturing/MfgApp.tsx`, hàm mới `Manufacturing/pickAllowedTab.ts` + test): link đòi tab mà vai không có thì
  mở tab mặc định của vai (hoặc tab đầu menu).
- **Admin:** số đỏ ở mục "Module nghiệp vụ" (`Admin/AdminApp.tsx`) = phương án cắt sắt cần xử lý tay. Bấm vào vẫn mở tab mặc định
  "Đơn hàng bán"; phương án cắt ở tab "Cắt sắt".
- **Bán hàng "Quản lí đơn hàng"** (`Sales/OrderManagementPage.tsx`): chip "Tất cả (N)" / "Sẵn sàng giao (N)"; mỗi đơn ghi "N SKU sẵn sàng
  giao" (dòng chưa huỷ, chưa giao hết, Đóng gói / Hoàn thành) ở bảng và thẻ điện thoại.
- **QLSX "Tổng hợp lệnh SX"** (`Manufacturing/ThongKePagePlan.tsx`): đã có chip "Chờ kết thúc"; nay bấm Kết thúc (và Bắt đầu / Tạm dừng /
  Tiếp tục) thì số đỏ menu cập nhật ngay.

## Kiểm
- `tsc` sạch; eslint file đổi 0 lỗi (cảnh báo cũ); vitest 14 file / 136 ca xanh.
- App thử: chip "Sẵn sàng giao (2)" khớp số đỏ, lọc đúng 2 đơn, thẻ điện thoại ghi "1 SKU sẵn sàng giao"; tab "Cần xử lý" hiện cảnh báo chưa đọc, đọc xong rời tab; QLSX mở link tab không có → tab mặc định; 375 px không cuộn ngang. Chưa thấy số đỏ Admin > 0 (bản sao không có phương án cắt cần xử lý).
