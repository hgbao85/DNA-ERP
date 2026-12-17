# Changelog 17/12/2026 — Sau review màn Quản lý sản xuất: ô thông báo bật tin cũ, thanh cuộn thừa ở thanh tab, khối hướng dẫn thành gạch đầu dòng (FE)

Review màn QLSX trên app thử local tìm ra 4 lỗi mới; 2 lỗi ở FE dưới đây (2 lỗi BE: xem changelog BE cùng ngày). Người dùng góp thêm
trong lúc sửa: "các cái hướng dẫn cách đọc như này sao không làm ra từng gạch đầu dòng những ý chính cho dễ đọc".

## Q2 — Ô thông báo bật lên tin cảnh báo CŨ

**Triệu chứng:** có tin mới loại thông tin / thành công (vd "Đã tính xong phương án cắt"), ô nổi góc phải lại hiện một tin cảnh báo chưa
đọc của nhiều ngày trước ("Tiến độ hôm nay: …") — số cũ trông như mới.

**Nguyên nhân:** sự kiện realtime "có tin mới" gọi đếm lại số chưa đọc; số tăng thì tải 5 tin chưa đọc và bật tin cảnh báo đầu tiên
phiên này chưa bật — không xét tin đó có mới không.

**Sửa:**
- Mới `src/hooks/notificationToast.ts`: `pickToast(items, đã bật, now)` — chỉ tin cảnh báo / nghiêm trọng, chưa bật, tạo trong 10 phút
  gần nhất (`TOAST_MAX_AGE_MS`; tin "ở tương lai" do đồng hồ máy chậm vẫn tính mới; ngày hỏng thì không bật).
- `src/hooks/useNotifications.ts`: `pollUnread({ toast: false })` khi gọi từ sự kiện realtime (tin mới / tin đổi) — sự kiện "tin mới"
  vẫn tự bật ô cho CHÍNH tin đó nếu là cảnh báo; đường poll định kỳ / quay lại tab (dự phòng khi mất realtime) dùng `pickToast`.

## Q4 — Thanh tab có thanh cuộn dọc thừa (và vuốt dọc bị nhích 1 px trên điện thoại)

**Nguyên nhân:** khung thanh tab cuộn ngang (`overflowX: auto` kéo theo `overflowY: auto`); tab dùng `marginBottom: -1` để vạch 2 px đè
lên đường kẻ đáy → khung dư 1 px chiều dọc.

**Sửa:** kẻ đáy bằng `boxShadow: inset 0 -1px 0 var(--border)` thay `borderBottom`, bỏ `marginBottom: -1` của tab — vạch tab đang chọn
vẫn đủ 2 px, chiều cao thanh không đổi. Áp ở `Boss/bossUi.tsx` (`UnderlineTabs`, thanh tab chung), `ProductionPlan/SKUDetail.tsx`
(tab con Định mức), `Admin/SystemConfigPage.tsx` (nhóm cấu hình). Cách chỉ thêm `overflowY: hidden` bị loại vì cắt mất 1 px vạch cam.

## Khối hướng dẫn / cách đọc số / cách làm thành gạch đầu dòng (màn QLSX)

- Mới trong `Boss/bossUi.tsx`: `NoteList` (danh sách ý, từ khoá đầu dòng in đậm) và `splitSentences` (tách câu ở ". " / "; ", không
  ngắt "6.000 mm"; KHÔNG dùng regex lookbehind vì Safari iOS < 16.4 không hiểu, lỗi cả gói JS). Test `Boss/bossUi.notes.test.ts`.
- Đổi (chữ giữ nguyên, chỉ tách ý): Đồng bộ Phôi – Hàn "Cách đọc số" (7 ý); Năng lực (3 ý); Bảng mốc chú thích (5 ý, khối riêng dưới
  hàng chấm màu); Tối ưu cắt sắt: chú thích chip (có danh sách con), "Cách làm" 3 vai, khối "Giải thích" ở Cài đặt đợt tính;
  Sản lượng xưởng "Cách làm"; Chia máy cắt (dòng mô tả, "Cách hệ thống chia"); Báo cáo › Năng suất máy cắt "Cách tính"
  (`cutMachineStats.ts` + `cutMachineStats/StatsBody.tsx`); Báo cáo sản lượng KCS "Cách làm"; Máy & tem QR (Cách làm, dòng máy cắt
  đang dùng, gợi ý đổi mã, cảnh báo máy chưa gán xưởng); Giao nhận giữa tổ (Cách làm, khối Đầu kỳ, ô mở chặn); Sắt SKU đã huỷ (ghi
  chú thủ kho đếm thiếu, lời dặn hộp Ngưng cắt).
- Phụ đề dưới tiêu đề trang GIỮ 1 dòng (chuẩn giao diện C1 / C9), không làm danh sách (Sổ báo vượt đoạn, Sắt SKU đã huỷ để nguyên).
- Bỏ hằng không còn dùng `FLOOR_PAGE_NOTE_HEAD` (`Floor/QlsxFloorPage.tsx`).

## Kiểm

- `npx tsc --noEmit` sạch; eslint các file đổi: 0 lỗi (3 cảnh báo có từ trước: `<img>` ở SKUDetail, `set-state-in-effect` ở
  GomDotCatPage).
- vitest: `notificationToast.test.ts` (6 ca; ca tái hiện Q2 đỏ trước khi sửa), `bossUi.notes.test.ts` (4 ca), cutAllocationModel,
  cutMachineStats, pieceSyncModel, qlsxKcs.qa, gomDotCatUi — 7 file, 160 test đạt.
- App thử local:
  - Q4: thanh tab dư 0 px, không thanh cuộn, vạch 2 px trong khung — 1280, 768, 375 px, sáng và tối; tab con chi tiết SKU 375 px như vậy.
  - Q2: bấm Tính (tin mới loại thành công) khi còn tin cảnh báo cũ chưa đọc → không bật ô; đối chứng: KHSX "Trả lại" phương án (tin cảnh
    báo mới) → ô bật ngay.
  - Khối gạch đầu dòng: 375 px không tràn ngang (Đồng bộ, 5 tab Sản lượng xưởng, Tối ưu cắt sắt kể cả Giải thích); console sạch.
