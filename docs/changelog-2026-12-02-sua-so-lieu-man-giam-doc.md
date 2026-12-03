# Changelog 02/12/2026 — Sửa 3 lỗi số liệu ở các bảng Giám đốc xem (FE)

## Vì sao

Rà các bảng thống kê Giám đốc xem (02/12) thấy 3 chỗ số sai hoặc vô nghĩa: SKU đã huỷ vẫn hiện "Hoàn thành", thẻ kho cộng lẫn
đơn vị, và "Tổng hợp vật tư" bỏ sót tồn nằm ở kho khác. Các màn này dùng chung cho Kế hoạch, Quản lý sản xuất và thủ kho nên
họ cũng được sửa theo.

## Đã đổi

- **Tổng hợp lệnh SX › Theo lệnh** bỏ SKU đã huỷ theo SKU (Sếp đã duyệt huỷ), giống Bảng mốc và Năng lực. Trước đây SKU huỷ
  hiện "Hoàn thành 100% · Đã kết thúc" và được cộng vào tiến độ cả lệnh, số SKU, cột Xưởng.
- **Thẻ kho ở "Tổng hợp kho"** không còn dòng "Tồn N" (cộng số lượng mọi vật tư, lẫn kg / cái / cây / cuộn). Nay ghi
  "N mặt hàng · M đang có tồn", và dòng đỏ "K tồn âm" khi kho có mặt hàng tồn âm. Cộng theo vật tư trước (1 vật tư có thể có
  nhiều dòng theo chiều dài / quy cách) rồi mới đếm.
- **Tổng hợp vật tư** khi xem không theo kho (Giám đốc, Kế hoạch, Quản lý sản xuất): số tồn / khả dụng cộng mọi kho thật, bỏ
  kho ảo (nhà cung cấp, đang sản xuất, phế, đối ứng tồn đầu kỳ). Phần nằm ngoài kho chính ghi ngay dưới tên kho
  ("+ <kho>: n"; nhiều kho thì "+ N kho khác: tổng", rê chuột xem từng kho); trên điện thoại ghi "Tồn gồm n ở <kho>". Khung chi
  tiết thêm dòng "Trong đó ở kho khác" và ghi tồn như cột bảng (trước ghi "—" khi bảng ghi 0). Xem theo 1 kho thì giữ nguyên.

## File

- `src/modules/pages/Manufacturing/ThongKePagePlan.tsx` (bỏ dòng có `cancelledAt`; thêm `cancelledAt` vào `PIApprovalItem`).
- `src/modules/pages/Manufacturing/mfgWarehousesModel.ts` (`thongKeTheKho`) + `.test.ts`; `MfgWarehousesPage.tsx` (thẻ kho).
- `src/modules/pages/ProductionPlan/vatTuStock.ts` (mới: `nhomTonTheoVatTu`, `tonMoiKhoThat`, `ghiChuKhoKhac`) + `.test.ts`;
  `VatTuDashboardPage.tsx`.

## Kiểm tra

- `npx tsc --noEmit` sạch; eslint 0 lỗi (5 cảnh báo cũ ở dòng không đụng); vitest 2 file, 32 test xanh.
- App thử trên bản sao dữ liệu, tài khoản Giám đốc, 1440 px + 375 px: không tràn ngang, console sạch. Ca huỷ SKU dựng bằng
  đề nghị huỷ + Sếp duyệt trên app thử. Đối chiếu toàn bộ vật tư: chỉ đúng vật tư có tồn ở kho khác đổi số.
- Không đổi BE, không đổi dữ liệu.

## Đợt 2 (cùng ngày) — mức Vừa

- **Quá hạn ở Theo lệnh khớp Bảng mốc:** so theo NGÀY giờ Việt Nam (đúng ngày hạn chưa tính là quá — trước đây đã tô đỏ trong
  khi Bảng mốc ghi "Hôm nay"); SKU đã đóng gói đủ (QLSX chưa bấm Kết thúc) không còn tính quá hạn; "Hạn giao sớm nhất" của
  lệnh nhiều SKU chỉ xét SKU còn phải giao. Trạng thái "Hoàn thành" vẫn như cũ (phải QLSX bấm Kết thúc).
- **Bảng mốc:** cột mốc 100 px, cột đầu 150 px để đủ 10 mốc trong màn 1440 px (trước lố 38 px, cột Hạn giao bị che); màn hẹp
  hơn vẫn cuộn ngang nhưng cột Hạn giao ghim bên phải.
- **Menu Giám đốc** thêm "Tiến độ theo ngày" (sau "Tổng hợp lệnh SX"), chọn tổ Phôi / Hàn / Sơn như QLSX. Tiêu đề màn Tiến độ
  theo ngày dùng cỡ chữ chung (trước 16 px, nhỏ lệch các màn khác). Hướng dẫn trong app (bài Giám đốc) ghi 6 tab.
- File: `Manufacturing/orderDeadline.ts` (mới) + `.test.ts`, `ThongKePagePlan.tsx`, `MilestoneBoardView.tsx`, `Boss/BossApp.tsx`,
  `Floor/StageDailyPage.tsx`, `Guide/content/boss.ts`.
- Kiểm: tsc sạch; eslint 0 lỗi, không thêm cảnh báo; vitest 6 file 79 test xanh; app thử 1440 / 1280 / 375 px, console sạch.
- **Phụ thuộc:** BossApp dùng `Floor/StageDailyPage.tsx` của việc "Tiến độ theo ngày" (chưa commit) — commit cùng hoặc sau việc đó.

## Giữ nguyên (luật đã chốt, không phải lỗi)

- "Công đoạn hiện tại" = công đoạn xa nhất đã có số (luật 09/11, ca GP-182).
- Theo lệnh / Bảng mốc đếm Phôi, Hàn, Sơn theo "đã báo − lỗi" (luật 23/11); bảng Đồng bộ Phôi – Hàn đếm "đạt KCS" (06/11).
- Năng lực là tải theo kế hoạch; Bảng mốc lấy hạn PI khi SKU chưa lưu hạn giao — đã ghi trên màn.
