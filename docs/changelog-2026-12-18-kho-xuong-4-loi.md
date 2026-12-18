# Changelog 18/12/2026 — Màn KCS chuyền kiểm giữ form khi tải lại bị lỗi (FE)

Lỗi mức Vừa, và một lỗi Thấp liên quan, tìm ra khi rà soát toàn bộ ngày 18/12. 3 lỗi kho / xưởng còn lại của đợt này nằm ở BE, xem
changelog BE cùng ngày (`docs/changelog-2026-12-18-kho-xuong-4-loi.md`).

**Triệu chứng:**
- Lúc công tắc quét QR tắt, KCS dùng màn "ghi lỗi" nằm bên trong màn chuyền kiểm. Màn ngoài vẫn tự tải lại mỗi 60 giây. Một lần tải lỗi
  (mạng chập) là băng đỏ thay cả màn, mất lệnh / mảnh đã chọn, số lỗi và ảnh đã chụp.
- Màn ghi lỗi tải lần đầu lỗi thì kẹt ở băng đỏ, không có nút thử lại, phải tải lại cả trang.

**Sửa:**
- `KcsChuyenKiemPanel.tsx`:
  - Công tắc quét tắt thì không tự tải lại mỗi phút nữa (màn ghi lỗi tự tải phần của nó).
  - Lỗi khi đã có dữ liệu chỉ hiện băng nhỏ ở trên, giữ nguyên màn và form đang nhập.
  - Chưa có dữ liệu thì hiện lỗi kèm nút "Thử lại".
- `KcsGhiLoiPanel.tsx`: lỗi khi đã có dữ liệu chỉ hiện băng nhỏ, giữ form; lần đầu lỗi thì có nút "Thử lại".
- MỚI `KcsLoadError.tsx`: khối "lỗi + Thử lại" dùng chung.

**Kiểm:**
- tsc, eslint, toàn bộ vitest đều qua.
- Thử trên giao diện với tài khoản KCS chuyền kiểm, bản sao, công tắc quét tắt:
  - nhập dở số lỗi và ghi chú, tắt BE 70 giây: form vẫn còn;
  - tải lại trang khi BE tắt: hiện "Mất mạng… / Thử lại";
  - bật BE rồi bấm "Thử lại": màn tải bình thường.
