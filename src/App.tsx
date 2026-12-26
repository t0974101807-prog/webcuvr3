import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import About from './components/About';
import Services from './components/Services';
import LegalServices from './components/LegalServices';
import Team from './components/Team';
import ClientTestimonials from './components/ClientTestimonials';
import News from './components/News';
import Footer from './components/Footer';
import LoginModal from './components/LoginModal';
import ChangePasswordModal from './components/ChangePasswordModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { fetchApi } from './utils/api';
import RecruitmentTeaser from './components/RecruitmentTeaser';
import ContactTeaser from './components/ContactTeaser';
import BottomLeftContacts from './components/BottomLeftContacts';
import { useApp } from './context/AppContext';
import { canAccessClientPortal, isExternalAccount, isInternalManagementAccount } from './utils/accountType';
import { BRAND_GOLD_COLORS, normalizeBrandGoldAssignments } from './utils/brandIdentity';
import { getMappedPathId, getPathSegment } from './utils/routes';

// Load authenticated workspaces only when their route is opened.
const AdminDashboard = lazy(() => import('./components/AdminDashboard'));
const ERP = lazy(() => import('./components/ERP'));
const ClientPortal = lazy(() => import('./components/ClientPortal'));
const AboutPage = lazy(() => import('./components/AboutPage'));
const PracticeAreasPage = lazy(() => import('./components/PracticeAreasPage'));
const ServicesPage = lazy(() => import('./components/ServicesPage'));
const ToolsPage = lazy(() => import('./components/ToolsPage'));
const Recruitment = lazy(() => import('./components/Recruitment'));
const Contact = lazy(() => import('./components/Contact'));
const CompanyCulturePage = lazy(() => import('./components/CompanyCulturePage')); 
const PrivacyPolicyPage = lazy(() => import('./components/PrivacyPolicyPage'));
const QRProfileViewer = lazy(() => import('./components/QRProfileViewer'));
const GlobalAIAssistant = lazy(() => import('./components/GlobalAIAssistant'));
const VideoMeetingModal = lazy(() => import('./components/VideoMeetingModal').then(module => ({ default: module.VideoMeetingModal })));

const LoadingSpinner = () => (
  <div className="flex items-center justify-center min-h-screen bg-slate-50">
    <div className="flex flex-col items-center gap-3">
      <div className="w-10 h-10 border-4 border-slate-200 border-t-blue-600 rounded-full animate-spin"></div>
      <p className="text-slate-500 font-medium text-sm">Đang tải trang...</p>
    </div>
  </div>
);

const isAdminUser = (user: any) => {
  const role = String(user?.role || '').toLowerCase();
  const username = String(user?.username || '').toLowerCase();
  const accountType = String(user?.account_type || user?.accountType || '').toLowerCase();
  return ['admin', 'director', 'deputydirector', 'deputy_director', 'controller', 'manager', 'head_of_department', 'head-of-department', 'legal_associate', 'lawyer', 'specialist', 'accountant', 'editor', 'uploader'].includes(role)
    || ['admin', 'director', 'manager', 'controller', 'staff', 'employee'].includes(accountType)
    || username === 'admin';
};

