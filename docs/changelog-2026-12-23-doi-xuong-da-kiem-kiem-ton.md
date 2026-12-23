# 23/12/2026 - Đổi xưởng rồi "Đã kiểm": chữ khung kiểm lại

Đi cùng thay đổi BE cùng ngày (`DNA-ERP-BE/docs/changelog-2026-12-23-doi-xuong-da-kiem-kiem-ton.md`). Từ nay, khi lệnh chưa duyệt
có phương án cắt nháp, bấm *Đã kiểm* sau khi đổi xưởng thì phần mềm kiểm cây lẻ / đoạn tồn ở kho Phôi xưởng mới. Không đủ thì báo
lỗi (tên kho, cách xử lý) và chưa lưu.

## Thay đổi

`src/modules/pages/ProductionPlan/gomDotCat/RecheckBanner.tsx`:

- Khung "Lệnh vừa đổi xưởng – cần kiểm lại phương án cắt": bỏ chữ "nhờ Admin". Câu hướng dẫn tách thành 4 gạch đầu dòng:
  - bấm Đã kiểm thì phần mềm kiểm tồn kho Phôi xưởng mới (lệnh đã duyệt thì không kiểm, sắt đi theo phiếu chuyển);
  - không đủ thì đổi về xưởng cũ hoặc nhờ Giám đốc Từ chối để QLSX tính lại;
  - phần mềm không kiểm luật cắt riêng của xưởng mới (máy cắt, số cỡ); cần cắt khác thì tách theo trạng thái (sửa sau review
    23/12): lệnh chưa duyệt đổi về xưởng cũ / nhờ Giám đốc Từ chối (luồng cũ còn SKU Chờ QLSX thì "Trả lệnh về"), lệnh đã duyệt chỉ
    đổi được về xưởng cũ, chưa có cách tính lại theo xưởng mới;
  - Giám đốc chưa duyệt được tới khi bấm Đã kiểm.
- Hộp xác nhận *Đã kiểm*: thêm câu "Lệnh chưa duyệt: phần mềm kiểm tồn kho Phôi xưởng mới trước, không đủ thì báo lỗi và chưa lưu".
  Đổi "Sếp" thành "Giám đốc".
- Câu lỗi từ BE vẫn hiện ngay dưới dòng lệnh như cũ.

`src/modules/pages/Guide/content/productionPlan.ts` (hướng dẫn trong app, Kế hoạch SX): 3 câu về lệnh đổi xưởng (dòng 273, 328, 435) bỏ
"cần tính lại thì nhờ Admin". Thay bằng: lệnh chưa duyệt thì bấm Đã kiểm sẽ kiểm tồn kho Phôi xưởng mới; không đủ thì đổi về xưởng cũ hoặc
nhờ Giám đốc Từ chối để QLSX tính lại. Hai chỗ "nhờ Admin" khác trong file nói về việc khác, giữ nguyên: thêm quy cách vào bảng
số cây/bó, sửa số đã duyệt.

QA nghiệm thu trên bản sao dữ liệu (desktop + 375 px): khung và hộp xác nhận đạt. Câu lỗi dài xuống dòng gọn, không tràn ngang.
Ở 375 px, dòng lệnh trong khung cắt tên xưởng mới thành "Xưởng mới: X…" (có từ trước).

## Kiểm tra

eslint 2 file đổi: sạch. `tsc`: chỉ lỗi cũ ở `.next/**/validator.ts` (route `flowdinhmuc` / `flowsanxuat`), không do việc này.
vitest `src/modules/pages/Guide`: 23/23 xanh. `RecheckBanner.tsx` không có test FE.
