# Changelog 14/12/2026 — Áp bộ chuẩn giao diện cho mọi màn (FE, chỉ giao diện)

Theo đợt rà 14/12 (217 nhận xét, 11 chuẩn C1–C11). Người dùng chốt: **chỉ làm phần giao diện, không đụng chức năng**.
Không đổi API, dữ liệu gửi đi, logic lọc / xếp / phân trang, tab mặc định, số đếm, quyền, URL, nhãn nút / cột / trạng thái / menu,
luật tô màu trạng thái. Không BE, không migration. Màn gỗ của IT phần B không đụng.

Làm 3 vòng; mỗi gói thợ làm xong có một lượt soát độc lập đọc diff. Các chỗ lỡ đổi chức năng đã được trả lại như cũ, ví dụ:
màu tồn = 0, số "Tổng lỗi", cột "Người làm", số gợi ý trong ô đếm, nhãn trạng thái "Hoạt động", vạch đỏ tự thêm.

15/12 sửa nhanh theo 4 người chấm độc lập (điểm chung ~6,5/10, trước ~4,8):
- **Sản xuất**: màu nhấn từ cam #e65100 sang cam đậm #bf360c (token mới `--fg-bf360c`, dùng `--bg-bf360c`), vì chữ trắng trên nút chính trước chỉ đạt 3,8:1 nay 5,6:1, chữ nhấn trên nền nhạt 5,1:1. Giao diện tối giữ màu cũ.
- **Giao diện tối**: chữ vàng nâu (`--fg-b45309`, vd chip "Chưa xác nhận", màu Kho) sáng hơn, từ 3,9:1 lên 5,0:1.
- **Chữ còn quá nhạt**: nhãn nhóm menu, đơn vị và mũi tên trong ô số đổi từ `--text3` sang `--text2`.
- **Thẻ điện thoại**: các ô phụ gộp một dòng nay ngăn bằng khoảng cách, không còn dấu "·" rơi lẻ đầu hoặc cuối dòng.
- **e2e** (chỉ ở máy): `man-sep-375` tìm "Đăng xuất" là mục trong menu tài khoản; `man-sep-xem-nhanh` cập nhật menu có nhóm "Phân hệ khác".

Vòng 4 sửa theo QA nghiệm thu bằng ảnh trước / sau (mọi màn, máy tính 1440 + điện thoại 375):
- **Bảng không đẩy cột ra ngoài khung**: Vật tư (Danh mục + Quản lý vật tư; cột Thao tác dính phải), Vật tư cần về (đủ 10 cột ở 1440 / 1280), Lịch sử kho (vừa ~1140 px, ghi chú 3 dòng).
- **Thẻ điện thoại**:
  - thẻ phương án cắt: câu bó xuống dòng riêng;
  - thẻ vật tư: có lại Phân loại / nhóm con / người mua / % hao hụt khi có giá trị;
  - thẻ SKU: không in mã 2 lần;
  - không còn 2 mũi tên;
  - dòng gộp không mở đầu bằng "·";
  - ô "—" tự ẩn.
- **Người dùng**: cột Chức năng xuống dòng như cũ (thấy "Chưa gắn xưởng"); nút trong dòng 32 px.
- **"Cách làm" có dấu ▸ ở mọi màn**: thẻ `<summary>` không còn `display: flex`.
- **Tổng hợp lệnh SX**: 4 tab cùng một đầu trang, thanh tab ở hàng riêng; điện thoại nút "Tải lại" cùng hàng phụ đề.
- **Đầu trang điện thoại**: phụ đề và nút căn giữa cùng hàng (`.boss-page-header`).
- **Cấu hình**:
  - thanh Lưu dính đáy không che ô nhập;
  - thanh tab tự cuộn tới tab đang chọn.
  - Module nghiệp vụ cũng tự cuộn tab.
- **Trả lại / giữ như cũ**:
  - câu phụ đề Văn phòng phẩm;
  - nút "Tạo pallet + in tem" là nút chính;
  - nút mở "Trả lại" phương án có viền đỏ;
  - nút xác nhận cọc ở góc phải thẻ PO.
