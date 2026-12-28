'use client';

import React, { useState } from 'react';
import { useAuth, type User } from '../context/AuthContext';
import { loginUser } from '../services/api';
import { ApiError } from '../services/core/apiError';
import { useRouter } from 'next/navigation';
import { Shield, User as UserIcon, Lock, Ship, ArrowRight, BookOpen, Eye, EyeOff } from 'lucide-react';
import { useIsCompact, useIsMobile } from '../hooks/useMediaQuery';
import { safeNextPath } from '../utils/safeNextPath';

/** Đổi lỗi đăng nhập thành câu tiếng Việt lời thường (test tay 09/11 điểm 1 + 28): máy chủ trả
 *  "Invalid credentials" / "ThrottlerException: Too Many Requests" bằng tiếng Anh. */
function describeLoginError(err: unknown): string {
  const raw = err instanceof Error ? err.message : '';
  const status = err instanceof ApiError ? err.statusCode : undefined;
  if (status === 0) return 'Không kết nối được máy chủ, kiểm tra mạng rồi thử lại';
  if (status === 429 || /too many requests|throttler/i.test(raw)) return 'Đăng nhập quá nhiều lần. Đợi khoảng 1 phút rồi thử lại.';
  // Câu tiếng Việt của máy chủ giữ nguyên TRƯỚC khi xét 401: tài khoản công nhân sai mật khẩu / bị khoá tạm cũng
  // trả 401 nhưng kèm câu riêng ("Sai mật khẩu - còn 2 lần thử…", "…khoá tạm…") - không được đè thành "sai mật khẩu".
  if (/[À-ỹ]/.test(raw) && !/database error/i.test(raw)) return raw;
  if (status === 401 || /invalid credentials|unauthorized/i.test(raw) || !raw) return 'Tên đăng nhập hoặc mật khẩu không đúng';
  if (/database error/i.test(raw)) return 'Hệ thống đang lỗi kết nối, thử lại sau';
  if (/failed to fetch|network ?error|load failed/i.test(raw)) return 'Không kết nối được máy chủ, kiểm tra mạng rồi thử lại';
  if (status !== undefined && status >= 500) return 'Hệ thống đang lỗi, thử lại sau';
  // Câu còn lại: không có chữ có dấu tiếng Việt => coi là tiếng Anh kỹ thuật, dùng câu chung.
  if (!/[À-ỹ]/.test(raw)) return 'Không đăng nhập được. Thử lại; vẫn lỗi thì báo quản lý.';
  return raw;
}

