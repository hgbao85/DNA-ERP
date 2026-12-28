import { LayoutDashboard, Users, Package, ShoppingCart, Truck, Factory, DollarSign, Wallet, CheckSquare, LogOut, Briefcase } from 'lucide-react'
import ThemeToggle from './ThemeToggle'
import { isModuleAccessible, isModuleImplemented } from './moduleSelectorAccess'
import { useIsMobile } from '../hooks/useMediaQuery'
import { MODULE_META } from './shell/appShellModel'

const ALL_MODULES = [
  // 19/11/2026: thẻ Giám đốc - để Giám đốc từ phân hệ khác bấm quay lại (chỉ bấm được khi isDirector).
  { id: 'boss', name: 'Giám đốc', desc: 'Tổng hợp chờ duyệt, lệnh SX, SKU, kho', icon: Briefcase },
  { id: 'sales', name: 'Bán hàng', desc: 'Quản lý đơn hàng, quản lý khách hàng', icon: Users },
  { id: 'production_plan', name: 'Kế hoạch SX', desc: 'Tổng nhu cầu NVL, lệnh sản xuất', icon: LayoutDashboard },
  { id: 'purchasing', name: 'Mua hàng', desc: 'RFQ, so sánh giá, PO, gửi NCC', icon: ShoppingCart },
  { id: 'inbound_warehouse', name: 'Kho', desc: 'Nhập, xuất, chuyển kho vật tư và thành phẩm', icon: Package },
  { id: 'qc', name: 'Chất lượng QC', desc: 'Chuyên kiểm, đạt/không đạt', icon: CheckSquare },
  { id: 'production', name: 'Sản xuất', desc: 'Cắt -> Hàn -> Sơn, gia công ngoài', icon: Factory },
  { id: 'shipping', name: 'Vận chuyển', desc: 'Xuất khẩu, vận chuyển', icon: Truck },
  { id: 'ap_accounting', name: 'KT mua', desc: 'Công nợ phải trả, theo dõi thanh toán', icon: Wallet },
  { id: 'ar_accounting', name: 'KT bán', desc: 'Công nợ phải thu, theo dõi thu tiền', icon: DollarSign },
];

// A-02 (11/12/2026): màu thẻ lấy từ MODULE_META (trùng màu khung của phân hệ, mỗi phân hệ 1 màu).
// Phân hệ chưa có trong MODULE_META (Chất lượng QC, Vận chuyển, KT mua, KT bán) dùng màu trung tính.
const NEUTRAL_CARD = { bg: 'var(--surface)', fg: 'var(--text2)' }
function cardColors(id: string): { bg: string; fg: string } {
  const meta = (MODULE_META as Record<string, { bg: string; fg: string } | undefined>)[id]
  return meta ?? NEUTRAL_CARD
}

interface ModuleSelectorProps {
  user: any;
  onLogout: () => void;
  onSelectModule: (mod: string) => void;
}