- **Khác**:
  - mục "Phân hệ khác" của Giám đốc có lại mũi tên ↗;
  - mã LSX bỏ font máy chữ;
  - trang demo tồn kho không tràn ngang trên điện thoại;
  - phân trang ngoài khung phân hệ dùng màu trung tính;
  - thẻ kho 0 mặt hàng không mờ cả thẻ.
- **Số đo tự động** (trước đợt → sau): nút / ô bấm < 36 px 1.102 → 304; màn cuộn ngang 1 → 0; chữ tràn khung 8 → 0; không thêm lỗi console / API.

Kết quả: 99 nhận xét làm đủ, 77 làm một phần, 22 chờ duyệt, 9 để sau, 10 không làm (đổi chức năng / màn gỗ / vỡ e2e).
Danh sách theo mã: repo BE `.claude/bao-cao/ra-soat-giao-dien-2026-12-14/da-lam.json` (chỉ ở máy).

## Khối dùng chung mới / đổi

### Khung `components/shell/AppShell.tsx`
- **Chân menu**: còn 1 hàng (chữ cái đầu tên, tên, vai trò, nút ⋯). Bấm vào mở menu tài khoản có:
  - đổi giao diện sáng / tối;
  - Đăng xuất (chữ đỏ).
- **Menu tài khoản dùng được bằng bàn phím**: các mục có `role="menuitem"`, mở menu thì focus vào mục đầu, Esc thì trả focus về nút.
- **Thanh trên máy tính** cao 52 px: bên trái là chỗ băng / chip tạm dừng; bên phải là nút "?" Hướng dẫn (mở tab mới) và chuông.
- **Điện thoại**: nút "?" nằm cạnh chuông.
- **Bỏ nút tròn nổi Hướng dẫn**: nó đè số ở mọi màn và nổi lên cả trên menu điện thoại.
- **Mục menu**: nhãn 1 dòng, cắt "…" kèm title.
- **Vùng menu dài**: mờ đáy khi còn mục bên dưới.
- **Biến màu đặt cho mỗi phân hệ**: `--module-accent` (chữ / viền), `--module-accent-bg` (nền nhạt), `--module-accent-solid` (nền đặc).
  - Nền đặc giữ nguyên ở giao diện tối, nên chữ trắng trên nút luôn đọc được.
  - `MODULE_META` có thêm `solid`; `theme-palette.css` thêm `--bg-0e7490`, `--bg-0277bd`, `--bg-ad1457`, `--bg-b45309`.
- `appShellModel.ts` thêm `displayName()` để gộp tên lặp (vd "qlsx qlsx"), có test.

### Nút, trạng thái rỗng, đang tải
- **`components/ui/Button.tsx` (mới)**: `Button` + `buttonStyle(variant, size, disabled)`.
  - 4 loại: chính (màu phân hệ) / phụ (trắng viền) / chữ / nguy hiểm (viền đỏ).
  - 3 cỡ: 32 / 36 / 44 px.
  - Hằng `ACCENT_SOLID` là nền đặc màu phân hệ.
- **`components/EmptyState.tsx`**: `{ icon?, message, hint?, action?, bare? }`. Mọi màn rỗng dùng khối này, câu giữ nguyên. Riêng "hết việc" dùng `AllClear`.
- **`components/LoadingState.tsx`**: thêm kiểu `skeleton` (thanh xám nhấp nháy, tắt khi máy đặt giảm chuyển động).

### Thẻ điện thoại, tìm, phân trang, thanh lọc
- **`components/MobileListCards.tsx`**:
  - tiêu đề 14/600, chữ phụ đọc rõ hơn, số chính bên phải 16/700;
  - ô trống / "—" tự ẩn;
  - mũi tên khi bấm được; rỗng dùng EmptyState;
  - prop mới: `asideLabel` (nhãn nhỏ trên số), `metaInline` (gộp ô phụ thành 1 dòng "Nhãn giá trị · …"), `attrs` (để liên kết thông báo cuộn tới đúng thẻ).
