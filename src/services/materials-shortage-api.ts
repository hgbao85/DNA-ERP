/**
 * Màn "Thiếu theo ngày" (tab của "Vật tư cần về") ⇄ BE `GET /materials-shortage`. Chỉ xem.
 * Kiểu chép đúng hợp đồng BE; FE không tự tính lại thiếu / tồn.
 */
import { http } from './core/http';

export interface MaterialShortageTimelinePoint {
  day: string;
  demand: number;
  supply: number;
  /** Cung luỹ kế − cầu luỹ kế đến hết ngày đó; âm = thiếu. */
  balance: number;
}

export interface MaterialShortageLenh {
  lenhCode: string;
  piId: string;
  needDay: string;
  needQty: number;
  /** > 0 = lệnh này bị thiếu vật tư. */
  shortQty: number;
}

export interface MaterialShortageRow {
  key: string;
  materialId: string;
  code: string;
  name: string;
  unit: string;
  stockLengthMm: number | null;
  spec: string | null;
  groupName: string | null;
  onHand: number;
  incomingOrdered: number;
  /** Phần đã đặt, tới hạn nhập kho (hôm nay hoặc đã qua) mà chưa nhập; không tính là sẽ về. Đã nằm trong incomingOrdered. */
  overdueOrdered: number;
  incomingNotOrdered: number;
  demandInHorizon: number;
  /** Ngày đầu tiên thiếu; null = không thiếu. */
  firstShortDay: string | null;
  shortQty: number;
  /** Vật tư đếm (làm tròn lên khi hiện số thiếu của dòng tổng); false với sắt cây và hai pool tồn chung. BE cũ thiếu field. */
  roundUp?: boolean;
  timeline: MaterialShortageTimelinePoint[];
  lenhs: MaterialShortageLenh[];
  /**
   * Lỗi C (07/12/2026): 'LENH' = dòng cũ theo lệnh; 'TON_CHUNG_RA' = chốt / pat tồn chung theo xưởng; 'TON_CHUNG_VAO' = sắt phi /
   * la tấm của công thức đã bật, theo xưởng. BE cũ chưa trả thì coi như 'LENH'.
   */
  pool?: MaterialsShortagePool;
  /** Tên xưởng của dòng tồn chung; null với dòng 'LENH'. */
  warehouseName?: string | null;
  /** Dòng 'TON_CHUNG_RA' có tồn < 0. */
  negativeStock?: boolean;
}

export type MaterialsShortagePool = 'LENH' | 'TON_CHUNG_RA' | 'TON_CHUNG_VAO';

export interface MaterialsShortageResponse {
  today: string;
  horizonDays: number;
  rows: MaterialShortageRow[];
  notes: string[];
}

export async function getMaterialsShortage(horizonDays: number): Promise<MaterialsShortageResponse> {
  return http.get<MaterialsShortageResponse>('/materials-shortage', { params: { horizonDays } });
}