function App() {
  const { currentUser, setCurrentUser, isLoading, logout } = useApp();
  const [showLogin, setShowLogin] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [view, setView] = useState('landing');
  const [qrId, setQrId] = useState('');
  const [meetingInvite, setMeetingInvite] = useState<{ roomName: string; inviteToken: string } | null>(null);
  const initialRouteResolved = useRef(false);
  const [themePreferenceUserId, setThemePreferenceUserId] = useState<string | null>(null);
  const themePreferenceUserIdRef = useRef<string | null>(null);
  const themePreferenceReadyRef = useRef(false);
  const applyingThemePreferenceRef = useRef(false);
  const savedThemeModeRef = useRef<'light' | 'dark'>('light');
  const themeSaveQueueRef = useRef<Promise<void>>(Promise.resolve());

  const navigate = (nextView: string, path: string) => {
    setView(nextView);
    window.history.pushState({}, '', path);
  };

  const safeReadStoredUser = () => {
    try {
      const raw = localStorage.getItem('current_user');
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  };

  const hasPersistedSession = (() => {
    try {
      return !!localStorage.getItem('current_user');
    } catch {
      return false;
    }
  })();
  const effectiveUser = currentUser || (hasPersistedSession ? safeReadStoredUser() : null);
  const passwordResetRequired = Boolean(effectiveUser?.password_reset_required);
  const isExternalUser = isExternalAccount(effectiveUser);
  const isAdminRole = isInternalManagementAccount(effectiveUser);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem("lawfirm_theme_mode") || localStorage.getItem("theme");
      if (savedTheme === "dark") {
        document.documentElement.classList.add("dark");
      } else if (savedTheme === "light") {
        document.documentElement.classList.remove("dark");
      }
    } catch (e) {}

    const handleRoute = () => {
      const path = window.location.pathname;
      if (path.startsWith('/qr/') || path.startsWith('/case-qr/')) {
        setView('qr');
        setQrId(path.split('/')[2]);
      } else if (path === '/meeting') {
        const params = new URLSearchParams(window.location.search);
        const roomName = params.get('room') || '';
        const inviteToken = params.get('invite') || '';
        setMeetingInvite(roomName && inviteToken ? { roomName, inviteToken } : null);
        setView('meeting');
      } else if (path === '/cms' || path.startsWith('/cms/') || path.startsWith('/quan-tri-noi-dung') || path.startsWith('/admin')) {
        if (path.startsWith('/admin')) {
          window.history.replaceState({}, '', '/cms');
        }
        setView('admin');
      } else if (path === '/erp' || path.startsWith('/erp/')) {
        setView('erp');
      } else if (path === '/client-portal' || path.startsWith('/client-portal/')) {
        setView('client_portal');
      } else if (path === '/gioi-thieu' || path.startsWith('/gioi-thieu/')) {
        setView('gioi_thieu');
      } else if (path === '/linh-vuc-hoat-dong' || path.startsWith('/linh-vuc-hoat-dong/')) {
        setView('linh_vuc_hoat_dong');
      } else if (path === '/dich-vu' || path.startsWith('/dich-vu/')) {
        setView('dich_vu');
      } else if (path === '/cong-cu' || path.startsWith('/cong-cu/')) {
        setView('cong_cu');
      } else if (path === '/tuyen-dung' || path.startsWith('/tuyen-dung/')) {
        setView('tuyen_dung');
      } else if (path === '/lien-he' || path.startsWith('/lien-he/')) {
        setView('lien_he');
      } else if (path === '/van-hoa-doanh-nghiep' || path.startsWith('/van-hoa-doanh-nghiep/')) {
        setView('company_culture');
      } else if (path === '/chinh-sach-bao-mat') {
        setView('privacy_policy');
      } else {
        setView('landing');
      }
    };

    handleRoute();
    window.addEventListener('popstate', handleRoute);
    return () => window.removeEventListener('popstate', handleRoute);
  }, []);

  useEffect(() => {
    let active = true;
    const applyBrandTheme = async () => {
      try {
        const response = await fetchApi("/api/system/brand-theme");
        const result = await response.json();
        if (!response.ok || !result?.success || !result?.data) {
          throw new Error(result?.error || "Could not load brand theme.");
        }
        if (!active) return;
        const assignments = normalizeBrandGoldAssignments(result.data.goldAssignments);
        const root = document.documentElement;
        root.style.setProperty("--brand-gold-website", BRAND_GOLD_COLORS[assignments.website].hex);
        root.style.setProperty("--brand-gold-application", BRAND_GOLD_COLORS[assignments.application].hex);
        root.style.setProperty("--brand-gold-collateral", BRAND_GOLD_COLORS[assignments.collateral].hex);
        root.style.setProperty("--brand-status-gold", BRAND_GOLD_COLORS[assignments.status].hex);
      } catch (error) {
        if (active) console.error("Unable to apply saved brand colors:", error);
      }
    };

    void applyBrandTheme();
    window.addEventListener("brand-identity-updated", applyBrandTheme);
    return () => {
      active = false;
      window.removeEventListener("brand-identity-updated", applyBrandTheme);
    };
  }, []);

  useEffect(() => {
    const userId = effectiveUser?.id;
    if (userId === undefined || userId === null || userId === '') {
      themePreferenceUserIdRef.current = null;
      themePreferenceReadyRef.current = false;
      setThemePreferenceUserId(null);
      return;
    }

    const userIdKey = String(userId);
    let active = true;
    themePreferenceUserIdRef.current = userIdKey;
    themePreferenceReadyRef.current = false;
    setThemePreferenceUserId(null);

    const loadThemePreference = async () => {
      try {
        const response = await fetchApi('/api/system/preferences/theme');
        const result = await response.json();
        const themeMode = result?.data?.themeMode === 'dark'
          ? 'dark'
          : result?.data?.themeMode === 'light'
            ? 'light'
            : null;
        if (!response.ok || !result?.success || !themeMode) {
          throw new Error(result?.error || 'Could not load the account theme preference.');
        }
        if (!active) return;

        applyingThemePreferenceRef.current = true;
        savedThemeModeRef.current = themeMode;
        document.documentElement.classList.toggle('dark', themeMode === 'dark');
        try {
          localStorage.setItem('lawfirm_theme_mode', themeMode);
          localStorage.setItem('theme', themeMode);
        } catch (error) {
          console.warn('Could not cache the account theme preference locally:', error);
        }
        themePreferenceReadyRef.current = true;
        window.dispatchEvent(new CustomEvent('global-theme-changed', {
          detail: { isDarkMode: themeMode === 'dark' },
        }));
      } catch (error) {
        if (!active) return;
        console.error('Unable to load account theme preference; keeping the local theme:', error);
        savedThemeModeRef.current = document.documentElement.classList.contains('dark') ? 'dark' : 'light';
        themePreferenceReadyRef.current = true;
      } finally {
        applyingThemePreferenceRef.current = false;
        if (active) {
          themePreferenceReadyRef.current = true;
          setThemePreferenceUserId(userIdKey);
        }
      }
    };

    void loadThemePreference();
    return () => {
      active = false;
      if (themePreferenceUserIdRef.current === userIdKey) {
        themePreferenceReadyRef.current = false;
      }
    };
  }, [effectiveUser?.id]);

  useEffect(() => {
    const handleThemeChange = (event: Event) => {
      const { isDarkMode } = (event as CustomEvent<{ isDarkMode?: boolean }>).detail || {};
      const userId = themePreferenceUserIdRef.current;
      if (
        typeof isDarkMode !== 'boolean'
        || !userId
        || !themePreferenceReadyRef.current
        || applyingThemePreferenceRef.current
      ) return;

      const themeMode = isDarkMode ? 'dark' : 'light';
      if (savedThemeModeRef.current === themeMode) return;
      savedThemeModeRef.current = themeMode;

      themeSaveQueueRef.current = themeSaveQueueRef.current
        .catch(() => undefined)
        .then(async () => {
          if (themePreferenceUserIdRef.current !== userId) return;
          const response = await fetchApi('/api/system/preferences/theme', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ themeMode }),
          });
          const result = await response.json();
          if (!response.ok || !result?.success || result?.data?.themeMode !== themeMode) {
            throw new Error(result?.error || 'Could not save the account theme preference.');
          }
        })
        .catch(error => {
          console.error('Unable to save account theme preference:', error);
        });
    };

    window.addEventListener('global-theme-changed', handleThemeChange);
    return () => window.removeEventListener('global-theme-changed', handleThemeChange);
  }, []);

  const handleLoginSuccess = (u: any) => {
    setCurrentUser(u);
    setShowLogin(false);
    setShowChangePassword(false);
    const isAdminRole = isInternalManagementAccount(u);
    const isExternalUser = isExternalAccount(u);
    if (isExternalUser) {
      navigate('client_portal', '/client-portal');
    } else if (isAdminRole) {
      navigate('admin', '/cms');
    } else {
      navigate('erp', '/erp');
    }
  };

  const handleLogout = async () => {
    setShowChangePassword(false);
    await logout();
    navigate('landing', '/');
  };

  useEffect(() => {
    if (passwordResetRequired) setShowChangePassword(true);
  }, [passwordResetRequired]);

  const passwordChangeDialog = effectiveUser && (showChangePassword || passwordResetRequired)
    ? (
      <ChangePasswordModal
        isOpen={true}
        forced={passwordResetRequired}
        user={effectiveUser}
        onClose={() => setShowChangePassword(false)}
        onPasswordChanged={() => setCurrentUser({ ...effectiveUser, password_reset_required: 0 })}
      />
    )
    : null;

  useEffect(() => {
    if (isLoading || !effectiveUser) return;
    if (view === 'erp' && isExternalUser) {
      navigate('client_portal', '/client-portal');
    } else if (view === 'admin' && !isAdminRole) {
      navigate(isExternalUser ? 'client_portal' : 'erp', isExternalUser ? '/client-portal' : '/erp');
    }
  }, [effectiveUser, isAdminRole, isExternalUser, isLoading, view]);

  useEffect(() => {
    if (initialRouteResolved.current || isLoading) return;
    initialRouteResolved.current = true;
    if (!effectiveUser || window.location.pathname !== '/') return;

    if (isExternalUser) {
      navigate('client_portal', '/client-portal');
    } else if (isAdminRole) {
      navigate('admin', '/cms');
    } else {
      navigate('erp', '/erp');
    }
  }, [effectiveUser, isAdminRole, isExternalUser, isLoading]);

  if (isLoading) {
    return <LoadingSpinner />;
  }
  if (effectiveUser && themePreferenceUserId !== String(effectiveUser.id)) {
    return <LoadingSpinner />;
  }

  if (view === 'qr') {
    return (
      <ErrorBoundary>
        <Suspense fallback={<LoadingSpinner />}>
          <QRProfileViewer profileId={qrId} />
        </Suspense>
        {passwordChangeDialog}
      </ErrorBoundary>
    );
  }

  if (view === 'meeting') {
    return (
      <ErrorBoundary>
        <Suspense fallback={<LoadingSpinner />}>
          <VideoMeetingModal
            isOpen={true}
            onClose={() => navigate('landing', '/')}
            initialRoomTitle="Cuộc họp trực tuyến"
            initialRoomName={meetingInvite?.roomName}
            meetingInviteToken={meetingInvite?.inviteToken}
            currentUser={effectiveUser ? { name: effectiveUser.name, role: effectiveUser.role, avatar: effectiveUser.avatar } : undefined}
          />
        </Suspense>
        {passwordChangeDialog}
      </ErrorBoundary>
    );
  }

  if (view === 'admin') {
    if (!effectiveUser) {
      return (
        <div className="flex items-center justify-center h-screen bg-slate-50 flex-col gap-4">
          <p className="text-gray-600 font-medium tracking-wide">Bạn cần đăng nhập để truy cập quản trị.</p>
          <button onClick={() => setShowLogin(true)} className="bg-[var(--color-primary)] text-white px-6 py-2.5 rounded-lg hover:bg-[var(--color-primary-light)] transition">Đăng nhập ngay</button>
          {showLogin && (
             <LoginModal isOpen={true} onClose={() => setShowLogin(false)} onLoginSuccess={handleLoginSuccess} />
          )}
        </div>
      );
    }
    if (!isAdminRole) return <LoadingSpinner />;
    return (
      <div className="gold-zone-app workspace-shell">
      <ErrorBoundary>
        <Suspense fallback={<LoadingSpinner />}>
          <AdminDashboard
            user={effectiveUser}
            onUpdateUser={setCurrentUser}
            onBack={() => navigate('landing', '/')}
            initialTab={getMappedPathId(window.location.pathname, {
              'tong-quan': 'dashboard_overview',
              'thong-ke': 'stats',
              'tin-nhan': 'messages',
              'tin-tuc-su-kien': 'news',
              'linh-vuc-hoat-dong': 'services',
              'dich-vu': 'legal_services',
              'doi-ngu': 'team',
              'tuyen-dung': 'recruitment',
              'cong-cu': 'tools',
              'quan-ly-danh-gia': 'clients',
              'nguoi-dung': 'users',
              'van-phong': 'offices',
              'phien-ban': 'releases',
              'ban-quyen': 'licenses',
              'cms-logo': 'contacts',
              'thuong-hieu': 'brand',
              'van-hoa-doanh-nghiep': 'company_culture',
              'cai-dat': 'settings',
              'thong-tin-ca-nhan': 'profile',
            }, new URLSearchParams(window.location.search).get('tab') === 'users' ? 'users' : 'dashboard_overview') as any}
          />
        </Suspense>
        <Suspense fallback={null}>
          <GlobalAIAssistant currentUser={effectiveUser} />
        </Suspense>
        {passwordChangeDialog}
      </ErrorBoundary>
      </div>
    );
  }

  if (view === 'erp') {
    if (!effectiveUser) {
       return (
        <div className="flex items-center justify-center h-screen bg-slate-50 flex-col gap-4">
          <p className="text-gray-600 font-medium tracking-wide">Vui lòng đăng nhập vào không gian làm việc.</p>
          <button onClick={() => setShowLogin(true)} className="bg-[var(--color-primary)] text-white px-6 py-2.5 rounded-lg hover:bg-[var(--color-primary-light)] transition">Đăng nhập</button>
          {showLogin && (
             <LoginModal isOpen={true} onClose={() => setShowLogin(false)} onLoginSuccess={handleLoginSuccess} />
          )}
        </div>
      );
    }
    if (isExternalUser) return <LoadingSpinner />;
    return (
      <div className="gold-zone-app workspace-shell">
      <ErrorBoundary>
        <Suspense fallback={<LoadingSpinner />}>
          <ERP
            user={effectiveUser}
            onUpdateUser={setCurrentUser}
            onBack={() => navigate('landing', '/')}
            onChangePasswordClick={() => setShowChangePassword(true)}
            onManageUsers={() => navigate('admin', '/cms?tab=users')}
          />
        </Suspense>
        <Suspense fallback={null}>
          <GlobalAIAssistant currentUser={effectiveUser} />
        </Suspense>
        {passwordChangeDialog}
      </ErrorBoundary>
      </div>
    );
  }

  if (view === 'client_portal') {
    if (!effectiveUser) {
       return (
        <div className="flex items-center justify-center h-screen bg-slate-50 flex-col gap-4 text-center px-4">
          <p className="text-gray-600 font-medium tracking-wide">Vui lòng đăng nhập để truy cập Cổng Khách Hàng.</p>
          <button onClick={() => setShowLogin(true)} className="bg-[var(--color-primary)] text-white px-6 py-2.5 rounded-lg hover:bg-[var(--color-primary-light)] transition">Đăng nhập</button>
          {showLogin && (
             <LoginModal isOpen={true} onClose={() => setShowLogin(false)} onLoginSuccess={handleLoginSuccess} />
          )}
        </div>
      );
    }

    if (!canAccessClientPortal(effectiveUser)) {
      return (
        <div className="flex items-center justify-center h-screen bg-slate-50 flex-col gap-4 text-center px-4">
          <p className="text-gray-600 font-medium tracking-wide">Cổng Khách Hàng chỉ dành cho tài khoản khách hàng và đối tác.</p>
          <button
            onClick={() => {
              setView(isAdminUser(effectiveUser) ? 'admin' : 'erp');
              window.history.pushState({}, '', isAdminUser(effectiveUser) ? '/cms' : '/erp');
            }}
            className="bg-[var(--color-primary)] text-white px-6 py-2.5 rounded-lg hover:bg-[var(--color-primary-light)] transition"
          >
            {isAdminUser(effectiveUser) ? 'Chuyển đến Quản trị' : 'Chuyển đến không gian làm việc'}
          </button>
        </div>
      );
    }

    return (
      <div className="gold-zone-app workspace-shell">
      <ErrorBoundary>
        <Suspense fallback={<LoadingSpinner />}>
          <ClientPortal
            user={effectiveUser}
            onBack={() => navigate('landing', '/')}
          />
        </Suspense>
        <Suspense fallback={null}>
          <GlobalAIAssistant currentUser={effectiveUser} />
        </Suspense>
        <BottomLeftContacts />
        {passwordChangeDialog}
      </ErrorBoundary>
      </div>
    );
  }

  const shouldShowGlobalAi = ['admin', 'erp', 'client_portal'].includes(view) && !!currentUser;

  return (
    <ErrorBoundary>
      <div className="gold-zone-website font-sans antialiased min-h-screen overflow-x-clip">
        <Navbar 
          isLoggedIn={!!currentUser}
          user={currentUser}
          onLoginClick={() => setShowLogin(true)}
          onLogout={handleLogout}
          onDashboardClick={() => navigate('admin', '/cms')}
          onWorkClick={() => navigate('erp', '/erp')}
          onClientPortalClick={() => navigate('client_portal', '/client-portal')}
          onChangePasswordClick={() => setShowChangePassword(true)}
          isLanding={view === 'landing'}
        />
        <main className={view === 'landing' ? 'bg-[#FAF9F6] dark:bg-[#0A0E17] transition-colors duration-300' : 'pt-20 lg:pt-28 bg-[#FAF9F6] dark:bg-[#0A0E17] transition-colors duration-300'}>
          {view === 'landing' && (
            <>
              <div id="hero"><Hero /></div>
              <div id="about"><About /></div>
              <div id="news"><News isLoggedIn={!!currentUser} user={currentUser} /></div>
              <div id="services"><Services /></div>
              <div id="legal-services"><LegalServices /></div>
              <div id="team"><Team /></div>
              <div id="testimonials"><ClientTestimonials /></div>
              <div id="recruitment"><RecruitmentTeaser /></div>
              <div id="contact"><ContactTeaser /></div>
            </>
          )}
          {view === 'gioi_thieu' && <Suspense fallback={<LoadingSpinner />}><AboutPage /></Suspense>}
          {view === 'linh_vuc_hoat_dong' && <Suspense fallback={<LoadingSpinner />}><PracticeAreasPage /></Suspense>}
          {view === 'dich_vu' && <Suspense fallback={<LoadingSpinner />}><ServicesPage /></Suspense>}
          {view === 'cong_cu' && <Suspense fallback={<LoadingSpinner />}><ToolsPage user={currentUser} /></Suspense>}
          {view === 'tuyen_dung' && <Suspense fallback={<LoadingSpinner />}><Recruitment /></Suspense>}
          {view === 'lien_he' && <Suspense fallback={<LoadingSpinner />}><Contact /></Suspense>}
          {view === 'company_culture' && <Suspense fallback={<LoadingSpinner />}><CompanyCulturePage /></Suspense>}
          {view === 'privacy_policy' && <Suspense fallback={<LoadingSpinner />}><PrivacyPolicyPage onBack={() => navigate('landing', '/')} /></Suspense>}
        </main>
        <Footer />
        {shouldShowGlobalAi && (
          <Suspense fallback={null}>
            <GlobalAIAssistant currentUser={currentUser} />
          </Suspense>
        )}
        <BottomLeftContacts />
        {showLogin && (
          <LoginModal 
            isOpen={true}
            onClose={() => setShowLogin(false)} 
            onLoginSuccess={handleLoginSuccess} 
          />
        )}
        {passwordChangeDialog}
      </div>
    </ErrorBoundary>
  );
}

export default App;
