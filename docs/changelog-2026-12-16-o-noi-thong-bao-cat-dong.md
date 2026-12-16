# Changelog 16/12/2026 — Thông báo ngắn gọn, bấm mở hộp chi tiết dễ đọc (FE)

Người dùng: ô nổi "Thông tin · Vật tư cần về: …" kéo dài cả màn (tin sáng hơn 1.000 ký tự); "phần thông báo thì chỉ để ngắn gọn thôi,
rồi click vào thì mới mở ra chi tiết"; rồi xem hộp chi tiết dạng đoạn chữ: "tối ưu UI chỗ này… nhìn còn không muốn đọc nữa chứ nói gì
công nhân". BE không đổi (tin vẫn gửi đủ nội dung).

## Đổi
- **Ô nổi** (`NotificationCenter.tsx`): tiêu đề tối đa 2 dòng, nội dung tối đa 3 dòng ("…"); nút X có nhãn "Đóng thông báo".
- **Bấm thông báo mở hộp chi tiết** (mới `NotificationDetailDialog.tsx`) thay cho nhảy thẳng sang màn — ở cả ô nổi, danh sách chuông
  và trang "Xem tất cả" (`MyNotificationsPage.tsx`). Danh sách vẫn chỉ hiện tiêu đề + 2-3 dòng.
- Hộp chi tiết: loại tin + giờ + "Đã xử lý" nếu có; tiêu đề; nội dung:
  - tin gom theo lệnh ("GP-1 (còn 3 ngày tới hạn chót): Băng keo còn thiếu 121,86 Cuộn, …") → mỗi lệnh 1 khối: mã lệnh, nhãn hạn
    (đỏ quá hạn / trễ / hôm nay, cam còn N ngày), số mục; bảng 2 cột **Vật tư | Còn thiếu** (số đậm, thẳng cột) hoặc **mốc | trễ N
    ngày** (đỏ); khối dài hiện 8 dòng + "Xem thêm N vật tư" (dư 1-2 dòng thì hiện hết);
  - câu thường → đoạn chữ; xuống dòng / "; " → mỗi ý 1 đoạn;
  - nút **Mở màn liên quan** (điều hướng như trước), **Đóng**, **Đã xử lý** nếu tin cho đóng tay; tin trỏ màn phân hệ khác thì ghi
    "chỉ xem được tin". Esc / bấm nền để đóng.
  - Điện thoại: hộp là tấm kéo từ dưới lên, nút cao 44 px.
- **Danh sách chuông mở sát nút chuông** (người dùng: "thông báo nhấn góc phải mà lại hiện ở góc trái ở dưới"): trước đây máy tính
  cố định chân menu trái (vị trí chuông cũ), trong khi khung AppShell 11/12 đã đưa chuông lên thanh trên bên phải. Nay đo nút lúc mở:
  chuông nửa trên → xổ xuống, nửa dưới → xổ lên; nửa phải → canh mép phải, nửa trái → canh mép trái; đổi cỡ cửa sổ thì đo lại.
- Tách nội dung ở `src/utils/notificationMessage.ts` (`notificationMessageLines`, `notificationMessageBlocks`, `parseMessageHead`,
  `parseMessageRow`, `messageTone`): chỉ tách ở ", " ngoài ngoặc - số thập phân "1,05", tên có dấu phẩy liền, danh sách trong ngoặc
  giữ nguyên.

## Kiểm
- tsc, eslint (5 tệp) sạch; vitest `notificationMessage.test.ts` 10 ca + `notifications-api.test.ts` = 30 / 30.
- Danh sách chuông: máy tính mép phải panel = mép phải chuông, cách 8 px dưới chuông; 375 px panel 351 px trong khung, không cuộn ngang.
- App thử local (tin sáng hôm nay gửi lại): ô nổi 375 px cao 137 px, không cuộn ngang; bấm ô nổi / dòng chuông → hộp chi tiết; "Mở màn
  liên quan" sang đúng màn Vật tư cần về; tin vật tư (thủ kho thành phẩm) 2 khối, 28 vật tư gập 8 + "Xem thêm 20 vật tư" mở đủ; tin tiến
  độ (KHSX) mốc trễ đỏ; 375 px không cuộn ngang (đã sửa khối bị ép thấp trong vùng cuộn).
