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
const DEVICE_ID_KEY = 'device_id';

function getLoginDeviceId(): string {
  try {
    const savedDeviceId = localStorage.getItem(DEVICE_ID_KEY);
    if (savedDeviceId) return savedDeviceId;

    const randomBytes = new Uint8Array(32);
    window.crypto.getRandomValues(randomBytes);
    const deviceId = Array.from(randomBytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(DEVICE_ID_KEY, deviceId);
    return deviceId;
  } catch {
    throw new Error('Không thể lưu mã thiết bị an toàn. Vui lòng bật lưu trữ trình duyệt và thử lại.');
  }
}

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
  const [deviceChallenge, setDeviceChallenge] = useState<{ challengeId: string; emailHint: string } | null>(null);
  const [verificationCode, setVerificationCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [rememberMe, setRememberMe] = useState(() => {
    try {
      return localStorage.getItem(REMEMBER_ME_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [rememberDevice, setRememberDevice] = useState(true);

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
      const deviceId = getLoginDeviceId();

      const response = await fetchApi('/api/auth/login', {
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

      if (response.status === 202 && data.code === 'DEVICE_VERIFICATION_REQUIRED') {
        setDeviceChallenge({ challengeId: data.challengeId, emailHint: data.emailHint });
        setVerificationCode('');
        setNotice(data.message || 'Đã gửi mã xác minh đến email đã đăng ký.');
        return;
      }

      if (response.ok && (data.success !== false)) {
        if (data.token) {
          try {
            localStorage.setItem('token', data.token);
          } catch (e) {
            console.warn('Local storage disabled or failed:', e);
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

  const handleVerifyDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deviceChallenge) return;

    setError('');
    setNotice('');
    setIsLoading(true);
    try {
      const response = await fetchApi('/api/auth/verify-device', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeId: deviceChallenge.challengeId,
          deviceId: getLoginDeviceId(),
          code: verificationCode.trim(),
          rememberDevice,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.success !== true || !data.user) {
        const hasSessionConflict = data.code === 'ACCOUNT_SESSION_ACTIVE';
        setSessionConflict(hasSessionConflict);
        if (hasSessionConflict) {
          setDeviceChallenge(null);
          setVerificationCode('');
        }
        setError(data.message || 'Không thể xác minh thiết bị. Vui lòng kiểm tra mã và thử lại.');
        return;
      }

      if (data.token) {
        try {
          localStorage.setItem('token', data.token);
        } catch (storageError) {
          console.warn('Local storage disabled or failed:', storageError);
        }
      }
      if (rememberMe && username.trim()) {
        try {
          localStorage.setItem(REMEMBER_ME_KEY, 'true');
          localStorage.setItem(REMEMBERED_USERNAME_KEY, username.trim());
        } catch {
          // Ignore storage issues and keep auth flow working.
        }
      }
      setDeviceChallenge(null);
      setVerificationCode('');
      onLoginSuccess?.(data.user);
      setPassword('');
      if (!rememberMe) setUsername('');
    } catch (err: any) {
      setError(err?.message || 'Lỗi kết nối khi xác minh thiết bị.');
      console.error('[Auth] Device verification failed:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendDeviceCode = async () => {
    if (!deviceChallenge) return;
    setError('');
    setNotice('');
    setIsLoading(true);
    try {
      const response = await fetchApi('/api/auth/resend-device-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeId: deviceChallenge.challengeId,
          deviceId: getLoginDeviceId(),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.success !== true || typeof data.challengeId !== 'string') {
        setError(data.message || 'Không thể gửi lại mã xác minh.');
        return;
      }
      setDeviceChallenge({ challengeId: data.challengeId, emailHint: data.emailHint });
      setVerificationCode('');
      setNotice(data.message || 'Đã gửi mã xác minh mới.');
    } catch (err: any) {
      setError(err?.message || 'Lỗi kết nối khi gửi lại mã xác minh.');
      console.error('[Auth] Device verification resend failed:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogoutAll = async () => {
    if (!username.trim() || !password) {
      setError('Vui lòng nhập tài khoản và mật khẩu trước khi thu hồi các phiên.');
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
      setNotice('Đã thu hồi phiên đăng nhập đang hoạt động trên các thiết bị khác. Hãy nhấn “Đăng nhập hệ thống” để đăng nhập tại đây; trình duyệt mới có thể yêu cầu mã xác minh gửi qua email.');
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
        <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto p-2 sm:p-4">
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
            role="dialog"
            aria-modal="true"
            aria-labelledby="login-modal-title"
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            className="login-modal relative z-10 max-h-[calc(100dvh-1rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-[#01434e]/20 bg-[#fffdfb] shadow-2xl sm:rounded-3xl dark:border-slate-700 dark:bg-[#151A20]"
          >
            {/* Top Navigation */}
            <div className="relative flex items-center justify-between px-6 pt-5">
              <button
                onClick={onClose}
                className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#01434e] transition-colors hover:text-[#0d5b66]"
              >
                <ArrowLeft size={14} />
                <span>QUAY LẠI TRANG CHỦ</span>
              </button>
              
              <button
                onClick={onClose}
                className="rounded-full p-1.5 text-slate-400 transition-all hover:bg-slate-100 hover:text-slate-700"
                title="Đóng"
              >
                <X size={18} />
              </button>
            </div>

            {/* Header / Brand Identity */}
            <div className="relative flex flex-col items-center px-6 pb-2 pt-8 text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-[#01434e]/20 bg-[#f0f7f6] shadow-sm">
                <Sparkles size={20} className="text-[#01434e]" />
              </div>
              <h3 id="login-modal-title" className="text-2xl font-serif font-bold tracking-wide text-slate-800 dark:text-slate-100">Đăng Nhập Hệ Thống</h3>
              <p className="mt-1.5 text-[10px] font-bold uppercase tracking-widest text-[#01434e] dark:text-[#E4C86F]">Dành cho nhân viên và khách hàng</p>
            </div>

            <div className="px-4 pb-6 pt-4 sm:px-8 sm:pb-8">
              <form className="space-y-5" onSubmit={deviceChallenge ? handleVerifyDevice : handleSubmit}>
                {error && (
                  <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700 dark:border-red-400/30 dark:bg-red-400/10 dark:text-red-200">
                    <AlertCircle size={15} className="shrink-0 text-red-500" />
                    {error}
                  </div>
                )}
                {sessionConflict && (
                  <p className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-100">
                    Mỗi tài khoản chỉ đăng nhập một trình duyệt tại một thời điểm. Đóng tab hoặc cửa sổ không tự đăng xuất; phiên cũ tự hết hạn sau tối đa 24 giờ. Nếu bạn đang chuyển sang trình duyệt này, hãy xác nhận mật khẩu để thu hồi phiên cũ.
                  </p>
                )}
                {notice && (
                  <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-100">
                    {notice}
                  </div>
                )}
                
                {deviceChallenge ? (
                  <>
                    <p className="text-sm text-slate-700 dark:text-slate-200">
                      Đây là thiết bị mới. Nhập mã 6 chữ số{' '}
                      {deviceChallenge.emailHint === 'terminal chạy ứng dụng local'
                        ? <>hiển thị trong terminal đang chạy ứng dụng <strong>local</strong>.</>
                        : <>đã gửi đến <strong>{deviceChallenge.emailHint}</strong>.</>}
                    </p>
                    <div>
                      <label htmlFor="device-verification-code" className="mb-2 block text-[10px] font-bold uppercase tracking-widest text-[#01434e]">Mã xác minh</label>
                      <input
                        id="device-verification-code"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        pattern="[0-9]{6}"
                        maxLength={6}
                        value={verificationCode}
                        onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        className="w-full rounded-xl border border-[#d5e0df] bg-white px-4 py-3 text-sm tracking-[0.3em] text-slate-800 outline-none transition-all focus:border-[#01434e] focus:ring-1 focus:ring-[#01434e]"
                        placeholder="000000"
                        required
                      />
                    </div>
                    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#d5e0df] bg-white/70 px-3.5 py-3 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900/30 dark:text-slate-200">
                      <input
                        type="checkbox"
                        checked={rememberDevice}
                        onChange={(e) => setRememberDevice(e.target.checked)}
                        className="mt-0.5 h-4 w-4 accent-[#01434e]"
                      />
                      <span>
                        <strong className="block text-xs">Ghi nhớ thiết bị này</strong>
                        <span className="mt-0.5 block text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">Không cần nhập mã OTP lần sau khi đăng nhập trên trình duyệt này.</span>
                      </span>
                    </label>
                    <button
                      type="submit"
                      disabled={isLoading || verificationCode.length !== 6}
                      className="flex w-full items-center justify-center rounded-xl bg-[#01434e] py-3.5 text-xs font-bold uppercase tracking-widest text-white shadow-md transition-all hover:bg-[#0d5b66] disabled:cursor-not-allowed disabled:opacity-70"
                    >
                      {isLoading ? 'Đang xác minh...' : 'Xác minh và đăng nhập'}
                    </button>
                    <div className="flex justify-between gap-3 text-xs">
                      <button type="button" onClick={handleResendDeviceCode} disabled={isLoading} className="text-[#01434e] hover:underline disabled:opacity-60">
                        Gửi lại mã
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeviceChallenge(null);
                          setVerificationCode('');
                          setNotice('');
                          setError('');
                        }}
                        disabled={isLoading}
                        className="text-slate-500 hover:underline disabled:opacity-60"
                      >
                        Quay lại đăng nhập
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label className="mb-2 block text-[10px] font-bold uppercase tracking-widest text-[#01434e]">Số điện thoại hoặc tài khoản</label>
                      <input
                        type="text"
                        value={username}
                        onChange={(e) => {
                          setUsername(e.target.value);
                          setSessionConflict(false);
                          setNotice('');
                        }}
                        className="w-full rounded-xl border border-[#d5e0df] bg-white px-4 py-3 text-sm text-slate-800 placeholder:text-slate-400 outline-none transition-all focus:border-[#01434e] focus:ring-1 focus:ring-[#01434e]"
                        placeholder="Nhập tài khoản..."
                      />
                    </div>
                    <div>
                      <label className="mb-2 block text-[10px] font-bold uppercase tracking-widest text-[#01434e]">Mật khẩu</label>
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          setSessionConflict(false);
                          setNotice('');
                        }}
                        className="w-full rounded-xl border border-[#d5e0df] bg-white px-4 py-3 text-sm text-slate-800 placeholder:text-slate-400 outline-none transition-all focus:border-[#01434e] focus:ring-1 focus:ring-[#01434e]"
                        placeholder="Nhập mật khẩu..."
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs sm:text-sm">
                      <label className="group flex cursor-pointer items-center gap-2 text-slate-600">
                        <input
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => {
                            const nextValue = e.target.checked;
                            setRememberMe(nextValue);
                            persistRememberPreference(nextValue);
                          }}
                          className="cursor-pointer rounded border-[#d5e0df] bg-white accent-[#01434e] focus:ring-1 focus:ring-[#01434e] focus:ring-offset-0"
                        />
                        <span className="transition-colors group-hover:text-slate-800">Ghi nhớ</span>
                      </label>
                      <button
                        type="button"
                        className="font-medium text-[#01434e] transition-colors hover:text-[#0d5b66] hover:underline"
                        onClick={() => {
                          setError('');
                          setSessionConflict(false);
                          setNotice('Vui lòng liên hệ quản trị viên hoặc bộ phận hỗ trợ để được cấp lại mật khẩu.');
                        }}
                      >
                        Quên mật khẩu?
                      </button>
                    </div>
                    <button
                      type="submit"
                      disabled={isLoading}
                      className="flex w-full items-center justify-center rounded-xl bg-[#01434e] py-3.5 text-xs font-bold uppercase tracking-widest text-white shadow-md transition-all hover:bg-[#0d5b66] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70"
                    >
                      {isLoading ? (
                        <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      ) : (
                        'Đăng nhập hệ thống'
                      )}
                    </button>
                  </>
                )}

                {sessionConflict && (
                  <button
                    type="button"
                    onClick={handleLogoutAll}
                    disabled={isLoading}
                    className="w-full rounded-xl border border-red-200 py-3 text-xs font-semibold text-red-700 transition-all hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-70 dark:border-red-400/30 dark:text-red-200 dark:hover:bg-red-400/10"
                  >
                    Thu hồi phiên cũ và chuyển sang trình duyệt này
                  </button>
                )}
                
                <div className="mt-4 flex flex-col items-center space-y-1.5 text-center text-xs text-slate-500 dark:text-slate-300">
                  <div className="flex items-center gap-2 rounded-lg border border-[#d7b247]/40 bg-[#fff9e8] px-2.5 py-1 text-[10px] font-bold text-[#775d2b] shadow-sm dark:border-[#d7b247]/35 dark:bg-[#0b3941] dark:text-[#e8c96f]">
                    <span className="font-semibold">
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
                  <p className="text-[10px] text-slate-400 dark:text-slate-400">Mật khẩu là chữ cái, số và ký tự đặc biệt</p>
                </div>
              </form>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
