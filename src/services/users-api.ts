/**
 * Adapter USERS: các lời gọi API BE thật cho module người dùng.
 * Business mapping (BE↔FE) nằm ở `users-mapper.ts` — file này chỉ còn phần gọi `http`.
 *
 * ⚠️ Yêu cầu để chạy thật:
 *   1) Đặt NEXT_PUBLIC_API_BASE_URL trỏ tới BE.
 *   2) Đăng nhập qua BE thật (services/auth-api.ts) để có JWT hợp lệ, nếu không /users trả 401.
 */
import { http } from './core/http';
import { getAllPages } from './core/getAllPages';
import { invalidateMaterialsCache } from './materials-api';
import type { SystemUser } from '../types/admin';
import type { BeRole, BeUserProfile } from '../types/auth';
import { deriveRoleIds, hasMfgAttrs, mapBeToFe, mfgAttrsPayload, splitName } from './users-mapper';

// ─── Map tên role → UUID ──────────────────────────────────────────────────
// Gọi lại GET /roles mỗi lần (không cache): tạo/sửa user là thao tác tần suất thấp,
// nên tránh cache để không phải lo bug đọc phải dữ liệu cũ khi role vừa bị đổi/xoá.
async function getRoleMap(): Promise<Record<string, string>> {
  // GET /roles có phân trang: envelope.data = { data: BeRole[], meta }. limit đủ lớn để lấy hết 15 role 1 lần.
  const roles = await getAllPages<BeRole>('/roles');
  return Object.fromEntries(roles.map((r) => [r.name, r.id]));
}

// ─── API công khai (ghi đè hàm mock cùng tên trong facade services/api) ───────

export async function getUsers(): Promise<SystemUser[]> {
  // GET /users có phân trang giống /roles: envelope.data = { data: BeUser[], meta }.
  // Nhận cả 2 shape (mảng thẳng hoặc {data}) cho chắc.
  const list = await getAllPages<BeUserProfile>('/users');
  return list.map(mapBeToFe);
}

export async function createUser(data: Record<string, unknown>): Promise<SystemUser> {
  const roleId = await getRoleMap();
  const { firstName, lastName } = splitName(String(data.name ?? ''));
  const created = await http.post<BeUserProfile>('/users', {
    username: data.username,
    email: data.email,
    password: data.password,
    firstName,
    lastName,
    roleIds: deriveRoleIds(data, roleId),
  });
  if (hasMfgAttrs(data)) {
    const updated = await http.patch<BeUserProfile>(`/users/${created.id}/mfg-attributes`, mfgAttrsPayload(data));
    return mapBeToFe(updated ?? created);
  }
  return mapBeToFe(created);
}

export async function updateUser(id: number | string, data: Record<string, unknown>): Promise<SystemUser> {
  const { firstName, lastName } = splitName(String(data.name ?? ''));
  // Tài khoản công nhân (vai FLOOR_WORKER): form chung CHỈ sửa thông tin thường. Không gửi vai trò (roleIds: [] sẽ xoá vai công nhân)
  // và không gửi thuộc tính sản xuất (tổ / kho / xưởng) - tổ đổi ở Sản lượng xưởng > Công nhân, xưởng + tổ nhập thay ở nút riêng.
  if (data.isFloorWorker === true) {
    return mapBeToFe(await http.patch<BeUserProfile>(`/users/${id}`, { firstName, lastName, isActive: data.isActive }));
  }
  const roleId = await getRoleMap();
  // PATCH thông tin + roleIds (thay thế toàn bộ). Không gửi password ở đây (giữ nguyên).
  let user = await http.patch<BeUserProfile>(`/users/${id}`, {
    firstName,
    lastName,
    isActive: data.isActive,
    roleIds: deriveRoleIds(data, roleId),
  });
  if (hasMfgAttrs(data)) {
    user = await http.patch<BeUserProfile>(`/users/${id}/mfg-attributes`, mfgAttrsPayload(data));
  }
  return mapBeToFe(user);
}

/** Tổ được nhập thay (chỉ 3 tổ này; BE trả 400 "Chỉ chọn tổ Phôi, Hàn, Sơn" với giá trị khác). */
export type StatsStage = 'PHOI' | 'HAN' | 'SON';

/**
 * Gói 2: Admin gán "Tổ được nhập thay" cho tài khoản bất kỳ và (chỉ với công nhân xưởng) gán / bỏ xưởng. PATCH có chủ đích CHỈ gửi 2
 * trường này - không đi qua updateUser (vốn gửi cả vai trò và thuộc tính sản xuất, sửa công nhân qua đó sẽ đổi vai trò).
 * `workshopId`: xưởng của công nhân, hoặc xưởng mà tài khoản thống kê được nhập; null = bỏ gắn xưởng; bỏ trống = không đụng.
 */
export async function setUserStatsAccess(
  id: number | string,
  data: { statsStages?: StatsStage[]; workshopId?: string | null },
): Promise<SystemUser> {
  return mapBeToFe(await http.patch<BeUserProfile>(`/users/${id}`, data));
}

export async function deleteUser(id: number | string): Promise<{ id: number | string }> {
  await http.del(`/users/${id}`); // 204, soft delete
  return { id };
}

// Admin cấp lại mật khẩu cho user khác — tách riêng khỏi updateUser để không còn gộp chung
// với form sửa thông tin (UX cũ: 1 ô mật khẩu nằm lẫn trong form, dễ đổi nhầm/quên đổi).
// Endpoint riêng /reset-password (chỉ ADMIN, KHÔNG cần mật khẩu cũ), trả 204. Việc user tự đổi
// mật khẩu (cần mật khẩu cũ) là POST /auth/change-password — chưa nối, làm sau khi cần.
export async function resetUserPassword(id: number | string, newPassword: string): Promise<void> {
  await http.patch<void>(`/users/${id}/reset-password`, { newPassword });
}

// Khóa/mở khóa tài khoản: PATCH có chủ đích CHỈ gửi `isActive` — KHÔNG dùng lại updateUser (vốn
// cần name/roleIds; gọi thiếu sẽ xóa trắng tên + vai trò). BE nhận isActive, tự chặn tự-khóa và
// tự ghi audit (old→new). Trả về user đã cập nhật để UI đồng bộ.
export async function setUserActive(id: number | string, isActive: boolean): Promise<SystemUser> {
  return mapBeToFe(await http.patch<BeUserProfile>(`/users/${id}`, { isActive }));
}

// Chuyển giao vật tư mua hàng (Material.buyerId) - dùng khi nhân viên mua hàng nghỉ việc/đổi vị
// trí. BE chặn khoá/bỏ Mua hàng/xoá tài khoản còn vật tư, nên phải chuyển giao trước.
export interface BuyerMaterials {
  count: number;
  materials: { id: number; code: string; name: string }[];
}

export async function getBuyerMaterials(id: number | string): Promise<BuyerMaterials> {
  return http.get<BuyerMaterials>(`/users/${id}/buyer-materials`);
}

export async function transferBuyerMaterials(id: number | string, toUserId: number | string): Promise<{ count: number }> {
  const result = await http.post<{ count: number }>(`/users/${id}/transfer-buyer-materials`, { toUserId });
  invalidateMaterialsCache(); // đổi người phụ trách mua của hàng loạt vật tư -> danh mục dùng chung đã cũ
  return result;
}
