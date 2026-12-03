# Changelog 03/12/2026 — Làm theo câu trả lời của người phụ trách nghiệp vụ (FE)

Nguồn: người phụ trách nghiệp vụ trả lời 2 file hỏi ngày 02/12 (Đồng bộ Phôi – Hàn: 1b, 2b, 3b, 4c; review bảng số Sếp: 1b, 2a–6a, giữ A, B) và
xác nhận màn "Tiến độ theo ngày" cần giữ (Sếp cần xem). Đi cùng BE `docs/changelog-2026-12-03-dong-bo-phoi-han-tin-sang.md`.

## Đã đổi

- **Tổng hợp lệnh SX › Theo lệnh — SKU đã huỷ (1b):** thay cách 02/12 (bỏ hẳn) bằng: SKU đã huỷ vẫn hiện ở chi tiết lệnh, cuối
  danh sách, nền xám, nhãn "Đã huỷ dd/mm/yyyy", cột Xưởng ghi "Không tính vào tiến độ lệnh", không bấm vào được (bảng và điện thoại).
  Số SKU ghi "1 SKU · 1 đã huỷ" (danh sách lệnh, đầu chi tiết, tiêu đề "Tiến độ từng SKU"). Tiến độ cả lệnh, trạng thái, hạn sớm
  nhất, quá hạn, trạng thái xưởng chỉ tính SKU còn chạy; dây / nệm của SKU huỷ không dùng để chia bảng Mua hàng.
- **Đồng bộ Phôi – Hàn — nhãn do BE tính (1b, 2b):** FE bỏ quy tắc tự tính ("lệnh Hàn đã bắt đầu"), đọc `waitingTag` BE trả:
  - "Chưa có phôi" (cam) cho mọi mảnh Hàn không còn phôi đồng bộ để hàn mà vẫn thiếu, kể cả lệnh Hàn chưa bắt đầu;
  - "Chờ KCS: N" (xanh, N = số đang chờ KCS) khi như trên nhưng Phôi đã báo thêm, KCS chưa chấm — giục KCS;
  - nút lọc "Chờ KCS" sau "Chưa có phôi"; dòng đầu lệnh ghi "Chưa có phôi: N mảnh · Chờ KCS: M mảnh"; câu giải thích đầu bảng viết lại.
  - Mở bảng với `?loc=chua-co-phoi` / `?loc=cho-kcs` thì lọc sẵn (link tin sáng tổ Phôi).
  - Dòng đầu mỗi lệnh ghi **số LSX** làm mã chính (khớp tin sáng và Tổng hợp lệnh SX), mã PI để nhỏ bên cạnh; ô tìm tìm được theo số LSX.
- **Tổ Hàn xem bảng Đồng bộ (3b):** menu tổ Hàn thêm "Đồng bộ Phôi – Hàn" (chỉ xem). Tổ Sơn vẫn không có.
- **Hướng dẫn trong app:** bài "Đồng bộ Phôi – Hàn" thêm vai tổ Hàn, 2 nhãn, nút lọc "Chờ KCS", tin sáng 7h của tổ Phôi; dòng menu
  tài khoản thống kê Hàn thêm mục mới.

## File

- `src/modules/pages/Manufacturing/ThongKePagePlan.tsx` (Lead).
- `src/services/piece-sync-board-api.ts`, `Manufacturing/pieceSyncModel(.test).ts`, `PieceSyncView.tsx`, `MfgApp.tsx`,
  `Guide/content/productionPlan.ts`, `Guide/content/manufacturing.ts` (Dev FE; Lead sửa màu nhãn "Chờ KCS" sang `--blue-bg` /
  `--blue-text` cho dark mode và thêm số LSX ở dòng đầu nhóm).

## Kiểm tra

- `npx tsc --noEmit` sạch; eslint 0 lỗi, không thêm cảnh báo; vitest `pieceSyncModel.test.ts` 20 test xanh.
- App thử (bản sao production 23/11 dựng lại 03/12): Giám đốc, tổ Phôi, tổ Hàn, tổ Sơn; 1440 + 375 px; không tràn ngang; console
  sạch. Nhãn "Chờ KCS" xem bằng dữ liệu giả lập 1 dòng (bản sao chưa có ca Phôi báo mà KCS chưa chấm).

## Lưu ý deploy

- Deploy BE cùng lúc hoặc trước FE: FE cũ / BE cũ không có `waitingTag` thì bảng không có nhãn nào (không vỡ màn).
- Phụ thuộc việc chưa commit cùng file: `MfgApp.tsx` + `Guide/content/manufacturing.ts` chung với "Tiến độ theo ngày";
  `ThongKePagePlan.tsx` chung với việc sửa số liệu màn Giám đốc 02/12. Commit các việc này cùng nhau.

## Sửa sau QA review độc lập (03/12)

QA FE: không lỗi mức Cao; đã sửa 1 lỗi Vừa + 6 mục Thấp (gồm cả các việc 02/12 sẽ commit cùng):

- **Tiến độ theo ngày** (Vừa): đổi lệnh / tổ thì bảng còn hiện số lệnh cũ trong lúc tải và Xuất Excel có thể ra file tên lệnh mới
  chứa số lệnh cũ. Nay chỉ dựng bảng / cho xuất khi số đúng lệnh + tổ đang chọn, còn lại hiện "Đang tải". Mở lần đầu hết nháy
  "chưa có lệnh nào".
- **Đồng bộ Phôi – Hàn:** `?loc=` từ tin sáng quyết định bộ lọc cả khi bảng đang mở; người dùng tự bấm nút lọc thì bỏ `?loc=` khỏi
  URL (F5 / quay lại không lọc lại theo link cũ).
- **Theo lệnh:** "Hạn giao sớm nhất" không lùi về hạn của SKU đã giao khi SKU còn phải giao chưa đặt hạn (ghi "—"); dây / nệm riêng
  của SKU đã huỷ không hiện nhầm vào bảng Mua hàng của SKU còn chạy.
- **Bảng mốc:** hàng tiêu đề nằm trên cột "Hạn giao" ghim khi cuộn dọc.
- **Thẻ kho:** "đang có tồn" / "tồn âm" xét từng dòng (chiều dài / quy cách), không bù trừ — vật tư có 1 dòng âm luôn hiện "tồn âm".

Kiểm: tsc sạch; eslint không thêm cảnh báo; vitest 5 file 77 test xanh; app thử: làm chậm phản hồi 4 s khi đổi tổ → hiện "Đang
tải", không còn số tổ cũ; `?loc=` đúng 4 bước (mở link, bấm Tất cả, F5, mở lại link). Console sạch.

Chưa sửa (sổ việc): tiến độ Phôi cấp lệnh do BE trả có thể còn tính SKU đã huỷ được QLSX cho "cắt tiếp" (sửa ở BE); `buildPiRows`
chưa có unit test riêng.
