# Changelog 18/12/2026 — Sửa 2 lỗi mức Vừa sau đợt chạy thử E2E 17/12 (FE)

Phần BE và luật chốt xem changelog BE cùng ngày (`docs/changelog-2026-12-18-sua-2-loi-vua-e2e.md` ở repo BE).

## Lỗi 1 — SKU "Mở lại để sửa" đang chờ Giám đốc mà màn định mức ghi "✓ Đã được duyệt"

**Triệu chứng:** định mức mở lại SKU đã duyệt, sửa số, KHSX duyệt nhánh → SKU chờ Giám đốc. Màn định mức chi tiết / mảnh lại ghi
"✓ Đã được duyệt" + nút "Mở lại để sửa", không có "Huỷ sửa lại"; người làm định mức tưởng số mới đã có hiệu lực. SKU mới chờ Giám đốc
cũng hiện nút "Mở lại để sửa" (bấm bị từ chối).

**Nguyên nhân:** trạng thái ở 2 màn định mức chỉ xét review của nhánh đang xem, không xét trạng thái SKU và cờ đang sửa lại.

**Sửa:**
- MỚI `src/modules/pages/Manufacturing/reopenPhase.ts` (+ test): 1 hàm chung tính giai đoạn của SKU (đã duyệt / đang sửa lại / chờ KHSX /
  chờ Giám đốc bản sửa / chờ Giám đốc SKU mới / nhánh đã duyệt khi mã đang sửa nhánh khác…). Thẻ trạng thái danh sách (điện thoại +
  bảng), ô lọc và chân trang chi tiết ở `SpecDetailQuotaPage.tsx`, `SpecSteelPage.tsx` dùng chung hàm này.
- Chờ Giám đốc bản sửa: "⏳ Chờ Sếp duyệt bản sửa" + "Lệnh và bán hàng vẫn dùng định mức đang chạy tới khi Sếp duyệt", nút "Rút về sửa
  tiếp" (rút bản sửa khỏi hàng chờ để sửa thêm) và "Huỷ sửa lại"; ô lọc xếp vào "Chờ duyệt".
- Nhánh đã duyệt khi mã đang sửa nhánh khác: "✓ Nhánh này đã duyệt — mã đang sửa lại nhánh khác, chưa gửi Sếp" + "Mở lại để sửa",
  "Huỷ sửa lại".
- `SKUDetail.tsx`: nhãn "Chờ Sếp duyệt (sửa lại)".
- Khối mới "Thay đổi so với bản đang dùng" (`ProductionPlan/ReopenDiffTable.tsx` + `reopenDiffModel.ts`, có test): bảng Nhóm · Vật tư ·
  Đang dùng · Bản sửa (nhãn Thêm / Bỏ), hiện ở màn định mức (đúng nhánh của màn), màn KHSX Duyệt SKU và màn Giám đốc Tổng hợp chờ duyệt;
  tự tải lại khi định mức được nộp lại; khổ điện thoại bảng cuộn trong khung. Kiểu `ReopenDiff` ở `types/sku.ts`, `sku-api.ts` map trường.

## Lỗi 2 — Tạm dừng 1 SKU: màn Nhập sản lượng báo "chưa nhập được" nhưng vẫn lưu

**Sửa:**
- `StatsEntry/entryFlowModel.ts`: `entryBlockReason(order)` (cùng luật `orderReportable`) + `withBlockReason`; có test.
- `EntrySegmentForm.tsx`, `EntryPieceForm.tsx`: SKU không chạy thì khoá ô nhập + nút Lưu, câu lý do sát nút ("QLSX bấm Tiếp tục rồi mới
  nhập được" / "QLSX chưa bấm Bắt đầu" / "SKU đã Kết thúc"). `MachineEntry.tsx` bỏ khung vàng cũ (trùng câu cạnh nút).
- `Manufacturing/ThongKePagePlan.tsx`: hộp "Tạm dừng SKU <mã>?" ghi rõ thành gạch đầu dòng: việc bị chặn, KCS vẫn chấm phần đã báo, SKU
  khác của lệnh vẫn làm, SKU cuối cùng đang chạy thì cả lệnh dừng.
- `Guide/content/manufacturing.ts`: luật mở khoá 2 lớp (lệnh + từng SKU), danh sách việc vẫn hoàn tất được khi tạm dừng, nhập bù phải
  nhờ QLSX "Tiếp tục" tạm; câu lỗi cũ thay bằng câu cạnh nút Lưu.
