'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUrlState } from '../hooks/useUrlState';
import ModuleSelector from '../components/ModuleSelector';
import MyNotificationsPage from '../components/MyNotificationsPage';
import NotificationFocus from '../components/NotificationFocus';
import SalesApp from '../modules/pages/Sales/SalesApp';
import MfgApp from '../modules/pages/Manufacturing/MfgApp';
import PurchasingApp from '../modules/pages/Purchasing/PurchasingApp';
import MaterialsManagerApp from '../modules/pages/MaterialsManager/MaterialsManagerApp';
import WeavingCoordinationApp from '../modules/pages/WeavingCoordination/WeavingCoordinationApp';
import InboundWarehouseApp from '../modules/pages/InboundWarehouse/InboundWarehouseApp';
import ProductionPlanApp from '../modules/pages/ProductionPlan/ProductionPlanApp';
import BossApp from '../modules/pages/Boss/BossApp';
import AdminApp from '../modules/pages/Admin/AdminApp';
import AdminActingChip from '../components/shell/AdminActingChip';
import { resolveDefaultModule, isDirector as checkIsDirector, isSystemAdmin } from '../utils/resolveDefaultModule';
import { moduleToOpenForUser } from '../utils/moduleOnUserChange';
import { canOpenModule } from '../components/moduleSelectorAccess';
import { moduleToAdoptFromUrl } from '../utils/urlModuleSync';
import { useAuth } from '../context/AuthContext';

