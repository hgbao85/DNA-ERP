# 02/12/2026 - Vật tư TP: số cập nhật ngay sau "Lưu đợt" / "Gửi KCS" (phía FE)

Lỗi (mức Vừa, có từ trước, ghi ở changelog 16/11 "bỏ màn thống kê đợt 1"): ở màn *Lệnh sản xuất › Vật tư TP* của tài khoản Phôi,
bấm *Lưu đợt* xong thì ô nhập xoá và nút mở lại nhưng số vẫn cũ, tới khi màn cha tải lại cả danh sách (hơn chục lượt gọi API) mới đổi.
Người dùng tưởng chưa lưu, bấm lại, thành báo trùng. Đây là màn duy nhất tài khoản Phôi còn nhập số tay (Vật tư TP; chân nhôm / VT không
gắn mảnh là màn khác, không đổi). Bản sửa viết 16/11, thử trên trình duyệt và commit 02/12. Không đổi BE, không đổi API.

## Đã đổi (`src/modules/pages/Phoi/VatTuTpDetail.tsx`)
- Màn chi tiết tự tải số của **đúng lệnh đang mở** (`getProductionBatchPlanBatch([orderId], 'PHOI')`): lúc mở màn, sau mỗi *Lưu đợt* /
  *Gửi KCS*, và khi có realtime `production-batches` / `qc-reviews` của lệnh đó. Số tự tải đè lên số màn cha truyền xuống.
- *Lưu đợt* / *Gửi KCS*: ghi xong thì **chờ số mới về** rồi mới xoá ô nhập và mở lại nút. Danh sách đợt và màn cha vẫn tải lại sau.
- Lượt tải về muộn (bắt đầu trước lần ghi) không được đè số mới hơn (`createLatestGate`).
- Bấm 2 lần liền: lần sau bỏ qua (khoá bằng ref ngay lúc bấm, không chờ vẽ lại); cả 2 nút cùng khoá khi một nút đang chạy.
- Tải số mới bị lỗi thì **không** báo "Không lưu được" (đã lưu thật), mà hiện dòng vàng "Đã lưu. Chưa tải được số mới - đừng lưu lại,
  quay ra rồi mở lại mảnh này để xem." (tương tự sau *Gửi KCS*).
- Mảnh không khai công đoạn (ChotPanel): mọi số lấy từ cùng một lần tải (`openQty` của production-batch-plan), không trộn với danh sách
  lô nữa (trước đây *Gửi KCS* xong "Đã báo" có lúc tụt rồi mới tăng lại).
- Tách hàm thuần `pickPieceNumbers`, `createLatestGate`, `stepNumbers`, `chotNumbers` + test `VatTuTpDetail.test.ts` (14 ca).

## Kiểm
- `npx vitest run src/modules/pages/Phoi/VatTuTpDetail.test.ts`: 14/14. `npx eslint` 2 file: sạch. `npx tsc --noEmit`: sạch.
- App thử ở máy (bản sao DB, tài khoản Phôi, một mục pat, công đoạn Cắt): *Lưu đợt* 2 thì đúng lúc ô nhập vừa xoá (~0,1 s) số *Đã cắt*
  và *Chưa gửi KCS* đã tăng 2; bấm *Lưu đợt* 2 lần liền với số 1 chỉ cộng 1; *Gửi KCS* xong thì *Chưa gửi KCS* về 0 và *Chờ KCS duyệt*
  tăng ngay; chặn API tải số sau khi lưu thì vẫn lưu (mở lại thấy số), hiện dòng vàng, không báo đỏ. Khổ 375 px hiện đúng.
- Commit + push 02/12/2026 (tự deploy).
