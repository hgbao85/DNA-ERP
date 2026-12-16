# Changelog 16/12/2026 — Sửa lỗi M21, M13 sau đợt E2E 15–16/12 (FE)

Phần BE (và M01, chỉ BE) ở changelog cùng tên của BE.

## M21 — QLSX chọn được tổ "KCS chuyền kiểm" khi tắt công tắc quét
- `src/modules/pages/Floor/qlsxWorkerModel.ts` `accountStageOptions`: luôn có "KCS chuyền kiểm" ở cuối (trước chỉ khi công tắc quét
  bật). Tham số công tắc giữ lại nhưng không còn tác dụng. `QlsxSetup.tsx`: form Thêm công nhân và hộp sửa tổ.

## M13 — Bấm tin "đổi xưởng: chuyển hàng" khi đang làm ở kho khác
- `WarehouseXuatPage.tsx` (Xuất theo đơn hàng): link tin mang `kho` (mã kho đang giữ hàng). Kho đó khác kho đang làm thì hiện dải nhắc
  đầu màn: "Tin bạn vừa mở nói về hàng đang giữ ở <kho X>. Bạn đang làm ở <kho Y>…" + nút **Đổi sang <kho X>** (đổi kho đang làm như
  menu tài khoản) + **Bỏ qua**. Không giữ kho đó: "…nhờ thủ kho kho đó lập phiếu chuyển." + **Đã hiểu**.
- Đổi kho xong trang tải lại và tự cuộn tới khối "hàng của lệnh cần chuyển" (cuối trang). `?kho=` được bỏ khỏi URL khi đã đúng kho
  hoặc bấm Bỏ qua (không nhắc lại sai lúc).
- Hàm thuần `src/modules/pages/InboundWarehouse/xuatKhoLinkHint.ts` + test.

## Kiểm
- tsc, eslint sạch; vitest `qlsxWorkerModel.test.ts`, `qlsxWorkerModel.m21-repro.test.ts`, `xuatKhoLinkHint.test.ts`, `qlsxKcs.qa`
  đạt (test tái hiện đỏ trên code cũ).
- App thử local: dải nhắc + đổi kho + tự cuộn (máy tính), câu "không giữ kho" ở 375 px không cuộn ngang. Console chỉ có cảnh báo
  padding của nút dùng chung (M07, lỗi cũ).
