# Changelog 07/12/2026 — Chốt, pat theo tồn chung + hộp nhắc "Bắt đầu" sớm (FE, lỗi C phần 1)

Phần BE (luật tính, route, migration, việc ngày bật) ở changelog cùng tên của BE. Phần 2 ("Vẫn xuất" sắt cây + mua bù) chưa làm.

## Admin › Công thức quy đổi
- Cột "Tồn chung": "Bật từ dd/MM/yyyy HH:mm" hoặc "Theo lệnh". Ô "Theo tồn chung" trong form sửa (chỉ Admin); chỉ gửi khi Admin đổi ô.
  Câu lỗi của BE hiện nguyên văn ở đầu form.
- Nút "Tính mua tồn chung" (chỉ Admin): hộp kết quả từng xưởng (cần / có sẵn / đang về / thêm) hoặc câu lỗi.

## Kho Phôi › Phiếu xuất
- Danh sách "Dùng chung" có thêm sắt phi / la tấm là nguyên liệu của công thức đã bật (sắt khác vẫn không có).

## Phôi › Lệnh sản xuất
- Khối "Chốt, pat — tồn chung" ở đầu màn: mỗi loại một thẻ (tồn, nhu cầu, còn cần, theo công đoạn: đã báo / chờ KCS / đã duyệt), nhập số
  rồi "Báo & gửi KCS" không chọn lệnh; tồn âm viền đỏ "Tồn chung âm — kho đếm lại"; tài khoản không có xưởng chọn xưởng trước.
- Công thức đã bật không còn trong danh sách theo lệnh.

## KCS Phôi (VT không gắn mảnh)
- Đợt tồn chung ghi "Tồn chung · <xưởng>" ở cột lệnh, không bao giờ xám "lệnh dừng"; chốt nhóm gửi theo kho.

## Vật tư cần về › Thiếu theo ngày
- Dòng phụ "Tồn chung · <xưởng> · tính theo kg / cái / tấm"; tồn âm tô đỏ; "Chỉ vật tư thiếu" vẫn giữ dòng tồn âm; dòng tóm tắt đếm thêm số
  dòng tồn chung âm.

## Tổng hợp lệnh SX
- Bấm "Bắt đầu" (không phải "Tiếp tục") → kiểm trước: sớm từ 4 ngày thì hộp "Lệnh này bắt đầu sớm N ngày so với kế hoạch bắt đầu Phôi
  dd/MM" + dòng sắt còn chờ về đang giữ cho lệnh khác, nút "Vẫn bắt đầu" / "Huỷ". Không sớm hoặc kiểm lỗi → hộp xác nhận như cũ.

## Mua hàng
- Dòng mua tồn chung có nhãn "Mua tồn chung" (Lệnh mua vật tư — bảng và thẻ mobile, Theo dõi mua hàng, Đơn đặt hàng).

## Xuất vật tư TP
- Công thức đã bật không còn trong danh sách xuất theo lệnh, có ghi chú chỉ sang dòng "Dùng chung".

## Hướng dẫn trong app
- Bài mới cho Admin (bật tồn chung, ngày bật); bổ sung bài thủ kho phiếu xuất, Phôi vật tư TP, tổ Hàn / Sơn (không cần lấy phiếu chốt, pat —
  phần mềm tự trừ), KCS Phôi, QLSX (hộp nhắc), Lệnh mua vật tư, Vật tư cần về.
