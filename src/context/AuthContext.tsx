'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getProfile, logoutUser } from '../services/api';
import { SESSION_EXPIRED_EVENT } from '../services/core/http';
import { invalidateMaterialsCache } from '../services/materials-api';
import { isTransientApiError } from '../services/core/apiError';
import { tokenStorage } from '../services/core/tokenStorage';
import { normalizeUser } from '../utils/normalizeUser';

export type MfgRole = 'PRODUCTION_MANAGER' | 'PHOI' | 'HAN' | 'SON' | 'KCS' | 'SPEC_STEEL' | 'SPEC_ACCESSORY' | 'SPEC_PACKAGING'
  // 24/11/2026 (CK_DG_QR): tổ chuyền kiểm / đóng gói / KCS chuyền kiểm - tài khoản PIN ở màn /floor.
  | 'CHUYEN_KIEM' | 'DONG_GOI' | 'KCS_CHUYEN_KIEM';

// 3 nhóm kho thật + kho thành phẩm phụ tạo động (id dạng 'thanh-pham-{n}') —
// tài khoản kho bị giới hạn vào đúng 1 nhóm (null = tổng kho, thấy hết). Giữ literal
// union cho gợi ý IDE nhưng vẫn nhận mọi chuỗi để hỗ trợ kho thành phẩm tạo thêm.
export type WarehouseScope = 'phoi-son-han' | 'vat-tu-tp' | 'thanh-pham' | (string & {});

// ─── Interface segregation (documentation) ───────────────────────────────────
// Các interface dưới đây mô tả từng nhóm role; dùng làm type hint khi cần
// thu hẹp kiểu (type narrowing) trong code mới.

export interface BaseUser {
  id: number;
  name: string;
  email: string;
}

export interface BossUser extends BaseUser {
  role: 'BOSS';
}

/** Quản trị hệ thống — tách biệt khỏi Giám đốc, chỉ quản trị (không duyệt nghiệp vụ). */
export interface AdminUser extends BaseUser {
  role: 'ADMIN';
}

export interface MfgUser extends BaseUser {
  role: 'WAREHOUSE_STAFF';
  mfgRole: MfgRole;
}

export interface WarehouseUser extends BaseUser {
  role: 'WAREHOUSE_STAFF';
  mfgRole?: null;
  warehouseScope: WarehouseScope | null;
  isPurchaser?: boolean;
  isProductPlanner?: boolean;
  isSale?: boolean;
  isMaterialsManager?: boolean;
}

/**
 * Flat interface tương thích ngược với toàn bộ consumer code.
 * Dùng BossUser / MfgUser / WarehouseUser khi muốn narrowing chặt hơn.
 */
