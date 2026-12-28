# 28/12/2026 - Sửa tiếp theo bảng chấm giao diện

- **Xác nhận cọc:** bấm nhãn cọc ở danh sách đơn hàng thì hỏi lại, nêu mã đơn và khách, rồi mới đổi. Bỏ xác nhận cũng hỏi.
- **Chữ xám nhạt:** đậm hơn ở cả giao diện sáng và tối, đạt 4,5:1 trên các nền chung. Có test giữ mức này.
- **Tổng hợp vật tư trên điện thoại:** chia trang 30 thẻ. Máy tính giữ bảng như cũ.
- **Màn báo lỗi:** một màn hỏng thì chỉ vùng nội dung báo lỗi, menu vẫn dùng được. Trang đang mở là bản cũ thì mời tải lại.
- **Chữ:**
  - SKU bị từ chối: KHSX thấy nhãn đỏ như bên định mức (trước là vàng).
  - Phân hệ "Kho đầu vào" đổi tên thành "Kho", vì gồm cả kho thành phẩm.
  - Trang đăng nhập giới thiệu đúng phần mềm quản lý sản xuất.
- **CI:** GitHub Actions chạy lint, test và build cho nhánh `demo`.
- **README** cho repo giao diện; `.env.example` ghi đúng biến `NEXT_PUBLIC_API_BASE_URL` (biến `BACKEND_ORIGIN` cũ không còn chỗ nào dùng).

Không đổi API, không có migration.
