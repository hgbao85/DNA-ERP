# Changelog 29/12/2026 — Cảnh báo vật tư tự làm chưa có công thức cắt (FE)

- Màn "Định mức vật tư thành phẩm" (Admin và chuyên viên định mức mảnh): dải vàng đầu màn nêu vật tư đang dùng mà chưa có công thức cắt,
  dùng ở SKU nào, lệnh nào, cần bao nhiêu. Khai / bật / xoá công thức xong thì dải tải lại; đủ hết thì tự mất. Có nút Thu gọn.
- Kiểm tra dữ liệu có thêm thẻ cùng nội dung (BE trả, màn hình không sửa).
- Hướng dẫn: thêm một dòng ở bài định mức vật tư thành phẩm.
- Dải thứ hai, mặc định thu gọn: vật tư đã có công thức nhưng chưa bật "Theo tồn chung", cũng chưa được tính mua.

Cần BE cùng ngày (`GET /material-yield-recipes/missing`).