function LoadingScreen() {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center',
      height: '100vh', width: '100vw',
      background: 'linear-gradient(135deg, var(--bg-0f172a) 0%, var(--bg-1e293b) 100%)',
      color: 'var(--fg-f8fafc)', fontFamily: "'Outfit', 'Inter', sans-serif",
    }}>
      <div style={{
        width: 48, height: 48,
        border: '4px solid rgba(2, 132, 199, 0.2)',
        borderTop: '4px solid var(--fg-0284c7)',
        borderRadius: '50%',
        animation: 'spin 1s linear infinite',
        marginBottom: 16,
      }} />
      <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--fg-94a3b8)', letterSpacing: '0.05em' }}>
        ĐANG XÁC THỰC HỆ THỐNG...
      </div>
      <style>{`@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

// 14/12/2026: nút Hướng dẫn tròn nổi (GuideFab) đã bỏ - thay bằng nút "?" trên thanh trên của khung (AppShell), cùng luật ẩn với
// Admin / Quản lý vật tư (GUIDE_HIDDEN_MODULES trong AppShell).

function MainERP() {
  const { user, logout } = useAuth();
  const isDirector = checkIsDirector(user);
  // `m` trong query string phản ánh module đang mở (mục 6.2 changelog notification 2026-09-25) -
  // cho phép bấm 1 thông báo từ NotificationCenter (router.push('/?m=...')) mở đúng phân hệ mà
  // KHÔNG cần truyền setActiveModule qua props xuyên suốt 7 tầng *App.tsx, và F5 không mất chỗ
  // đang xem. `activeModule` (state) vẫn là nguồn sự thật cho RENDER - `urlModule` chỉ đồng bộ HAI
  // CHIỀU với nó qua setActiveModule/useEffect bên dưới.
  const [urlModule, setUrlModule] = useUrlState('m');
  const [activeModule, setActiveModuleState] = useState<string | null>(
    // 01/12/2026 (L-03): URL chỉ được nhận khi tài khoản mở được phân hệ đó (Sếp thuần gõ ?m=admin -> về trang chọn).
    () => (urlModule && canOpenModule(urlModule, user) ? urlModule : resolveDefaultModule(user)),
  );
  // Trang "Thông báo của tôi" (mục 6.1/20.6 changelog notification) là overlay TOÀN MÀN HÌNH, không
  // thuộc module nào - `notif=all` chồng lên TRÊN `content` thay vì thay thế nó trong switch dưới,
  // để đóng lại (xoá `notif`) không mất `m`/`p` đang xem dở. `NotificationCenter` tự `router.push`
  // (không dùng setter ở đây) để mở - giữ 1 nấc lịch sử cho nút Back, xem `useUrlState.ts`.
  const [notifPage, setNotifPage] = useUrlState('notif');

  const setActiveModule = (mod: string | null) => {
    setActiveModuleState(mod);
    setUrlModule(mod);
  };
  // 22/12/2026: Admin chuyển giữa Quản trị <-> Kinh doanh / Kế hoạch SX: bỏ hết tham số của màn trước (p, tab, filter, focus...)
  // chỉ giữ `m` - tên trang con của phân hệ này (vd p=warehouses) có thể trùng tên trang của phân hệ kia.
  const router = useRouter();
  const switchModuleClean = (mod: string) => {
    setActiveModuleState(mod);
    lastUrlModule.current = mod;
    router.replace(`/?m=${encodeURIComponent(mod)}`, { scroll: false });
  };

  // 22/12/2026: cùng tài khoản mà phân hệ đang mở vẫn mở được thì GIỮ (Admin F5 ở Kế hoạch SX vẫn ở đó); đổi sang tài khoản
  // khác thì về phân hệ mặc định. Đăng xuất làm MainERP gỡ ra, đăng nhập lại là lần nạp mới (URL /login không còn ?m=) nên vào Quản trị.
  const lastUserId = useRef<number | null>(null);
  useEffect(() => {
    if (!user || isDirector) return;
    const sameUser = lastUserId.current === null || lastUserId.current === user.id;
    lastUserId.current = user.id;
    const next = moduleToOpenForUser({
      activeModule,
      sameUser,
      canOpenActive: !!activeModule && canOpenModule(activeModule, user),
      defaultModule: resolveDefaultModule(user),
    });
    if (next !== activeModule || next !== urlModule) setActiveModule(next);
  }, [user?.id, user?.isProductPlanner, user?.isPurchaser, user?.isSale, user?.isMaterialsManager, user?.isWeavingCoordinator, user?.mfgRole, user?.role, isDirector]);

  // Điều hướng TỪ BÊN NGOÀI (NotificationCenter gọi router.push('/?m=...') từ sâu trong cây, không
  // có setActiveModule trực tiếp) - đổi activeModule theo urlModule khi nó đổi và khác giá trị hiện
  // tại. Chỉ tin urlModule khi director (chọn module tự do) hoặc đúng module mà user không-director
  // đằng nào cũng chỉ có 1 cái - không cho URL tự set 1 module ngoài quyền của user.
  // 19/11/2026: chỉ xét khi CHÍNH `m` vừa đổi (ref lần xét trước) - xem moduleToAdoptFromUrl: trước đây
  // bấm nút về trang chọn phân hệ bị kéo lại phân hệ cũ vì URL chưa kịp bỏ `m`.
  const lastUrlModule = useRef(urlModule);
  useEffect(() => {
    if (!user) return;
    const next = moduleToAdoptFromUrl({
      prevUrlModule: lastUrlModule.current,
      urlModule,
      activeModule,
      canOpen: !!urlModule && canOpenModule(urlModule, user),
    });
    lastUrlModule.current = urlModule;
    if (next !== undefined) setActiveModuleState(next);
  }, [urlModule, user, isDirector, activeModule]);

  let content: React.ReactNode;

  // 01/12/2026 (L-03): phân hệ đang mở mà tài khoản không được mở (vd Sếp thuần ?m=admin) -> về trang chọn phân hệ.
  // 11/12/2026 (IT chốt bỏ trang chọn phân hệ): Giám đốc thuần không còn trang này - không mở được / chưa chọn thì vào màn Giám đốc.
  const allowedModule = activeModule && canOpenModule(activeModule, user) ? activeModule : (isDirector ? 'boss' : null);
  const backToBoss = isDirector ? () => setActiveModule('boss') : undefined;
  // 22/12/2026: Admin đang làm thay ở Kinh doanh / Kế hoạch SX: nút quay lại + chip trên thanh trên đều về Quản trị.
  const backToAdmin = () => switchModuleClean('admin');
  const adminProps = isSystemAdmin(user)
    ? { onBack: backToAdmin, backLabel: 'Về Quản trị', topSlot: <AdminActingChip onBack={backToAdmin} /> }
    : { onBack: backToBoss };

  if (!allowedModule) {
    content = (
      <ModuleSelector
        user={user}
        onLogout={logout}
        onSelectModule={(mod: string) => setActiveModule(mod)}
      />
    );
  } else if (allowedModule === 'boss') {
    content = <BossApp onOpenModule={isDirector ? (mod: string) => setActiveModule(mod) : undefined} />;
  } else if (allowedModule === 'admin') {
    content = <AdminApp onOpenModule={switchModuleClean} />;
  } else if (allowedModule === 'sales') {
    content = <SalesApp {...adminProps} />;
  } else if (allowedModule === 'production') {
    content = <MfgApp onBack={backToBoss} />;
  } else if (allowedModule === 'purchasing') {
    content = <PurchasingApp onBack={backToBoss} />;
  } else if (allowedModule === 'materials_manager') {
    content = <MaterialsManagerApp onBack={backToBoss} />;
  } else if (allowedModule === 'weaving_coordination') {
    content = <WeavingCoordinationApp onBack={backToBoss} />;
  } else if (allowedModule === 'inbound_warehouse') {
    content = <InboundWarehouseApp onBack={backToBoss} />;
  } else if (allowedModule === 'production_plan') {
    content = <ProductionPlanApp {...adminProps} />;
  } else {
    content = (
      <ModuleSelector
        user={user}
        onLogout={logout}
        onSelectModule={(mod: string) => setActiveModule(mod)}
      />
    );
  }

  return (
    <>
      {content}
      {notifPage === 'all' && <MyNotificationsPage onClose={() => setNotifPage(null)} />}
      <NotificationFocus />
      {/* 14/12/2026: bỏ nút Hướng dẫn tròn nổi - nút "?" nằm trên thanh trên của khung (AppShell / màn Giám đốc). */}
    </>
  );
}

export default function Page() {
  const { token, user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && (!token || !user)) {
      router.replace('/login');
    }
  }, [loading, token, user, router]);

  // Công nhân xưởng (2026-10-13) chỉ có màn quét QR - vào `/` (vd bấm logo, gõ địa chỉ) thì chuyển sang.
  useEffect(() => {
    if (user?.isFloorWorker) router.replace('/floor');
  }, [user?.isFloorWorker, router]);

  if (loading) return <LoadingScreen />;
  if (!token || !user || user.isFloorWorker) return null;

  // MainERP (và NotificationCenter/ProductionPlanApp bên trong nó) dùng useSearchParams() - Next.js
  // App Router đòi hỏi 1 Suspense boundary bao quanh, nếu không `next build` báo lỗi.
  return (
    <Suspense fallback={<LoadingScreen />}>
      <MainERP />
    </Suspense>
  );
}
