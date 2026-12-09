# Changelog 09/12/2026 — Chuyền kiểm / đóng gói ghi tên công nhân + bỏ quét QR của công nhân (FE)

Phần máy chủ, dữ liệu và ghi chú deploy ở changelog cùng tên của BE. Xây trên gói 2 đợt 1 (thống kê nhập thay, 08/12).

## Thủ kho thành phẩm › Chuyền kiểm / Đóng gói
- Kho đã được Admin bật "nhập thay công nhân": ô "Công nhân đã làm" (tìm tên không dấu) đặt trước ô số; nút Lưu mờ kèm lý do tới khi
  chọn; hộp "Kiểm lại trước khi lưu" (công nhân · lệnh · SKU · mảnh · số · lỗi ghi kèm) với "Đúng, lưu" / "Sửa lại". Kho chưa bật: như cũ.
- Khối "Lần nhập gần đây" (giờ · lệnh · SKU · mảnh · số · người làm hoặc "Chưa rõ người" · nhập bởi).
- Hộp nhập không còn tràn ngang ở khổ 375 px. Phần nhập lỗi (lý do, ảnh) của chuyền kiểm giữ nguyên.

## Công nhân — đăng nhập web
- Công nhân đăng nhập ở trang đăng nhập chính; `/floor` chỉ còn trang "Sản lượng của tôi" (Phôi / Hàn / Sơn như cũ; Chuyền kiểm / Đóng gói
  bảng mới theo ngày, tổng "mảnh" / "thùng", tối đa 62 ngày) + "Đổi mật khẩu" + "Đăng xuất". Bỏ màn quét QR, form báo, màn đặt PIN;
  link tem cũ mở ra cũng chỉ thấy trang này. Tài khoản không phải công nhân vào `/floor` thấy câu nhắc + nút về trang chính.

## QLSX › Sản lượng xưởng › Công nhân
- Tạo công nhân có ô Mật khẩu (tối thiểu 8). Tổ Chuyền kiểm / Đóng gói luôn chọn được, bắt chọn "Kho thành phẩm". Nút "Sửa tổ".
  "Cho đặt lại PIN" → "Đặt lại mật khẩu". Trạng thái "Chưa có mật khẩu" / "Đã có mật khẩu".

## Admin, Nhập sản lượng, chữ
- Admin › Người dùng: bỏ khối bật / tắt theo xưởng; thêm khối bật / tắt "nhập thay công nhân chuyền kiểm / đóng gói" theo kho thành phẩm
  (hộp xác nhận nói rõ hệ quả).
- Nhập sản lượng › Nhập theo máy, máy cắt: khối "Việc của máy" (kế hoạch QLSX chia cho máy — lệnh, loại sắt, số cây, kiểu cắt, còn
  khoảng bao nhiêu cây) hiện sau khi chọn công nhân; nút "Nhập cho lệnh này" chọn sẵn lệnh và loại sắt của dòng. Trước đây khối này chỉ
  có ở màn quét của công nhân (đã bỏ).
- Người thống kê quét tem QR máy (`/floor?ws=`) bằng camera điện thoại → mở thẳng Nhập sản lượng, xưởng / tổ / máy chọn sẵn, dòng
  "Đã chọn theo tem: <máy>"; tem Khu nhận sắt → tab Nhận sắt chọn sẵn xưởng. Chưa đăng nhập: trang đăng nhập nhận `?next=` (chỉ đường
  dẫn nội bộ) nên đăng nhập xong quay lại đúng tem. Tài khoản không dùng được Nhập sản lượng (vd thủ kho thành phẩm) vẫn thấy câu "Màn
  quét đã bỏ". Hướng dẫn trong app sửa chữ "tem QR không còn dùng" thành "tem để người thống kê quét mở nhanh".
- Nhập sản lượng: tab "Nhận sắt" (người thống kê có tổ Phôi): chọn xưởng → lô chờ nhận → gõ số cây đếm được (nút "Đủ N cây", không nhận
  0) → xác nhận.
- Hướng dẫn trong app viết lại (công nhân đăng nhập web, bài mới cho người thống kê, tab Công nhân, chuyền kiểm / đóng gói); chữ trên màn
  Lệnh sản xuất Phôi / Hàn / Sơn và Xác nhận nhận sắt không còn "quét mã QR".
