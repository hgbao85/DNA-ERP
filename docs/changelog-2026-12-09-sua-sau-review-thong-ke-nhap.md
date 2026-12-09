# Changelog 09/12/2026 — Sửa sau review gói thống kê nhập thay công nhân (FE)

Phần BE ở changelog cùng tên của BE.

## Admin nhập thay ngay
- Phân hệ Quản trị có mục **Nhập sản lượng** (sau "Máy & tem QR"): Admin nhập theo máy, nhập tay, nhận sắt cho cả tổ Phôi / Hàn / Sơn,
  không cần tự gán tổ. Quét tem bằng điện thoại khi đăng nhập Admin mở thẳng mục này.

## Tem QR in
- Tiêu đề tem đổi "BÁO …" → "NHẬP SỐ ĐOẠN CẮT / NHẬP <CÔNG ĐOẠN> / NHẬP SỐ MẢNH / NHẬP CHUYỀN KIỂM / NHẬP ĐÓNG GÓI".
- Câu dưới tem: "Người thống kê: quét mã bằng camera điện thoại, đăng nhập rồi nhập số cho công nhân." (tem Khu nhận sắt: "Người thống
  kê: quét mã để mở mục Nhận sắt."). Tem đã dán ở máy giữ nguyên, không cần in lại.

## Sản lượng của tôi (công nhân)
- Hiện cả lần người thống kê nhập tay cho mình: pat / mảnh vật tư thành phẩm, chân nhôm, chốt / pat tồn chung — tên mảnh hoặc vật tư,
  công đoạn, số + đơn vị, "nhập bởi …", trạng thái KCS; dòng tồn chung ghi "Tồn chung". Tổng đầu ngày không cộng lẫn cái / kg vào số mảnh.
- Thẻ "Số đã làm" có thêm mục cho các loại này.

## Khác
- Đăng nhập: link `/login?next=…` chỉ quay về trang trong app (chặn đường dẫn có ký tự ẩn đưa sang trang ngoài).
- Hướng dẫn: thống nhất "tem dán ở máy giữ nguyên; người thống kê quét tem để mở sẵn máy ở mục Nhập sản lượng; công nhân không quét".
- Người dùng › Nhập thay (gán tổ) và bật / tắt nhập thay theo kho: lỗi hiện câu tiếng Việt của máy chủ.

## Kiểm
- tsc 0 lỗi, eslint sạch; vitest Floor 31 file / 455, StatsEntry + safeNextPath 93 test đạt. Đã xem trên app thử (bản sao dữ liệu
  bản demo 09/12): Admin › Nhập sản lượng ở máy tính và 375 px.
