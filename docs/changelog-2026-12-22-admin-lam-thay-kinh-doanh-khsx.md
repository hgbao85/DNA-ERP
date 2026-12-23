# 22/12/2026 - Admin làm thay Kinh doanh và Kế hoạch SX (tạo đơn hàng, tạo lệnh sản xuất)

Cần BE cùng ngày (xem changelog cùng tên ở repo BE: mở 6 route tạo lệnh / gửi Sếp / trả lại cho Admin, thêm link thay thế cho 4 tin tính cắt).

- **Menu Quản trị** có nhóm mới **"Làm thay nghiệp vụ"** (ngay sau "Sửa dữ liệu"): *Bán hàng*, *Kế hoạch sản xuất* (đúng tên phân hệ), có mũi tên mở phân hệ. Chỉ tài khoản vai Admin thấy.
- **Admin mở thêm 2 phân hệ** Kinh doanh và Kế hoạch SX (`canOpenModule` ở `moduleSelectorAccess.ts` và `notificationLink.ts`, hằng `ADMIN_DELEGATE_MODULES`). Không mở phân hệ nào khác; trang thẻ chọn phân hệ cũ không đổi. Giám đốc và mọi vai khác không đổi.
- Trong 2 phân hệ này Admin dùng đúng màn của Kinh doanh / KHSX (các màn đã coi Admin là người được ghi). *Tối ưu cắt sắt* vẫn ở chế độ KHSX: chỉ tab *Phương án chờ tạo lệnh*, không có nút Tính (QLSX tính). Giám đốc vẫn duyệt, Admin không có nút duyệt.
- **Khối "Đang làm thay bằng tài khoản Quản trị"** trên thanh trên (`components/shell/AdminActingChip.tsx`) có nút **"Về Quản trị"** (cao 44 px trên điện thoại); nút ở đầu menu đổi chữ thành "Về Quản trị" (`AppShell` prop `backLabel`, mặc định vẫn "Về màn Giám đốc"). Chân menu ghi "Quản trị viên (làm thay)".
- Ở Kế hoạch SX, Admin không thấy số đỏ (Admin không phải người nhận việc). Danh sách lệnh đổi xưởng cần kiểm lại vẫn tải để Admin thấy khung "Đã kiểm" ở *Tối ưu cắt sắt*; chỉ không cộng vào số đỏ.
- **F5 giữ phân hệ** đang làm thay (`utils/moduleOnUserChange.ts`); đổi tài khoản hoặc đăng nhập lại thì về phân hệ mặc định. Chuyển Quản trị ↔ phân hệ làm thay bỏ hết tham số màn trước (tránh mở nhầm trang con trùng tên).
- **Thông báo** trỏ vào Kinh doanh / Kế hoạch SX nay mở được với Admin; 4 tin tính cắt có link thay thế vào *Kế hoạch SX › Tối ưu cắt sắt* (KHSX cũng mở được, trước đây rơi về trang mặc định).
- **Module nghiệp vụ**: khối "Cách làm" thành gạch đầu dòng, chỉ chỗ làm thay.
- **Hướng dẫn sử dụng**: thêm bài "Admin làm thay Bán hàng (Kinh doanh)" và "Admin làm thay Kế hoạch sản xuất (tạo lệnh sản xuất)" (nhóm Bán hàng và Kế hoạch sản xuất thêm vai Admin; Admin đang làm thay mở bằng nút "?" ở thanh trên); bài Tối ưu cắt sắt đổi tên tin "KHSX trả lại phương án cắt" thành "Phương án cắt bị trả lại" cho khớp BE. 23/12: *Hướng dẫn quản trị* (`Guide/content/admin.ts`) thêm bài "Làm thay nghiệp vụ" (bảng việc Admin làm thay được / không được, cách vào và về, chỉ sang 2 bài chi tiết), đặt sau bài Cắt sắt "Tính lại".
- Test: `moduleSelectorAccess.test.ts`, `notificationLink.test.ts` (thêm ca 22/12, đỏ trên code cũ 3 ca), `moduleOnUserChange.test.ts` mới; 6 file / 74 test xanh.
