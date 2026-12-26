import React, { useState } from 'react';

const COOKIE_CONSENT_KEY = 'cookie_consent_choice';

export default function CookieConsentBanner() {
  const [choice, setChoice] = useState<string | null>(() => {
    try { return localStorage.getItem(COOKIE_CONSENT_KEY); } catch { return null; }
  });

  if (choice) return null;

  const saveChoice = (next: 'essential' | 'all') => {
    try { localStorage.setItem(COOKIE_CONSENT_KEY, next); } catch {}
    setChoice(next);
  };

  return (
    <aside role="dialog" aria-label="Đồng ý cookie" className="fixed bottom-3 left-3 right-3 z-[110] mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-slate-700 dark:bg-[#151A20] sm:bottom-5 sm:left-auto sm:right-5">
      <p className="text-sm font-bold text-slate-900 dark:text-white">Quyền riêng tư và cookie</p>
      <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
        Chúng tôi sử dụng cookie cần thiết để đăng nhập, bảo mật phiên và ghi nhớ tùy chọn. Cookie phân tích hoặc theo dõi chỉ được kích hoạt sau đồng ý.
      </p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={() => saveChoice('essential')} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200">
          Chỉ cookie cần thiết
        </button>
        <button type="button" onClick={() => saveChoice('all')} className="rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-bold text-white hover:bg-[var(--color-primary-light)]">
          Đồng ý tất cả
        </button>
      </div>
    </aside>
  );
}
