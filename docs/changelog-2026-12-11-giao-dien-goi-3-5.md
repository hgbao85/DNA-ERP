# Changelog 11/12/2026 — Rà giao diện mọi màn: gói 3 (khung dùng chung) + gói 4 (tab / lọc) + gói 5 (màu trạng thái) (FE, chỉ giao diện)

Tiếp theo gói 1 + 2 (`changelog-2026-12-11-giao-dien-goi-1-2.md`). Mọi phân hệ (trừ màn Giám đốc, đã làm riêng) dùng chung một khung
theo mẫu màn Giám đốc; tab và nút lọc cùng một kiểu; màu đỏ chỉ cho quá hạn / thiếu / lỗi / âm.
Không đổi API, nghiệp vụ, quyền, URL (?m= ?p= và tham số con), nhãn mục menu, tên trạng thái. Không BE, không migration.
**Chờ quản lý xưởng chốt có lấy giao diện mới không** (file so sánh ảnh cũ / mới: repo BE
`docs/dang-cho-tra-loi/so-sanh-giao-dien-cac-phan-he-2026-12-11.docx`). Không lấy thì trả lại từ bản lưu sau gói 1-2 (chỉ ở máy).

## Khối dùng chung mới / đổi
- `components/shell/AppShell.tsx` (mới): khung dùng chung - menu trái 236 px, nhóm mục có tiêu đề, vạch nhấn mục đang chọn, số đỏ
  CountBadge, chân menu 2 hàng (tên đầy đủ + vai trò; 3 nút 36 px có nhãn: giao diện, chuông, đăng xuất), nội dung nền var(--bg)
  rộng tối đa 1360 px (Quản trị không giới hạn, Sản xuất 1600), đáy 80 px; dưới 900 px thanh trên 56 px (☰ có chấm đỏ khi có việc,
  tên phân hệ + tên trang, chuông) + ngăn kéo. Chỗ riêng phân hệ: `footerExtra` (ô "Kho đang làm"), `topSlot` (băng tạm dừng).
  Đặt biến CSS `--module-accent` / `--module-accent-bg` để tab bên trong lấy màu phân hệ.
- `components/shell/appShellModel.ts` (+ test): `MODULE_META` - mỗi phân hệ một màu (Bán hàng xanh dương, Kế hoạch SX xanh ngọc,
  Mua hàng tím, Kho hổ phách, Sản xuất cam, Quản trị chàm, Quản lý vật tư hồng, Điều phối đan xanh trời; Giám đốc giữ xanh lá);
  trang chọn phân hệ dùng cùng màu.
- `Boss/bossUi.tsx`: `BOSS_ACCENT` / `BOSS_ACCENT_BG` đọc biến `--module-accent` (không có thì xanh lá như cũ) - màn Giám đốc không đổi.
- `components/FilterPills.tsx`: vẽ lại dáng khối liền như Segmented (trước viên đen đặc), vuốt ngang khi hẹp; API giữ nguyên.
- `styles/buttons.ts` `tabBtn`: không bẻ dòng, cao 40.

## Theo phân hệ
- **Bán hàng / Mua hàng**: sang AppShell; Mua hàng chia nhóm (Mua hàng / Hàng về / Danh mục). Lọc Quản lí đơn hàng, Lịch tháng / Bảng
  thành khối liền; màu lịch xuất hàng (CUT OFF / Lấy cont / ETD) theo bộ màu chung; Tồn thực ở Lệnh mua chỉ đỏ khi âm; Khách hàng: SĐT
  trống hiện "—", nút sửa / xoá to hơn; Nhận vượt: 2 ô ngày cùng hàng.
- **Kế hoạch SX** (gồm màn dùng chung Tổng hợp lệnh SX, Vật tư cần về, Lệnh SX, Tối ưu cắt sắt): sang AppShell, nhóm Sản xuất / Vật tư &
  kho / Theo dõi; mọi nút lọc thành khối liền; Cần về / Thiếu theo ngày thành tab dưới tiêu đề; khối "Chưa tính được (SKU chưa có load
  cont)" gọn 1 dòng + "Xem danh sách"; Đồng bộ Phôi – Hàn: "Cách đọc số" thu gọn được, tiêu đề "Tổng hợp lệnh SX" cho cả 4 tab; chú
  giải Bảng mốc gọn; chip "Bị từ chối – chờ sửa" màu vàng; số Khả dụng dương không tô xanh.
- **Kho đầu vào**: sang AppShell, tiêu đề "Kho đầu vào", dòng phụ = tên kho đang làm, nhóm Nhập liệu / Tồn & tra cứu / Nhập / xuất /
  Theo dõi chuyền (Nhập sản lượng vẫn đứng đầu); ô "Kho đang làm" ở chân menu cao 40; băng tạm dừng ở đầu nội dung. Tab con Phân phối nội
  bộ, Nhập kho / Nhập nội bộ, Quản lý điểm đan, Tồn đoạn (chọn kho), chi tiết kho thành tab gạch chân; lọc Đoạn chuẩn / thừa, Nhập /
  Xuất, Chờ KCS / Đã chấm thành khối liền. Tồn đoạn: tiêu đề theo nhãn menu, số Tồn màu chữ thường. Tổng hợp kho: "N mặt hàng" không
  tô cam, ẩn "—" khi không có ghi chú.
