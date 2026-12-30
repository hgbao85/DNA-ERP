# 26/12/2026 - Nhập bảng cắt từ tool (phần giao diện), cập nhật 29/12

Lý do, luật và ghi chú deploy: xem changelog cùng tên ở repo BE. **Mỗi xưởng một công tắc, mặc định "ERP tự tính".** Chưa bật xưởng nào thì người dùng chỉ thấy khác ở hai chỗ:
ô "Bảng cắt lấy từ" ở Cấu hình và mục "Cây lẻ" ở màn kho Phôi.

## Thống kê Phôi, Admin: mục "Nhập bảng cắt"

- 3 tab: Nhập mới, Cần nhập lại (có số đỏ), Đã nhập. Chỉ hiện khi có xưởng đặt "Nhập từ tool"; ô chọn xưởng chỉ gồm các xưởng đó.
- **Nhập mới:** thả các file `LENH_CAT…`, ERP tự tìm mã hàng, số bộ. Bảng số xếp giống file Excel: mỗi dòng một kiểu cắt, mỗi chi tiết một cột. Sửa được số cây và dài cây, có
  nút trả về số trong file.
- Chọn nhầm file thì chỉ hiện khối file, chưa hỏi mã hàng. File khớp nhiều đơn: nút ghi mã đơn và ngày cần sắt, danh sách đầy đủ nằm sau "Chọn mã khác".
- Chỗ phải xử lý hiện ngay ở loại sắt đó, nút ở chân màn đưa tới chỗ kế tiếp. Thiếu đoạn mà kho Phôi còn đủ thì có nút lấy từ kho.
- **Thừa đoạn:** chân màn ghi "thừa N đoạn"; bấm Lưu thì hỏi lại, kèm tổng số cây và các kiểu đã sửa so với file (gõ nhầm 38 thành 380 là thấy).
- **Hao hụt chỉ hiện con số**, không còn chữ hay màu vượt ngưỡng.
- **Cần nhập lại:** lưu xong là lệnh dùng bảng mới ngay, kể cả lệnh đã duyệt. Không còn bước chờ KHSX. Lệnh có phiếu xuất kho đang chờ ký thì nút bị khoá, ghi mã phiếu cần
  xác nhận hoặc huỷ.
- **Dài cây khác cỡ lệnh đã đặt mua:** nhắc số cây đã mua, đặt ở khung "Lưu ý" chung để không bị lướt qua. Khung ghi "vẫn lưu được" chỉ khi không còn chỗ nào phải sửa.
- **Đã nhập:** bấm "Xem bảng cắt" để xem lại cách cắt và chỗ đã sửa so với file (`ImportedPlanView.tsx`). Bảng đã lưu mà lệnh chưa dùng được thì ghi "Chưa dùng được" kèm việc
  phải làm. KHSX trả, QLSX hoặc Giám đốc từ chối thì ghi "Bị trả lại" kèm lý do.
- Xưởng chuyển về "ERP tự tính" mà còn bảng chưa dùng thì mục này vẫn hiện để xem và xoá.
- Tên sắt trong file không đọc được thì chọn tay trong các loại sắt của định mức. Sheet sắt lá, đoạn chốt có dòng ghi chú riêng.
- **Không mất bảng đang nhập:** đổi tab, đổi mục menu, bấm thông báo, Đăng xuất, đóng trang, nút Back đều hỏi trước (`src/utils/leaveGuard.ts`, `src/hooks/useBackGuard.ts`,
  `src/utils/backStep.ts`). Kéo cửa sổ qua mốc 900 px giữ nguyên bảng. Lưu lỗi thì giữ số đã sửa; bấm Lưu hai lần không ra hai bảng.
- Dòng nhắc "Đoạn dư, cây lẻ còn trong kho Phôi thì trừ trước khi chạy tool", kèm nút mở kho Phôi.

## Tối ưu cắt sắt, Lệnh sản xuất

- **Tối ưu cắt sắt (KHSX, QLSX, Giám đốc):** vẫn một màn, tên không đổi. Phương án ERP tính và bảng nhập từ tool nằm chung danh sách; bảng nhập có nhãn "Nhập từ tool", ghi số
  đoạn thừa, không có chữ ngưỡng. Mọi khác biệt theo từng phương án (`cutSource`, `cutSourceRules.ts`).
- **QLSX:** Phú An nhập từ tool thì hai lựa chọn "MC Laser" và "2 máy" bị khoá kèm lý do, MC Tự động vẫn tính cho các xưởng còn lại. Mọi xưởng nhập từ tool thì ẩn tab
  "Chọn và tính".
- **KHSX:** ở ô xưởng để tính lại, xưởng nhập từ tool bị khoá và ghi "(nhập từ tool)", kèm câu chỉ bấm "Trả lại" nếu muốn làm ở xưởng đó.
- **Lệnh sản xuất:** nhãn "Cần nhập lại bảng cắt" kèm lý do và việc tiếp theo (`CutReimportNotice.tsx`). Hộp "Trả lệnh về", "Từ chối" nói đúng nơi mã hàng quay về theo xưởng của
  lệnh.
