# Changelog 11/12/2026 — Rà giao diện mọi màn: gói 1 (sửa nhanh) + gói 2 (bảng trên điện thoại) (FE, chỉ giao diện)

Sau khi làm lại màn Giám đốc, rà giao diện MỌI màn (máy tính + điện thoại 375 px). Đợt này làm 2 gói không cần chốt nghiệp vụ:
sửa nhanh + 3 lỗi thật, và bảng trên điện thoại (cột số lượng / ô nhập / nút trước đây nằm ngoài màn mà không có dấu hiệu vuốt ngang).
Không đổi API, nghiệp vụ, quyền, dữ liệu gửi đi. Không BE, không migration, không biến môi trường.
Máy tính giữ bảng như cũ (chỉ sửa chỗ lỗi); điện thoại (< 640 px) bảng danh sách thành thẻ dòng.

Chưa làm (chờ hỏi): nút cọc ở Bán hàng (bấm là đổi ngay), đơn vị cột sắt trong chi tiết SKU, 3 nút lọc cùng tên "Chờ Sếp duyệt",
3 nút "Tải…" ở Lệnh SX. Gói 3 (khung dùng chung mọi phân hệ), 4 (thống nhất tab / lọc), 5 (màu trạng thái) để đợt sau.

## Khối dùng chung
- `components/ScrollX.tsx` (mới): khung cuộn ngang có bóng mờ mép + dòng "Vuốt ngang để xem thêm cột" khi còn cột khuất.
- `components/MobileListCards.tsx`: thêm `subtitle` (dòng phụ) và `aside` (số chính bên phải); nhãn trường 10 → 12 px; thẻ bấm được cao ≥ 48 px.
- `utils/numberFormat.ts`: `fmtQty` — số lượng / định mức kiểu Việt, tối đa 4 số lẻ (1.318,2 · 1,1978 · 1.129), có test.
- `app/globals.css`: ô tick / ô tròn 16 × 16, không giãn 100% như ô nhập.
- `components/Pagination.tsx`: nút trang 36 px trên điện thoại.
- Mọi khung phân hệ chừa đáy 80 px để nút nổi Hướng dẫn không che dòng cuối / nút trang.

## Lỗi thật
- Kho: mở link hoặc tải lại trang ở Vị trí kho (và Tồn mảnh, Chuyền kiểm / Đóng gói, Nhập sản lượng) không còn rơi về Tổng hợp vật tư.
- Xuất theo đơn hàng: mã PO dài không còn đè lên mã lệnh; thiếu mã SKU không còn in "— ".
- Kế hoạch SX trên điện thoại: chấm đỏ ở nút menu tính mọi số đỏ (trước chỉ tính Tối ưu cắt sắt).

## Từng màn
- **Trang chọn phân hệ**: điện thoại không còn vỡ tiêu đề; thẻ dạng dòng; thẻ là nút (bàn phím được); 4 phân hệ chưa làm gom cuối
  dưới nhóm "Sắp ra mắt"; chữ dùng biến màu (giao diện tối đọc được).
- **Thông báo của tôi**: 3 ô lọc một hàng, khung đọc ≤ 880 px, nội dung cắt 2 dòng (điện thoại 3), thông báo đã xử lý không mờ cả dòng.
- **Màn công nhân KCS chuyền kiểm**: tiêu đề "DNA · KCS chuyền kiểm" (các tổ khác giữ "Sản lượng của tôi").
- **Chi tiết SKU**: số trong bảng định mức kiểu Việt (trước "1.1978 Kg" dễ đọc thành gần 12 nghìn); chiều dài "392,5 mm".
- **Tổng hợp lệnh SX** (dùng chung Giám đốc / KHSX / QLSX): 4 tab thành tab gạch chân, không bẻ dòng trên điện thoại (tab cuối ghi
  ngắn "Đồng bộ"); tiến độ cả lệnh trên điện thoại xếp dọc đủ 5 công đoạn.
- **Sổ báo vượt đoạn, Giao nhận giữa tổ, Lỗi KCS Phôi, Định mức mảnh / Định mức mới, Sửa định mức SKU**: điện thoại thẻ dòng, trạng thái
  bằng nhãn màu; Tiến độ theo ngày có dấu hiệu vuốt ngang.
- **Lệnh mua vật tư**: hạn chỉ đỏ khi quá hạn, vàng khi hôm nay, còn hạn chữ thường (trước mọi hạn đều đỏ); ngày dd/mm/yyyy.
- **Đơn đặt hàng**: 2 tab "Vật tư chờ vào đơn (N)" / "Đơn của tôi (n)" (trước "Đơn của tôi" nằm dưới hơn 1.000 dòng); mỗi lần vẽ
  100 dòng + "Hiện thêm"; tick xong có thanh dính đáy "Đã chọn N dòng" + "Tạo đơn đặt hàng"; bấm cả dòng / cả thẻ là chọn; điện thoại thẻ.
- **Bán hàng / Mua hàng**: số kiểu Việt (trước "1,129" hoặc "1080").
- **Hàng chưa rõ PO**: 2 khối có tiêu đề + số đếm ("Chờ gán PO", "Đã gán gần đây"); rỗng hiện câu có dấu tích; điện thoại thẻ.
- **Kho — Lịch sử kho, Tồn đoạn (thủ kho + Quản trị), Đầu kỳ giao khung, Pallet, Vật tư kèm đan, Phiếu xuất, Chuyền kiểm lần nhập gần
  đây**: điện thoại thẻ, ô nhập / nút Kiểm kê / Lưu / số chính thấy ngay trong 375 px. Đầu kỳ: số gợi ý ghi "Gợi ý: N" ngoài ô
  (trước để chữ mờ trong ô trông như đã điền), nút Lưu bị khoá trông rõ là khoá. Phiếu xuất: nội dung 3 dòng + "+N vật tư".
- **Tổng hợp vật tư** (dùng chung kho / KHSX / Giám đốc): số 0 cùng một màu xám (trước rỗng xanh, 0 đỏ); cột Chiều dài chỉ hiện khi có;
  quy cách xuống dòng thay vì cắt.
- **Quản trị**: ô "Chọn cả trang này" gọn; Số đơn đặt hàng theo NCC: ô Năm vừa chữ, nút Lưu rõ trạng thái, điện thoại thẻ.
- Hướng dẫn trong app (Mua hàng › Đơn đặt hàng): ghi 2 tab, "Hiện thêm", thanh "Đã chọn N dòng".

## Kiểm
- tsc 0 lỗi; eslint 0 lỗi (cảnh báo có sẵn từ trước); vitest liên quan 396 test đạt (+ test mới `fmtQty`, `deadlineTone`).
- Chụp lại 151 màn × 2 cỡ trước / sau: không lỗi console / API mới, không màn mới cuộn ngang; nút < 32 px 2452 → 2285, chữ < 12 px 2843 → 2681.
- QA nghiệm thu 35 mã: đạt; 10 điểm mức Thấp, Lead đã sửa 7 (thanh "Đã chọn" sát đáy, nút Làm mới, số Vật tư kèm đan, chiều dài không
  xuống dòng, hàng lọc pallet vuốt ngang, nhãn "Số mua", "SẮP RA MẮT" không lặp).
