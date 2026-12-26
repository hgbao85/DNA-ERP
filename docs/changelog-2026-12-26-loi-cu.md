# 26/12/2026 - Sửa các lỗi cũ (phần giao diện)

Lý do, phần máy chủ và giới hạn đã biết: xem changelog cùng tên ở repo BE. Đưa BE lên trước hoặc cùng lúc.

- **Lỗi tải không còn hiện thành "không có gì":** Đơn đặt hàng, Lệnh mua vật tư, Theo dõi mua hàng, Lịch sử đã mua, Nhập kho nhận hàng, Tổng hợp vật tư, Tổng
  hợp lệnh SX, Tệp đính kèm, Đề xuất mua (Quản trị), xuất vật tư tiêu hao, chân nhôm. Lần đầu tải thì ghi "Đang tải", lỗi thì có nút Thử lại; tải
  ngầm lỗi thì giữ số đang xem. Đổi lệnh / đổi tài khoản không còn thấy số của lệnh / người trước (`hooks/useKeyedFetch.ts`).
- **Đã lưu mà tải lại lỗi:** hiện "Đã lưu. Danh sách chưa cập nhật", không báo "thất bại". Băng tự mất khi tải lại được.
- **Đơn đặt hàng:** quy cách nệm, "Đang gỡ… / Đã gỡ", nút phụ mờ khi chờ, hộp "Sếp đã duyệt" cuộn được trên màn thấp.
- **Số lệnh** ở đầu trang chi tiết Lệnh mua vật tư, Theo dõi mua hàng, Lịch sử đã mua.
- **Chân nhôm (Kho, Tổ Phôi, Thống kê):** hiện số cần làm và còn được xuất do máy chủ tính, không tự trừ thêm. KCS duyệt xong thì số tự đổi.
- **Quản trị, Lệnh sản xuất:** nút "Đóng nốt dòng mua" cho lệnh đã huỷ, bộ lọc "Đã huỷ".
- **Kế hoạch xuất và Chuyền kiểm báo đúng lỗi tải:** 4 hàm lấy kế hoạch (vật tư hàn / sơn, vật tư thành phẩm, đan, mảnh chuyền kiểm) trước đây đổi lỗi thành danh
  sách rỗng nên màn ghi "không có vật tư nào"; nay báo lỗi, có nút Thử lại.
- **SKU đã huỷ** không còn trong danh sách xuất vật tư, xuất đan; màn Xuất sắt trong phôi không ghi tên SKU đã huỷ của lệnh gộp.
- **Tổ Phôi, Thống kê nhập tay:** lệnh chỉ có vật tư thành phẩm hiện số lệnh, không hiện mã đơn (hai lệnh cùng đơn trước đây trông giống nhau).
- **Khác:** "Không cần mua" thay "Đủ tồn kho (0 …)"; Vật tư cần về bấm "Theo ngày" ăn ngay, tổng tách theo kho; Lịch sử KCS Hàn / Sơn ghi số không đạt;
  hướng dẫn trong app cập nhật theo.