/** Logo + tên công ty - dùng ở cột thương hiệu (desktop) và đầu form (màn hẹp, khi cột thương hiệu bị ẩn). */
function Brand() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      <div style={{
        background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
        padding: 10, borderRadius: 12,
        boxShadow: '0 8px 24px rgba(2, 132, 199, 0.4)',
      }}>
        <Ship size={24} color="#f8fafc" />
      </div>
      <div>
        <h2 style={{ fontSize: 16, fontWeight: 800, margin: 0, letterSpacing: '0.05em', color: '#38bdf8' }}>
          ĐÔNG NAM Á
        </h2>
        <p style={{ fontSize: 11, margin: 0, opacity: 0.8, color: '#94a3b8' }}>
          EXPORT - IMPORT SERVICES
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // Màn hẹp (< 900px): ẩn cột ảnh thương hiệu, form chiếm toàn bộ chiều ngang (2 cột ở tablet dọc
  // chỉ còn ~270px cho form). Điện thoại: chữ ô nhập 16px - dưới 16px iOS Safari tự zoom cả trang khi chạm.
  const isCompact = useIsCompact();
  const isMobile = useIsMobile();
  const inputFontSize = isMobile ? 16 : 14;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || !password) {
      setError('Vui lòng điền đầy đủ thông tin');
      return;
    }

    setError(null);
    setLoading(true);

    try {
      const data = await loginUser({ username, password });
      login(data.accessToken, data.user as unknown as User);
      // replace: đã vào rồi thì nút Back không quay lại trang đăng nhập.
      router.replace(safeNextPath(new URLSearchParams(window.location.search).get('next')));
    } catch (err: unknown) {
      console.error('Đăng nhập thất bại:', err);
      // Máy chủ lỗi kết nối DB trả câu tiếng Anh kỹ thuật ("Database error") - đổi sang lời thường.
      setError(describeLoginError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      display: 'flex',
      // dvh + cuộn dọc: bàn phím điện thoại bật lên không che/cắt mất nút Đăng nhập; '100%' thay 100vw
      // để không lòi thanh cuộn ngang (100vw tính cả bề rộng thanh cuộn dọc).
      minHeight: '100dvh',
      width: '100%',
      overflowX: 'hidden',
      overflowY: 'auto',
      fontFamily: "'Outfit', 'Inter', sans-serif",
      background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
      color: '#f8fafc'
    }}>
      {/* Cột trái: branding - ẩn trên màn hẹp, logo chuyển lên đầu form */}
      {!isCompact && (
      <div style={{
        flex: 1.2,
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '60px',
        overflow: 'hidden',
        background: 'url("/bg_loginPage.png") center/cover no-repeat',
      }}>
        <div style={{
          position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
          background: 'linear-gradient(to right, rgba(15, 23, 42, 0.9) 0%, rgba(15, 23, 42, 0.4) 100%)',
          zIndex: 1,
        }} />

        <div style={{ position: 'relative', zIndex: 2 }}>
          <Brand />
        </div>

        <div style={{ position: 'relative', zIndex: 2, maxWidth: 500, marginBottom: 80 }}>
          <h1 style={{
            fontSize: 40, fontWeight: 800, lineHeight: 1.2, marginBottom: 20,
            background: 'linear-gradient(to right, #ffffff, #94a3b8)',
            WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
          }}>
            Kết Nối Toàn Cầu, <br />Vươn Tầm Xa Hơn
          </h1>
          <p style={{ fontSize: 15, lineHeight: 1.6, color: '#94a3b8', margin: 0 }}>
            Hệ thống Quản lý Logistics, Tồn kho & Chăm sóc khách hàng CRM tích hợp cho Công Ty TNHH Dịch Vụ Xuất Nhập Khẩu Đông Nam Á.
          </p>
        </div>

        <div style={{ position: 'relative', zIndex: 2, fontSize: 12, color: '#64748b' }}>
          © 2026 Dong Nam A Co., Ltd. All rights reserved.
        </div>
      </div>
      )}

      {/* Cột phải: form đăng nhập */}
      <div style={{
        // Màn hẹp chỉ còn 1 cột: flex-grow 0.9 (< 1) chỉ chia 90% khoảng trống -> hở 1 dải bên phải.
        flex: isCompact ? 1 : 0.9, display: 'flex', flexDirection: 'column',
        justifyContent: 'center', alignItems: 'center',
        padding: isMobile ? '32px 20px' : '40px',
        // Màn hẹp: nền ảnh thương hiệu phủ lớp tối đậm phía sau form để không mất hẳn nhận diện.
        background: isCompact
          ? 'linear-gradient(rgba(15, 23, 42, 0.92), rgba(15, 23, 42, 0.97)), url("/bg_loginPage.png") center/cover no-repeat'
          : '#0f172a',
        borderLeft: isCompact ? 'none' : '1px solid #1e293b',
      }}>
        <div style={{ width: '100%', maxWidth: 400 }}>
          {isCompact && (
            <div style={{ marginBottom: 36 }}>
              <Brand />
            </div>
          )}
          <div style={{ marginBottom: isMobile ? 24 : 32 }}>
            <h3 style={{ fontSize: isMobile ? 24 : 28, fontWeight: 800, color: '#ffffff', margin: '0 0 8px 0' }}>Xin chào!</h3>
            <p style={{ fontSize: 14, color: '#64748b', margin: 0 }}>Đăng nhập để vào hệ thống vận hành.</p>
          </div>

          {error && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 10,
              backgroundColor: 'rgba(239, 68, 68, 0.1)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              padding: '12px 16px', borderRadius: 12,
              color: '#f87171', fontSize: 13, fontWeight: 500,
              marginBottom: 24, animation: 'fadeIn 0.3s ease',
            }}>
              <Shield size={18} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label style={{ fontSize: 13, fontWeight: 600, color: '#94a3b8' }}>Tên đăng nhập</label>
              <div style={{ position: 'relative' }}>
                <UserIcon size={18} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#475569' }} />
                <input
                  type="text"
                  placeholder="Tên đăng nhập"
                  // Bàn phím điện thoại mặc định viết hoa chữ đầu/tự sửa chính tả -> "Khsx" -> sai tên đăng nhập.
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  autoComplete="username"
                  value={username}
                  onChange={e => setUsername(e.target.value)}
                  disabled={loading}
                  style={{
                    width: '100%', padding: '14px 14px 14px 44px',
                    backgroundColor: '#1e293b', border: '1px solid #334155',
                    borderRadius: 12, color: '#ffffff', fontSize: inputFontSize,
                    outline: 'none', transition: 'all 0.2s ease', boxSizing: 'border-box',
                  }}
                  onFocus={e => { e.target.style.borderColor = '#0284c7'; e.target.style.boxShadow = '0 0 0 3px rgba(2, 132, 199, 0.2)'; }}
                  onBlur={e => { e.target.style.borderColor = '#334155'; e.target.style.boxShadow = 'none'; }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label style={{ fontSize: 13, fontWeight: 600, color: '#94a3b8' }}>Mật Khẩu</label>
              <div style={{ position: 'relative' }}>
                <Lock size={18} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#475569' }} />
                <input
                  type={showPw ? 'text' : 'password'}
                  placeholder="••••••••"
                  autoComplete="current-password"

                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  disabled={loading}
                  style={{
                    width: '100%', padding: '14px 52px 14px 44px',
                    backgroundColor: '#1e293b', border: '1px solid #334155',
                    borderRadius: 12, color: '#ffffff', fontSize: inputFontSize,
                    outline: 'none', transition: 'all 0.2s ease', boxSizing: 'border-box',
                  }}
                  onFocus={e => { e.target.style.borderColor = '#0284c7'; e.target.style.boxShadow = '0 0 0 3px rgba(2, 132, 199, 0.2)'; }}
                  onBlur={e => { e.target.style.borderColor = '#334155'; e.target.style.boxShadow = 'none'; }}
                />
                <button
                  type="button"
                  aria-label={showPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  onClick={() => setShowPw(v => !v)}
                  disabled={loading}
                  style={{
                    position: 'absolute', right: 0, top: 0, width: 44, height: '100%',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    background: 'transparent', border: 'none', color: '#94a3b8',
                    cursor: loading ? 'not-allowed' : 'pointer',
                  }}
                >
                  {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              style={{
                width: '100%', padding: '14px',
                backgroundColor: loading ? '#0369a1' : '#0284c7',
                border: 'none', borderRadius: 12, color: '#ffffff',
                fontSize: 15, fontWeight: 700,
                cursor: loading ? 'not-allowed' : 'pointer',
                display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 8,
                boxShadow: '0 4px 12px rgba(2, 132, 199, 0.3)',
                transition: 'all 0.2s ease', marginTop: 8,
              }}
              onMouseEnter={e => { if (!loading) { e.currentTarget.style.backgroundColor = '#0369a1'; e.currentTarget.style.transform = 'translateY(-1px)'; } }}
              onMouseLeave={e => { if (!loading) { e.currentTarget.style.backgroundColor = '#0284c7'; e.currentTarget.style.transform = 'translateY(0)'; } }}
            >
              {loading ? (
                <div style={{
                  width: 20, height: 20,
                  border: '3px solid rgba(255,255,255,0.3)',
                  borderTop: '3px solid #ffffff',
                  borderRadius: '50%', animation: 'spin 0.8s linear infinite',
                }} />
              ) : (
                <>
                  <span>Đăng Nhập</span>
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>

          <a
            href="/guide"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
              marginTop: 24, padding: '10px 14px',
              border: '1px solid #334155', borderRadius: 12,
              color: '#94a3b8', fontSize: 13, fontWeight: 600,
              textDecoration: 'none', transition: 'all 0.2s ease',
            }}
            onMouseEnter={e => { e.currentTarget.style.borderColor = '#0284c7'; e.currentTarget.style.color = '#38bdf8'; }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = '#334155'; e.currentTarget.style.color = '#94a3b8'; }}
          >
            <BookOpen size={16} />
            <span>Xem hướng dẫn sử dụng</span>
          </a>

          {isCompact && (
            <div style={{ marginTop: 32, textAlign: 'center', fontSize: 12, color: '#64748b' }}>
              © 2026 Dong Nam A Co., Ltd. All rights reserved.
            </div>
          )}
        </div>
      </div>

      <style>{`
        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>
    </div>
  );
}
