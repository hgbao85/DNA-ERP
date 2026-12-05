# Changelog 05/12/2026 — Thông báo đợt 1 sau thử E2E trọn luồng (FE)

Đi cùng changelog cùng tên của BE.

## Thay đổi
- **Phân phối nội bộ** (`InboundWarehouse/PhanPhoiNoiBoPage.tsx`, hàm mới `pickSubTab.ts` + test): tab con đọc tham số `sub` trên URL,
  nên bấm tin "Pallet … Sơn báo thiếu" (`?sub=pallet`) mở đúng tab Pallet; `sub` không thuộc tab của kho đó thì về tab mặc định.
- **Kho đầu vào ở khổ hẹp** (`InboundWarehouseApp.tsx`): chuông thông báo nằm ở thanh trên (trước chỉ có trong ngăn kéo menu);
  chuông trong thanh bên chỉ hiện ở desktop.
- **Quản lý vật tư** (`MaterialsManager/MaterialsManagerApp.tsx`): có chuông thông báo.
- **Số LSX thay mã PI**: hộp "Gửi QLSX xử lý" ghi "Số LSX" (thay "Mã PO"), tiêu đề hộp "Sửa thời hạn" dùng số LSX
  (`ProductionPlan/LenhSXPage.tsx`); băng "Lệnh đang TẠM DỪNG" (`components/FloorStoppedBanner.tsx`) hiện số LSX khi BE trả
  `lsxCode` (nhiều LSX nối " + "), không có thì mã PI như cũ.

## Kiểm
- tsc sạch; eslint file đổi 0 lỗi; vitest `pickSubTab.test.ts` 3/3.
- Thử trên app bản sao: xem báo cáo QA cùng ngày.
