# Changelog 11/12/2026 — Làm lại giao diện màn Giám đốc (FE, chỉ giao diện)

Làm lại cách trình bày các màn RIÊNG của Giám đốc cho chuyên nghiệp, dễ đọc. Không đổi API, nghiệp vụ, số liệu, quyền, điều hướng.
Màn dùng chung với vai khác (Duyệt SKU, Lệnh SX phần chung, Tổng hợp lệnh SX, Tiến độ theo ngày, Danh sách SKU, Tổng hợp vật tư,
Thiếu theo ngày, Tổng hợp kho, Lỗi KCS Phôi) không đổi bên trong, chỉ nằm trong khung mới.

**Chờ quản lý xưởng chốt có lấy giao diện mới không** (file so sánh ảnh cũ / mới ở repo BE
`docs/dang-cho-tra-loi/so-sanh-giao-dien-man-giam-doc-2026-12-11.docx`). Không lấy thì trả lại từ bản sao trước khi sửa (chỉ ở máy).
Không BE, không migration, không biến môi trường.

## Khối dùng chung mới
- `Boss/bossUi.tsx`: TONE (đỏ / cam / xanh / thông tin / trung tính theo biến màu sẵn có, giao diện tối tự đúng), BossPageHeader,
  KpiTile + KpiGrid, Panel, LinkButton, ListRow + RowList, Chip, CountBadge, UnderlineTabs (tab cấp 1), Segmented (lọc cấp 2),
  InfoNote, AllClear, BlockError. Chỉ màn riêng Giám đốc dùng.
- `app/globals.css`: lớp `.boss-*` (rê chuột, vạch dòng cuối, ẩn tiêu đề trang < 900 px vì thanh trên đã ghi tên trang).

## Khung
- Menu trái 236 px, 10 mục giữ thứ tự, chia 4 nhóm có tiêu đề (Điều hành, Sản xuất, Vật tư & kho, Chất lượng & lịch sử -
  `BOSS_NAV_GROUPS` + trường `group` ở `bossModel.ts`, có test). Mục đang chọn có vạch xanh trái. Chân menu: tên đầy đủ + 3 nút
  36 px có viền (đổi giao diện, chuông, đăng xuất). Nội dung máy tính rộng tối đa 1360 px.
- Điện thoại: thanh trên 56 px ("Giám đốc" nhỏ + tên trang đậm), nút Mở menu và chuông 44 px.
- `components/NotificationCenter.tsx`: thêm prop tuỳ chọn `buttonStyle` (không truyền = như cũ; chỉ màn Giám đốc truyền).

## Từng màn
- **Xem nhanh**: dải 4 ô số (Chờ Giám đốc duyệt, Lệnh trễ hạn giao, Sắp trễ hạn giao, Vật tư quá hạn chót + "Hạn chót hôm nay: N"),
  bấm ô số đi đúng đích cũ; phụ đề ghi ngày + giờ cập nhật. 3 khối (aria-label giữ nguyên) xếp 2 cột từ 1100 px; dòng kẻ vạch +
  nhãn màu trạng thái; tối đa 10 dòng mỗi khối (trước 20) + "Xem tất cả N …" (thay câu "Còn N … nữa"). Điện thoại: 4 ô 2 × 2.
  Nhãn đếm khối lệnh trễ: "Trễ N · Sắp trễ M".
- **Tổng hợp chờ duyệt**: tiêu đề trang + "Việc đang chờ Giám đốc quyết · N việc"; 4 mục thành tab gạch chân; điện thoại (< 600 px) 4 tab 1 hàng chia đều với nhãn ngắn SKU mới / Lệnh SX / Đổi mốc / Huỷ lệnh (tên đọc aria-label giữ nhãn đủ) - bản xuống 2 hàng bị chê khó nhìn.
- **Duyệt đổi mốc / Duyệt huỷ lệnh**: "Chờ duyệt / Đã quyết" thành khối nút liền; đoạn giải thích thành khung ghi chú; trạng thái bằng
  nhãn màu; nút cao 40, khoá thì mờ + con trỏ cấm. Nút "Duyệt huỷ" giữ nền đỏ (dừng xưởng). `CancelImpactPanel` cùng kiểu.
- **Màn duyệt lệnh (khối của Giám đốc)**: "Vật tư ngoài sắt phải mua thêm" thành bảng 4 cột (Vật tư, Cần, Có thể dùng, Mua thêm -
  số căn phải, Mua thêm đậm màu cam) ≥ 640 px, dòng gọn ở điện thoại; nhãn "N vật tư phải mua thêm" ở đầu khối, "Ước tính lúc …" ở
  chân khối. Khối vượt 1,3 cont: nhãn "Vượt" (đỏ), "Chưa tính" (cam) cho SKU chưa có số bộ / cont. Nút Duyệt / Từ chối nhánh Giám
  đốc trong `LenhSXPage.tsx` cao 40 (chỉ đổi style).
- **Đã từ chối**: "Mã hàng mới / Lệnh SX" thành khối nút liền; lọc ngày + Làm mới một hàng; bảng trong khung có số dòng; "(lấy từ
  nhật ký)", "Lệnh không còn" thành nhãn xám.

## Hướng dẫn trong app
- `Guide/content/boss.ts`: menu 4 nhóm; bài "Xem nhanh và tin sáng" thêm dải 4 ô số và "Xem tất cả".

## Kiểm
- tsc 0 lỗi; eslint các file đổi 0 lỗi (6 cảnh báo cũ của BossApp); vitest Boss + lenhDuyet + components + Guide đạt (136 + 18 ca).
- Kiểu xuống dòng giữ như cũ từng file (CRLF / LF).
- e2e `e2e/man-sep-*` trên app thử: 16 đạt, 1 bỏ qua (khoá nút nhánh SKU - app thử không có SKU đúng trạng thái). Đã sửa theo cấu
  trúc mới (tab role=tab, 2 cột, dải 4 ô) và thêm kiểm: nút / dòng ≥ 36 px ở 375 trên các trang riêng Giám đốc, biểu tượng Mở menu /
  chuông / Đăng xuất hiện rõ.
- QA nghiệm thu độc lập 1440 / 375 / giao diện tối, hồi quy KHSX (Duyệt SKU, Lệnh SX), QLSX (Lệnh SX): đạt sau lượt sửa (tiêu đề khối
  bị bóp ở 375, tab khuất ở 375, nhãn cont mất màu cảnh báo, nút Duyệt huỷ màu xanh, chữ phụ mờ, chuông lệch cỡ, tiêu đề lặp).
- Còn (có từ trước, màn dùng chung, ngoài phạm vi): danh sách lệnh chờ duyệt ở điện thoại nhãn "Cần kiểm lại phương án cắt" đè ngày;
  cột PO bảng SKU màn duyệt lệnh đè sang cột SKU; nút Làm mới ở Lỗi KCS Phôi 33 px, nút lọc Danh sách SKU 29 px.