- **`components/SearchInput.tsx`**: cao 36; có `ariaLabel` (mặc định = chữ gợi ý).
- **`components/Pagination.tsx`**:
  - chỉ 1 trang thì không vẽ nút trang (vẫn giữ dòng "Hiển thị");
  - trang đang chọn theo màu phân hệ;
  - nút 32 px (điện thoại 36).
- **`hooks/useHScrollActive.ts` (mới)**: thanh tab / nút lọc cuộn ngang tự cuộn tới lựa chọn đang chọn (mở thẳng từ thông báo) và mờ mép phải khi còn lựa chọn bị khuất. Dùng ở `UnderlineTabs`, `Segmented`, `FilterPills`.

### `Boss/bossUi.tsx`
- `BossPageHeader`: đầu trang không có phụ đề và nút thì ẩn cả khối trên điện thoại, không chừa khe.
- `KpiTile`: có mũi tên khi bấm được; thêm prop `selected`.

### Ngày, kiểu chữ, khối khác
- **`utils/dateFormat.ts` (mới, có test)**: `fmtDate`, `fmtDateTime`, `fmtDateTimeShort`. Ngày trước giờ; cùng năm thì bỏ năm ở bản ngắn.
- **Màu chữ**: chữ cần đọc (phụ đề, đầu bảng, mã, giờ) đổi `--text3` → `--text2`. Gồm `styles/typography.ts`, `styles/table.ts` và nhiều màn.
- **Nút phụ / nút Làm mới**: nền trắng viền, cao 36.
- **Ô tích**: theo màu phân hệ.
- **`globals.css`**: điện thoại ô nhập cỡ chữ 16 px, để iPhone không tự phóng to.
- **Băng "N lệnh tạm dừng"** (`components/FloorStoppedBanner.tsx`) thành chip nhỏ 32 px; bấm thì mở danh sách lệnh, câu giữ nguyên.
- **Bảng điều phối lệnh** (`components/sanxuat/LenhSanXuatBoard.tsx`, dùng cho các màn KCS):
  - đầu trang gọn, rỗng dùng EmptyState;
  - cột khai `mobile: 'badge' | 'secondary' | 'hide'` để thẻ điện thoại gọn; KCS dùng các khai báo này;
  - giờ sai thì hiện "—".
- **Lịch sử kho, Nhật ký, Thông báo của tôi, nút Lưu load cont**:
  - Lịch sử kho bỏ font máy chữ, đầu cột không xuống dòng;
  - Nhật ký: chip hành động theo bộ màu chung (giữ xanh dương / vàng / đỏ);
  - Thông báo của tôi: ngày "dd/mm/yyyy HH:mm", hàng lọc gọn trên điện thoại;
  - nút "Lưu" load cont theo màu phân hệ.
- **Số kiểu Việt** ở phiếu xuất, bản in để ký, nội dung phiếu đã xuất: "2,22 kg", "1.518". Có test.

## Theo màn (chỉ trình bày)

- **Chung mọi phân hệ**:
  - Đầu trang theo một khuôn (`BossPageHeader`). Biểu tượng cạnh tiêu đề được bỏ. Điện thoại không lặp tên trang, vì thanh trên đã ghi.
  - Nút chính theo màu phân hệ.
  - Mã lệnh / PO / SKU bỏ font máy chữ, in đậm 600.
  - Đoạn giải thích dài gập vào "Cách làm ▾", chữ giữ nguyên.
  - Rỗng dùng EmptyState; bảng 0 dòng không vẽ đầu bảng.
- **Giám đốc**:
  - Dùng khung chung; nhóm "Phân hệ khác" ở cuối menu.
  - Tổng hợp chờ duyệt: tab Duyệt SKU và Lệnh SX không vẽ tiêu đề thứ hai (prop `embedded` ở `SKUReviewPage`, `LenhSXPage`; mặc định như cũ).
  - Nút Duyệt huỷ / Từ chối cao 36.
  - Xem nhanh: lúc tải vẫn giữ đầu trang.