- **Sản xuất** (QLSX, tổ xem, KCS, Định mức): sang AppShell (vai định mức: "Quản lý định mức", mục con thành mục menu riêng); QLSX
  nhóm Điều hành / Theo dõi xưởng / Danh mục & kho. Sản lượng xưởng, Xem các tổ: tiêu đề trang + tab gạch chân; Báo cáo: chọn 1 trong 3
  khối (Sản lượng KCS / Năng suất máy cắt / Lỗi KCS Phôi) thay vì 3 khối nối nhau. KCS Phôi: 1 tiêu đề + 3 tab. Danh sách lệnh KCS: bỏ
  tô hồng cả dòng, thay bằng nhãn vàng "Chờ chấm" + mũi tên. Định mức: mỗi mục 1 tiêu đề trùng nhãn menu, tab nhóm vật tư gạch chân.
  Lỗi KCS Phôi: 2 ô ngày cùng hàng. `LenhSanXuatBoard` thêm prop tuỳ chọn `hideTitle` (mặc định như cũ).
- **Quản trị**: sang AppShell, 18 mục chia 5 nhóm (Điều hành / Kho & xưởng / Sửa dữ liệu / Dữ liệu & danh mục / Hệ thống); biểu tượng
  Văn phòng phẩm khác Nhập sản lượng. Tình trạng hệ thống: phép kiểm có vấn đề lên đầu, nhãn đúng màu. Module nghiệp vụ: trạng thái SKU
  / Lệnh SX bằng nhãn màu. Tab Danh mục tự cuộn tới tab đang chọn; tiêu đề tab nhỏ hơn tiêu đề trang; nút sửa / xoá 36 px trên điện
  thoại; Vật tư: cột Tên vật tư rộng hơn.
- **Quản lý vật tư / Điều phối đan**: bỏ khung thanh trên riêng, dùng AppShell (2 mục mỗi phân hệ).
- **Trang chọn phân hệ**: màu thẻ theo `MODULE_META`; phân hệ chưa làm màu trung tính.

## Bỏ trang chọn phân hệ của Giám đốc (Sang chốt 11/12/2026, sau khi đẩy gói 1-5)
- Trang "Hệ thống Quản trị Doanh nghiệp" (lưới ô phân hệ) chỉ Giám đốc thuần thấy - nay Giám đốc không còn vào trang này: đăng nhập vào thẳng
  màn Giám đốc; gõ `?m=` phân hệ không có quyền cũng về màn Giám đốc (trước về trang chọn phân hệ).
- Menu Giám đốc thêm nhóm "Phân hệ khác" cuối menu: Bán hàng, Kế hoạch SX, Mua hàng, Kho đầu vào, Sản xuất (`BOSS_OTHER_MODULES` ở
  bossModel, có test). Màn Giám đốc không còn nút ô lưới.
- Ở phân hệ khác, nút ô lưới đầu menu (chỉ Giám đốc thấy) đổi thành "Về màn Giám đốc" (trước "Trở về trang chọn phân hệ").
- Trang chọn phân hệ vẫn giữ trong code làm chỗ dự phòng cho tài khoản không mở được phân hệ nào. Hướng dẫn Giám đốc sửa theo.

## Chữ người dùng thấy đổi
- Tiêu đề nhóm menu mới (liệt kê ở trên). Đầu menu Sản xuất ghi "Sản xuất" (trước "Sản xuất MES"). Nút về trang chọn phân hệ ở Bán
  hàng / Mua hàng / Kế hoạch SX / Kho / Quản trị / Quản lý vật tư / Điều phối đan có nhãn "Trở về trang chọn phân hệ" (trước "Trở về trang chủ").
- Tồn đoạn: tiêu đề "Tồn đoạn" (kho Phôi / Hàn), "Tồn đoạn kho Phôi" (Quản trị). Tab con Phân phối nội bộ trên điện thoại ghi ngắn.

## Sửa sau QA nghiệm thu
- Tab gạch chân trên điện thoại chỉ chia đều bề ngang khi ≤ 4 tab và nhãn ngắn (fillTabs ở bossUi + lớp boss-tabs-fill); thanh nhiều tab / nhãn
  dài giữ bề rộng theo chữ và vuốt ngang - trước đó chữ đè nhau ở Sản lượng xưởng, Định mức, KCS Phôi.
- Khung: mục đang chọn tự cuộn vào tầm nhìn trong menu dài (Quản trị 17 mục, Kho có ô chọn kho); mục menu máy tính thấp hơn (34 px).
- Thanh lọc: lựa chọn có màu ý nghĩa (vd "Chờ kết thúc") vẫn tô số khi > 0 dù chưa chọn.
- Hướng dẫn Quản lý vật tư: ghi menu bên trái 2 mục, có chuông (trước ghi thanh tiêu đề 2 tab, không có chuông).

## Kiểm
- tsc 0 lỗi; eslint 0 lỗi (cảnh báo có sẵn); vitest liên quan 418 test đạt (+ test `appShellModel`).
- e2e (ở máy): `full-flow` sửa 2 bước bấm tab con sang `getByRole('tab')`.
- QA nghiệm thu: bấm qua mọi mục menu 15 tài khoản × máy tính + điện thoại (~220 lượt), không mất mục menu nào, không lỗi console / API;
  giao diện tối 4 phân hệ; màn Giám đốc không đổi.
- Chụp lại 151 màn × 2 cỡ: không lỗi console / API mới, không màn mới cuộn ngang; nút < 32 px 2452 (gốc) → 2285 (gói 1-2) → 1072.
