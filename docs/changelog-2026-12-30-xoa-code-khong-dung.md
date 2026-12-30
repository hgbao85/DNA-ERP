# Changelog 30/12/2026 — Xoá code không còn dùng (FE)

Chỉ xoá phần không màn nào mở tới và không hàm nào gọi. Người dùng không thấy gì khác.

- **Màn quét cũ của công nhân** (`Floor/scan/`): `PalletPanel`, `useScanReport`, `SteelReceiveRow`, `MachineWorkRow`, `ScanButton`, `scannerContext`.
  Bỏ luôn công tắc `NEXT_PUBLIC_QR_SCAN_ENABLED` (`constants/featureFlags.ts`): nút không còn chỗ nào gắn nên bật cũng không hiện.
  Công nhân vẫn quét tem bằng app camera của điện thoại như trước.
- **Dữ liệu giả từ thời chưa có máy chủ:** `lib/mock/core/` (`auth-guard`, `base.service`, `id`) và `lib/quy-doi-sat.ts`.
- **Hàm gọi API và hàm nhỏ không ai dùng:** gửi KCS kiểu cũ, báo chuyền kiểm / đóng gói kiểu cũ, `timelineWarnings`,
  `useRealtimeChangeNotice`, `groupItemsByBuyer`… cùng các ca test chỉ kiểm chính những hàm đó.
- Trong `src`: 67 file, thêm 26 dòng, bớt 1.407 dòng.

Kiểm: test 2.325 / 2.325, eslint 0 lỗi, tsc không thêm lỗi, build đạt.

## Khi deploy

Không cần làm gì. Nếu Vercel có đặt biến `NEXT_PUBLIC_QR_SCAN_ENABLED` thì có thể xoá, để lại cũng không ảnh hưởng.
