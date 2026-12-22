# 22/12/2026 - Màn hình cho 7 quy định Quản lý chốt sau đợt rà soát 18/12

Cần BE cùng ngày (xem changelog cùng tên ở repo BE).

- **KCS chuyền kiểm - ghi lỗi** (câu 2): tổng lỗi đã ghi + lần này vượt số mảnh chờ nhập đạt thì hiện cảnh báo, nút xác nhận đổi thành "Vẫn ghi thêm lỗi". Người khác vừa ghi trước thì BE trả 409, màn giữ hộp xác nhận và hiện cảnh báo.
- **Hàng SKU đã huỷ** (câu 4): bảng dòng nhận có cột Kho, ghi rõ dòng tạm dừng / chưa Bắt đầu; khác kho Thành phẩm thì phần mềm lập phiếu chuyển kho (nút "Lập phiếu chuyển"), hiện trạng thái phiếu, in và huỷ được khi kho nhận chưa xác nhận.
- **Nhập kho > Nhập nội bộ** (kho Thành phẩm): thêm khối "Hàng đã đóng gói chuyển giữa 2 kho thành phẩm" - kho giao in phiếu, kho nhận nhập số thực nhận + ảnh phiếu đã ký. Mẫu in 02-VT.
- **Giao nhận giữa tổ** (câu 6): lệnh của xưởng khác thì ẩn nút "Mở chặn", có dòng giải thích.
- **Định mức mảnh / chi tiết** (câu 7): câu hỏi khi "Huỷ sửa lại" nói rõ chỉ huỷ phần của mình; Admin huỷ cả mã.
- **Hướng dẫn sử dụng**: cập nhật bài huỷ lệnh, số LSX, định mức, KCS chuyền kiểm.
- Câu 1, 3, 5 không đổi màn hình.
