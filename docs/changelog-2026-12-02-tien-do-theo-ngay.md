# Changelog 02/12/2026 — Màn "Tiến độ theo ngày" (FE)

## Vì sao

Các tổ Phôi / Hàn / Sơn vẫn chụp bảng Excel theo lệnh (đoạn / mảnh × từng ngày sáng / chiều, tổng, còn thiếu, %) gửi nhóm chat
mỗi ngày. Màn này cho xem đúng bảng đó trong ERP, kèm nút Xuất Excel.

## Đã đổi

- Menu Sản xuất có mục mới **Tiến độ theo ngày**:
  - Tổ Phôi / Hàn / Sơn: ngay sau "Lệnh sản xuất", chỉ xem tổ mình.
  - QLSX: ngay sau "Xem các tổ"; Giám đốc: ngay sau "Lệnh sản xuất". Hai vai này bấm Phôi / Hàn / Sơn để chọn tổ.
- Màn gồm ô Xưởng (nếu có), ô Lệnh (mã lệnh · % · hạn), nút Xuất Excel và bảng:
  - Cột: Tên | Cần | mỗi ngày 2 cột S (sáng, trước 12h) / C (chiều, từ 12h) | Tổng báo | Còn thiếu | %.
  - Phôi chia nhóm theo công đoạn (Cắt trước, rồi Uốn / Dập / Đục lỗ…); mảnh Phôi có khai công đoạn nằm trong nhóm công đoạn đó;
    nhóm "Mảnh Phôi" cuối cho mảnh không khai công đoạn. Hàn / Sơn: 1 nhóm "Mảnh". Mỗi nhóm có dòng TỔNG.
  - Ô ngày = số tổ báo (gồm phần KCS chưa chấm, đã trừ lần báo QLSX huỷ). "Còn thiếu" và "%" lấy từ chi tiết lệnh (đã trừ lỗi
    KCS) nên khớp tab "Còn thiếu" của ngăn chi tiết lệnh; dòng chú thích dưới bảng nói rõ.
  - Dòng có Cần mà chưa báo vẫn hiện (ô trống); dòng đã báo mà ngoài định mức ghi Cần "—".
  - Cột tên dính trái, bảng cuộn ngang trong khung; điện thoại (≤ 640 px) cột tên hẹp lại 120 px.
- Xuất Excel: 1 sheet "Tiến độ theo ngày" (Lệnh / Tổ / Ngày xuất, rồi bảng y như màn), tên file `tien-do-<mã lệnh>-<tổ>-<ngày>.xlsx`.
- Hướng dẫn trong app (Sản xuất): thêm mục "Tiến độ theo ngày" và tên màn vào danh sách menu QLSX / Phôi / Hàn / Sơn.

File: `src/services/floor-api.ts` (kiểu + `floorAdmin.stageDaily`), `src/modules/pages/Floor/StageDailyPage.tsx`,
`stageDailyModel.ts`, `stageDailyExport.ts` (mới, kèm test), `src/modules/pages/Manufacturing/MfgApp.tsx`,
`src/modules/pages/Guide/content/manufacturing.ts`.

API dùng: `GET /floor/stage-progress` (danh sách lệnh), `GET /floor/stage-progress/:stage/:piId` (Cần / Còn thiếu / %),
`GET /floor/stage-progress/:stage/:piId/daily` (mới, BE cùng ngày).

## Kiểm tra

- `npx tsc --noEmit` sạch; eslint sạch trên file đổi (2 cảnh báo cũ ở MfgApp.tsx, không phải dòng mới).
- Vitest: model + xuất Excel + hướng dẫn: 3 file, 39 test xanh.
- Mở trên app thử (bản sao dữ liệu): QLSX (Phôi / Hàn / Sơn), tổ Hàn, tổ Phôi, Giám đốc; 1366 px và 375 px không tràn trang;
  file Excel đọc lại đúng bảng.

## Deploy

- Không biến môi trường mới. Cần BE có route `/daily` (cùng ngày) trước khi mở màn, không thì màn báo lỗi tải.