- **Admin › Lệnh sản xuất:** cùng nhãn đó, có bộ lọc "Cần nhập lại bảng cắt", tự cập nhật khi thống kê nhập xong. Bỏ cột "Người tạo" vì máy chủ không trả, luôn trống.
- **Duyệt lệnh, Hướng dẫn cắt, Admin › Cắt sắt:** ghi rõ bảng cắt nhập từ tool và máy cắt lấy theo bảng đó.
- **Quản trị › Cấu hình › Máy cắt:** ô "Bảng cắt lấy từ" cho từng xưởng. Thông số bộ giải chỉ thu gọn khi mọi xưởng nhập từ tool.

## Kho Phôi: mục "Cây lẻ"

- Màn kho Phôi có 2 mục: "Đoạn đã cắt" và "Cây lẻ". Mục "Cây lẻ" thay mục "Đoạn thừa (chờ xử lý)"; mục cũ chờ một loại dữ liệu máy chủ không nhận nên luôn trống.
- **"Nhập khúc thừa":** mỗi dòng chọn loại sắt, chiều dài, số cây; ghi sẵn chiều dài sẽ lưu (bội 50 mm, làm tròn xuống). Nhập nhầm thì bấm "Kiểm kê" ở dòng đó;
  thống kê chỉ bớt được số khúc thừa đã nhập.
- Ai có nút do máy chủ quyết: Admin, thủ kho Phôi, thống kê Phôi. Tài khoản kho được giao thống kê tổ Phôi mà đang làm ở kho khác có thêm mục "Kho phôi".

## Khác

- Thống nhất chữ "hao hụt", "ngưỡng", "1,76%", "MC Laser / MC Tự động / MC Gật gù".
- Điện thoại: dải đầu gọn còn 2 hàng, vùng bấm nút chữ rộng hơn. Cột "Số bó, ghi chú" ẩn khi không có gì để ghi.
- "Số đã làm" ở màn công nhân: bỏ chữ "dùng để tính lương", vì hệ thống không tính lương công đoạn (quản lý chốt).
- Màn xuất sắt khi lệnh chưa có phương án: chỉ sang Admin hoặc thống kê Phôi, không còn bảo "KHSX tính/duyệt".
- Màn xuất sắt của lệnh đang "Cần nhập lại bảng cắt": khung nhắc số cây bên dưới sắp đổi, nên chờ bảng mới. Chỉ nhắc, không khoá nút.
- Hướng dẫn trong app: thêm bài nhập bảng cắt, nhập khúc thừa; sửa các bài của KHSX, QLSX, Giám đốc, kho, Admin.

## Bổ sung 29/12: đoạn V14 ngắn cắt tay từ phôi dư

- Màn "Nhập bảng cắt": chỗ báo thiếu đoạn V14 dưới 120 mm có nút "Cắt tay N đoạn … mm từ phôi dư"; nhiều cỡ thì một nút khai hết. Khai xong thì hết đỏ, dòng đó ghi số cắt tay kèm nút "Bỏ".
- Bỏ file hoặc đổi mã hàng thì phải khai lại. Chỉ còn thiếu đoạn cắt tay được thì không nhắc "Mới có file của … nên đang thiếu đoạn" nữa.
- Số đoạn cắt tay hiện ở: chân màn nhập, "Đã sửa so với file" của bảng đã nhập, bảng số đoạn ở "Tối ưu cắt sắt", "Hướng dẫn cắt" của Phôi và bản in.
- "Năng suất máy cắt": đoạn cắt tay không tính cho máy (máy chủ tính), hướng dẫn trong app ghi thêm câu này.
- Cần máy chủ bản cùng ngày (có `manualCut`, `canCutByHand`).

## Kiểm

- vitest đủ bộ 221 file, 2.356 ca (sau khi ghép với bản "xuất dùng chung" `caabd0d`), đạt hết; eslint sạch; `tsc` không có lỗi mới.
- **Bấm thử trên bản sao dữ liệu, máy tính 1280 px và điện thoại 375 px:** đổi công tắc từng xưởng, nhập mới rồi lưu, file có sắt lá / đoạn chốt / tên sắt lạ / kiểu cắt không vừa cây, bảng
  thừa đoạn, trả lại kèm lý do, nhập lại cho lệnh đã duyệt, huỷ mã, đổi xưởng, "Tạo lại", xuất sắt lúc chờ nhập lại, nhập và đếm khúc thừa. Không tràn ngang, console không còn lỗi của các
  màn này.

## Đã biết

- Nút chung `Button` loại chính, lúc đổi từ khoá sang mở thì React báo lỗi trộn `border` / `borderColor` ở console. Màn này đã né, các màn khác thì chưa.
