# Changelog 18/12/2026 — Thống kê báo "Sơn xong" pallet thay công nhân (FE)

Nguyên nhân, luật và phần BE xem changelog BE cùng ngày (`docs/changelog-2026-12-18-pallet-son-thong-ke.md` ở repo BE).

## Lỗi — Mảnh có đan ở tổ Sơn không báo được

**Triệu chứng:** ở màn *Nhập sản lượng*, khi chọn mảnh có đan ở điểm sơn, nút bị khoá với câu "quét tem pallet rồi bấm Sơn xong". Nhưng
công nhân không còn quét được, vì mọi xưởng đã chuyển sang thống kê nhập.

**Sửa:**
- MỚI `src/modules/pages/StatsEntry/EntryPalletPanel.tsx`:
  - Khi chọn mảnh có đan ở điểm sơn, chỗ ô nhập số đổi thành danh sách pallet Chờ sơn của lệnh + mảnh đó.
  - Mỗi pallet có nút "Sơn xong" và "Báo thiếu" (nhập số + lý do), đều qua bảng xác nhận "Đúng, lưu cho <công nhân>".
  - Lưu xong thì hiện dòng thông báo, tải lại số "còn báo được" và "Lần nhập gần đây".
  - Chưa có pallet thì nhắc báo thủ kho Sơn xếp pallet.
- `EntryPieceForm.tsx`: thêm `palletSlot`, chỉ dùng cho mảnh có đan ở tổ Sơn.
- `MachineEntry.tsx`: truyền panel vào form và xử lý sau khi lưu.
- `src/services/floor-entry-api.ts`: thêm `listEntryPallets` và `postEntryPalletPaint`. Khoá chống gửi trùng dùng `useRetrySafeKey`
  như các nút lưu khác.

**Kiểm:** tsc, eslint, toàn bộ vitest và `next build` đều qua. Đã thử trên giao diện với tài khoản thống kê thật: "Sơn xong" pallet
3 mảnh và "Báo thiếu" 3/4.
