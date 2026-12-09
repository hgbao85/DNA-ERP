/**
 * DTO cho các response/request thật của BE (module auth + user profile).
 * Dùng chung giữa `services/auth-api.ts` và `services/users-mapper.ts` để tránh khai báo
 * shape `BeUser` trùng lặp ở 2 nơi.
 */

/** Role thô từ BE (GET /roles). */
export interface BeRole {
  id: string;
  name: string;
  description?: string;
}

/** Response của GET /auth/me và từng phần tử GET /users — cùng 1 UserResponseDto ở BE. */
export interface BeUserProfile {
  id: string;
  username: string;
  /** NULL với tài khoản công nhân xưởng (không có email, 2026-10-13). */
  email: string | null;
  firstName: string;
  lastName: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  roles: string[]; // RBAC N-N — tên role, không phải UUID
  mfgRole: string | null;
  warehouseScope: string | null;
  /** Đợt 7: các kho được đổi qua lại (gồm kho đang làm); [] = chỉ 1 kho. */
  warehouseScopes?: string[];
  isPurchaser: boolean;
  isProductPlanner: boolean;
  isSale: boolean;
  isMaterialsManager: boolean;
  /** QLSX theo xưởng (2026-11-12): xưởng phụ trách; null = không giới hạn. Thiếu (BE cũ) coi như null. */
  workshopId?: string | null;
  workshopName?: string | null;
  /** Gói 2 (08/12/2026): tổ được nhập sản lượng thay công nhân (thống kê). Thiếu (BE cũ) coi như []. */
  statsStages?: string[];
}

/** Response của POST /auth/login và POST /auth/refresh — AuthTokensDto ở BE. */
export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

/** Payload FE gửi để đăng nhập. BE nhận `username`; `email` giữ lại để tương thích chỗ gọi cũ. */
export interface LoginCredentials {
  username?: string;
  email?: string;
  password: string;
}
