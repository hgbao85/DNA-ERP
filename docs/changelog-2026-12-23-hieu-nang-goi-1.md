# Hiệu năng gói 1: hết gọi API 2 lần trên điện thoại, Xem nhanh không tải 2 lần, trang công nhân không hỏi chuông (23/12/2026)

Gói 1 của bản đề xuất sửa hiệu năng sau đợt rà màn 23/12. Phần BE cùng gói (nén, CORS, Xem nhanh chờ chung, chỉ mục):
changelog cùng tên ở repo BE. Không đổi giao diện hay thao tác.

## Đổi gì

- **`src/hooks/useMediaQuery.ts`:** `useMaxWidth` đổi từ `useState(false)` + `useEffect` sang `useSyncExternalStore`.
  - Trước đây lần vẽ đầu luôn là bố cục máy tính rồi mới đổi. Khung `AppShell` dựng 2 cây khác nhau cho máy tính / điện thoại, nên trên điện thoại màn con bị dựng 2 lần và gọi mọi API của màn đầu 2 lần mỗi lần mở app / đổi phân hệ. Kèm theo là hiện thoáng bố cục máy tính.
  - Nay phần vẽ hẳn ở trình duyệt (khung sau đăng nhập) đọc khổ thật ngay lần đầu.
  - Phần có HTML dựng sẵn (vd `/guide`) lúc hydrate vẫn dùng `false` rồi cập nhật như cũ.
  - Tách 2 hàm thuần `maxWidthQuery`, `readMaxWidth` (có test).
- **`src/hooks/shellPolling.ts` (mới)** + `useNotifications.ts` + `useWorkQueue.ts`: không hỏi `/notifications/unread-count` và `/me/work-queue` ở `/floor`, `/login`, `/guide`, `/demo-ton-kho`. Các trang này không có chuông / menu số đỏ; trước đây vẫn hỏi lúc mở và mỗi 30–120 giây.
- **`useWorkQueue`:** trả thêm `loaded` (đã có số lần đầu chưa).
- **Xem nhanh** (`Boss/XemNhanhPage.tsx` + `bossModel.ts` hàm `queueRefetchStep`):
  - Mốc số việc chờ cũ khởi tạo bằng 0, nên lúc `/me/work-queue` về lần đầu (vd 1) bị coi là "đổi" và màn tải lại cả `/boss/overview` (BE ~1.500 truy vấn).
  - Nay số về lần đầu chỉ lấy mốc; chỉ tải lại khi số đổi sau đó (vừa duyệt / từ chối xong).

## Số đo (app thử: Chrome chạy ngầm, chỉ mở app, không bấm gì)

| Mở app | Trước | Sau |
|---|---|---|
| Admin, điện thoại | 15 lần gọi (6 API gọi 2 lần) | 9 (không trùng) |
| KHSX, điện thoại | 27 (6 trùng) | 21 (không trùng) |
| QLSX, điện thoại | 26 (6 trùng) | 20 (không trùng) |
| KCS, điện thoại | 18 (7 trùng) | 11 (không trùng) |
| Kinh doanh, điện thoại | 10 (3 trùng) | 7 (không trùng) |
| Giám đốc: `/boss/overview` | 3 lần (điện thoại) / 2 lần (máy tính) | 1 lần |
| Công nhân mở thẳng `/floor`, 40 giây | hỏi chuông + việc chờ lúc mở và định kỳ | 0 lần |

Thủ kho vẫn còn 1 chỗ gọi trùng (`production-orders` ở 2 khối khác nhau); để gói 5 (bộ nhớ tạm dùng chung).
Công nhân đăng nhập ở `/` rồi được chuyển sang `/floor` thì có 1 lần hỏi ở `/` trước khi chuyển.

## Kiểm

- **Test mới** (chạy đỏ trước khi sửa): `hooks/useMediaQuery.test.ts` 4 ca, `hooks/shellPolling.test.ts` 4 ca, `Boss/xemNhanhRefetch.test.ts` 5 ca.
- **vitest:**
  - `src/hooks` + `Boss`: 13 tệp / 110 test đạt;
  - `vitest related` các tệp đổi: 11 tệp / 151 đạt.
- **Kiểm tĩnh:**
  - `tsc --noEmit`: chỉ còn lỗi cũ trong thư mục build `.next/types` (2 route đã bỏ);
  - eslint sạch (FE không chạy prettier).
- **Build:** `next build` vào `.next-e2e/c` đạt.
- **Quét lại 243 màn của 8 vai trên app thử:** không lỗi mới, không tràn ngang. Chỉ còn lỗi 404 biểu tượng trang (`favicon.ico`) đã biết từ trước.
- **Ô trình duyệt của app:** Giám đốc ở 375 px và 1366 px hiện đúng bố cục ngay từ đầu, console sạch.
