# Changelog 02/12/2026 — Tổ Phôi xem bảng "Đồng bộ Phôi – Hàn" + nhãn "Chưa có phôi" (FE)

## Vì sao

Trong nhóm chat tiến độ, tổ Hàn vẫn ghi "CHƯA CÓ PHÔI" cạnh mảnh đang chờ trong bảng Excel. Tổ Phôi phải đọc ảnh đó mới biết cần
cắt gì trước. ERP đã có bảng "Đồng bộ Phôi – Hàn" (Phôi đã đủ bao nhiêu mảnh, Hàn đã hàn bao nhiêu) nhưng chỉ KHSX / QLSX / Giám đốc
mở được (trong "Tổng hợp lệnh SX"), và chưa chỉ ra mảnh nào Hàn đang chờ.

## Đã đổi

- Menu Sản xuất của tổ Phôi có mục mới **Đồng bộ Phôi – Hàn** (sau "Tiến độ theo ngày"): cùng bảng QLSX đang xem, chỉ xem.
  Tổ Hàn / Sơn / KCS không có mục này (gõ thẳng đường dẫn cũng không hiện bảng).
- Nhãn **Chưa có phôi** (màu cam) dưới tên mảnh, và dòng đầu mỗi lệnh ghi "Chưa có phôi: N mảnh". Gắn khi đủ cả:
  - lệnh đó tổ Hàn đã báo ít nhất 1 mảnh (luỹ kế hoặc hôm nay) — Hàn đang làm lệnh này;
  - mảnh đã hàn hết số phôi đồng bộ (cột "Còn chưa hàn" = 0) mà số đã hàn vẫn nhỏ hơn số cần;
  - mảnh có số Phôi và không mang nhãn "Hàn vượt Phôi" (số 2 tổ đang lệch thì nhãn đó đã báo).
  Lệnh Hàn chưa hàn mảnh nào thì không gắn (đã có lọc "Phôi chưa đủ"), để nhãn chỉ nhắc đúng chỗ Hàn đang đứng chờ.
- Bộ lọc mới **Chưa có phôi** (ngay sau "Tất cả"); dòng giải thích đầu bảng thêm 1 câu về nhãn. QLSX / KHSX / Giám đốc cũng thấy
  nhãn và bộ lọc này.
- Hướng dẫn trong app: bài "Đồng bộ Phôi – Hàn" thêm vai Tổ Phôi, cách mở từ menu tổ Phôi, ý nghĩa nhãn; danh sách menu tổ Phôi thêm
  mục mới.

File: `src/modules/pages/Manufacturing/pieceSyncModel.ts` (`hanStartedOrderIds`, `waitingForPhoi`, lọc `CHUA_CO_PHOI`, nhóm có
`hanStarted` / `waitingCount`), `pieceSyncModel.test.ts`, `PieceSyncView.tsx` (nhãn, bộ lọc, `viewSwitch` không bắt buộc),
`MfgApp.tsx` (mục menu `dong-bo-phoi-han`), `src/modules/pages/Guide/content/productionPlan.ts`, `manufacturing.ts`.

BE không đổi: `GET /piece-sync-board` đã dùng quyền xem Đợt sản xuất mà tài khoản tổ Phôi có sẵn (gọi thử trên app thử: 200).

## Kiểm tra

- `npx tsc --noEmit` sạch; eslint sạch trên file đổi (2 cảnh báo cũ ở MfgApp.tsx).
- Vitest: model Đồng bộ (thêm 4 ca "Chưa có phôi") + tìm kiếm hướng dẫn + màn Hàn: 5 file, 60 test xanh.
- App thử (bản sao dữ liệu): tổ Phôi thấy mục mới và bảng, lọc "Chưa có phôi" ra đúng 1 mảnh (lệnh Hàn đã hàn mảnh khác, mảnh này
  chưa có phôi); QLSX thấy nhãn ở "Tổng hợp lệnh SX"; tổ Hàn không có mục; 1366 px và 375 px không tràn trang.

## Deploy

- Chỉ FE; không biến môi trường mới, không cần BE mới.
