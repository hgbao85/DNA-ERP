// Dòng lịch sử "đã chấm" của 1 lô Hàn / Sơn (26/12/2026). `passed` = số đạt (BE ghi đè số đã báo thành phần đạt).
export function kcsDoneNote(
  passed: number, pieceName: string,
  review?: { failedQty?: number; shortQty?: number; defectReasonLabel?: string | null; reason?: string | null },
): string {
  const reason = [...new Set([review?.defectReasonLabel, review?.reason].filter(Boolean))].join(' - ')
  return [
    `Duyệt: ${passed} đạt`, pieceName,
    review?.failedQty ? `không đạt ${review.failedQty}` : '',
    review?.shortQty ? `thiếu ${review.shortQty}` : '',
    reason ? `lý do: ${reason}` : '',
  ].filter(Boolean).join(' · ')
}