- **Kế hoạch SX**:
  - **Danh sách SKU**: tên đã có mã thì không in mã 2 lần; chip "Thiếu số bộ / cont" gọn.
  - **Tổng hợp vật tư**: cột Quy cách không đè chữ, đầu bảng dính khi cuộn, chip nhóm trung tính.
  - **Tối ưu cắt sắt / phương án**: ngưỡng hao hụt lên đầu cột; chân thẻ gọn 1 hàng; nút "Gửi trả lại QLSX" giữ kiểu nguy hiểm.
  - **Vật tư cần về**: nút "Xem quá hạn" thành nút phụ, hộp quá hạn bỏ viền, giữ câu.
  - **Thiếu theo ngày**: ô tìm chung.
  - **Chi tiết SKU**: ngày "dd/MM/yyyy HH:mm", bảng mảnh thẳng cột.
- **Tổng hợp lệnh SX**:
  - Phụ đề chỉ còn "⚠ Quá hạn N" (các số khác đã có trên nút lọc).
  - Mã lệnh rộng 150, cột Khách hàng tự co, nên màn ~1024 px không cuộn ngang.
  - Thẻ điện thoại gọn; chip xưởng chỉ hiện khi khác xưởng của lệnh.
- **Sản xuất (QLSX)**:
  - Bảng mốc: chữ ô to hơn, bỏ viền đứt.
  - Năng lực: nút Hôm nay luôn ở chỗ cũ.
  - Đồng bộ mảnh: số 0 mờ.
  - Tổng hợp kho: thẻ cao đều, có mũi tên.
  - Xem các tổ: 4 màn tổ có `embedded` nên chỉ còn 1 thanh tab; Kho phôi bỏ cột ĐVT, chữ "cái" ghép vào ô Tồn.
  - Sản lượng xưởng: liên kết "Xem các tổ" ở phụ đề; tab ngắn trên điện thoại.
  - Máy & tem QR: nút cao 44 trên điện thoại.
  - Báo cáo: lưới ô số không mồ côi; ô đang chọn có vạch màu phân hệ.
  - Tiến độ theo ngày: số căn phải; trên điện thoại cột Tổng báo / Còn thiếu / % đứng trước các ngày; ô Còn thiếu vẫn màu cam.
  - Lỗi KCS Phôi: ô số dạng KPI; giữ cột / dòng "Tổng lỗi".
  - Biểu tượng menu: Gỗ = rìu (cây thông trông như cái chuông), Lỗi KCS Phôi = biểu đồ.
- **KCS / màn công nhân**:
  - KCS Phôi tab Cắt sắt: điện thoại dạng thẻ, có liên kết thông báo.
  - KCS chuyền kiểm: không lặp tiêu đề trên điện thoại; rỗng dùng EmptyState.
  - Màn công nhân: 2 nút tài khoản gộp thành 1 nút tròn 44 px có menu "Đổi mật khẩu" / "Đăng xuất".
  - Nhập sản lượng: chọn chế độ bằng tab gạch chân, tiêu đề luôn hiện.
  - Đăng nhập: biểu tượng người cho ô tên đăng nhập; nút hiện / ẩn mật khẩu.
  - Hướng dẫn: nút "Trang chủ" không xuống dòng.
