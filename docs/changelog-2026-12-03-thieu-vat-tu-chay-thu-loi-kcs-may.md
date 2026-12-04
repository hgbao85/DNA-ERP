# Changelog 03/12/2026 — Thiếu vật tư cả xưởng theo ngày, lỗi KCS Phôi (FE)

Nguồn: việc 3, 4, 5 trong bảng đối chiếu nhóm Tiến độ sản xuất. Sáng 03/12 làm bản demo, chiều 03/12 sửa theo câu trả lời của người
phụ trách nghiệp vụ (16 câu). Đi cùng BE `docs/changelog-2026-12-03-thieu-vat-tu-chay-thu-loi-kcs-may.md` — cần BE có 2 endpoint mới
(`materials-shortage`, `floor/stats/kcs-phoi-daily`) và tin sáng mới. Sửa tiếp 04/12 theo trả lời 2 câu hỏi lại (mục việc 5).

## Đã đổi

- **Vật tư cần về — tab "Thiếu theo ngày" (việc 3):** màn có 2 tab "Cần về" (màn cũ, giữ nguyên) / "Thiếu theo ngày" (`?tab=short`,
  dùng chung cho Kế hoạch SX, Mua hàng, thủ kho). Tab mới: nhìn trước 7 / 14 / 30 ngày, ô "chỉ vật tư thiếu", tìm mã / tên; bảng mỗi
  vật tư — tồn, đã đặt chưa về, chưa đặt mua, cần trong khoảng, thiếu từ ngày nào, thiếu bao nhiêu (sắt ghi theo cây + chiều dài cây);
  bấm dòng xem các lệnh dùng vật tư đó, ngày cần và dòng thời gian theo ngày. Câu giả định của BE hiện dưới bảng. Chỉ xem.
  - Hàng đã đặt mà tới hạn nhập kho chưa về: ô "Đã đặt chưa về" có dòng đỏ "X quá hạn nhập" (bảng, thẻ điện thoại, phần chi tiết ghi
    rõ phần này không tính là sẽ về); dòng tóm tắt thêm số vật tư có hàng đặt quá hạn nhập.
  - Tin sáng "Vật tư sắp thiếu" (BE) mở thẳng tab này.
- **Lỗi KCS Phôi cả xưởng theo ngày (việc 5, sửa 04/12: bỏ hẳn chia theo máy cắt):** khối ở Sản lượng xưởng (QLSX) › Báo cáo:
  chọn xưởng + khoảng ngày; 3 ô tổng (đã chấm, **lỗi gồm cả thiếu** kèm "trong đó thiếu X", % lỗi); bảng theo ngày KCS chấm (ngày, đã
  chấm, lỗi, thiếu, tổng lỗi, % lỗi; ngày không chấm hiện mờ; hàng tổng; ≥ 5 % đỏ, 2–5 % cam); khối "Lý do lỗi hay gặp" (tối đa 5, có
  "Thiếu số đoạn", % trên tổng lỗi); xuất Excel theo ngày. Điện thoại: bảng cuộn ngang trong khung.
  - **KCS và Giám đốc** (phân hệ Sản xuất): tab "Lỗi KCS Phôi" hiện khối này đứng riêng (tài khoản gắn xưởng thì cố định xưởng).
- **Việc 4 (bậc chạy thử 1/5/10 bộ): BỎ** theo nghiệp vụ (chạy thử làm dưới xưởng, ngoài phần mềm) — đã gỡ nhãn ở Bảng mốc, nút / hộp
  đặt bậc trong "Sửa thời hạn" và file api; `MilestoneBoardView.tsx`, `LenhSXPage.tsx` trở lại như trước.

## File

- Việc 3: `src/services/materials-shortage-api.ts`, `MaterialsDue/ThieuVatTuView.tsx`, `MaterialsDue/thieuVatTuModel(.test).ts` (mới),
  `MaterialsDue/VatTuCanVePage.tsx` (thêm tab; phần cũ đổi tên `DonVeView`).
- Việc 5: `src/services/floor-api.ts`, `Floor/QlsxFloorPage.tsx`, `Floor/QlsxKcsPhoiStats.tsx`, `Floor/kcsPhoiStats/`
  (`model(.test).ts`, `useKcsPhoiStats.ts`), `Manufacturing/MfgApp.tsx` (tab "Lỗi KCS Phôi").

## Kiểm tra

- `npx tsc --noEmit` sạch; eslint 0 lỗi (2 cảnh báo cũ ở `MfgApp.tsx`); vitest 5 file / 77 test xanh.
- App thử trên bản sao production 23/11: Kế hoạch SX (tab Thiếu theo ngày, dòng quá hạn nhập), QLSX (Báo cáo), KCS và Giám đốc (tab
  Lỗi KCS Phôi): 1440 + 375 px, không tràn ngang, không lỗi gọi API. Link phía Mua hàng kiểm bằng đọc code (cùng màn, đọc `tab=short`),
  chưa mở bằng tài khoản Mua hàng.

## Ghi chú deploy

- Deploy sau BE (BE có 1 migration cột cấu hình mới). Không biến môi trường mới.

## Mốc vật tư về (việc 3.1, sửa 04/12, áp cả phần mềm)

- "Mua VT còn lại" (vật tư đóng gói…) đề xuất = Bắt đầu đóng gói − 1 (trước − 7) — `utils/phuAnTimeline.ts`; dòng "về từ" của ô này =
  hạn chót − M (cấu hình mới, mặc định 6); ô VT khung vẫn hạn chót − N (mặc định 4) — `ProductionPlan/LenhSXPage.tsx` (thẻ KHSX, thẻ
  duyệt, tóm tắt SKU, form Sửa thời hạn).
- Admin › Cấu hình hệ thống › Kế hoạch sản xuất: ô cũ đổi nhãn "VT khung & đan được về sớm nhất trước hạn chót (ngày)", thêm ô "VT còn
  lại (đóng gói…) được về sớm nhất trước hạn chót (ngày)" (0-30) — `Admin/systemConfig/mcFields.ts`, `types/admin.ts`,
  `services/system-config-api.ts`, `hooks/usePlanningParams.ts`, `types/containerLoad.ts`.
- Vật tư cần về: phụ đề ghi riêng N (VT khung & đan) / M (VT còn lại) — `MaterialsDue/VatTuCanVePage.tsx`,
  `services/materials-due-api.ts`.
- Hướng dẫn trong app (Kế hoạch SX, Mua hàng, Kho): câu về hạn chót / được về từ của vật tư còn lại theo mốc mới.
- Form "Sửa thời hạn" (`ProductionPlan/deadlineRules.ts`, chép y hệt BE): dời sớm mốc đóng gói làm "Mua VT còn lại" muộn hơn Bắt đầu
  đóng gói thì ô này tự kéo về Bắt đầu đóng gói − 1, hiện "(tự dời −N)" (KHSX chưa chạm ô đó; không bao giờ đẩy muộn). Test 3 ca mới.
  Chưa thử trên giao diện: bản sao dữ liệu không có lệnh chưa bắt đầu sản xuất nào có ngày "Mua VT còn lại" đã lưu.
- Kiểm: tsc sạch, eslint 0 lỗi, vitest 29 file / 339 test; app thử: ô cấu hình mới hiện 6 (sau migration), Vật tư cần về trả N 4 / M 6,
  dòng VT khung về từ hạn chót − 4, dòng VT còn lại về từ hạn chót − 6.
