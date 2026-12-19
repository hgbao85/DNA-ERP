# Changelog 19/12/2026 — Màn QLSX: ô lọc lệnh theo trạng thái xưởng, Quá hạn bấm được, sửa vài chỗ chữ (FE)

Sửa sau đợt review màn QLSX 19/12. Chỉ FE, không đổi API / BE, không migration, không biến môi trường mới.

Màn "Tổng hợp lệnh SX" (`ThongKePagePlan.tsx`) dùng chung cho QLSX, Giám đốc và KHSX. Cả 3 vai đều thấy thay đổi, và chỉ có
phần THÊM: các ô lọc cũ giữ tên và nghĩa, thứ tự danh sách mặc định không đổi.

## Tổng hợp lệnh SX

- **Ô lọc theo trạng thái xưởng:** thêm "Chưa bắt đầu", "Đang chạy", "Tạm dừng" (`planListFilter.ts`, tính từ số SKU theo trạng
  thái xưởng mà mỗi dòng lệnh đã có sẵn).
  - Lệnh gộp có 1 SKU đang chạy và 1 SKU chưa bắt đầu nằm ở cả 2 ô, nên tổng các ô không bằng "Tất cả" (như ô "Chờ kết thúc").
  - Ô "Tạm dừng" chỉ hiện khi có lệnh, hoặc khi đang được chọn.
  - Giữ "Đang sản xuất": đây là trạng thái lệnh sau khi Sếp duyệt, hướng dẫn KHSX / Giám đốc dùng tên này.
- **Quá hạn:**
  - Chữ đỏ "⚠ Quá hạn N" ở đầu trang thành nút: bấm thì lọc các lệnh quá hạn giao.
  - Thêm ô lọc "Quá hạn" (số nền đỏ, chỉ hiện khi có lệnh). Trong ô này, lệnh có hạn giao cũ nhất lên đầu.
  - Trước đây 8 lệnh quá hạn nằm rải ở trang 2–8.
- **Cột "Xưởng":** thêm dòng tên xưởng ("Chưa chọn xưởng" nếu chưa có) trên nhãn trạng thái. Tài khoản QLSX gắn 1 xưởng không thấy
  dòng này. Thẻ trên điện thoại giữ nguyên.
- **Hộp xác nhận Bắt đầu / Tạm dừng / Tiếp tục / Kết thúc:** hết lặp tên khi tên SKU trùng mã ("J55.C3 MỚI (3 GHẾ) GP · PO …").
  Hàm chung `distinctSkuName` (`skuLabel.ts`): tên trống hoặc trùng mã thì chỉ hiện mã. Hàm so bằng nhau, không dùng `startsWith`.
- **Bảng mốc:** câu "156 SKU đang chạy" đổi thành "156 SKU · 5 đang chạy · 151 chưa bắt đầu · …".
  - Chỉ đổi chữ, cách đếm mốc trễ / sắp tới hạn giữ nguyên.
  - Màn Giám đốc và tin sáng tính từ cùng bảng nên số vẫn khớp.
- **Đồng bộ Phôi – Hàn:** hết lặp "I3 MỚI GP I3 MỚI GP".

## Menu và các màn khác của QLSX

- **Bấm mục menu bỏ tham số của màn trước** (`MfgApp.tsx` + hàm mới `src/utils/menuQuery.ts`, cùng cách Giám đốc đã làm).
  - Trước đây đang ở tab "Đồng bộ Phôi – Hàn", sang trang khác rồi quay lại thì "Tổng hợp lệnh SX" mở thẳng tab Đồng bộ.
  - Link trong thông báo không đổi (dựng URL riêng).
  - Bấm lại mục đang mở sẽ về tab mặc định.
  - KHSX có cùng lỗi ở menu của mình, chưa sửa đợt này.
- **"Xử lý lệnh sản xuất":** ẩn khỏi menu QLSX khi không còn lệnh chờ.
  - Từ 08/12 KHSX gửi thẳng Sếp, nên chỉ còn lệnh cũ kẹt mới vào màn này.
  - Còn lệnh chờ thì mục vẫn hiện. Link cũ vẫn mở được màn.
  - Màn của Giám đốc / KHSX không đổi.
- **Tiến độ theo ngày:** mặc định mở lệnh chưa xong đầu tiên (`pickStageRow`), không mở lệnh đã xong 100%. Lệnh đã chọn tay vẫn
  giữ.
- **Hướng dẫn cắt (Xem các tổ, tổ Phôi) và Xác nhận nhận sắt:** luôn ghi số lệnh; mã PO thành dòng chữ nhỏ bên dưới.
  - Trước đây lệnh gộp ghi số lệnh, còn lệnh thường ghi mã PO.
  - **Phiếu in và tên tệp Excel / PDF Hướng dẫn cắt nay ghi số lệnh thay cho mã PO: cần báo tổ Phôi.**
- **Sản lượng xưởng › Giao nhận giữa tổ:** khối "Cách làm" trong tab đổi tên thành "Lưu ý giao nhận", để khỏi trùng tên với khối
  "Cách làm" đầu trang.
- **Bài hướng dẫn:**
  - QLSX: thêm cách dùng các ô lọc mới, chữ "Quá hạn"; ghi "Xử lý lệnh sản xuất" chỉ còn lệnh cũ.
  - Giám đốc: thêm câu về các ô lọc mới.

## Kiểm tra

- Test mới:
  - `planListFilter.test.ts` (17 ca), `skuLabel.test.ts` (5 ca), `src/utils/menuQuery.test.ts` (6 ca);
  - `stageDailyModel.test.ts` thêm 5 ca `pickStageRow` (đỏ trên code cũ: "pickStageRow is not a function").
- tsc sạch; eslint 0 lỗi (các cảnh báo đều ở code cũ); vitest: 52 file, 723 test xanh.
- Chạy thử bản build trên bản sao dữ liệu với 3 vai (QLSX, Giám đốc, KHSX), khổ 1440 và 375 px:
  - lọc Quá hạn ra 8 lệnh, hạn cũ nhất lên đầu;
  - ô lọc khớp DB: Chưa bắt đầu 151 / Đang chạy 4;
  - quay lại menu mở đúng tab Theo lệnh;
  - link `?pi=` mở thẳng chi tiết lệnh;
  - không tràn ngang; console không lỗi.

## Chưa làm

- Lệnh gộp hiện "Đóng gói 50%" khi 1 SKU còn ở Mua hàng: là cách hiển thị "công đoạn song song" làm cố ý; chờ người dùng chọn.
- Chữ / cách tính "Năng suất máy cắt": chờ chốt cách tính.
- Lỗi đổi menu giữ tham số ở KHSX (`ProductionPlanApp.tsx`).