export interface User {
  id: number;
  name: string;
  email: string;
  role: 'BOSS' | 'WAREHOUSE_STAFF' | 'ADMIN';
  mfgRole?: MfgRole | null;
  warehouseScope?: WarehouseScope | null;
  /** Đợt 7: các kho người này giữ, đổi qua lại bằng ô "Kho đang làm" (gồm kho đang làm); [] = chỉ 1 kho. */
  warehouseScopes?: string[];
  isPurchaser?: boolean;
  isProductPlanner?: boolean;
  isSale?: boolean;
  isMaterialsManager?: boolean;
  /** Tài khoản công nhân xưởng (role BE FLOOR_WORKER, 2026-10-13) - chỉ dùng màn quét QR `/floor`. */
  isFloorWorker?: boolean;
  /** Tài khoản Điều phối đan (role BE WEAVING_COORDINATOR, 25/11/2026) - phân hệ `weaving_coordination`. */
  isWeavingCoordinator?: boolean;
  /** QLSX theo xưởng (2026-11-12): xưởng phụ trách (chỉ QLSX); null/thiếu = không giới hạn. */
  workshopId?: string | null;
  workshopName?: string | null;
  /** Gói 2 (08/12/2026): tổ (PHOI / HAN / SON) mà tài khoản được nhập sản lượng thay công nhân; thiếu / [] = không có màn "Nhập sản lượng". */
  statsStages?: string[];
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  login: (token: string, user: User) => void;
  logout: () => void;
  isBoss: boolean;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/**
 * Khôi phục phiên đăng nhập từ token đã lưu (localStorage). Trả về Promise<Session | null> thay
 * vì set state trực tiếp - CHỈ resolve với giá trị cuối cùng đã xác minh qua getProfile(), không
 * có đường nào để "lộ" 1 token chưa xác minh ra ngoài (khác cách cũ: set token ngay rồi rollback
 * nếu verify thất bại, khiến trong lúc chờ verify, mọi consumer khác đọc `token` từ context tưởng
 * đã đăng nhập xong và gọi API luôn - gây 401 hàng loạt ngay trên /login khi token cũ hết hạn).
 */
export async function restoreSession(): Promise<{ token: string; user: User } | null> {
  const storedToken = tokenStorage.getAccessToken();
  if (!storedToken) return null;

  try {
    const profile = await getProfile();
    const freshUser = normalizeUser(profile);
    tokenStorage.setUser(freshUser);
    return { token: storedToken, user: freshUser };
  } catch (e) {
    // FE3 19/11: không liên lạc được máy chủ (mạng chập chờn, BE đang khởi động lại) KHÔNG có nghĩa phiên hết hạn - giữ token
    // và mở lại bằng thông tin người dùng đã lưu; các lời gọi sau tự thử lại. Chỉ BE từ chối thật mới xoá phiên.
    if (isTransientApiError(e)) {
      const cached = tokenStorage.getUser<User>();
      console.warn('Chưa liên lạc được máy chủ - giữ phiên đăng nhập đã lưu', e);
      return cached ? { token: storedToken, user: cached } : null;
    }
    console.error('Không thể khôi phục phiên đăng nhập', e);
    tokenStorage.clear();
    return null;
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    restoreSession().then((session) => {
      if (session) {
        setToken(session.token);
        setUser(session.user);
      }
      setLoading(false);
    });
  }, []);

  // core/http.ts phát event này khi access token hết hạn VÀ refresh cũng thất bại
  // (refresh token hết hạn/không hợp lệ) — tự đăng xuất + điều hướng về /login.
  useEffect(() => {
    const onSessionExpired = () => {
      invalidateMaterialsCache(); // 26/11/2026: danh mục vật tư dùng chung 30 giây không được sang phiên / người dùng sau
      setToken(null);
      setUser(null);
      // Màn công nhân /floor (2026-10-20, changelog BE 10-08 mục 42a/54): không đẩy sang /login của ERP (tên + mật khẩu) -
      // chỉ xoá phiên, FloorScanApp tự hiện lại màn nhập PIN của đúng máy đã quét (mã máy nhớ trong localStorage).
      if (typeof window !== 'undefined' && window.location.pathname.startsWith('/floor')) return;
      router.replace('/login');
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onSessionExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onSessionExpired);
  }, [router]);

  const login = (newToken: string, newUser: User) => {
    const normalized = normalizeUser(newUser);
    invalidateMaterialsCache();
    tokenStorage.setAccessToken(newToken);
    tokenStorage.setUser(normalized);
    setToken(newToken);
    setUser(normalized);
  };

  const logout = () => {
    // Best-effort: thu hồi refresh token ở BE, không chặn UI chờ kết quả — refreshToken
    // được đọc đồng bộ ngay khi gọi (trước dòng tokenStorage.clear() dưới đây) nên không
    // có race giữa việc đọc token và việc xoá token.
    void logoutUser().catch(() => {});
    invalidateMaterialsCache();
    tokenStorage.clear();
    setToken(null);
    setUser(null);
  };

  const isBoss = user?.role === 'BOSS';

  return (
    <AuthContext.Provider value={{ user, token, login, logout, isBoss, loading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth phải được sử dụng bên trong AuthProvider');
  }
  return context;
};
