# Changelog 10/12/2026 — Gói màn Giám đốc (FE)

Quản lý xưởng chốt 8 ý cho màn Giám đốc ngày 10/12. Phần này làm 7 ý (trừ "đổi xưởng thì bắt buộc tính lại phương án cắt theo tồn
xưởng mới" - chờ bên làm luồng tính cắt). Phần BE và ghi chú deploy ở changelog cùng tên của BE (có migration).

## Màn Giám đốc
- Menu 10 mục: **Xem nhanh** (mới, mục đầu, mở sẵn khi vào phân hệ hoặc `?p=` sai), Tổng hợp chờ duyệt, Tổng hợp lệnh SX, Tiến độ
  theo ngày, Danh sách SKU, Tổng hợp vật tư, **Thiếu theo ngày** (mới, nhúng `ThieuVatTuView`), Tổng hợp kho, **Lỗi KCS Phôi** (mới,
  nhúng `QlsxKcsPhoiStats`), **Đã từ chối** (mới). Thứ tự + đường link ở `Boss/bossModel.ts`.
- **Xem nhanh** (`Boss/XemNhanhPage.tsx`, `GET /boss/overview`): 3 thẻ - Chờ Giám đốc duyệt (khớp số đỏ menu, bấm từng dòng sang
  đúng mục), Lệnh trễ / sắp trễ hạn giao (trễ xếp trước, bấm sang Bảng mốc), Vật tư tới hạn chót chưa về (bấm sang màn "Vật tư cần
  về" của Kế hoạch SX, `?m=production_plan&p=vat-tu-can-ve&view=all`, chỉ xem - các dòng quá hạn / hạn hôm nay xếp trước).
  Thẻ nào lỗi thì chỉ thẻ đó báo; tự tải lại khi số việc chờ đổi. Tin sáng của Giám đốc mở thẳng trang này.
- Bấm mục menu Giám đốc chỉ giữ `m` + `p` (bỏ `filter` / `view` / `focus` của trang trước); từ Xem nhanh mở Tổng hợp chờ duyệt chọn đúng
  nút lọc ngay lần vẽ đầu.
- **Đã từ chối** (`Boss/DaTuChoiPage.tsx`, `GET /boss/rejections`): Mã hàng mới / Lệnh SX, lọc khoảng ngày, Xem thêm (50 dòng); dòng
  lấy từ nhật ký có nhãn "(lấy từ nhật ký)", lệnh cũ không còn mã ghi "Lệnh không còn"; điện thoại hiện thẻ.
- **Màn duyệt lệnh SX** (chỉ Giám đốc): 2 khối sau "Phương án cắt đã tính" (`ProductionPlan/lenhDuyet/ApprovalBlocks.tsx` +
  `approvalBlocksModel.ts`): "Vật tư ngoài sắt phải mua thêm nếu duyệt" (Cần / Có thể dùng / Mua thêm, "Ước tính lúc HH:mm", câu chưa
  trừ lệnh khác đang chờ, câu lỗi theo nguồn, ghi chú dòng tồn chung; không tiền) và "Ngày Cắt / Đóng gói vượt 1,3 cont" (gọi
  `POST /production-capacity/check` theo lô ≤ 50, chỉ Cắt / Đóng gói). Cache 60 giây; lỗi khối nào chỉ hỏng khối đó. Khối vật tư hiện
  8 dòng "Mua thêm" lớn nhất + dòng tóm tắt "N vật tư phải mua thêm", nút "Xem hết N dòng" / "Thu gọn".
- Chữ khi lệnh vừa đổi xưởng: "chờ KHSX kiểm lại phương án cắt" (trước ghi QLSX xưởng mới - sai với cách chạy); KHSX / Admin có
  đường tắt sang Tối ưu cắt sắt của KHSX. Chuyển sang trang Tối ưu cắt sắt nay lấy lại danh sách lệnh cần kiểm lại (trước phải F5
  mới thấy khung "Lệnh vừa đổi xưởng") - `ProductionPlanApp.tsx`.
- Nút lọc ở Tổng hợp chờ duyệt, nút Duyệt / Từ chối, ô / nút ở "Thiếu theo ngày" cao tối thiểu 36 px (điện thoại).
- Đã từ chối: ở điện thoại mã lệnh không lặp 2 lần; tên SKU trùng mã thì chỉ hiện mã; nhãn ngày không xuống dòng.

## Thông báo (mọi phân hệ)
- `components/NotificationFocus.tsx` + `notificationFocusUrl.ts`: xong / hết 8 giây chờ thì chỉ bỏ tham số `focus` khỏi URL HIỆN TẠI
  (trước dựng lại URL cũ nên bấm tin sáng rồi sang màn khác thì 8 giây sau bị kéo về trang cũ).

## Số bộ / cont (SKU)
- `utils/containerLoad.ts`: `isLoadContMissing`, `isLoadContBlocking`, `showLoadContMissingTag`.
- SKUDetail: dải nhắc "Cần nhập số bộ / cont trước khi gửi Giám đốc"; nút xác nhận nhánh định mức còn lại khoá khi thiếu số và chưa
  đủ 3 kích thước thùng (BE chặn cuối, câu lỗi BE vẫn hiện); SKU đã duyệt / chờ Giám đốc mà trống số có nhãn "Thiếu số bộ / cont".
- Danh sách SKU, màn Giám đốc duyệt SKU: nhãn "Thiếu số bộ / cont" (Giám đốc vẫn duyệt được).
- Người làm định mức phụ kiện / bao bì: số đỏ menu "Định mức" cộng thêm khoá `specMissingLoadCont` (title tách 2 phần); nút "Lọc SKU
  thiếu số bộ / cont" + dòng "N SKU đang có lệnh chưa xong cần nhập số bộ / cont"; bật lọc ghi "Đang hiện M SKU đã duyệt còn trống số
  bộ / cont (gồm cả SKU không còn lệnh)".

## Admin
- Tình trạng hệ thống: nút "Gửi lại tin sáng Giám đốc" (`POST /boss/digest/resend`), kết quả hiện bằng lời.

## Hướng dẫn trong app
- `Guide/content/boss.ts`: menu 10 mục, bài mới "Xem nhanh và tin sáng", "Xem lại SKU và lệnh đã từ chối"; 2 khối mới ở bài duyệt lệnh;
  nhãn thiếu số bộ / cont ở bài duyệt SKU; sửa chữ cũ "bấm Duyệt là xưởng chạy ngay" / "QLSX trình lệnh".

## Kiểm
- tsc 0 lỗi; eslint không thêm cảnh báo; vitest cả repo 149 file / 1733 ca đạt (gồm test model của Dev + `*.qa.test.ts` của tester).
- QA nghiệm thu trên app thử (máy tính + 375 px, console sạch) đạt sau lượt sửa: link "Mở Tối ưu cắt sắt" hiện khung ngay; bấm thông báo
  rồi chuyển màn không bị kéo về; thử thông báo ở Giám đốc, Kế hoạch SX, Sản xuất.
- e2e `man-sep-*` 15 ca: 14 đạt, 1 bỏ qua (khoá nút nhánh SKU - app thử không có SKU đúng trạng thái; QA đã kiểm tay). `e2e/full-flow.spec.ts`
  thêm bước nhập load cont trước "Xác nhận hoàn tất — Định mức chi tiết" (chưa chạy: bộ này đăng nhập bằng mật khẩu thử).
- e2e trên app thử (bản sao dữ liệu thật, `e2e/man-sep-*.spec.ts`): menu, Xem nhanh khớp API, Đã từ chối, nhãn số bộ / cont, 375 px +
  1440 px không cuộn ngang, nút ≥ 36 px, console không lỗi. Màn duyệt lệnh: app thử không có lệnh chờ Giám đốc - 2 khối kiểm bằng test
  model + test tích hợp BE.