- **Kho**:
  - **Vị trí kho trên điện thoại**: dạng thẻ (lệnh · SKU · PO, số bên phải); các tab có nhãn ngắn.
  - **Phiếu xuất, xuất theo đơn, booking**:
    - Phiếu xuất: nhãn ô trên điện thoại.
    - Xuất theo đơn: thẻ có số chính bên phải.
    - Booking: rỗng dùng EmptyState.
  - **Xuất sắt / vật tư TP / tiêu hao / đan**:
    - Cột PO rộng 170, không xuống dòng.
    - Không in "— tên" khi trùng mã.
    - Thẻ điện thoại gộp ô phụ.
  - **Chuyển kho tự do**: ô nhập cao 44 trên điện thoại.
  - **Nhập đan, Tồn mảnh, Vật tư kèm đan**:
    - Nhập đan: rỗng dùng EmptyState.
    - Tồn mảnh: chip tổng ở đầu trang, hướng dẫn gập vào "Cách làm".
    - Vật tư kèm đan: "Số gợi ý" hiện 1 lần.
  - **Pallet**: ô chọn lệnh cao 36.
  - **Chuyền kiểm / Đóng gói / Giao nhận tổ**: bảng 0 lệnh dùng EmptyState; giữ chữ "Xem: / Ẩn:".
  - **Nhập kho / Nhận hàng**: thẻ điện thoại có số "Đã nhận / Đặt mua" bên phải.
  - **Quản lý / Theo dõi điểm đan**: ô số dạng KPI; lọc cùng 1 hàng.
  - Các nút trước đây tô tím / xanh cứng nay theo màu phân hệ.
- **Mua hàng**:
  - Bỏ font máy chữ; chữ phụ đọc rõ hơn.
  - Tiêu đề khối kèm số đếm trung tính, bỏ icon màu.
  - Nhận vượt: rỗng dùng AllClear.
- **Bán hàng**:
  - Bảng có khung chung và đầu cột chung; số căn phải.
  - Thẻ booking: trạng thái ở góc phải.
  - Nút Tạo PO / Thêm khách hàng / Tạo booking là nút chính.
- **Quản trị**:
  - **Trang danh mục chung** (`AdminEntityPage`): đầu trang chuẩn kèm số dòng; ô tìm xuống hàng riêng; đầu cột không xuống dòng; thẻ điện thoại gọn, vẫn có nút Sửa.
  - **Người dùng**:
    - Nút trong dòng cao 32.
    - Vai trò và trạng thái dùng chip (giữ chữ "Hoạt động" / "Đã khóa").
    - Cột Tên đăng nhập giữ nguyên.
  - **Tổng quan**: ô số dạng KPI; ô "Mua hàng / KH SX / Sales" giữ 1 ô.
  - **Các màn còn lại**:
    - Cấu hình: thanh Lưu dính đáy.
    - Nhật ký: bộ lọc điện thoại gập được.
    - Thông báo, Định mức SKU (tab gạch chân), Phôi SKU, Đính kèm, VPP, Dữ liệu nghiệp vụ dùng đầu trang chuẩn.
  - **Biểu tượng menu**: Văn phòng phẩm, Tồn đoạn kho Phôi.

## Chưa làm / chờ duyệt (không đổi trong đợt này)
- **Đổi màu tín hiệu**: tô đỏ chỉ cho việc gấp ở Bảng mốc / Vật tư cần về / Thiếu theo ngày; số đếm trên nút lọc màu trung tính.
- **Đổi chữ nghiệp vụ / thuật ngữ**: "Giám đốc" / "Sếp", "Quản lí" / "Quản lý", "Nhập kho" → "Hàng mua về", tên nhóm menu kho.
- **Đổi số trên menu / tab mặc định.**
- **Thêm lọc "Quá hạn" / xếp lệnh trễ lên đầu.**
- **Màu nhấn Kho**, đang trùng họ màu cảnh báo.
- **Gộp Duyệt SKU, đưa Xoá / Khoá vào menu "⋯"**, lý do lỗi Gỗ.
- **Để sau**:
  - ô chọn kho lên đầu menu;
  - ô chọn kiểu mới;
  - bảng / hàng lọc chung một khuôn;
  - cách cuộn bảng Quản trị;
  - danh sách "lệnh cần xuất" chung.

## Kiểm
- `npx tsc --noEmit`: 0 lỗi.
- `eslint` 160 file đổi + 4 file mới: 0 lỗi.
- `vitest related`: 12 file test, 128 test qua.
- Line ending CRLF đồng nhất.
- Ảnh trước / sau mọi màn (máy tính 1440 + điện thoại 375): repo BE `.claude/bao-cao/ra-soat-giao-dien-2026-12-14/so-sanh-truoc-sau.html` (chỉ ở máy).
