'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen } from 'lucide-react';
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
import { resolveDefaultModule, isDirector as checkIsDirector } from '../utils/resolveDefaultModule';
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

/** Nút nổi mở trang Hướng dẫn sử dụng CHUNG (/guide) ở tab mới — hiện trên mọi phân hệ, TRỪ 2 vai trò
 * có hướng dẫn riêng nhúng ngay trong phân hệ của họ (xem GUIDE_FAB_HIDDEN_MODULES bên dưới). */
function GuideFab() {
  return (
    <a
      href="/guide"
      target="_blank"
      rel="noopener noreferrer"
      title="Hướng dẫn sử dụng"
      aria-label="Mở hướng dẫn sử dụng ở tab mới"
      style={{
        // 2026-10-20 (changelog BE 10-08 mục 53): nhỏ hơn + sát mép để bớt đè nút/dòng cuối bảng ở góc phải dưới; phần cuộn của
        // phân hệ Sản xuất chừa thêm đệm đáy (xem MfgApp) nên dòng cuối không nằm dưới nút.
        position: 'fixed', right: 12, bottom: 12, zIndex: 1000,
        width: 38, height: 38, borderRadius: '50%', opacity: 0.85,
        background: 'var(--blue)', color: '#fff',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        boxShadow: '0 4px 14px rgba(0,0,0,0.25)', textDecoration: 'none',
      }}
    >
      <BookOpen size={19} />
    </a>
  );
}

// Admin và Quản lý vật tư có tab hướng dẫn RIÊNG trong phân hệ (Guide/EmbeddedGuide.tsx) và hướng dẫn
// của họ đã tách hẳn khỏi /guide (2026-10-12, theo yêu cầu) - nút nổi chỉ dẫn tới tài liệu của vai
// trò khác nên ẩn đi. Xét theo phân hệ MẶC ĐỊNH của tài khoản (không theo phân hệ đang mở) để Giám
// đốc ghé qua các phân hệ khác vẫn thấy nút.
const GUIDE_FAB_HIDDEN_MODULES = ['admin', 'materials_manager']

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

  useEffect(() => {
    if (!user || isDirector) return;
    setActiveModule(resolveDefaultModule(user));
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
  const allowedModule = activeModule && canOpenModule(activeModule, user) ? activeModule : null;

  if (!allowedModule) {
    content = (
      <ModuleSelector
        user={user}
        onLogout={logout}
        onSelectModule={(mod: string) => setActiveModule(mod)}
      />
    );
  } else if (activeModule === 'boss') {
    content = <BossApp onBack={isDirector ? () => setActiveModule(null) : undefined} />;
  } else if (activeModule === 'admin') {
    content = <AdminApp />;
  } else if (activeModule === 'sales') {
    content = <SalesApp onBack={isDirector ? () => setActiveModule(null) : undefined} />;
  } else if (activeModule === 'production') {
    content = <MfgApp onBack={isDirector ? () => setActiveModule(null) : undefined} />;
  } else if (activeModule === 'purchasing') {
    content = <PurchasingApp onBack={isDirector ? () => setActiveModule(null) : undefined} />;
  } else if (activeModule === 'materials_manager') {
    content = <MaterialsManagerApp onBack={isDirector ? () => setActiveModule(null) : undefined} />;
  } else if (activeModule === 'weaving_coordination') {
    content = <WeavingCoordinationApp onBack={isDirector ? () => setActiveModule(null) : undefined} />;
  } else if (activeModule === 'inbound_warehouse') {
    content = <InboundWarehouseApp onBack={isDirector ? () => setActiveModule(null) : undefined} />;
  } else if (activeModule === 'production_plan') {
    content = <ProductionPlanApp onBack={isDirector ? () => setActiveModule(null) : undefined} />;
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
      {!GUIDE_FAB_HIDDEN_MODULES.includes(resolveDefaultModule(user) ?? '') && <GuideFab />}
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
