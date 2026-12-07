# Changelog 07/12/2026 — Sửa đợt 2 lỗi chạy thử E2E 05/12 (V13–V22, phía FE)

Phần BE ở changelog cùng tên của BE.

## Kho thành phẩm › Xuất theo đơn hàng (V15)
- "Xác nhận đã xuất" booking xong hiện dòng xanh "Đã xuất booking <số> — phiếu <XK…>" (tự ẩn sau 10 giây).
- "Phiếu đã xuất gần đây" có thêm phiếu XK của booking (booking · khách · số sản phẩm, ảnh phiếu ký), sắp chung theo giờ; kho chỉ có booking
  cũng thấy danh sách này. Bảng cuộn ngang trên điện thoại.

## Kho đầu vào cho Giám đốc / Admin (V21)
- Tab "Lịch sử kho" và "Văn phòng phẩm" có ô "Kho cần xem" thay câu "Không tìm thấy kho phụ trách"; nhớ kho đã chọn. Văn phòng phẩm ở chế độ
  này chỉ xem.

## Tem pallet Sơn (V14)
- Pallet chỉ 1 mảnh: không hiện "Gửi báo thiếu", thay bằng câu hướng dẫn (mảnh hỏng / mất thì thủ kho Sơn bấm "Gỡ" ở tab "Pallet").

## Phôi › Vật tư TP (V17)
- "tồn nguyên liệu thô" → "nguyên liệu thô còn trong kho (chưa xuất)", kèm giải thích khi rê chuột.

## Tổng hợp lệnh SX › Bắt đầu (V18 — chỉ cảnh báo)
- Hộp nhắc hiện cả khi không bắt đầu sớm nếu: KHSX chưa bấm "Đã kiểm" phương án cắt sau đổi xưởng, hoặc hàng mua của lệnh còn chờ về (tối đa
  5 loại, còn lại "và N loại khác"). Tiêu đề khi không sớm: "Kiểm trước khi bắt đầu lệnh". Nút "Vẫn bắt đầu" / "Huỷ".

## Giám đốc › Huỷ lệnh SX trên điện thoại (V19)
- Dạng thẻ cho cả "Chờ duyệt" và "Đã quyết" (lý do đọc được đủ).

## Quản lí khách hàng (V20)
- Cột "Tổng PO đã mua" đổi tên "PO đã hoàn thành" (đúng cách đếm theo quyết định 24/09); không tính dòng SKU đã huỷ.

## Lịch sử đã mua (V22)
- "Hoàn tất lúc" có giờ thật (BE ghi); đề xuất còn dòng chưa nhận đủ ghi "Chưa nhận đủ" thay "—".

## Kiểm
- tsc 0 lỗi, eslint sạch, vitest 11 file / 119 test đạt. Đã xem trên app thử ở 375 px: V15, V18, V19, V20, V21, V22.
