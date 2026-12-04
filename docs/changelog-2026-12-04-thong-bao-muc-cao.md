# Changelog 04/12/2026 — Sửa lỗi thông báo mức Cao (FE)

Đi cùng changelog cùng tên của BE (route mới `POST /notifications/:id/resolve`, field `manualResolvable`, số đỏ Mua hàng đếm lại).

## Thay đổi
- **Số đỏ Mua hàng** (`Purchasing/PurchasingApp.tsx`): chuyển từ tab "Theo dõi mua hàng" sang tab "Lệnh mua vật tư" - nơi người mua
  duyệt / xin ký dòng chờ. Số = số đề xuất có dòng chờ của chính người mua, bằng "N chờ xử lý" trên màn.
- **Nút "Đã xử lý" trên thông báo** (`NotificationCenter.tsx`, `MyNotificationsPage.tsx`, `hooks/useNotifications.ts`,
  `services/notifications-api.ts`, kiểu `Notification` ở `types/admin.ts`): dòng có `manualResolvable` hiện nút nhỏ "Đã xử lý" dưới
  nội dung (không lồng nút trong nút). Bấm xong dòng rời tab "Cần xử lý" (ở "Tất cả" thành "Đã xử lý"), số chuông cập nhật; lỗi hiện câu
  của máy chủ. 4 loại có nút: nhu cầu giảm dưới số đã ký, số mua bị đặt lại, đổi xưởng nên đổi nơi nhận hàng, giữ phương án cắt cũ.
- **KCS chuyền kiểm** (`Floor/ckdg/KcsChuyenKiemPanel.tsx`): nghe realtime thông báo đợt mới chờ chấm, tải lại danh sách ngay và hiện
  "Có đợt mới: ...". Đang mở form chấm thì chỉ đánh dấu, tải khi quay lại danh sách. Vẫn tự tải mỗi phút.
- **Hướng dẫn** (`Guide/content/journey.ts`, mục thông báo): thêm bước nút "Đã xử lý"; thêm "Lệnh mua vật tư" vào ví dụ số đỏ.

## Kiểm
- `tsc` sạch; eslint các file đổi 0 lỗi (2 cảnh báo cũ ở effect `urlTab` của `PurchasingApp.tsx`, không đụng).
- vitest: `notifications-api.test.ts` 18/18 (2 ca mới); hooks + components 13 file / 100 ca đạt.
- Thử trên app local (bản sao dữ liệu): số đỏ ở "Lệnh mua vật tư" khớp "N chờ xử lý"; bấm "Đã xử lý" dòng biến khỏi "Cần xử lý", số
  chuông giảm; khổ 375 px không tràn ngang; console sạch sau tải lại.
- Chưa thử trên app: màn KCS chuyền kiểm tự tải lại (local đang tắt chuyền kiểm QR).
