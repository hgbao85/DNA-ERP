# 27/12/2026 - Hộp thoại không mất dữ liệu đang nhập, nút Back / F5 giữ đúng chỗ

## Hộp thoại
- Lớp nền dùng chung `src/components/DialogOverlay.tsx`: `Modal`, `ConfirmModal`, `AdjustReasonModal` và các hộp tự dựng (Lệnh SX, SKU,
  KCS, Kho, Mua hàng, nhập Excel kế hoạch...) đều đi qua đây. Làm hộp mới thì dùng `Modal` hoặc `DialogOverlay`, không tự viết `position: fixed`.
- Bấm ra nền / phím Esc khi đang nhập dở: hỏi "Bạn đang nhập dở". Chưa nhập gì thì đóng ngay. Nút X / Hủy vẫn đóng ngay.
- Esc đóng hộp trên cùng; lịch, danh sách gợi ý, ảnh phóng to đang mở thì Esc chỉ đóng cái đó.
- Con trỏ bàn phím vào hộp khi mở, Tab chạy vòng trong hộp, đóng xong về chỗ cũ.
- Ô mới có phím Esc riêng nằm trong hộp thoại: gọi `e.preventDefault()` để hộp không đóng theo.

## Nút Back / F5 / gửi link
- Bản ghi đang mở nằm trên URL qua `useUrlDetail`: đơn hàng `?po=`, SKU `?sku=`, lệnh `?pi=`, SKU trong lệnh `?order=`.
- Đổi màn, phân hệ hoặc tab lọc thì bỏ các tham số này (`src/hooks/urlStateModel.ts`).
- Đăng nhập xong, Back không quay lại trang đăng nhập.
