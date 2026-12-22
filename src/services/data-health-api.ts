/** Adapter "Kiểm tra dữ liệu" (2026-10-28): FE ⇄ BE module `data-health` - phép kiểm chỉ đọc, tự chạy 2 lượt mỗi ngày (0h, 12h giờ VN, từ 21/12/2026) + nút "Kiểm ngay". */
import { http } from './core/http';

export type DataHealthSeverity = 'HIGH' | 'MEDIUM' | 'LOW';

export interface DataHealthFinding {
  id: string;
  entityKey: string;
  /** Các cột của phép kiểm, khoá theo `DataHealthCheck.columns[].key`. */
  detail: Record<string, string | number | boolean | null>;
  firstSeenAt: string;
  lastSeenAt: string;
  /** Thấy lần đầu (hoặc thấy lại sau khi đã hết) ở lần kiểm gần nhất. */
  isNew: boolean;
}

/** Bước của luồng ERP trên sơ đồ (BE là nguồn - thứ tự mảng `areas` là thứ tự hiện). */
export type DataHealthAreaCode =
  | 'DINH_MUC' | 'DON_LENH' | 'CAT_SAT' | 'SEP_DUYET' | 'MUA_HANG' | 'TON_KHO' | 'PHIEU_KHO'
  | 'PHOI_HAN_SON' | 'KCS' | 'DONG_GOI_GIAO' | 'GO_SOFA' | 'PHU_TAI' | 'NGUOI_MAY' | 'VIEC_NEN';
export type DataHealthAreaKind = 'FLOW' | 'BRANCH' | 'SUPPORT';
export type DataHealthAreaStatus = 'RED' | 'YELLOW' | 'GREEN' | 'GRAY';

export interface DataHealthArea {
  code: DataHealthAreaCode;
  label: string;
  kind: DataHealthAreaKind;
  status: DataHealthAreaStatus;
  /** Chỉ khác null khi status = GRAY. */
  reason: 'NO_CHECK' | 'NOT_RUN' | 'STALE' | null;
  checkCount: number;
  openCount: number;
  newCount: number;
  failedCount: number;
  notRunCount: number;
  /** Xu hướng 7 ngày (cũ -> mới): số dòng đang mở của bước tại cuối mỗi ngày VN; phần tử cuối = openCount. `null` = ngày đó chưa có số. Thiếu ở BE cũ; bước không có phép kiểm là []. */
  trend?: (number | null)[];
  /** Có ít nhất 1 phép kiểm của bước chạm trần số dòng - số thật còn nhiều hơn `openCount`. Thiếu ở BE cũ. */
  hasMore?: boolean;
}

export interface DataHealthCheck {
  /** Bước của phép kiểm (2026-12-22). Thiếu ở BE cũ. */
  area?: DataHealthAreaCode;
  code: string;
  title: string;
  severity: DataHealthSeverity;
  description: string;
  hint: string;
  columns: { key: string; label: string }[];
  /** Số dòng của lần kiểm gần nhất; -1 = phép kiểm lỗi; null = chưa kiểm lần nào. */
  lastCount: number | null;
  /** Lần kiểm gần nhất chạm trần số dòng - còn dòng chưa hiện. */
  truncated: boolean;
  findings: DataHealthFinding[];
}

export interface DataHealthRun {
  id: string;
  trigger: 'CRON' | 'MANUAL';
  startedAt: string;
  finishedAt: string | null;
  error: string | null;
}

export interface DataHealthReport {
  /** Lần kiểm ĐÃ XONG gần nhất - số liệu các thẻ theo lần này. */
  lastRun: DataHealthRun | null;
  /** Lần mới hơn mà chưa xong (2026-10-29): đang chạy (error null) hoặc dừng giữa chừng (có error). Thiếu ở BE cũ. */
  pendingRun?: DataHealthRun | null;
  totalOpen: number;
  newCount: number;
  /** Có phép kiểm nào chạm trần số dòng - `totalOpen` là số tối thiểu. Thiếu ở BE cũ. */
  anyTruncated?: boolean;
  checks: DataHealthCheck[];
  /** Lần kiểm đã cũ (lỡ trọn một lượt 0h / 12h). Thiếu ở BE cũ. */
  lastRunStale?: boolean;
  /** Sơ đồ các bước (đủ 14, đúng thứ tự hiện). Thiếu ở BE cũ - khi đó ẩn sơ đồ. */
  areas?: DataHealthArea[];
  /** 7 ngày VN `YYYY-MM-DD` ứng với `areas[].trend`. Thiếu ở BE cũ - khi đó không vẽ xu hướng. */
  trendDays?: string[];
  /** Mốc lượt tự kiểm kế tiếp (ISO). Thiếu ở BE cũ - khi đó không hiện "lượt kế". */
  nextRunAt?: string;
}

export async function getDataHealthReport(): Promise<DataHealthReport> {
  return http.get<DataHealthReport>('/data-health');
}

export async function runDataHealth(): Promise<DataHealthReport> {
  return http.post<DataHealthReport>('/data-health/run');
}
