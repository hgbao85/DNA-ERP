# Changelog 08/12/2026 — Thống kê nhập sản lượng thay công nhân (FE, gói 2 đợt 1)

Phần máy chủ, dữ liệu và ghi chú deploy ở changelog cùng tên của BE. Đợt 2 (sửa lần nhập, nút "Báo sai", báo cáo theo người cho thống
kê, Admin nhập thay trên giao diện, pallet Sơn của thống kê, hướng dẫn trong app) CHƯA làm.

## Màn mới "Nhập sản lượng" (tài khoản có tổ được nhập thay)
- Mục menu ở cuối thanh bên, trong phân hệ sẵn có của tài khoản (Kho đầu vào nếu là thủ kho; Sản xuất nếu có tổ). Không đổi luật chọn
  phân hệ.
- Nhập theo máy: chọn xưởng (xưởng chưa bật hiện mờ "chưa bật") → tổ → máy / điểm → công nhân (tìm tên không dấu) → lệnh → SKU → số →
  bảng xác nhận "Đúng, lưu". Lưu xong giữ lựa chọn, ô số trống; "Lần nhập gần đây" có người làm và "nhập bởi". Bấm lại sau lỗi mạng giữ
  nguyên mã gửi. Đổi "Kho đang làm" không mất lựa chọn.
- Nhập tay (pat / vật tư TP, chân nhôm, chốt – pat tồn chung): dùng lại màn nhập tay của Phôi, gọi đường nhập thay.

## Màn có sẵn
- Màn quét của công nhân: xưởng đã chuyển sang thống kê nhập (của công nhân hoặc của máy vừa quét) thì ẩn form báo (kể cả pallet), hiện
  câu nhắc màu thường (không đỏ), không gọi màn quét; tem Khu nhận sắt vẫn mở thẳng.
- "Sản lượng của tôi": "nhập bởi …" chỉ khi người khác nhập (so theo id); xưởng bật có số đã làm theo loại việc (không cộng gộp) và câu
  "KCS chỉ tính theo cả tổ"; kết quả KCS của đợt cả tổ ghi là của tổ; nhãn trạng thái không che chữ ở khổ 375.
- Nhập tay của Phôi (vật tư TP, chân nhôm, tồn chung): xưởng của lệnh đã bật thì bắt chọn "Công nhân đã làm" (nút Lưu / Báo mờ kèm lý do
  tới khi chọn); tài khoản chưa được gán tổ nhập thay thì báo "Tài khoản chưa được gán tổ nhập thay — báo Admin"; khối tồn chung: xưởng
  chưa bật thì không có nút Báo mà có câu nhắc, xưởng chưa có công thức tồn chung thì có câu giải thích.
- KCS Phôi / Hàn / Sơn: đợt cả tổ ghi "Cả tổ", từng lần nhập có người làm và "nhập bởi" — cả thẻ đang mở, đã chốt, đã chấm và hộp Chấm
  của cắt / Uốn (hộp Chấm lô Hàn: xem ở "Lịch sử", chưa liệt kê trong hộp); chốt nhóm công đoạn phụ cả tổ.
- Báo cáo QLSX (Sản lượng xưởng › Báo cáo + Excel): dòng "Cả tổ" tách khỏi "Chưa rõ người".
- Admin › Người dùng: khối bật / tắt "Thống kê nhập thay" từng xưởng (có hộp xác nhận); nút "Nhập thay" ở cột Chức năng: gán tổ nhập
  thay (Phôi / Hàn / Sơn) cho tài khoản thường, chỉ chọn xưởng cho tài khoản công nhân; các nút trong cột chỉ mở đúng hộp của nút; form sửa
  chung của tài khoản công nhân chỉ sửa thông tin thường, có ghi chú chỗ đổi tổ / xưởng; bảng không bị cắt ở khổ 1366.
- Thông tin tài khoản đăng nhập mang thêm tổ được nhập thay.
