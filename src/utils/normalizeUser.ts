import type { User } from '../context/AuthContext';

/**
 * Shape linh hoạt mà normalizeUser thực nhận được — CẢ 2 trường hợp:
 *  - BE thật (GET /auth/me, kiểu `BeUserProfile`): { roles: string[], firstName, lastName, ... }
 *  - Đã phẳng (restore từ localStorage, kiểu `User`): { role, name, ... }
 * Khai báo riêng thay vì union `BeUserProfile | User` vì 2 type lệch kiểu `id` (string vs number).
 */
interface NormalizableUser {
  id?: string | number;
  name?: string;
  email?: string | null;
  role?: User['role'];
  roles?: string[];
  firstName?: string;
  lastName?: string;
  mfgRole?: string | null;
  warehouseScope?: string | null;
  warehouseScopes?: string[];
  isPurchaser?: boolean;
  isProductPlanner?: boolean;
  isSale?: boolean;
  isMaterialsManager?: boolean;
  isFloorWorker?: boolean;
  isWeavingCoordinator?: boolean;
  workshopId?: string | number | null;
  workshopName?: string | null;
  statsStages?: string[];
}

/**
 * Họ tên hiển thị: "Họ Tên" (lastName trước, firstName sau), cùng cách ghép của BE. Tài khoản cũ tên một chữ lưu trùng ở cả 2 ô
 * ("Nhàn" / "Nhàn") thì hiện 1 lần.
 */
export function joinName(firstName?: string | null, lastName?: string | null): string {
  const first = (firstName ?? '').trim();
  const last = (lastName ?? '').trim();
  return first === last ? first : `${last} ${first}`.trim();
}

/**
 * Chuẩn hoá user về model phẳng của FE. Suy `role` phẳng từ roles[] (RBAC N-N) và gộp
 * name từ firstName/lastName khi cần.
 */
export function normalizeUser(raw: NormalizableUser): User {
  const roles = Array.isArray(raw.roles) ? raw.roles : [];
  const role: User['role'] =
    raw.role ?? (roles.includes('ADMIN') ? 'ADMIN' : roles.includes('BOSS') ? 'BOSS' : 'WAREHOUSE_STAFF');

  const name = raw.name ?? joinName(raw.firstName, raw.lastName);

  return {
    id: raw.id as number,
    name,
    email: (raw.email ?? '') as string,
    role,
    mfgRole: (raw.mfgRole as User['mfgRole']) ?? null,
    warehouseScope: (raw.warehouseScope as User['warehouseScope']) ?? null,
    warehouseScopes: Array.isArray(raw.warehouseScopes) ? raw.warehouseScopes : [],
    isPurchaser: !!raw.isPurchaser,
    isProductPlanner: !!raw.isProductPlanner,
    isSale: !!raw.isSale,
    isMaterialsManager: !!raw.isMaterialsManager,
    isFloorWorker: !!raw.isFloorWorker || roles.includes('FLOOR_WORKER'),
    isWeavingCoordinator: !!raw.isWeavingCoordinator || roles.includes('WEAVING_COORDINATOR'),
    workshopId: raw.workshopId != null ? String(raw.workshopId) : null,
    workshopName: raw.workshopName ?? null,
    // Gói 2 (08/12/2026): tổ được nhập thay - thiếu thì [] (menu "Nhập sản lượng" không hiện).
    statsStages: Array.isArray(raw.statsStages) ? raw.statsStages : [],
  };
}