export default function ModuleSelector({ user, onLogout, onSelectModule }: ModuleSelectorProps) {
  const isMobile = useIsMobile();

  // A-01/A-02 (11/12/2026): thẻ đã làm xong đặt trước, 4 thẻ "SẮP RA MẮT" xuống cuối thành nhóm gọn (giữ nguyên chữ và thứ tự trong từng nhóm).
  const ready = ALL_MODULES.filter(m => isModuleImplemented(m.id));
  const upcoming = ALL_MODULES.filter(m => !isModuleImplemented(m.id));

  const renderCard = (mod: (typeof ALL_MODULES)[number], compactCard: boolean) => {
    // Luật truy cập tách ra moduleSelectorAccess.ts (19/11/2026) để test.
    const isImplemented = isModuleImplemented(mod.id);
    const isAccessible = isModuleAccessible(mod.id, user);

    const clickable = isAccessible;
    // Thẻ chưa làm đã nằm dưới tiêu đề nhóm "Sắp ra mắt" -> không gắn nhãn lặp lại (QA 11/12/2026).
    const badge = !isImplemented ? null : (!isAccessible ? 'KHÔNG CÓ QUYỀN' : null);
    const Icon = mod.icon;
    const colors = cardColors(mod.id);
    const isNeutral = colors === NEUTRAL_CARD;
    const horizontal = isMobile || compactCard;

    return (
      <button
        key={mod.id}
        type="button"
        disabled={!clickable}
        aria-label={badge ? `${mod.name} (${badge})` : mod.name}
        onClick={() => clickable && onSelectModule(mod.id)}
        style={{
          background: colors.bg,
          border: isNeutral ? '1px solid var(--border)' : 'none',
          textAlign: 'left',
          font: 'inherit',
          width: '100%',
          borderRadius: 'var(--radius-lg)',
          padding: horizontal ? '12px 16px' : '24px 20px',
          minHeight: horizontal ? 72 : undefined,
          display: horizontal ? 'flex' : 'block',
          alignItems: horizontal ? 'center' : undefined,
          gap: horizontal ? 14 : undefined,
          cursor: clickable ? 'pointer' : 'not-allowed',
          opacity: clickable ? 1 : 0.45,
          transition: 'transform 0.2s, box-shadow 0.2s',
          boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
          position: 'relative',
          minWidth: 0,
        }}
        onMouseEnter={e => {
          if (clickable && !isMobile) {
            e.currentTarget.style.transform = 'translateY(-4px)';
            e.currentTarget.style.boxShadow = '0 6px 16px rgba(0,0,0,0.1)';
          }
        }}
        onMouseLeave={e => {
          if (clickable && !isMobile) {
            e.currentTarget.style.transform = 'translateY(0)';
            e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.05)';
          }
        }}
      >
        {badge && !horizontal && (
          <div style={{
            position: 'absolute', top: 12, right: 12, background: 'var(--surface2)',
            color: 'var(--text2)', padding: '4px 8px', borderRadius: 20, fontSize: 11, fontWeight: 600
          }}>{badge}</div>
        )}
        <div style={{ color: colors.fg, marginBottom: horizontal ? 0 : 16, flexShrink: 0, display: 'flex' }}>
          <Icon size={horizontal ? 24 : 32} />
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontWeight: 700, fontSize: horizontal ? 16 : 18, color: colors.fg, marginBottom: horizontal ? 2 : 8 }}>
            {mod.name}
          </div>
          <div style={{ fontSize: 13, color: 'var(--text2)', lineHeight: 1.4 }}>
            {mod.desc}
          </div>
        </div>
        {badge && horizontal && (
          <div style={{
            background: 'var(--surface2)', color: 'var(--text2)', padding: '4px 8px', borderRadius: 20,
            fontSize: 11, fontWeight: 600, flexShrink: 0, whiteSpace: 'nowrap',
          }}>{badge}</div>
        )}
      </button>
    );
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--surface2)', padding: isMobile ? '16px 16px 96px' : '40px 40px 96px' }}>
      <div style={{ maxWidth: 1200, margin: '0 auto' }}>

        {/* TOP BAR / HEADER FOR MODULE SELECTOR */}
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: isMobile ? 'stretch' : 'center',
          flexWrap: 'wrap', gap: isMobile ? 12 : 16,
          marginBottom: isMobile ? 20 : 40, borderBottom: '1px solid var(--border)', paddingBottom: isMobile ? 14 : 20,
        }}>
          <div style={{ minWidth: 0 }}>
            <h1 style={{ margin: 0, color: 'var(--text)', fontSize: isMobile ? 22 : 28, fontWeight: 700 }}>Hệ thống Quản trị Doanh nghiệp</h1>
            <p style={{ color: 'var(--text2)', margin: '4px 0 0 0', fontSize: 15 }}>Chọn phân hệ bạn muốn làm việc</p>
          </div>

          {user && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap',
              width: isMobile ? '100%' : undefined, boxSizing: 'border-box',
              background: 'var(--surface)', padding: '8px 16px', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border)',
            }}>
              <span style={{ fontSize: 13, color: 'var(--text2)', minWidth: 0, overflowWrap: 'anywhere' }}>
                Xin chào, <strong style={{ color: 'var(--text)' }}>{user.name}</strong>
              </span>
              <span style={{
                fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 20,
                background: user.role === 'BOSS' ? 'var(--bg-eff6ff)' : 'var(--bg-fef3c7)',
                color: user.role === 'BOSS' ? 'var(--fg-1d4ed8)' : 'var(--fg-b45309)',
                border: user.role === 'BOSS' ? '1px solid var(--fg-bfdbfe)' : '1px solid var(--fg-fde68a)'
              }}>
                {user.role === 'BOSS' ? 'Giám đốc' : 'Thủ kho'}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginLeft: isMobile ? 'auto' : undefined }}>
                <ThemeToggle />
                <button
                  onClick={onLogout}
                  style={{
                    padding: '6px 12px', minHeight: isMobile ? 36 : undefined, background: 'var(--surface2)', border: 'none', borderRadius: 'var(--radius)',
                    cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: 'var(--text)', whiteSpace: 'nowrap',
                  }}
                  title="Đăng xuất"
                >
                  <LogOut size={13} color="var(--text3)" />
                  Đăng xuất
                </button>
              </div>
            </div>
          )}
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(250px, 1fr))',
          gap: isMobile ? 10 : 20,
        }}>
          {ready.map(mod => renderCard(mod, false))}
        </div>

        {upcoming.length > 0 && (
          <div style={{ marginTop: isMobile ? 24 : 32 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text3)', letterSpacing: '0.04em', textTransform: 'uppercase', marginBottom: 10 }}>
              Sắp ra mắt
            </div>
            <div style={{
              display: 'grid',
              gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(250px, 1fr))',
              gap: 10,
            }}>
              {upcoming.map(mod => renderCard(mod, true))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
