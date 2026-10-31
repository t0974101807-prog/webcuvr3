import { fetchApi } from '../utils/api';
import React, { useState } from 'react';
import { X, AlertCircle, Sparkles, ArrowLeft } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess?: (user: { id: number; username: string; name: string; role?: string }) => void;
}

const REMEMBER_ME_KEY = 'remember_me';
const REMEMBERED_USERNAME_KEY = 'remembered_username';

export default function LoginModal({ isOpen, onClose, onLoginSuccess }: LoginModalProps) {
  const [username, setUsername] = useState(() => {
    try {
      const savedUsername = localStorage.getItem(REMEMBERED_USERNAME_KEY) || '';
      const rememberPreferred = localStorage.getItem(REMEMBER_ME_KEY) === 'true';
      return rememberPreferred ? savedUsername : '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [sessionConflict, setSessionConflict] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [rememberMe, setRememberMe] = useState(() => {
    try {
      return localStorage.getItem(REMEMBER_ME_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const persistRememberPreference = (nextRememberMe: boolean) => {
    try {
      if (nextRememberMe) {
        localStorage.setItem(REMEMBER_ME_KEY, 'true');
        if (username.trim()) {
          localStorage.setItem(REMEMBERED_USERNAME_KEY, username.trim());
        }
      } else {
        localStorage.removeItem(REMEMBER_ME_KEY);
        localStorage.removeItem(REMEMBERED_USERNAME_KEY);
      }
    } catch {
      // Ignore storage issues and keep the form functional in restricted environments.
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSessionConflict(false);
    setIsLoading(true);

    try {
      let deviceId = '';
      try {
        deviceId = localStorage.getItem('device_id') || '';
        if (!deviceId) {
          deviceId = Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
          localStorage.setItem('device_id', deviceId);
        }
      } catch (e) {
        console.warn('Local storage disabled');
      }

      const response = await fetchApi('/api/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ username, password, deviceId }),
      });

      let data: any = {};
      try {
        data = await response.json();
      } catch (parseErr) {
        data = { success: false, message: 'Không thể xử lý phản hồi từ máy chủ' };
      }

      if (response.ok && (data.success !== false)) {
        if (data.token) {
          try {
            localStorage.setItem('token', data.token);
          } catch (e) {
            console.warn('Local storage disabled or failed:', e);
          }
        }
        if (data.isNewDevice) {
          const confirmNewDevice = window.confirm(
            'Thiết bị mới đã được phát hiện. Tài khoản này chỉ được phép đăng nhập trên 1 thiết bị. Bạn xác nhận tiếp tục trên thiết bị này?'
          );
          if (!confirmNewDevice) {
            try {
              const logoutResponse = await fetchApi('/api/logout', { method: 'POST' });
              const logoutData = await logoutResponse.json().catch(() => ({}));
              if (!logoutResponse.ok || logoutData.success !== true) {
                throw new Error(logoutData.message || logoutData.error || 'Không thể thu hồi phiên đăng nhập mới.');
              }
              try {
                localStorage.removeItem('token');
              } catch (storageError) {
                console.warn('Failed to clear the cancelled login token:', storageError);
              }
              setError('Đăng nhập đã bị hủy và phiên mới đã được thu hồi.');
            } catch (logoutError) {
              console.error('[Auth] Failed to revoke a cancelled new-device login:', logoutError);
              setError('Không thể hủy phiên đăng nhập an toàn. Vui lòng đăng xuất phiên này trước khi thử lại.');
            }
            return;
          }
        }
        if (rememberMe && username.trim()) {
          try {
            localStorage.setItem(REMEMBER_ME_KEY, 'true');
            localStorage.setItem(REMEMBERED_USERNAME_KEY, username.trim());
          } catch {
            // Ignore storage issues and keep auth flow working.
          }
        } else {
          try {
            localStorage.removeItem(REMEMBER_ME_KEY);
            localStorage.removeItem(REMEMBERED_USERNAME_KEY);
          } catch {
            // Ignore storage issues and keep auth flow working.
          }
        }
        if (data.user) {
          onLoginSuccess?.(data.user);
        }
        setPassword('');
        if (!rememberMe) {
          setUsername('');
        }
      } else {
        setSessionConflict(data.code === 'ACCOUNT_SESSION_ACTIVE');
        setError(data.message || data.error || 'Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin.');
      }
    } catch (err: any) {
      setError(err?.message || 'Lỗi kết nối đến máy chủ. Vui lòng thử lại sau.');
      console.error("Login attempt failed:", err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogoutAll = async () => {
    if (!username.trim() || !password) {
      setError('Vui lòng nhập tài khoản và mật khẩu trước khi thu hồi các phiên.');
      return;
    }
    if (!window.confirm('Thao tác này sẽ đăng xuất tài khoản khỏi tất cả thiết bị đang hoạt động. Bạn muốn tiếp tục?')) {
      return;
    }

    setIsLoading(true);
    setError('');
    setNotice('');
    try {
      const response = await fetchApi('/api/auth/logout-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.success !== true) {
        setError(data.message || data.error || 'Không thể đăng xuất các thiết bị. Vui lòng thử lại.');
        return;
      }
      setSessionConflict(false);
      setNotice('Đã đăng xuất các phiên cũ. Hãy nhấn “Đăng nhập hệ thống” để tiếp tục trên thiết bị này.');
    } catch (err: any) {
      setError(err?.message || 'Lỗi kết nối khi đăng xuất các thiết bị.');
      console.error('Logout-all request failed:', err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-md"
          ></motion.div>

          {/* Modal Content */}
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            className="relative bg-[#fdfbf7] border border-[#c2a278]/40 rounded-3xl shadow-2xl w-full max-w-md overflow-hidden z-10"
          >
            {/* Top Navigation */}
            <div className="flex justify-between items-center px-6 pt-5 relative">
              <button
                onClick={onClose}
                className="text-[#8c6239] hover:text-[#c2a278] flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider transition-colors"
              >
                <ArrowLeft size={14} />
                <span>QUAY LẠI TRANG CHỦ</span>
              </button>
              
              <button
                onClick={onClose}
                className="text-slate-400 hover:text-slate-700 hover:bg-slate-100 p-1.5 rounded-full transition-all"
                title="Đóng"
              >
                <X size={18} />
              </button>
            </div>

            {/* Header / Brand Identity */}
            <div className="flex flex-col items-center pt-8 px-6 pb-2 text-center relative">
              <div className="w-14 h-14 rounded-full border border-[#c2a278]/40 flex items-center justify-center bg-[#faf6f0] mb-4 shadow-sm">
                <Sparkles size={20} className="text-[#8c6239]" />
              </div>
              <h3 className="text-2xl font-serif font-bold text-slate-800 tracking-wide">Đăng Nhập Hệ Thống</h3>
              <p className="text-[#8c6239] text-[10px] uppercase tracking-widest font-bold mt-1.5">Dành cho nhân viên và khách hàng</p>
            </div>

            <div className="px-8 pb-8 pt-4">
              <form className="space-y-5" onSubmit={handleSubmit}>
                {error && (
                  <div className="bg-red-50 border border-red-200 text-red-700 p-3.5 rounded-xl text-xs flex items-center gap-2">
                    <AlertCircle size={15} className="shrink-0 text-red-500" />
                    {error}
                  </div>
                )}
                {notice && (
                  <div role="status" className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-3.5 rounded-xl text-xs">
                    {notice}
                  </div>
                )}
                
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-[#8c6239] mb-2">Số điện thoại hoặc tài khoản</label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      setSessionConflict(false);
                      setNotice('');
                    }}
                    className="w-full px-4 py-3 rounded-xl border border-[#ebd8c8] focus:border-[#c2a278] focus:ring-1 focus:ring-[#c2a278] bg-white text-slate-800 outline-none transition-all text-sm placeholder:text-slate-400"
                    placeholder="Nhập tài khoản..."
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-[#8c6239] mb-2">Mật khẩu</label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setSessionConflict(false);
                      setNotice('');
                    }}
                    className="w-full px-4 py-3 rounded-xl border border-[#ebd8c8] focus:border-[#c2a278] focus:ring-1 focus:ring-[#c2a278] bg-white text-slate-800 outline-none transition-all text-sm placeholder:text-slate-400"
                    placeholder="Nhập mật khẩu..."
                  />
                </div>
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <label className="flex items-center gap-2 cursor-pointer group text-slate-600">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => {
                        const nextValue = e.target.checked;
                        setRememberMe(nextValue);
                        persistRememberPreference(nextValue);
                      }}
                      className="rounded border-[#ebd8c8] bg-white text-[#8c6239] focus:ring-[#c2a278] focus:ring-offset-0 focus:ring-1 cursor-pointer"
                    />
                    <span className="group-hover:text-slate-800 transition-colors">Ghi nhớ</span>
                  </label>
                  <button
                    type="button"
                    className="text-[#8c6239] hover:text-[#c2a278] transition-colors hover:underline font-medium"
                    onClick={() => {
                      alert("Vui lòng liên hệ quản trị viên hoặc bộ phận hỗ trợ để lấy lại mật khẩu.");
                    }}
                  >
                    Quên mật khẩu?
                  </button>
                </div>
                
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-3.5 bg-[#8c6239] hover:bg-[#734e29] text-white font-bold rounded-xl shadow-md transition-all disabled:opacity-70 disabled:cursor-not-allowed flex justify-center items-center uppercase tracking-widest text-xs active:scale-[0.98]"
                >
                  {isLoading ? (
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    'Đăng nhập hệ thống'
                  )}
                </button>

                {sessionConflict && (
                  <button
                    type="button"
                    onClick={handleLogoutAll}
                    disabled={isLoading}
                    className="w-full py-3 border border-red-200 text-red-700 hover:bg-red-50 font-semibold rounded-xl transition-all disabled:opacity-70 disabled:cursor-not-allowed text-xs"
                  >
                    Đăng xuất tất cả thiết bị cũ
                  </button>
                )}
                
                <div className="text-center text-xs text-slate-500 mt-4 space-y-1.5 flex flex-col items-center">
                  <div className="flex items-center gap-2 border border-[#c2a278]/40 bg-[#faf6f0] px-2.5 py-1 rounded-lg text-[10px] font-bold text-[#8c6239] shadow-sm">
                    <span className="text-[#8c6239] font-semibold">
                      {(() => {
                        const now = new Date();
                        const days = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
                        const dayName = days[now.getDay()];
                        const dateStr = String(now.getDate()).padStart(2, '0');
                        const monthStr = String(now.getMonth() + 1).padStart(2, '0');
                        const yearStr = now.getFullYear();
                        return `${dayName}, ngày ${dateStr} tháng ${monthStr} năm ${yearStr}`;
                      })()}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400">Mật khẩu là chữ cái, số và ký tự đặc biệt</p>
                </div>
              </form>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
