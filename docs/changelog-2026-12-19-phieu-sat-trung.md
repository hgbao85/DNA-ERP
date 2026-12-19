# Changelog 19/12/2026 — Màn xuất sắt hiện cây chờ ký (FE)

Nguyên nhân và luật chặn xem changelog BE cùng ngày (`docs/changelog-2026-12-19-phieu-sat-trung.md` ở repo BE).

**Sửa:**
- `services/steel-issues-api.ts`: thêm `pendingSlipBars` cho mỗi loại sắt và `pendingBars` cho mỗi chiều dài.
- `XuatSatPage.tsx`:
  - Cột "Còn được xuất" hiển thị từ 0 và ghi thêm "N chờ ký".
  - Mỗi chiều dài ghi thêm "· N chờ ký".
  - Số cây còn phải xuất theo từng chiều dài (`leftAtLen`) và chiều dài gợi ý trừ cả cây chờ ký.
  - Kế hoạch tự tải lại khi phiếu XK đổi (realtime `issue-slips`).

**Kiểm:**
- tsc và eslint đều qua.
- Thử trên giao diện với thủ kho Phôi (lệnh THUA-143 + THUC-150 trên bản sao): sau khi lập 2 phiếu, màn hiện "1 cây 6050mm · 1 chờ ký",
  "2 cây 6200mm (cây lẻ) · 1 chờ ký", và cột "Còn được xuất" là "0 · 2 chờ ký".

## Kiểm thêm (cùng ngày)

- Câu "Vượt số còn được xuất" ghi thêm "đang có N cây trên phiếu chờ ký (xác nhận hoặc huỷ phiếu đó trước)".
- Thử trên giao diện (lệnh THU-109):
  - còn 0 và 1 chờ ký thì thêm vào phiếu bị chặn;
  - phiếu chờ ký bị huỷ từ nơi khác thì màn tự trả "Còn được xuất" về 1, không cần F5;
  - sau đó thêm vào phiếu đang lập được.
