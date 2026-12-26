import BrandIdentityManager from './BrandIdentityManager';
import CmsLogoSettings from './CmsLogoSettings';
import BusinessCardModal from './BusinessCardModal';
import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, Plus, Edit2, Trash2, Save, Image as ImageIcon, Type, AlignLeft, FileText, Search,
  LayoutDashboard, Calendar, CalendarDays, FolderOpen, Users, BarChart3, CreditCard,
  FileSpreadsheet, ShieldCheck, FileType, Bell, Settings, Briefcase, Scale, 
  Newspaper, UserPlus, Users2, UserCircle, User, MessageSquare, TrendingUp, Check, CheckCircle2,
  Paperclip, Send, Phone, Mail, Shield, Lock, Key, Clock, Smartphone, Info, RefreshCw, Building2,
  BookOpen, Award, ArrowLeft, Calculator, Cpu, Sparkles, ChevronDown, Bot, Eye, EyeOff, Terminal, Share2, Layout, Upload, History, Maximize2, Minimize2
} from 'lucide-react';

import { 
  LineChart, Line, BarChart, Bar, AreaChart, Area, PieChart, Pie, Cell, 
  XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend, ResponsiveContainer,
  ComposedChart
} from 'recharts';

import { fetchApi } from '../utils/api';
import { getHeroImageOverlayStyle, normalizeContactLogoSettings, normalizeHeroImageOpacity } from '../hooks/useContactSettings';
import { OFFICIAL_BRAND_LOGO_URL } from '../utils/brandIdentity';
import { fetchBranches } from '../utils/firestore';
import { usePersonnel } from '../hooks/usePersonnel';
import DatePickerInput from './DatePickerInput';
import PasswordStrengthMeter from './PasswordStrengthMeter';
import { AiProviderManager } from './AiProviderManager';
import DashboardOverview from './DashboardOverview';
import { io } from '../utils/socket-client';
import { numberToWords } from '../utils/numberToWords';
import { PROVINCES_DATA } from '../data/provinces';
import RolePermissionsMatrix from './RolePermissionsMatrix';
import { useFullscreen } from '../hooks/useFullscreen';
import EmployeeIDCardModal from './EmployeeIDCardModal';
import DepartmentPermissionsTable from './adminDashboard/DepartmentPermissionsTable';
import { CmsPreviewImage, NavItem } from './adminDashboard/AdminDashboardPrimitives';
import { DEFAULT_DEPARTMENT_PERMISSIONS, PERMISSION_KEYS } from './adminDashboard/departmentPermissions';
export { DEFAULT_DEPARTMENT_PERMISSIONS, PERMISSION_KEYS } from './adminDashboard/departmentPermissions';
import { getFilteredPracticeAreas, PRACTICE_AREAS, ROLE_NAMES } from './adminDashboard/personnelConfig';
export { getFilteredPracticeAreas, PRACTICE_AREAS, ROLE_NAMES } from './adminDashboard/personnelConfig';
import { getGreetingText } from './adminDashboard/greeting';
import { getMappedPathId, toRouteSlug } from '../utils/routes';
import ClientTestimonialsTab from './adminDashboard/ClientTestimonialsTab';
import NewsList from './adminDashboard/NewsList';
import NewsEditorForm from './adminDashboard/NewsEditorForm';
import ServicesTab from './adminDashboard/ServicesTab';
import LegalServicesTab from './adminDashboard/LegalServicesTab';
import TeamEditorForm from './adminDashboard/TeamEditorForm';
import TeamHeaderEditorPanel from './adminDashboard/TeamHeaderEditorPanel';
import TeamMemberCard from './adminDashboard/TeamMemberCard';
import TeamMemberGrid from './adminDashboard/TeamMemberGrid';
import ProfileSummaryCard from './adminDashboard/ProfileSummaryCard';
import ProfileEditForm from './adminDashboard/ProfileEditForm';
import StatisticsSummary from './adminDashboard/StatisticsSummary';
import WebsiteTrafficChart from './adminDashboard/WebsiteTrafficChart';
import LegalPerformanceReport from './adminDashboard/LegalPerformanceReport';
import MonthlyDemandChart from './adminDashboard/MonthlyDemandChart';
import ServicePerformanceCharts from './adminDashboard/ServicePerformanceCharts';
import UsersManagementTab from './adminDashboard/UsersManagementTab';
import AdminReleaseManager from './AdminReleaseManager';
import LicenseManager from './adminDashboard/LicenseManager';
import CompanyCultureManager from './CompanyCultureManager';

interface AdminDashboardProps {
  onBack: () => void;
  user: User | null;
  onUpdateUser?: (user: any) => void;
  initialTab?: 'services' | 'legal_services' | 'news' | 'recruitment' | 'team' | 'users' | 'clients' | 'messages' | 'stats' | 'profile' | 'settings' | 'offices' | 'contacts' | 'tools' | 'dashboard_overview' | 'releases' | 'licenses' | 'company_culture';
}

interface Service {
  id?: number;
  title: string;
  description: string;
  content?: string;
  icon: string;
  file_url?: string;
  file_name?: string;
  category?: string;
  related_service?: string;
  video_url?: string;
}

interface Recruitment {
  id: number;
  title: string;
  location: string;
  type: string;
  salary: string;
  description: string;
  content: string;
  file_url?: string;
  file_name?: string;
}

interface RecruitmentBenefit {
  id?: number;
  title: string;
  description: string;
  icon: string;
}

interface RecruitmentProcessStep {
  id?: number;
  step: string;
  title: string;
  description: string;
}

interface TeamMember {
  id: number;
  name: string;
  title: string;
  description?: string;
  image: string;
  email?: string;
  phone?: string;
  specialties?: string;
  degrees?: string;
}

interface User {
  id: number;
  username: string;
  name: string;
  role: string;
  account_type?: string;
  title?: string;
  staff_code?: string;
  branch?: string;
  start_date?: string;
  contract_type?: string;
  contract_sign_date?: string;
  salary?: string;
  bonus?: string;
  manager_id?: string;
  password?: string;
  avatar?: string;
  phone?: string;
  email?: string;
  dob?: string;
  gender?: string;
  address?: string;
  case_id?: string;
  practice_areas?: string;
}

const SYSTEM_TITLES = [
  'Giám đốc',
  'Phó giám đốc',
  'Trưởng phòng',
  'Quản lý',
  'Quản trị viên',
  'Kiểm soát viên',
  'Kiểm soát chất lượng',
  'Kế toán',
  'Hành chính nhân sự',
  'Luật sư',
  'Chuyên viên pháp lý',
  'Trợ lý pháp lý',
  'Biên tập viên',
  'Luật sư Tập sự',
  'Thực tập sinh',
  'Nhân viên tư vấn',
  'IT - Quản trị hồ sơ',
  'Người dùng'
];

import { translateRole } from './ERP';
import { filterNonAdminPersonnel, isAdminAccount } from '../utils/personnelFilters';
import { mapRoleToDb } from '../utils/role';

export default function AdminDashboard({ onBack, user, onUpdateUser, initialTab = 'dashboard_overview' }: AdminDashboardProps) {
  const cmsContentRef = useRef<HTMLElement | null>(null);
  const { isFullscreen: isCmsFullscreen, toggleFullscreen: toggleCmsFullscreen, virtualClass: cmsFullscreenClass } = useFullscreen(cmsContentRef);
  const [activeTab, setActiveTab] = useState<'services' | 'legal_services' | 'news' | 'recruitment' | 'team' | 'users' | 'clients' | 'messages' | 'stats' | 'profile' | 'settings' | 'offices' | 'contacts' | 'brand' | 'tools' | 'dashboard_overview' | 'releases' | 'licenses' | 'company_culture'>(() => getMappedPathId(window.location.pathname, {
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
  }, initialTab) as any);

  useEffect(() => {
    const applyUrlTab = () => {
      setActiveTab(getMappedPathId(window.location.pathname, {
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
      }, initialTab) as any);
    };
    applyUrlTab();
    window.addEventListener('popstate', applyUrlTab);
    return () => window.removeEventListener('popstate', applyUrlTab);
  }, [initialTab]);

  useEffect(() => {
    if (window.location.pathname === '/cms' || window.location.pathname.startsWith('/cms/')) {
      const tabSlugs: Record<string, string> = {
        dashboard_overview: 'tong-quan',
        stats: 'thong-ke',
        messages: 'tin-nhan',
        news: 'tin-tuc-su-kien',
        services: 'linh-vuc-hoat-dong',
        legal_services: 'dich-vu',
        team: 'doi-ngu',
        recruitment: 'tuyen-dung',
        tools: 'cong-cu',
        clients: 'quan-ly-danh-gia',
        users: 'nguoi-dung',
        offices: 'van-phong',
        releases: 'phien-ban',
        licenses: 'ban-quyen',
        contacts: 'cms-logo',
        brand: 'thuong-hieu',
        company_culture: 'van-hoa-doanh-nghiep',
        settings: 'cai-dat',
        profile: 'thong-tin-ca-nhan',
      };
      window.history.replaceState({}, '', `/cms/${tabSlugs[activeTab] || toRouteSlug(activeTab)}`);
    }
  }, [activeTab]);

  const [mobileCmsMenuOpen, setMobileCmsMenuOpen] = useState(false);
  const [messages, setMessages] = useState<any[]>([]);
  const [formMessages, setFormMessages] = useState<any[]>([]);
  const [activeMessageTab, setActiveMessageTab] = useState<'live' | 'form'>('live');
  const [stats, setStats] = useState<any>({ chartData: [], summary: { totalMessages: 0, unreadMessages: 0 } });
  const [statsRange, setStatsRange] = useState<'7d' | '14d' | '30d' | 'all'>('30d');
  const [websiteChartType, setWebsiteChartType] = useState<'area' | 'line' | 'bar'>('area');
  const [serviceChartMetric, setServiceChartMetric] = useState<'cases' | 'revenue' | 'conversion'>('cases');
  const rawChartData = stats?.chartData || [];
  const filteredChartData = React.useMemo(() => {
    if (!rawChartData.length) return [];
    if (statsRange === '7d') return rawChartData.slice(-7);
    if (statsRange === '14d') return rawChartData.slice(-14);
    if (statsRange === '30d') return rawChartData.slice(-30);
    return rawChartData;
  }, [rawChartData, statsRange]);
  const legalPerfData = stats?.legalServicesPerformance || [];
  const monthlyTrendData = stats?.monthlyServicesTrend || [];
  const [activeVisitorId, setActiveVisitorId] = useState<string | null>(null);
  const [visitorMessages, setVisitorMessages] = useState<any[]>([]);
  const [adminInput, setAdminInput] = useState('');
  const [adminSocket, setAdminSocket] = useState<any>(null);
  const visitorEndRef = React.useRef<HTMLDivElement>(null);
  const adminFileInputRef = React.useRef<HTMLInputElement>(null);
  const [isUploadingObj, setIsUploadingObj] = useState(false);
  const [darkMode, setDarkMode] = useState(() => document.documentElement.classList.contains('dark'));

  useEffect(() => {
    const handleGlobalThemeEvent = (e: any) => {
      if (e.detail && typeof e.detail.isDarkMode === "boolean") {
        if (e.detail.isDarkMode !== darkMode) {
          setDarkMode(e.detail.isDarkMode);
        }
      }
    };
    window.addEventListener("global-theme-changed", handleGlobalThemeEvent);
    return () => window.removeEventListener("global-theme-changed", handleGlobalThemeEvent);
  }, [darkMode]);

  const handleToggleDarkMode = (value: boolean) => {
    setDarkMode(value);
    if (value) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('lawfirm_theme_mode', 'dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('lawfirm_theme_mode', 'light');
      localStorage.setItem('theme', 'light');
    }
    window.dispatchEvent(new CustomEvent('global-theme-changed', { detail: { isDarkMode: value } }));
  };

  const [services, setServices] = useState<Service[]>([]);
  const [legalServices, setLegalServices] = useState<Service[]>([]);
  const [news, setNews] = useState<Service[]>([]);
  const [recruitment, setRecruitment] = useState<Recruitment[]>([]);
  const [recruitmentBenefits, setRecruitmentBenefits] = useState<RecruitmentBenefit[]>([]);
  const [recruitmentProcess, setRecruitmentProcess] = useState<RecruitmentProcessStep[]>([]);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [offices, setOffices] = useState<any[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [records, setRecords] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [editingLegalService, setEditingLegalService] = useState<Service | null>(null);
  const [editingNews, setEditingNews] = useState<Service | null>(null);
  const [editingRecruitment, setEditingRecruitment] = useState<Recruitment | null>(null);
  const [editingBenefit, setEditingBenefit] = useState<RecruitmentBenefit | null>(null);
  const [editingProcessStep, setEditingProcessStep] = useState<RecruitmentProcessStep | null>(null);
  const [recruitmentSubTab, setRecruitmentSubTab] = useState<'positions' | 'benefits' | 'process'>('positions');
  const [editingTeam, setEditingTeam] = useState<TeamMember | null>(null);
  const [editingOffice, setEditingOffice] = useState<any | null>(null);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [showPracticeDropdown, setShowPracticeDropdown] = useState(false);
  const [usersSubTab, setUsersSubTab] = useState<'list' | 'vertical' | 'horizontal'>('list');
  const [departmentPermissions, setDepartmentPermissions] = useState<any>(() => {
    const saved = localStorage.getItem('dept_permissions');
    if (saved) {
      try { return JSON.parse(saved); } catch { /* Keep the defaults for invalid saved data. */ }
    }
    return DEFAULT_DEPARTMENT_PERMISSIONS;
  });

  useEffect(() => {
    let cancelled = false;
    fetchApi('/api/department-permissions')
      .then(async response => {
        const payload = await response.json().catch(() => null);
        if (!response.ok || !payload?.success) return;
        if (!cancelled && payload.permissions) setDepartmentPermissions(payload.permissions);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const [legalForms, setLegalForms] = useState<any[]>([]);
  const [judgments, setJudgments] = useState<any[]>([]);
  const [precedents, setPrecedents] = useState<any[]>([]);
  const [testimonials, setTestimonials] = useState<any[]>([]);
  const [testimonialSourceFilter, setTestimonialSourceFilter] = useState<'all' | 'internal' | 'web'>('all');
  const [landPrices, setLandPrices] = useState<any[]>([]);
  const [subdivisionLimits, setSubdivisionLimits] = useState<any[]>([]);
  const [landDocuments, setLandDocuments] = useState<any[]>([]);
  const [isSavingLandDoc, setIsSavingLandDoc] = useState(false);
  const [editingLegalForm, setEditingLegalForm] = useState<any | null>(null);
  const [editingJudgment, setEditingJudgment] = useState<any | null>(null);
  const [editingPrecedent, setEditingPrecedent] = useState<any | null>(null);
  const [editingTestimonial, setEditingTestimonial] = useState<any | null>(null);
  const [editingLandPrice, setEditingLandPrice] = useState<any | null>(null);
  const [editingSubdivisionLimit, setEditingSubdivisionLimit] = useState<any | null>(null);
  const [toolsSubTab, setToolsSubTab] = useState<'forms' | 'judgments' | 'precedents' | 'land' | 'subdivision'>('forms');
  const [profileForm, setProfileForm] = useState({ name: '', password: '', phone: '', email: '', dob: '', gender: 'other', address: '' });
  const [isAdding, setIsAdding] = useState(false);
  const [legalServiceSearch, setLegalServiceSearch] = useState('');
  const [adminNewsFilter, setAdminNewsFilter] = useState<'ALL' | 'TIN_TUC_CHUNG' | 'LINH_VUC_HOAT_DONG' | 'DICH_VU_PHAP_LY' | 'CHUC_MUNG_SINH_NHAT' | 'HOAT_DONG_NOI_BO'>('ALL');
  const [adminNewsSubFilter, setAdminNewsSubFilter] = useState('ALL');
  const [confirmDialog, setConfirmDialog] = useState<{ isOpen: boolean; title: string; message: string; onConfirm: () => void } | null>(null);
  const [employeeCardUser, setEmployeeCardUser] = useState<User | null>(null);
  const [businessCardUser, setBusinessCardUser] = useState<User | null>(null);
  const [isUploadingEmployeeAvatar, setIsUploadingEmployeeAvatar] = useState(false);

  const [contactSettings, setContactSettings] = useState({
    hotline_consult: '', hotline_accounting: '', hotline_feedback: '', email: '',
    facebook_url: '', messenger_url: '', zalo_url: '', youtube_url: '', tiktok_url: '',
    instagram_url: '', twitter_url: '', linkedin_url: '', logo_url: OFFICIAL_BRAND_LOGO_URL,
    logo_cms_url: OFFICIAL_BRAND_LOGO_URL, logo_portal_url: OFFICIAL_BRAND_LOGO_URL,
    hero_image_url: 'https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?q=60&w=1280&auto=format&fit=crop',
    hero_image_opacity: 100, hero_subtitle: 'Công ty Luật TNHH Ánh Dương',
    hero_title_1: 'Vững Pháp Lý', hero_title_2: 'Sáng Tương Lai',
    hero_description: 'Kiến tạo giải pháp pháp lý toàn diện, đẳng cấp và tận tâm. Đối tác tin cậy cho sự thịnh vượng bền vững.',
    about_image_url: 'https://images.unsplash.com/photo-1556761175-5973dc0f32e7?q=60&w=800&auto=format&fit=crop',
    about_years_exp: '15+', about_years_label: 'NĂM KINH NGHIỆM VỮNG CHẮC',
    about_vision_title: '1. Tầm nhìn (Vision)', about_vision_text: '"Trở thành định chế pháp lý biểu tượng cho sự Tin cậy và Sáng tạo."',
    about_mission_title: '2. Sứ mệnh (Mission)', about_mission_text: '"Chiếu sáng lộ trình pháp lý - Bảo vệ giá trị thịnh vượng."',
  });
  const [cmsSubTab, setCmsSubTab] = useState<'logo' | 'hero' | 'about' | 'contact'>('logo');
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isSavingContacts, setIsSavingContacts] = useState(false);
  const [saveContactsSuccess, setSaveContactsSuccess] = useState<boolean | null>(null);
  const [imageUploadError, setImageUploadError] = useState('');

  const persistContactSettings = async (nextSettings: typeof contactSettings) => {
    try {
      const response = await fetchApi('/api/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(nextSettings) });
      if (!response.ok) return false;
      window.dispatchEvent(new Event('contact-settings-updated'));
      return true;
    } catch (error) {
      console.error('Failed to persist contact settings:', error);
      return false;
    }
  };

  const restoreDefaultCmsImage = async (fieldName: keyof typeof contactSettings, fallbackUrl: string) => {
    setImageUploadError('');
    const nextSettings = { ...contactSettings, [fieldName]: fallbackUrl };
    setContactSettings(nextSettings);
    const saved = await persistContactSettings(nextSettings);
    setSaveContactsSuccess(saved);
    if (saved) setTimeout(() => setSaveContactsSuccess(null), 2500);
  };

  const saveCmsLogoSettings = async () => {
    setIsSavingContacts(true);
    setSaveContactsSuccess(null);
    try {
      const saved = await persistContactSettings(contactSettings);
      setSaveContactsSuccess(saved);
      if (saved) setTimeout(() => setSaveContactsSuccess(null), 3000);
    } finally {
      setIsSavingContacts(false);
    }
  };

  const handleCmsFileUpload = async (event: React.ChangeEvent<HTMLInputElement>, fieldName: keyof typeof contactSettings) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImageUploadError('');
    if (!file.type.startsWith('image/') || file.size > 20 * 1024 * 1024) {
      setImageUploadError('Chỉ hỗ trợ tệp hình ảnh tối đa 20 MB.');
      event.target.value = '';
      return;
    }
    setIsUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const response = await fetchApi('/api/secure-upload', { method: 'POST', body: formData });
      if (!response.ok) throw new Error('Máy chủ từ chối tải ảnh.');
      const data = await response.json();
      const imageUrl = data.fileUrl || data.url || '';
      if (!imageUrl) throw new Error('Máy chủ không trả về đường dẫn ảnh.');
      if (fieldName === 'logo_url') localStorage.setItem('lawfirm_custom_logo', imageUrl);
      const nextSettings = { ...contactSettings, [fieldName]: imageUrl };
      setContactSettings(nextSettings);
      const saved = await persistContactSettings(nextSettings);
      setSaveContactsSuccess(saved);
      if (!saved) setImageUploadError('Ảnh đã tải lên nhưng chưa lưu được cấu hình. Vui lòng bấm Lưu tất cả cấu hình CMS.');
      else setTimeout(() => setSaveContactsSuccess(null), 3000);
    } catch (error) {
      console.error('Image upload error:', error);
      setImageUploadError(error instanceof Error ? error.message : 'Không thể tải ảnh lên. Vui lòng thử lại.');
    } finally {
      setIsUploadingImage(false);
      event.target.value = '';
    }
  };

  const [aiSettings, setAiSettings] = useState({ api_key: '', provider: 'gemini-2.5-flash', model: 'gemini-2.5-flash', temperature: '0.2', max_tokens: '2048', auto_summary: true, contract_ocr: true, legal_search: true, consultation_bot: true });
  const [aiApiKeyConfigured, setAiApiKeyConfigured] = useState(false);
  const [showAiKey, setShowAiKey] = useState(false);
  const [isSavingAiSettings, setIsSavingAiSettings] = useState(false);
  const [saveAiSuccess, setSaveAiSuccess] = useState<boolean | null>(null);
  const [saveAiError, setSaveAiError] = useState('');
  const [isTestingAiSettings, setIsTestingAiSettings] = useState(false);
  const [aiConnectionResult, setAiConnectionResult] = useState<{ success: boolean; message: string } | null>(null);
  const [isEditingTeamHeader, setIsEditingTeamHeader] = useState(false);
  const [isSavingTeamHeader, setIsSavingTeamHeader] = useState(false);
  const [teamHeaderSettings, setTeamHeaderSettings] = useState({ team_subtitle: 'Hội Đồng Luật Sư', team_title: 'Đội Ngũ **Luật Sư Cộng Sự** Cấp Cao', team_description: 'Hội tụ những chuyên gia luật học hàng đầu tốt nghiệp tại các trường đại học danh tiếng tại Pháp, Singapore, tận tâm và dạn dày kinh nghiệm lâm trận thực tế.' });

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const response = await fetchApi('/api/settings');
        if (!response.ok) return;
        const data = await response.json();
        if (!data) return;
        setContactSettings((current) => ({
          ...current,
          hotline_consult: data.hotline_consult || current.hotline_consult,
          hotline_accounting: data.hotline_accounting || current.hotline_accounting,
          hotline_feedback: data.hotline_feedback || current.hotline_feedback,
          email: data.email || current.email,
          facebook_url: data.facebook_url || '',
          messenger_url: data.messenger_url || '',
          zalo_url: data.zalo_url || '',
          youtube_url: data.youtube_url || '',
          tiktok_url: data.tiktok_url || '',
          instagram_url: data.instagram_url || '',
          twitter_url: data.twitter_url || '',
          linkedin_url: data.linkedin_url || '',
          ...normalizeContactLogoSettings(data),
          hero_image_url: data.hero_image_url || current.hero_image_url,
          hero_image_opacity: normalizeHeroImageOpacity(data.hero_image_opacity ?? current.hero_image_opacity),
          hero_subtitle: data.hero_subtitle || current.hero_subtitle,
          hero_title_1: data.hero_title_1 || current.hero_title_1,
          hero_title_2: data.hero_title_2 || current.hero_title_2,
          hero_description: data.hero_description || current.hero_description,
          about_image_url: data.about_image_url || current.about_image_url,
          about_years_exp: data.about_years_exp || current.about_years_exp,
          about_years_label: data.about_years_label || current.about_years_label,
          about_vision_title: data.about_vision_title || current.about_vision_title,
          about_vision_text: data.about_vision_text || current.about_vision_text,
          about_mission_title: data.about_mission_title || current.about_mission_title,
          about_mission_text: data.about_mission_text || current.about_mission_text,
        }));
        setAiSettings((current) => ({ ...current, api_key: '', provider: data.ai_provider || current.provider, model: data.ai_model || current.model, temperature: data.ai_temperature || current.temperature, max_tokens: data.ai_max_tokens || current.max_tokens, auto_summary: data.ai_auto_summary !== 'false', contract_ocr: data.ai_contract_ocr !== 'false', legal_search: data.ai_legal_search !== 'false', consultation_bot: data.ai_consultation_bot !== 'false' }));
        setAiApiKeyConfigured(Boolean(data.ai_api_key_configured));
        setTeamHeaderSettings((current) => ({ team_subtitle: data.team_subtitle || current.team_subtitle, team_title: data.team_title || current.team_title, team_description: data.team_description || current.team_description }));
      } catch (error) {
        console.error('Error fetching settings:', error);
      }
    };
    fetchSettings();
  }, [activeTab]);

  const handleSaveAiSettings = async () => {
    setIsSavingAiSettings(true);
    setSaveAiSuccess(null);
    try {
      const payload = { ai_api_key: aiSettings.api_key, ai_provider: aiSettings.provider, ai_model: aiSettings.model, ai_temperature: aiSettings.temperature, ai_max_tokens: aiSettings.max_tokens, ai_auto_summary: String(aiSettings.auto_summary), ai_contract_ocr: String(aiSettings.contract_ocr), ai_legal_search: String(aiSettings.legal_search), ai_consultation_bot: String(aiSettings.consultation_bot) };
      const response = await fetchApi('/api/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      if (response.ok) {
        const result = await response.json().catch(() => ({}));
        setAiApiKeyConfigured(Boolean(result.ai_api_key_configured || aiApiKeyConfigured || aiSettings.api_key.trim()));
        setAiSettings((current) => ({ ...current, api_key: '' }));
        setSaveAiSuccess(true);
        setTimeout(() => setSaveAiSuccess(null), 3500);
      } else {
        const errorData = await response.json().catch(() => ({}));
        setSaveAiError(errorData.error || `Máy chủ từ chối lưu cấu hình (HTTP ${response.status}).`);
        setSaveAiSuccess(false);
      }
    } catch (error: any) {
      setSaveAiError(error.message || 'Không thể kết nối máy chủ để lưu cấu hình.');
      setSaveAiSuccess(false);
    } finally {
      setIsSavingAiSettings(false);
    }
  };

  const handleTestAiConnection = async () => {
    setIsTestingAiSettings(true);
    setAiConnectionResult(null);
    try {
      const response = await fetchApi("/api/ai/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: "Reply with exactly: AI connection test successful." })
      });
      const data = await response.json().catch(() => ({}));
      const success = response.ok && typeof data.text === "string" && data.text.trim().length > 0;
      setAiConnectionResult({
        success,
        message: success
          ? `AI hoạt động thực tế${data.providerUsed ? ` qua ${data.providerUsed}` : ""}.`
          : data.error || data.message || "AI chưa trả nội dung. Hãy kiểm tra API key, model và trạng thái gateway."
      });
    } catch (error: any) {
      setAiConnectionResult({ success: false, message: error.message || "Không kết nối được AI Gateway." });
    } finally {
      setIsTestingAiSettings(false);
    }
  };

  const handleSaveTeamHeader = async () => {
    setIsSavingTeamHeader(true);
    try {
      const res = await fetchApi('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          team_subtitle: teamHeaderSettings.team_subtitle,
          team_title: teamHeaderSettings.team_title,
          team_description: teamHeaderSettings.team_description
        })
      });
      if (res.ok) {
        setIsEditingTeamHeader(false);
        alert('Lưu tiêu đề Hội đồng luật sư thành công!');
        window.dispatchEvent(new Event('contact-settings-updated'));
      } else {
        alert('Có lỗi xảy ra khi lưu tiêu đề.');
      }
    } catch (err) {
      console.error(err);
      alert('Có lỗi xảy ra khi kết nối server.');
    } finally {
      setIsSavingTeamHeader(false);
    }
  };
  
  // Settings state
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [language, setLanguage] = useState('vi');
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const profileAvatarRef = React.useRef<HTMLInputElement>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  const handleProfileAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    
    try {
      setIsUploadingAvatar(true);
      const formData = new FormData();
      formData.append('image', file);
      
      const uploadRes = await fetchApi('/api/upload', { method: 'POST', body: formData }); const uploadData = await uploadRes.json();
      if (uploadRes.ok && uploadData.imageUrl) {
        // Update user avatar in db
        const saveRes = await fetchApi(`/api/users/${user.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ avatar: uploadData.imageUrl })
        });
        
        if (saveRes.ok) {
           // update global user
           if (onUpdateUser) {
             const meRes = await fetchApi('/api/me'); if (meRes.ok) { const meData = await meRes.json();
               if (meData.user) {
                 onUpdateUser(meData.user);
               }
             }
           }
           alert('Cập nhật ảnh đại diện thành công!');
        } else {
           throw new Error('Lỗi cập nhật CSDL');
        }
      } else {
        throw new Error('Lỗi tải ảnh');
      }
    } catch(err: any) {
      console.error(err);
      alert('Đã có lỗi xảy ra: ' + err.message);
    } finally {
      setIsUploadingAvatar(false);
    }
  };
  
  // Security functionality states
  const [twoFactorAuth, setTwoFactorAuth] = useState(false);
  const [loginAlerts, setLoginAlerts] = useState(true);
  const [autoLogout, setAutoLogout] = useState('30');
  const [showReminder, setShowReminder] = useState(false);

  useEffect(() => {
    if (stats?.summary?.unreadMessages > 0) {
      setShowReminder(true);
      const hideTimeout = setTimeout(() => setShowReminder(false), 5000);

      const interval = setInterval(() => {
        setShowReminder(true);
        setTimeout(() => setShowReminder(false), 5000); 
      }, 30000); 
      return () => {
        clearInterval(interval);
        clearTimeout(hideTimeout);
      };
    }
  }, [stats?.summary?.unreadMessages]);

  useEffect(() => {
    fetchData();
    
    // Connect Admin socket
    let s: any = null;
    try {
      s = io();
      setAdminSocket(s);
      s.on('connect', () => s.emit('join_admin'));
      s.on('receive_message', (msg: any) => {
        // If it's a new message, refresh thread list
        fetchData();
        setVisitorMessages(prev => {
          const exists = prev.find(m => m.created_at === msg.created_at && m.content === msg.content);
          if (exists) return prev;
          return [...prev, msg];
        });
      });
      s.on('messages_read', () => fetchData());
      s.on('cms_updated', () => fetchData());
      s.on('users_updated', () => fetchData());
      s.on('settings_updated', () => {
        fetchData();
        window.dispatchEvent(new CustomEvent("contact-settings-updated"));
      });
      s.on('permissions_updated', () => {
        fetchData();
        fetchApi('/api/permissions/me').then(res => res.json()).then(setMyPermissions).catch(() => {});
      });
      s.on('legal_docs_updated', () => fetchData());
      
    } catch(e) {}
    
    return () => { 
      if (s) s.disconnect(); 
    };
  }, []); // Remove user from here, and don't re-run fetchData endlessly

  useEffect(() => {
    if (user) {
      setProfileForm({ 
        name: user.name || '', 
        password: '',
        phone: user.phone || '',
        email: user.email || '',
        dob: user.dob || '',
        gender: user.gender || 'other',
        address: user.address || ''
      });
    }
  }, [user]);

  const [myPermissions, setMyPermissions] = useState<any>(null);

  useEffect(() => {
    fetchApi('/api/permissions/me').then(async (res) => {
      try {
        const data = await res.json();
        setMyPermissions(data || {});
      } catch {
        setMyPermissions({});
      }
    }).catch(() => {
      setMyPermissions({});
    });
  }, []);

  const normalizedRole = mapRoleToDb(String(user?.role || ''));
  const isSystemAdminOrDirector = ['admin', 'director', 'deputyDirector'].includes(normalizedRole);
  const canManageReleases = ['admin', 'director'].includes(normalizedRole);
  const canManageLicenses = ['admin', 'director'].includes(normalizedRole);
  const canManageCompanyCulture = ['admin', 'director'].includes(normalizedRole);
    const canManageBrandIdentity = ['admin', 'director'].includes(normalizedRole);
  const canManageUsers = isSystemAdminOrDirector || Boolean(myPermissions?.manageUsers) || ['admin', 'director', 'deputyDirector', 'manager', 'head_of_department', 'controller'].includes(normalizedRole);
  const canCreateUserAccounts = isSystemAdminOrDirector || Boolean(myPermissions?.createUserAccounts) || normalizedRole === 'hr_admin';
  const canAccessUserWorkspace = canManageUsers || canCreateUserAccounts;
  const createOnlyUserAccounts = canCreateUserAccounts && !canManageUsers;
  const canEditContent = isSystemAdminOrDirector || Boolean(myPermissions?.manageWeb) || ['admin', 'director', 'deputyDirector', 'manager', 'head_of_department', 'controller', 'editor'].includes(normalizedRole);

  // Users without edit content access will only have access to allowed tabs
  useEffect(() => {
    if (!canEditContent && canAccessUserWorkspace && !['users', 'settings', 'profile', 'contacts', 'licenses'].includes(activeTab)) {
      setActiveTab('users');
    } else if (!canEditContent && !canAccessUserWorkspace && activeTab !== 'profile') {
      setActiveTab('profile');
    }
  }, [canEditContent, canAccessUserWorkspace, activeTab]);


  const fetchThreadMessages = async (vid: string) => {
     try {
       const res = await fetchApi(`/api/live-messages/${vid}`);
       if (res.ok) {
         setVisitorMessages(await res.json());
       }
     } catch(e) {}
  };

  useEffect(() => {
    if (activeVisitorId) {
      fetchThreadMessages(activeVisitorId);
      visitorEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeVisitorId]);

  useEffect(() => {
    if (visitorMessages.length > 0) {
      visitorEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [visitorMessages]);

  const sendAdminMessage = () => {
    if ((!adminInput.trim() && !adminFileInputRef.current?.files?.[0]) || !adminSocket || !activeVisitorId) return;
    
    const msg = {
      visitorId: activeVisitorId,
      senderType: 'admin',
      content: adminInput
    };
    adminSocket.emit('send_message', msg);
    setAdminInput('');
  };

  const handleAdminFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !adminSocket || !activeVisitorId) return;
    
    setIsUploadingObj(true);
    const formData = new FormData();
    formData.append('file', file);
    try {
            const res = await fetchApi('/api/secure-upload', { method: 'POST', body: formData });
      const data = await res.json();
      adminSocket.emit('send_message', {
        visitorId: activeVisitorId, senderType: 'admin', content: '', fileUrl: data.url, fileName: data.name
      });
    } catch(err) {
      alert("Lỗi tải file");
    } finally {
      setIsUploadingObj(false);
      if (adminFileInputRef.current) adminFileInputRef.current.value = '';
    }
  };

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const t = Date.now();
      const responses = await Promise.all([
        fetchApi(`/api/services?t=${t}`),
        fetchApi(`/api/legal-services?t=${t}`),
        fetchApi(`/api/news?t=${t}`),
        fetchApi(`/api/recruitment?t=${t}`),
        fetchApi(`/api/team?t=${t}`),
        fetchApi(`/api/recruitment-benefits?t=${t}`),
        fetchApi(`/api/recruitment-process?t=${t}`),
        fetchApi(`/api/offices?t=${t}`),
        fetchApi(`/api/cms/legal-forms?t=${t}`),
        fetchApi(`/api/cms/judgments?t=${t}`),
        fetchApi(`/api/cms/precedents?t=${t}`),
        fetchApi(`/api/cms/testimonials?t=${t}`),
        fetchApi(`/api/cms/land-prices?t=${t}`),
        fetchApi(`/api/cms/subdivision-limits?t=${t}`),
        fetchApi(`/api/cms/land-documents?t=${t}`)
      ]);

      for (const res of responses) {
        if (!res.ok) {
           console.error("fetchData error on", res.url, await res.text());
        }
      }

      if (responses[0].ok) setServices(await responses[0].json());
      if (responses[1].ok) setLegalServices(await responses[1].json());
      if (responses[2].ok) setNews(await responses[2].json());
      if (responses[3].ok) setRecruitment(await responses[3].json());
      if (responses[4].ok) setTeam(await responses[4].json());
      if (responses[5] && responses[5].ok) setRecruitmentBenefits(await responses[5].json());
      if (responses[6] && responses[6].ok) setRecruitmentProcess(await responses[6].json());
      
      // Fetch office branches dynamically from Firestore as requested
      try {
        const firestoreBranches = await fetchBranches();
        if (firestoreBranches && firestoreBranches.length > 0) {
          setOffices(firestoreBranches);
        } else if (responses[7] && responses[7].ok) {
          setOffices(await responses[7].json());
        }
      } catch (e) {
        console.error("Error fetching branches from Firestore in AdminDashboard:", e);
        if (responses[7] && responses[7].ok) {
          setOffices(await responses[7].json());
        }
      }

      if (responses[8] && responses[8].ok) setLegalForms(await responses[8].json());
      if (responses[9] && responses[9].ok) setJudgments(await responses[9].json());
      if (responses[10] && responses[10].ok) setPrecedents(await responses[10].json());
      if (responses[11] && responses[11].ok) setTestimonials(await responses[11].json());
      if (responses[12] && responses[12].ok) setLandPrices(await responses[12].json());
      if (responses[13] && responses[13].ok) setSubdivisionLimits(await responses[13].json());
      if (responses[14] && responses[14].ok) {
        const docRes = await responses[14].json();
        setLandDocuments(docRes.data || []);
      }
      
      if (canManageUsers) {
        const usersRes = await fetchApi(`/api/users?t=${t}`);
        if (usersRes.ok) {
          const data = await usersRes.json();
          setUsers(Array.isArray(data) ? data : []);
        } else {
          console.error('Failed to fetch users:', await usersRes.text());
          setUsers([]);
        }
      } else {
        setUsers([]);
      }

      // Fetch messages and stats
      try {
        const msgsRes = await fetchApi(`/api/live-threads?t=${t}`);
        if (msgsRes.ok) setMessages(await msgsRes.json());
        
        const formMsgsRes = await fetchApi(`/api/messages?t=${t}`);
        if (formMsgsRes.ok) setFormMessages(await formMsgsRes.json());

        const statsRes = await fetchApi(`/api/stats?t=${t}`);
        if (statsRes.ok) setStats(await statsRes.json());

        const recordsRes = await fetchApi(`/api/erp-records?t=${t}`);
        if (recordsRes.ok) {
          const recordsData = await recordsRes.json();
          setRecords(Array.isArray(recordsData) ? recordsData : []);
        }

        const eventsRes = await fetchApi(`/api/events?t=${t}`);
        if (eventsRes.ok) {
          const eventsData = await eventsRes.json();
          setEvents(Array.isArray(eventsData) ? eventsData : []);
        }
      } catch(e) {}

    } catch (error) {
      console.error('Failed to fetch data', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    try {
      const res = await fetchApi(`/api/users/${user.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: user.username,
          name: profileForm.name,
          role: user.role,
          phone: profileForm.phone,
          email: profileForm.email,
          dob: profileForm.dob,
          gender: profileForm.gender,
          address: profileForm.address,
          password: profileForm.password || undefined
        }),
      });
      
      if (!res.ok) {
        let msg = 'Failed to update profile';
        try {
          const data = await res.json();
          msg = data.error || data.message || msg;
        } catch(e) {}
        throw new Error(msg);
      }

      if (onUpdateUser) {
        const meRes = await fetchApi('/api/me'); if (meRes.ok) { const meData = await meRes.json();
          if (meData.user) {
             onUpdateUser(meData.user);
          }
        }
      }
      alert('Cập nhật thông tin thành công!');
    } catch (error: any) {
      console.error('Failed to update profile', error);
      alert(error.message);
    }
  };

  const handleDeleteOwnAccount = async () => {
    if (!window.confirm("Xác nhận xóa tài khoản và dữ liệu cá nhân của bạn? Hành động này không thể hoàn tác.")) return;
    if (!window.confirm("Hành động cuối cùng: tài khoản sẽ bị xóa và bạn sẽ tự động đăng xuất.")) return;

    try {
      const response = await fetchApi("/api/users/me", { method: "DELETE" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.success !== true) {
        throw new Error(data.error || data.message || "Không thể xóa tài khoản.");
      }
      try {
        await fetchApi("/api/auth/logout", { method: "POST" });
      } catch {}
      try {
        localStorage.removeItem("token");
        localStorage.removeItem("current_user");
      } catch {}
      alert("Tài khoản của bạn đã được xóa.");
      window.location.href = "/";
    } catch (error: any) {
      console.error("Failed to delete own account:", error);
      alert(error?.message || "Không thể xóa tài khoản.");
    }
  };

  const generateStaffCode = (title: string, userIndex: number) => {
    if (!title) return `NV${String(userIndex).padStart(3, '0')}`;
    const words = title.trim().split(/\s+/);
    let prefix = '';
    if (words.length === 1) {
      prefix = words[0].substring(0, 2).toUpperCase();
    } else {
      prefix = words.map(w => w[0].toUpperCase()).join('');
    }
    prefix = prefix.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/Đ/g, 'D');
    return `${prefix}${String(userIndex).padStart(3, '0')}`;
  };

      const handleEmployeeAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const input = e.currentTarget;
        const file = input.files?.[0];
        input.value = '';
        if (!file || !editingUser) return;
        if (!file.type.startsWith('image/')) {
          alert('Vui lòng chọn tệp ảnh.');
          return;
        }
        if (file.size > 5 * 1024 * 1024) {
          alert('Ảnh đại diện tối đa 5 MB.');
          return;
        }

        setIsUploadingEmployeeAvatar(true);
        try {
          const formData = new FormData();
          formData.append('image', file);
          const response = await fetchApi('/api/upload', { method: 'POST', body: formData });
          const result = await response.json();
          if (!response.ok || !result.imageUrl) throw new Error(result.error || 'Không thể tải ảnh lên.');
          setEditingUser(current => current ? { ...current, avatar: result.imageUrl } : current);
        } catch (error: any) {
          alert(error.message || 'Không thể tải ảnh lên.');
        } finally {
          setIsUploadingEmployeeAvatar(false);
        }
      };

      const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;

    const payload: any = { ...editingUser };
    if (createOnlyUserAccounts) {
      const allowedRoles = ['lawyer', 'specialist', 'legal_associate', 'trainee_lawyer', 'legal_intern', 'consultant', 'user'];
      if (payload.id) {
        alert('Tài khoản hành chính nhân sự chỉ được tạo mới, không được sửa quyền quản trị hoặc cấp phép admin.');
        return;
      }
      if (!allowedRoles.includes(String(payload.role || '').toLowerCase())) {
        alert('Hành chính nhân sự chỉ được tạo tài khoản nhân viên theo danh sách cho phép.');
        return;
      }
      delete payload.salary;
      delete payload.bonus;
      delete payload.rolePermissions;
      delete payload.manager_id;
    }

    const method = editingUser.id ? 'PUT' : 'POST';
    const url = editingUser.id ? `/api/users/${editingUser.id}` : '/api/users';

    try {
      const res = await fetchApi(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      
      if (!res.ok) {
        let msg = 'Failed to save user';
        try {
          const data = await res.json();
          msg = data.error || data.message || msg;
        } catch(e) {}
        throw new Error(msg);
      }

      await fetchData();
      setEditingUser(null);
      setIsAdding(false);
    } catch (error: any) {
      console.error('Failed to save user', error);
      alert(error.message);
    }
  };

  const handleResetUserAccount = async (id: number) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Khôi phục tài khoản',
      message: 'Bạn có chắc chắn muốn đặt lại thông tin đăng nhập và xoá liên kết thiết bị? Mật khẩu tạm thời mới chỉ hiển thị một lần.',
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          const res = await fetchApi(`/api/users/${id}/reset_account`, { method: 'POST' });
          if (!res.ok) {
            let msg = 'Failed to reset user account';
            try {
              const data = await res.json();
              msg = data.error || data.message || msg;
            } catch(e) {}
            throw new Error(msg);
          }
          const data = await res.json();
          if (typeof data.temporaryPassword !== 'string' || !data.temporaryPassword) {
            throw new Error('Máy chủ không trả về mật khẩu tạm thời. Hãy đặt lại tài khoản lần nữa.');
          }
          alert(`Đặt lại tài khoản thành công. Hãy gửi mật khẩu tạm thời an toàn cho người dùng và khuyến nghị đổi ngay:\n\n${data.temporaryPassword}`);
          fetchData();
        } catch (error: any) {
          console.error('Failed to reset user account', error);
          alert('Khôi phục thất bại: ' + (error.message || error));
        }
      }
    });
  };

  const handleDeleteUser = async (id: number) => {
    if (id === user?.id) {
      alert('Bạn không thể xóa tài khoản của chính mình.');
      return;
    }
    const targetUser = users.find(u => u.id === id);
    if (isAdminAccount(targetUser)) {
      alert('Không thể xóa tài khoản quản trị viên.');
      return;
    }
    setConfirmDialog({
      isOpen: true,
      title: 'Xóa người dùng',
      message: 'Bạn có chắc chắn muốn xóa người dùng này? Hành động này không thể hoàn tác.',
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          setUsers(prev => prev.filter(item => item.id !== id));
          const res = await fetchApi(`/api/users/${id}`, { method: 'DELETE' });
          if (!res.ok) throw new Error(await res.text());
          fetchData();
        } catch (error: any) {
          console.error('Failed to delete user', error);
          alert('Xoá thất bại: ' + (error.message || error));
          fetchData();
        }
      }
    }); return;
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingService) return;

    const method = editingService.id ? 'PUT' : 'POST';
    const url = editingService.id ? `/api/services/${editingService.id}` : '/api/services';

    try {
      const res = await fetchApi(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingService),
      });
      if (!res.ok) {
        throw new Error(await res.text());
      }
      fetchData();
      setEditingService(null);
      setIsAdding(false);
    } catch (error) {
      console.error('Failed to save service', error);
      alert('Lỗi: ' + error);
    }
  };

  const handleDeleteService = async (id: number) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Xóa dịch vụ',
      message: 'Bạn có chắc chắn muốn xóa dịch vụ này? Hành động này không thể hoàn tác.',
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          setServices(prev => prev.filter(item => item.id !== id));
          const res = await fetchApi(`/api/services/${id}`, { method: 'DELETE' });
          if (!res.ok) throw new Error(await res.text());
          fetchData();
        } catch (error: any) {
          console.error('Failed to delete', error);
          alert('Xoá thất bại: ' + (error.message || error));
          fetchData();
        }
      }
    });
  };

  const handleSaveLegalService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLegalService) return;

    const method = editingLegalService.id ? 'PUT' : 'POST';
    const url = editingLegalService.id ? `/api/legal-services/${editingLegalService.id}` : '/api/legal-services';

    try {
      const res = await fetchApi(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingLegalService),
      });
      if (!res.ok) throw new Error(await res.text());
      fetchData();
      setEditingLegalService(null);
      setIsAdding(false);
    } catch (error: any) {
      console.error('Failed to save legal service', error);
      alert('Lưu thất bại: ' + (error.message || error));
    }
  };

  const handleDeleteLegalService = async (id: number) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Xóa dịch vụ pháp lý',
      message: 'Bạn có chắc chắn muốn xóa dịch vụ pháp lý này? Hành động này không thể hoàn tác.',
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          setLegalServices(prev => prev.filter(item => item.id !== id));
          const res = await fetchApi(`/api/legal-services/${id}`, { method: 'DELETE' });
          if (!res.ok) throw new Error(await res.text());
          fetchData();
        } catch (error: any) {
          console.error('Failed to delete legal service', error);
          alert('Xoá thất bại: ' + (error.message || error));
          fetchData();
        }
      }
    });
  };

  const handleSaveNews = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingNews) return;

    const method = editingNews.id ? 'PUT' : 'POST';
    const url = editingNews.id ? `/api/news/${editingNews.id}` : '/api/news';

    try {
      const res = await fetchApi(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingNews),
      });
      if (!res.ok) throw new Error(await res.text());
      fetchData();
      setEditingNews(null);
      setIsAdding(false);
      window.dispatchEvent(new Event('news-updated'));
    } catch (error: any) {
      console.error('Failed to save news', error);
      alert('Lưu thất bại: ' + (error.message || error));
    }
  };

  const handleDeleteNews = async (id: number) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Xóa bài viết',
      message: 'Bạn có chắc chắn muốn xóa bài viết này? Hành động này không thể hoàn tác.',
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          setNews(prev => prev.filter(item => item.id !== id));
          const res = await fetchApi(`/api/news/${id}`, { method: 'DELETE' });
          if (!res.ok) throw new Error(await res.text());
          fetchData();
          window.dispatchEvent(new Event('news-updated'));
        } catch (error: any) {
          console.error('Failed to delete news', error);
          alert('Xoá thất bại: ' + (error.message || error));
          fetchData();
        }
      }
    });
  };

  const handleSaveRecruitment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecruitment) return;

    const method = editingRecruitment.id ? 'PUT' : 'POST';
    const url = editingRecruitment.id ? `/api/recruitment/${editingRecruitment.id}` : '/api/recruitment';

    try {
      const res = await fetchApi(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingRecruitment),
      });
      
      if (!res.ok) throw new Error(await res.text());

      fetchData();
      setEditingRecruitment(null);
      setIsAdding(false);
    } catch (error: any) {
      console.error('Failed to save recruitment', error);
      alert('Lưu thất bại: ' + (error.message || error));
    }
  };

  const handleDeleteRecruitment = async (id: number) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Xóa tin tuyển dụng',
      message: 'Bạn có chắc chắn muốn xóa tin tuyển dụng này? Hành động này không thể hoàn tác.',
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          setRecruitment(prev => prev.filter(item => item.id !== id));
          const res = await fetchApi(`/api/recruitment/${id}`, { method: 'DELETE' });
          if (!res.ok) throw new Error(await res.text());
          fetchData();
        } catch (error: any) {
          console.error('Failed to delete', error);
          alert('Xoá thất bại: ' + (error.message || error));
          fetchData();
        }
      }
    });
  };

  const handleRecruitmentFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingRecruitment) return;

    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetchApi('/api/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await response.json();
      if (data.success) {
        setEditingRecruitment({ 
          ...editingRecruitment, 
          file_url: data.fileUrl,
          file_name: file.name
        });
      } else {
        alert(`Tải file thất bại: ${data.message}`);
      }
    } catch (error) {
      console.error('Upload error', error);
      alert('Lỗi kết nối khi tải file');
    }
  };

  const handleSaveBenefit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBenefit) return;

    const method = editingBenefit.id ? 'PUT' : 'POST';
    const url = editingBenefit.id ? `/api/recruitment-benefits/${editingBenefit.id}` : '/api/recruitment-benefits';

    try {
      const res = await fetchApi(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingBenefit),
      });
      if (!res.ok) throw new Error(await res.text());
      fetchData();
      setEditingBenefit(null);
      setIsAdding(false);
    } catch (error: any) {
      console.error('Failed to save benefit', error);
      alert('Lưu thất bại: ' + (error.message || error));
    }
  };

  const handleDeleteBenefit = async (id: number) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Xóa quyền lợi',
      message: 'Bạn có chắc chắn muốn xóa quyền lợi này? Hành động này không thể hoàn tác.',
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          const res = await fetchApi(`/api/recruitment-benefits/${id}`, { method: 'DELETE' });
          if (!res.ok) throw new Error(await res.text());
          fetchData();
        } catch (error: any) {
          console.error('Failed to delete benefit', error);
          alert('Xoá thất bại: ' + (error.message || error));
        }
      }
    });
  };

  // ==================== LEGAL TOOLS & TESTIMONIALS CRUD HANDLERS ====================
  const handleSaveLegalForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLegalForm) return;

    const method = editingLegalForm.id ? 'PUT' : 'POST';
    const url = editingLegalForm.id ? `/api/cms/legal-forms/${editingLegalForm.id}` : '/api/cms/legal-forms';

    try {
      const res = await fetchApi(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingLegalForm),
      });
      if (!res.ok) throw new Error(await res.text());
      fetchData();
      setEditingLegalForm(null);
      setIsAdding(false);
    } catch (error: any) {
      console.error('Failed to save legal form', error);
      alert('Lưu biểu mẫu thất bại: ' + (error.message || error));
    }
  };

  const handleDeleteLegalForm = async (id: number) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Xóa biểu mẫu pháp lý',
      message: 'Bạn có chắc chắn muốn xóa biểu mẫu pháp lý này? Hành động này không thể hoàn tác.',
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          const res = await fetchApi(`/api/cms/legal-forms/${id}`, { method: 'DELETE' });
          if (!res.ok) throw new Error(await res.text());
          fetchData();
        } catch (error: any) {
          console.error('Failed to delete legal form', error);
          alert('Xoá thất bại: ' + (error.message || error));
        }
      }
    });
  };

  const handleSaveJudgment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingJudgment) return;

    const method = editingJudgment.id ? 'PUT' : 'POST';
    const url = editingJudgment.id ? `/api/cms/judgments/${editingJudgment.id}` : '/api/cms/judgments';

    try {
      const res = await fetchApi(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingJudgment),
      });
      if (!res.ok) throw new Error(await res.text());
      fetchData();
      setEditingJudgment(null);
      setIsAdding(false);
    } catch (error: any) {
      console.error('Failed to save judgment', error);
      alert('Lưu bản án thất bại: ' + (error.message || error));
    }
  };

  const handleDeleteJudgment = async (id: number) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Xóa bản án công bố',
      message: 'Bạn có chắc chắn muốn xóa bản án công bố này? Hành động này không thể hoàn tác.',
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          const res = await fetchApi(`/api/cms/judgments/${id}`, { method: 'DELETE' });
          if (!res.ok) throw new Error(await res.text());
          fetchData();
        } catch (error: any) {
          console.error('Failed to delete judgment', error);
          alert('Xoá thất bại: ' + (error.message || error));
        }
      }
    });
  };

  const handleSavePrecedent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPrecedent) return;

    const method = editingPrecedent.id ? 'PUT' : 'POST';
    const url = editingPrecedent.id ? `/api/cms/precedents/${editingPrecedent.id}` : '/api/cms/precedents';

    try {
      const res = await fetchApi(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...editingPrecedent,
          approved_date: editingPrecedent.approvedDate || editingPrecedent.approved_date,
          law_issue: editingPrecedent.lawIssue || editingPrecedent.law_issue
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      fetchData();
      setEditingPrecedent(null);
      setIsAdding(false);
    } catch (error: any) {
      console.error('Failed to save precedent', error);
      alert('Lưu án lệ thất bại: ' + (error.message || error));
    }
  };

  const handleDeletePrecedent = async (id: number) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Xóa án lệ tối cao',
      message: 'Bạn có chắc chắn muốn xóa án lệ này? Hành động này không thể hoàn tác.',
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          const res = await fetchApi(`/api/cms/precedents/${id}`, { method: 'DELETE' });
          if (!res.ok) throw new Error(await res.text());
          fetchData();
        } catch (error: any) {
          console.error('Failed to delete precedent', error);
          alert('Xoá thất bại: ' + (error.message || error));
        }
      }
    });
  };

  const handleSaveTestimonial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTestimonial) return;

    const method = editingTestimonial.id ? 'PUT' : 'POST';
    const url = editingTestimonial.id ? `/api/cms/testimonials/${editingTestimonial.id}` : '/api/cms/testimonials';

    try {
      const res = await fetchApi(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingTestimonial),
      });
      if (!res.ok) throw new Error(await res.text());
      fetchData();
      setEditingTestimonial(null);
      setIsAdding(false);
    } catch (error: any) {
      console.error('Failed to save testimonial', error);
      alert('Lưu đánh giá thất bại: ' + (error.message || error));
    }
  };

  const handleModerateTestimonial = async (testimonial: any, approved: boolean) => {
    try {
      const res = await fetchApi(`/api/cms/testimonials/${testimonial.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...testimonial, is_approved: approved })
      });
      if (!res.ok) throw new Error(await res.text());
      fetchData();
    } catch (error: any) {
      alert('Không thể cập nhật trạng thái đánh giá: ' + (error.message || error));
    }
  };

  const handleDeleteTestimonial = async (id: number) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Xóa đánh giá / chia sẻ',
      message: 'Bạn có chắc chắn muốn xóa đánh giá này? Hành động này không thể hoàn tác.',
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          const res = await fetchApi(`/api/cms/testimonials/${id}`, { method: 'DELETE' });
          if (!res.ok) throw new Error(await res.text());
          fetchData();
        } catch (error: any) {
          console.error('Failed to delete testimonial', error);
          alert('Xoá thất bại: ' + (error.message || error));
        }
      }
    });
  };

  const handleSaveLandPrice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLandPrice) return;

    const method = editingLandPrice.id ? 'PUT' : 'POST';
    const url = editingLandPrice.id ? `/api/cms/land-prices/${editingLandPrice.id}` : '/api/cms/land-prices';

    try {
      const res = await fetchApi(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingLandPrice),
      });
      if (!res.ok) throw new Error(await res.text());
      fetchData();
      setEditingLandPrice(null);
      setIsAdding(false);
    } catch (error: any) {
      console.error('Failed to save land price', error);
      alert('Lưu bảng giá đất thất bại: ' + (error.message || error));
    }
  };

  const handleDeleteLandPrice = async (id: number) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Xóa bảng giá đất',
      message: 'Bạn có chắc chắn muốn xóa bản ghi giá đất này? Hành động này không thể hoàn tác.',
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          const res = await fetchApi(`/api/cms/land-prices/${id}`, { method: 'DELETE' });
          if (!res.ok) throw new Error(await res.text());
          fetchData();
        } catch (error: any) {
          console.error('Failed to delete land price', error);
          alert('Xóa thất bại: ' + (error.message || error));
        }
      }
    });
  };

  const [isScanningLand, setIsScanningLand] = useState(false);
  const [isScanningSubdivision, setIsScanningSubdivision] = useState(false);

  const handleScanLandPrices = async (provinceName: string, file: File | null, rawText: string) => {
    if (!provinceName) {
      alert("Vui lòng chọn hoặc nhập Tỉnh / Thành phố");
      return;
    }
    if (!file && !rawText.trim()) {
      alert("Vui lòng tải tệp tin văn bản hoặc dán nội dung quy định");
      return;
    }

    setIsScanningLand(true);
    const formData = new FormData();
    formData.append("province_name", provinceName);
    if (file) {
      formData.append("file", file);
    } else {
      formData.append("text", rawText);
    }

    try {
      const res = await fetchApi("/api/cms/scan-land-prices", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (res.ok) {
        alert("Quét AI thành công! Các bản ghi giá đất đã được phân tích và lưu vào cơ sở dữ liệu.");
        fetchData();
      } else {
        alert(`Có lỗi khi quét: ${data.error || "Vui lòng thử lại."}`);
      }
    } catch (err: any) {
      console.error(err);
      alert("Lỗi kết nối khi gọi API quét bảng giá đất.");
    } finally {
      setIsScanningLand(false);
    }
  };

  const handleScanSubdivisionLimits = async (provinceName: string, file: File | null, rawText: string) => {
    if (!provinceName) {
      alert("Vui lòng chọn hoặc nhập Tỉnh / Thành phố");
      return;
    }
    if (!file && !rawText.trim()) {
      alert("Vui lòng tải tệp tin văn bản hoặc dán nội dung quy định");
      return;
    }

    setIsScanningSubdivision(true);
    const formData = new FormData();
    formData.append("province_name", provinceName);
    if (file) {
      formData.append("file", file);
    } else {
      formData.append("text", rawText);
    }

    try {
      const res = await fetchApi("/api/cms/scan-subdivision-limits", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (res.ok) {
        alert("Quét AI thành công! Quy định diện tích tách thửa và đất ở đã được lưu vào cơ sở dữ liệu.");
        fetchData();
      } else {
        alert(`Có lỗi khi quét: ${data.error || "Vui lòng thử lại."}`);
      }
    } catch (err: any) {
      console.error(err);
      alert("Lỗi kết nối khi gọi API quét hạn mức tách thửa.");
    } finally {
      setIsScanningSubdivision(false);
    }
  };

  const handleSaveLandDocument = async (provinceName: string, file: File | null, rawText: string, docType: 'price' | 'subdivision') => {
    if (!provinceName) {
      alert("Vui lòng chọn hoặc nhập Tỉnh / Thành phố");
      return;
    }
    if (!file && !rawText.trim()) {
      alert("Vui lòng tải tệp tin văn bản hoặc dán nội dung quy định");
      return;
    }

    setIsSavingLandDoc(true);
    const formData = new FormData();
    formData.append("province_name", provinceName);
    formData.append("doc_type", docType);
    if (file) {
      formData.append("file", file);
    } else {
      formData.append("text", rawText);
    }

    try {
      const res = await fetchApi("/api/cms/save-land-document", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (res.ok) {
        alert(`Lưu tài liệu cơ sở dữ liệu địa phương ${provinceName} thành công! Hệ thống đồng thời phân tích tự động dữ liệu sang dạng cấu trúc.`);
        fetchData();
      } else {
        alert(`Có lỗi khi lưu tài liệu: ${data.error || "Vui lòng thử lại."}`);
      }
    } catch (err: any) {
      console.error(err);
      alert("Lỗi kết nối khi gọi API lưu tài liệu đất đai.");
    } finally {
      setIsSavingLandDoc(false);
    }
  };

  const handleDeleteLandDocument = async (id: number) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Xóa tài liệu cơ sở dữ liệu địa phương',
      message: 'Bạn có chắc chắn muốn xóa tài liệu này khỏi cơ sở dữ liệu địa phương? Hành động này không thể hoàn tác.',
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          const res = await fetchApi(`/api/cms/land-documents/${id}`, { method: 'DELETE' });
          if (!res.ok) throw new Error(await res.text());
          fetchData();
        } catch (error: any) {
          console.error('Failed to delete land document', error);
          alert('Xóa thất bại: ' + (error.message || error));
        }
      }
    });
  };

  const handleSaveSubdivisionLimit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSubdivisionLimit) return;

    const method = editingSubdivisionLimit.id ? "PUT" : "POST";
    const url = editingSubdivisionLimit.id ? `/api/cms/subdivision-limits/${editingSubdivisionLimit.id}` : "/api/cms/subdivision-limits";

    try {
      const res = await fetchApi(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editingSubdivisionLimit),
      });
      if (!res.ok) throw new Error(await res.text());
      fetchData();
      setEditingSubdivisionLimit(null);
      setIsAdding(false);
    } catch (error: any) {
      console.error("Failed to save subdivision limit", error);
      alert("Lưu hạn mức tách thửa thất bại: " + (error.message || error));
    }
  };

  const handleDeleteSubdivisionLimit = async (id: number) => {
    setConfirmDialog({
      isOpen: true,
      title: "Xóa hạn mức tách thửa",
      message: "Bạn có chắc chắn muốn xóa bản ghi hạn mức tách thửa này? Hành động này không thể hoàn tác.",
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          const res = await fetchApi(`/api/cms/subdivision-limits/${id}`, { method: "DELETE" });
          if (!res.ok) throw new Error(await res.text());
          fetchData();
        } catch (error: any) {
          console.error("Failed to delete subdivision limit", error);
          alert("Xóa thất bại: " + (error.message || error));
        }
      }
    });
  };

  const handleSaveProcessStep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProcessStep) return;

    const method = editingProcessStep.id ? 'PUT' : 'POST';
    const url = editingProcessStep.id ? `/api/recruitment-process/${editingProcessStep.id}` : '/api/recruitment-process';

    try {
      const res = await fetchApi(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingProcessStep),
      });
      if (!res.ok) throw new Error(await res.text());
      fetchData();
      setEditingProcessStep(null);
      setIsAdding(false);
    } catch (error: any) {
      console.error('Failed to save process step', error);
      alert('Lưu thất bại: ' + (error.message || error));
    }
  };

  const handleDeleteProcessStep = async (id: number) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Xóa bước quy trình',
      message: 'Bạn có chắc chắn muốn xóa bước quy trình này? Hành động này không thể hoàn tác.',
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          const res = await fetchApi(`/api/recruitment-process/${id}`, { method: 'DELETE' });
          if (!res.ok) throw new Error(await res.text());
          fetchData();
        } catch (error: any) {
          console.error('Failed to delete process step', error);
          alert('Xoá thất bại: ' + (error.message || error));
        }
      }
    });
  };

  const handleNewsFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingNews) return;

    const formData = new FormData();
    formData.append('image', file);

    try {
      const response = await fetchApi('/api/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await response.json();
      if (data.success) {
        setEditingNews({ 
          ...editingNews, 
          file_url: data.imageUrl,
          file_name: file.name
        });
      } else {
        console.error('Upload failed:', data.message);
        alert(`Tải file thất bại: ${data.message || 'Lỗi không xác định'}`);
      }
    } catch (error) {
      console.error('Upload error', error);
      alert('Lỗi kết nối khi tải file');
    }
  };

  const handleLegalServiceFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingLegalService) return;

    const formData = new FormData();
    formData.append('image', file);

    try {
      const response = await fetchApi('/api/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await response.json();
      if (data.success) {
        setEditingLegalService({ 
          ...editingLegalService, 
          file_url: data.imageUrl,
          file_name: file.name
        });
      } else {
        console.error('Upload failed:', data.message);
        alert(`Tải file thất bại: ${data.message || 'Lỗi không xác định'}`);
      }
    } catch (error) {
      console.error('Upload error', error);
      alert('Lỗi kết nối khi tải file');
    }
  };

  const handleServiceFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingService) return;

    const formData = new FormData();
    formData.append('image', file); // Reuse existing upload endpoint

    try {
      const response = await fetchApi('/api/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await response.json();
      if (data.success) {
        setEditingService({ 
          ...editingService, 
          file_url: data.imageUrl,
          file_name: file.name
        });
      } else {
        console.error('Upload failed:', data.message);
        alert(`Tải file thất bại: ${data.message || 'Lỗi không xác định'}`);
      }
    } catch (error) {
      console.error('Upload error', error);
      alert('Lỗi kết nối khi tải file');
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingTeam) return;

    const formData = new FormData();
    formData.append('image', file);

    try {
      const response = await fetchApi('/api/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await response.json();
      if (data.success) {
        setEditingTeam({ ...editingTeam, image: data.imageUrl });
      } else {
        console.error('Upload failed:', data.message);
        alert(`Tải ảnh thất bại: ${data.message || 'Lỗi không xác định'}`);
      }
    } catch (error) {
      console.error('Upload error', error);
      alert('Lỗi kết nối khi tải ảnh');
    }
  };

  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTeam) return;

    const method = editingTeam.id ? 'PUT' : 'POST';
    const url = editingTeam.id ? `/api/team/${editingTeam.id}` : '/api/team';

    try {
      const res = await fetchApi(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingTeam),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || 'Failed to save team member');
      }

      await fetchData();
      setEditingTeam(null);
      setIsAdding(false);
    } catch (error: any) {
      console.error('Failed to save team member', error);
      alert(error.message);
    }
  };

  const handleDeleteTeam = async (id: number) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Xóa đội ngũ',
      message: 'Bạn có chắc chắn muốn xóa thành viên này khỏi đội ngũ? Hành động này không thể hoàn tác.',
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          setTeam(prev => prev.filter(item => item.id !== id));
          const res = await fetchApi(`/api/team/${id}`, { method: 'DELETE' });
          if (!res.ok) throw new Error(await res.text());
          fetchData();
        } catch (error: any) {
          console.error('Failed to delete', error);
          alert('Xoá thất bại: ' + (error.message || error));
          fetchData();
        }
      }
    }); return;
  };

  const handleSaveOffice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOffice) return;

    const method = editingOffice.id ? 'PUT' : 'POST';
    const url = editingOffice.id ? `/api/offices/${editingOffice.id}` : '/api/offices';

    try {
      const res = await fetchApi(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingOffice),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || 'Failed to save office');
      }

      await fetchData();
      setEditingOffice(null);
      setIsAdding(false);
    } catch (error: any) {
      console.error('Failed to save office', error);
      alert(error.message);
    }
  };

  const handleDeleteOffice = async (id: number) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Xóa văn phòng',
      message: 'Bạn có chắc chắn muốn xóa văn phòng này khỏi hệ thống? Hành động này không thể hoàn tác.',
      onConfirm: async () => {
        setConfirmDialog(null);
        try {
          setOffices(prev => prev.filter(item => item.id !== id));
          const res = await fetchApi(`/api/offices/${id}`, { method: 'DELETE' });
          if (!res.ok) throw new Error(await res.text());
          fetchData();
        } catch (error: any) {
          console.error('Failed to delete office', error);
          alert('Xoá thất bại: ' + (error.message || error));
          fetchData();
        }
      }
    });
  };

  const cmsLogoSettingsPanel = (
    <CmsLogoSettings
      values={{
        logo_url: contactSettings.logo_url,
        logo_cms_url: contactSettings.logo_cms_url,
        logo_portal_url: contactSettings.logo_portal_url
      }}
      onChange={(field, value) => setContactSettings(current => ({ ...current, [field]: value }))}
      onUpload={handleCmsFileUpload}
      onRestore={restoreDefaultCmsImage}
      onSave={() => void saveCmsLogoSettings()}
      isUploading={isUploadingImage}
      isSaving={isSavingContacts}
      saveResult={saveContactsSuccess}
      error={imageUploadError}
      showSaveButton={false}
    />
  );

  return (
    <div className="h-screen flex flex-col surface-page font-sans text-slate-900 overflow-hidden">

      {/* Confirm Dialog */}
      {confirmDialog && confirmDialog.isOpen && (
        <div style={{ zIndex: 999999 }} className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 custom-scrollbar">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-sm overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="p-6">
              <h3 className="text-xl font-bold text-[var(--color-text-dark)] mb-2">{confirmDialog.title}</h3>
              <p className="text-gray-600 font-medium">
                {confirmDialog.message}
              </p>
            </div>
            
            <div className="flex gap-2 p-4 bg-gray-50 border-t border-gray-100 justify-end">
              <button
                onClick={() => setConfirmDialog(null)}
                className="px-4 py-2 text-gray-700 bg-white border border-gray-300 font-medium rounded-lg hover:bg-gray-50 transition-colors"
              >
                Không (No)
              </button>
              <button
                onClick={confirmDialog.onConfirm}
                className="px-4 py-2 bg-red-600 text-white font-medium rounded-lg hover:bg-red-700 transition-colors flex items-center gap-2"
              >
                <Trash2 size={18} /> Có (Yes)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="flex-none bg-white border-b border-gray-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center">
            <div className="flex items-center gap-4">
              {contactSettings.logo_cms_url && (
                <img
                  src={contactSettings.logo_cms_url}
                  alt="Logo"
                  className="h-10 w-auto object-contain"
                  onError={event => { event.currentTarget.style.display = 'none'; }}
                />
              )}
              <div className="flex flex-col py-1">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 bg-emerald-500 rounded-full animate-pulse shrink-0"></span>
                  <h1 className="text-base sm:text-lg font-serif font-bold text-slate-800 leading-tight">
                    Hệ thống Quản lý Nội dung (CMS)
                  </h1>
                </div>
                <p className="text-[10px] sm:text-[11px] text-slate-500 font-medium leading-none mt-1 hidden xs:block">
                  Thay đổi thông tin, hình ảnh bài viết giới thiệu, dự án, tin tức, tuyển dụng...
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 sm:gap-4">
              <button
                type="button"
                onClick={() => setMobileCmsMenuOpen(true)}
                className="md:hidden flex items-center gap-2 px-3 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-xl transition-all duration-300 font-medium text-xs"
              >
                <LayoutDashboard size={16} />
                <span>Menu</span>
              </button>
              <button
                type="button"
                onClick={onBack}
                title="Quay lại trang chủ"
                aria-label="Quay lại trang chủ"
                className="flex shrink-0 items-center justify-center gap-2 h-10 px-2.5 sm:px-3.5 border border-slate-200 hover:border-slate-300 text-slate-600 hover:text-slate-800 hover:bg-slate-50 rounded-xl transition-all duration-300 active:scale-95 group font-medium text-xs sm:text-sm"
              >
                <ArrowLeft size={16} className="shrink-0 transition-transform group-hover:-translate-x-0.5" />
                <span className="hidden sm:inline whitespace-nowrap">Quay lại trang chủ</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <div className="min-h-0 flex-1 flex max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 flex-col md:flex-row gap-6 overflow-y-auto md:overflow-hidden">
          {/* Sidebar Navigation */}
          {mobileCmsMenuOpen && (
            <button
              type="button"
              aria-label="Đóng menu quản trị"
              onClick={() => setMobileCmsMenuOpen(false)}
              className="fixed inset-0 z-[65] bg-slate-950/35 md:hidden"
            />
          )}
          <aside
            onClick={() => setMobileCmsMenuOpen(false)}
            className={`${mobileCmsMenuOpen ? 'fixed left-4 right-4 top-[88px] bottom-4 z-[70] flex' : 'hidden'} w-auto flex-col bg-white rounded-lg shadow-xl border border-slate-200 overflow-hidden md:relative md:left-auto md:right-auto md:top-auto md:bottom-auto md:z-auto md:flex md:h-auto md:w-64 md:max-h-none md:shadow-sm`}
          >
          <nav className="min-h-0 flex-1 overflow-y-auto space-y-1 p-4 custom-scrollbar">
            {canEditContent && (
              <>
                <div className="mb-2 px-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">Tổng quan</div>
                <NavItem icon={<LayoutDashboard size={20} />} label="Tổng quan Dashboard" active={activeTab === 'dashboard_overview'} onClick={() => { setActiveTab('dashboard_overview'); setEditingLegalService(null); setEditingService(null); setEditingNews(null); setEditingTeam(null); setEditingUser(null); setIsAdding(false); }} />
                <NavItem icon={<TrendingUp size={20} />} label="Thống kê" active={activeTab === 'stats'} onClick={() => { setActiveTab('stats'); setEditingLegalService(null); setEditingService(null); setEditingNews(null); setEditingTeam(null); setEditingUser(null); setIsAdding(false); }} />
                <NavItem 
                  icon={
                    <div className="relative">
                      <MessageSquare size={20} />
                      {stats?.summary?.unreadMessages > 0 && (
                        <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-red-500 rounded-full"></span>
                      )}
                    </div>
                  } 
                  label="Tin nhắn" 
                  active={activeTab === 'messages'} 
                  onClick={() => { setActiveTab('messages'); setEditingLegalService(null); setEditingService(null); setEditingNews(null); setEditingTeam(null); setEditingUser(null); setIsAdding(false); }} 
                />

                <div className="mt-6 mb-2 px-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">Quản lý nội dung</div>
                <NavItem icon={<Newspaper />} label="Tin Tức & Sự Kiện" active={activeTab === 'news'} onClick={() => { setActiveTab('news'); setEditingLegalService(null); setEditingService(null); setEditingNews(null); setEditingRecruitment(null); setEditingTeam(null); setEditingUser(null); setIsAdding(false); }} />
                <NavItem icon={<Briefcase />} label="Lĩnh Vực Hoạt Động" active={activeTab === 'services'} onClick={() => { setActiveTab('services'); setEditingLegalService(null); setEditingService(null); setEditingNews(null); setEditingTeam(null); setEditingUser(null); setIsAdding(false); }} />
                <NavItem icon={<Scale />} label="Dịch Vụ" active={activeTab === 'legal_services'} onClick={() => { setActiveTab('legal_services'); setEditingService(null); setEditingLegalService(null); setEditingNews(null); setEditingTeam(null); setEditingUser(null); setIsAdding(false); }} />
                <NavItem icon={<Users2 />} label="Đội Ngũ" active={activeTab === 'team'} onClick={() => { setActiveTab('team'); setEditingLegalService(null); setEditingService(null); setEditingNews(null); setEditingRecruitment(null); setEditingTeam(null); setEditingUser(null); setIsAdding(false); }} />
                <NavItem icon={<UserPlus />} label="Tuyển Dụng" active={activeTab === 'recruitment'} onClick={() => { setActiveTab('recruitment'); setEditingLegalService(null); setEditingService(null); setEditingNews(null); setEditingRecruitment(null); setEditingTeam(null); setEditingUser(null); setIsAdding(false); }} />
                <NavItem icon={<Calculator />} label="Công cụ pháp lý" active={activeTab === 'tools'} onClick={() => { setActiveTab('tools'); setEditingLegalService(null); setEditingService(null); setEditingNews(null); setEditingRecruitment(null); setEditingTeam(null); setEditingUser(null); setIsAdding(false); }} />
                <NavItem icon={<Award />} label="Quản lý đánh giá" active={activeTab === 'clients'} onClick={() => { setActiveTab('clients'); setEditingLegalService(null); setEditingService(null); setEditingNews(null); setEditingRecruitment(null); setEditingTeam(null); setEditingUser(null); setIsAdding(false); }} />
              </>
            )}

            {canAccessUserWorkspace && (
              <>
                <div className="mt-6 mb-2 px-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">Hệ thống</div>
                <NavItem icon={<Users />} label="Người dùng" active={activeTab === 'users'} onClick={() => { setActiveTab('users'); setEditingLegalService(null); setEditingService(null); setEditingNews(null); setEditingTeam(null); setEditingUser(createOnlyUserAccounts ? { id: 0, username: '', name: '', role: 'specialist', title: 'Chuyên viên pháp lý', password: '', practice_areas: '' } : null); setEditingOffice(null); setIsAdding(createOnlyUserAccounts); }} />
                {canManageUsers && <NavItem icon={<Building2 />} label="Hệ thống văn phòng" active={activeTab === 'offices'} onClick={() => { setActiveTab('offices'); setEditingLegalService(null); setEditingService(null); setEditingNews(null); setEditingTeam(null); setEditingUser(null); setEditingOffice(null); setIsAdding(false); }} />}
                {canManageReleases && <NavItem icon={<History />} label="Phiên bản & cập nhật" active={activeTab === 'releases'} onClick={() => { setActiveTab('releases'); setEditingLegalService(null); setEditingService(null); setEditingNews(null); setEditingTeam(null); setEditingUser(null); setEditingOffice(null); setIsAdding(false); }} />}
                {canManageLicenses && <NavItem icon={<Key />} label="Bản quyền ứng dụng" active={activeTab === 'licenses'} onClick={() => { setActiveTab('licenses'); setEditingLegalService(null); setEditingService(null); setEditingNews(null); setEditingTeam(null); setEditingUser(null); setEditingOffice(null); setIsAdding(false); }} />}
              </>
            )}

            {(canManageUsers || canEditContent || canManageBrandIdentity) && (
              <>
                <div className="mt-6 mb-2 px-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">Cấu hình</div>
                {(canManageUsers || canEditContent) && <NavItem icon={<Phone />} label="CMS Website & Logo" active={activeTab === 'contacts'} onClick={() => { setActiveTab('contacts'); setCmsSubTab('logo'); setEditingLegalService(null); setEditingService(null); setEditingNews(null); setEditingTeam(null); setEditingUser(null); setEditingOffice(null); setIsAdding(false); }} />}
                {(canManageUsers || canEditContent || canManageBrandIdentity) && <NavItem icon={<ImageIcon />} label="Logo & bộ nhận diện thương hiệu" active={activeTab === 'brand'} onClick={() => { setActiveTab('brand'); setEditingLegalService(null); setEditingService(null); setEditingNews(null); setEditingTeam(null); setEditingUser(null); setEditingOffice(null); setIsAdding(false); }} />}
                {canManageCompanyCulture && <NavItem icon={<BookOpen />} label="Văn hóa doanh nghiệp" active={activeTab === 'company_culture'} onClick={() => { setActiveTab('company_culture'); setEditingLegalService(null); setEditingService(null); setEditingNews(null); setEditingTeam(null); setEditingUser(null); setEditingOffice(null); setIsAdding(false); }} />}
                {(canManageUsers || canEditContent) && <NavItem icon={<Settings />} label="Cài đặt" active={activeTab === 'settings'} onClick={() => { setActiveTab('settings'); setEditingLegalService(null); setEditingService(null); setEditingNews(null); setEditingTeam(null); setEditingUser(null); setEditingOffice(null); setIsAdding(false); }} />}
              </>
            )}
            
            <div className={`${canEditContent || canManageUsers ? 'mt-6 ' : ''}mb-2 px-3 text-xs font-semibold text-slate-400 uppercase tracking-wider`}>Tài khoản</div>
            <NavItem icon={<UserCircle />} label="Thông tin cá nhân" active={activeTab === 'profile'} onClick={() => { setActiveTab('profile'); setEditingLegalService(null); setEditingService(null); setEditingNews(null); setEditingTeam(null); setEditingUser(null); setIsAdding(false); }} />
          </nav>
        </aside>

        {/* Main Content Area */}
        <main ref={cmsContentRef} className={`relative min-h-[50vh] flex-1 min-w-0 flex flex-col bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden md:min-h-0 ${cmsFullscreenClass}`}>
          <div className="flex-1 p-6 overflow-auto custom-scrollbar">
            <div className="flex justify-end mb-2">
              <button
                type="button"
                onClick={toggleCmsFullscreen}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 shadow-sm text-xs font-semibold transition-all"
                title={isCmsFullscreen ? "Thu nhỏ" : "Toàn màn hình"}
              >
                {isCmsFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                <span>{isCmsFullscreen ? "Thu nhỏ" : "Toàn màn hình"}</span>
              </button>
            </div>
            {isLoading ? (
              <div className="flex justify-center items-center h-full min-h-[400px]">
                <div className="w-8 h-8 border-4 border-[var(--color-primary)] border-t-transparent rounded-full animate-spin"></div>
              </div>
            ) : (
              <>
                {/* Greeting Banner based on Image 3 */}
                <div className="mb-6 pb-5 border-b border-slate-100 flex flex-col sm:flex-row sm:justify-between sm:items-end gap-3">
                  <div className="space-y-1">
                    <h2 className="text-2xl font-serif font-bold text-slate-800 tracking-tight">
                      {getGreetingText(user, language)}
                    </h2>
                  </div>
                  <div className="text-xs text-slate-500 font-medium font-mono">
                    Ngày làm việc: {(() => {
                      const daysVi = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
                      const daysEn = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
                      const date = new Date();
                      const dayName = language === 'vi' ? daysVi[date.getDay()] : daysEn[date.getDay()];
                      const dd = String(date.getDate()).padStart(2, '0');
                      const mm = String(date.getMonth() + 1).padStart(2, '0');
                      const yyyy = date.getFullYear();
                      return `${dayName}, ${dd}/${mm}/${yyyy}`;
                    })()}
                  </div>
                </div>

                {/* Tools Tab (Công cụ Pháp lý) */}
                {activeTab === 'tools' && (
                  <div className="space-y-6 animate-fade-in">
                    {/* Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-100 pb-5">
                      <div>
                        <h3 className="text-xl font-bold text-slate-900 font-serif">Quản lý Công cụ pháp lý</h3>
                        <p className="text-slate-500 text-xs mt-1 font-medium">Cập nhật danh mục tài liệu, biểu mẫu, án lệ và bản án phục vụ tra cứu tiện ích</p>
                      </div>
                      
                      {!isAdding && !editingLegalForm && !editingJudgment && !editingPrecedent && !editingLandPrice && !editingSubdivisionLimit && canEditContent && ['forms', 'judgments', 'precedents', 'land', 'subdivision'].includes(toolsSubTab) && (
                        <button
                          onClick={() => {
                            setIsAdding(true);
                            if (toolsSubTab === 'forms') {
                              setEditingLegalForm({ id: 0, title: '', category: 'Dân sự', description: '', content: '' });
                            } else if (toolsSubTab === 'judgments') {
                              setEditingJudgment({ id: 0, code: '', title: '', court: '', date: '', category: 'Dân sự', summary: '', content: '' });
                            } else if (toolsSubTab === 'precedents') {
                              setEditingPrecedent({ id: 0, code: '', title: '', approvedDate: '', summary: '', lawIssue: '', solution: '' });
                            } else if (toolsSubTab === 'land') {
                              setEditingLandPrice({ id: 0, province_code: '', province_name: '', district_id: '', district_name: '', ward_name: '', street_name: '', price: 0, residential_price: '', commercial_price: '', non_agricultural_price: '', agricultural_price: '' });
                            } else if (toolsSubTab === 'subdivision') {
                              setEditingSubdivisionLimit({ id: 0, province_name: '', district_name: '', ward_name: '', subdivision_area: '', residential_limit: '', note: '' });
                            }
                          }}
                          className="flex items-center gap-2 px-4 py-2 bg-[var(--color-primary)] text-white rounded-lg hover:bg-[var(--color-primary-light)] transition-colors text-sm font-semibold shadow-sm shrink-0 self-start sm:self-center"
                        >
                          <Plus size={16} /> Thêm mới {toolsSubTab === 'forms' ? 'Biểu mẫu' : toolsSubTab === 'judgments' ? 'Bản án' : toolsSubTab === 'precedents' ? 'Án lệ' : toolsSubTab === 'land' ? 'Bản ghi giá đất' : 'Quy định tách thửa'}
                        </button>
                      )}
                    </div>

                    {/* Sub-tabs Selection */}
                    {!isAdding && !editingLegalForm && !editingJudgment && !editingPrecedent && !editingLandPrice && !editingSubdivisionLimit && (
                      <div className="flex border-b border-gray-200 overflow-x-auto gap-6 custom-scrollbar pb-1">
                        {/* 1. Án lệ tối cao */}
                        <button
                          onClick={() => { setToolsSubTab('precedents'); setIsAdding(false); setEditingLegalForm(null); setEditingJudgment(null); setEditingPrecedent(null); setEditingLandPrice(null); setEditingSubdivisionLimit(null); }}
                          className={`pb-3 border-b-2 font-medium text-sm transition-colors whitespace-nowrap cursor-pointer ${
                            toolsSubTab === 'precedents'
                              ? 'border-[var(--color-primary)] text-[var(--color-primary)] font-semibold'
                              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                          }`}
                        >
                          Án lệ tối cao ({precedents.length})
                        </button>
                        {/* 2. Bản án công bố */}
                        <button
                          onClick={() => { setToolsSubTab('judgments'); setIsAdding(false); setEditingLegalForm(null); setEditingJudgment(null); setEditingPrecedent(null); setEditingLandPrice(null); setEditingSubdivisionLimit(null); }}
                          className={`pb-3 border-b-2 font-medium text-sm transition-colors whitespace-nowrap cursor-pointer ${
                            toolsSubTab === 'judgments'
                              ? 'border-[var(--color-primary)] text-[var(--color-primary)] font-semibold'
                              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                          }`}
                        >
                          Bản án công bố ({judgments.length})
                        </button>
                        {/* 3. Bảng giá đất */}
                        <button
                          onClick={() => { setToolsSubTab('land'); setIsAdding(false); setEditingLegalForm(null); setEditingJudgment(null); setEditingPrecedent(null); setEditingLandPrice(null); setEditingSubdivisionLimit(null); }}
                          className={`pb-3 border-b-2 font-medium text-sm transition-colors whitespace-nowrap cursor-pointer ${
                            toolsSubTab === 'land'
                              ? 'border-[var(--color-primary)] text-[var(--color-primary)] font-semibold'
                              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                          }`}
                        >
                          Bảng giá đất ({landPrices.length})
                        </button>
                        {/* 4. Biểu mẫu pháp lý */}
                        <button
                          onClick={() => { setToolsSubTab('forms'); setIsAdding(false); setEditingLegalForm(null); setEditingJudgment(null); setEditingPrecedent(null); setEditingLandPrice(null); setEditingSubdivisionLimit(null); }}
                          className={`pb-3 border-b-2 font-medium text-sm transition-colors whitespace-nowrap cursor-pointer ${
                            toolsSubTab === 'forms'
                              ? 'border-[var(--color-primary)] text-[var(--color-primary)] font-semibold'
                              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                          }`}
                        >
                          Biểu mẫu pháp lý ({legalForms.length})
                        </button>
                        {/* 5. Tách thửa & Đất ở */}
                        <button
                          onClick={() => { setToolsSubTab('subdivision'); setIsAdding(false); setEditingLegalForm(null); setEditingJudgment(null); setEditingPrecedent(null); setEditingLandPrice(null); setEditingSubdivisionLimit(null); }}
                          className={`pb-3 border-b-2 font-medium text-sm transition-colors whitespace-nowrap cursor-pointer ${
                            toolsSubTab === 'subdivision'
                              ? 'border-[var(--color-primary)] text-[var(--color-primary)] font-semibold'
                              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                          }`}
                        >
                          Tách thửa & Đất ở ({subdivisionLimits.length})
                        </button>
                      </div>
                    )}

                    {/* 1. BIỂU MẪU PHÁP LÝ SECTION */}
                    {toolsSubTab === 'forms' && (
                      <>
                        {isAdding || editingLegalForm ? (
                          <form onSubmit={handleSaveLegalForm} className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
                            <h4 className="font-bold text-slate-800 text-lg mb-4">{editingLegalForm?.id ? 'Hiệu chỉnh Biểu mẫu' : 'Thêm Biểu mẫu mới'}</h4>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Tiêu đề biểu mẫu</label>
                                <input
                                  type="text"
                                  required
                                  value={editingLegalForm?.title || ''}
                                  onChange={(e) => setEditingLegalForm({ ...editingLegalForm!, title: e.target.value })}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm"
                                  placeholder="Ví dụ: Đơn khởi kiện dân sự..."
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Lĩnh vực / Phân loại</label>
                                <select
                                  value={editingLegalForm?.category || 'Dân sự'}
                                  onChange={(e) => setEditingLegalForm({ ...editingLegalForm!, category: e.target.value })}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm"
                                >
                                  <option value="Dân sự">Dân sự</option>
                                  <option value="Doanh nghiệp">Doanh nghiệp</option>
                                  <option value="Hình sự">Hình sự</option>
                                  <option value="Đất đai">Đất đai</option>
                                  <option value="Lao động">Lao động</option>
                                  <option value="Hôn nhân">Hôn nhân</option>
                                  <option value="Hành chính">Hành chính</option>
                                  <option value="Khác">Khác</option>
                                </select>
                              </div>
                            </div>
                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1">Mô tả ngắn</label>
                              <textarea
                                required
                                rows={2}
                                value={editingLegalForm?.description || ''}
                                onChange={(e) => setEditingLegalForm({ ...editingLegalForm!, description: e.target.value })}
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm"
                                placeholder="Tóm tắt ngắn gọn mục đích sử dụng biểu mẫu này..."
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1">Nội dung biểu mẫu</label>
                              <textarea
                                required
                                rows={10}
                                value={editingLegalForm?.content || ''}
                                onChange={(e) => setEditingLegalForm({ ...editingLegalForm!, content: e.target.value })}
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none font-mono text-xs leading-relaxed"
                                placeholder="Nhập cấu trúc và nội dung chi tiết của biểu mẫu..."
                              />
                            </div>
                            <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                              <button
                                type="button"
                                onClick={() => { setEditingLegalForm(null); setIsAdding(false); }}
                                className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors text-sm font-semibold"
                              >
                                Hủy bỏ
                              </button>
                              <button
                                type="submit"
                                className="flex items-center gap-2 px-6 py-2 bg-[var(--color-primary)] text-white rounded-lg hover:bg-[var(--color-primary-light)] transition-colors text-sm font-semibold"
                              >
                                <Save size={16} /> Lưu thay đổi
                              </button>
                            </div>
                          </form>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {legalForms.map((form) => (
                              <div key={form.id} className="bg-white p-5 rounded-xl shadow-sm border border-slate-200/80 hover:shadow-md transition-all flex flex-col justify-between">
                                <div>
                                  <div className="flex justify-between items-center mb-3">
                                    <span className="bg-blue-50 text-blue-700 text-[10px] font-bold px-2 py-1 rounded-md uppercase">
                                      {form.category}
                                    </span>
                                    <FileText size={16} className="text-slate-400" />
                                  </div>
                                  <h4 className="font-bold font-serif text-slate-800 text-base mb-2 line-clamp-1">{form.title}</h4>
                                  <p className="text-xs text-slate-500 leading-relaxed line-clamp-3 mb-4">{form.description}</p>
                                </div>
                                {canEditContent && (
                                  <div className="border-t border-slate-100 pt-4 mt-5 flex items-center justify-between gap-3 w-full">
                                    <button
                                      onClick={() => setEditingLegalForm(form)}
                                      className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-4 bg-[#e7f0ef] hover:bg-[#d2e3e1] text-[#01434e] text-xs font-bold rounded-xl transition-colors"
                                    >
                                      <Edit2 size={13} /> HIỆU CHỈNH
                                    </button>
                                    <button
                                      onClick={() => handleDeleteLegalForm(form.id)}
                                      className="p-2.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl transition-colors"
                                      title="Xóa biểu mẫu"
                                    >
                                      <Trash2 size={15} />
                                    </button>
                                  </div>
                                )}
                              </div>
                            ))}
                            {legalForms.length === 0 && (
                              <div className="col-span-full bg-slate-50 py-12 px-4 rounded-xl border-2 border-dashed border-slate-200 text-center text-slate-400 text-sm font-semibold">
                                Chưa có biểu mẫu pháp lý nào được cập nhật.
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    )}

                    {/* 2. BẢN ÁN CÔNG BỐ SECTION */}
                    {toolsSubTab === 'judgments' && (
                      <>
                        {isAdding || editingJudgment ? (
                          <form onSubmit={handleSaveJudgment} className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
                            <h4 className="font-bold text-slate-800 text-lg mb-4">{editingJudgment?.id ? 'Hiệu chỉnh Bản án' : 'Đăng Bản án mới'}</h4>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Mã bản án / Số bản án</label>
                                <input
                                  type="text"
                                  required
                                  value={editingJudgment?.code || ''}
                                  onChange={(e) => setEditingJudgment({ ...editingJudgment!, code: e.target.value })}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm font-mono"
                                  placeholder="Ví dụ: 01/2026/HS-ST..."
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Tiêu đề bản án</label>
                                <input
                                  type="text"
                                  required
                                  value={editingJudgment?.title || ''}
                                  onChange={(e) => setEditingJudgment({ ...editingJudgment!, title: e.target.value })}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm"
                                  placeholder="Ví dụ: Về việc Tranh chấp quyền sử dụng đất..."
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Tòa án ban hành</label>
                                <input
                                  type="text"
                                  required
                                  value={editingJudgment?.court || ''}
                                  onChange={(e) => setEditingJudgment({ ...editingJudgment!, court: e.target.value })}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm"
                                  placeholder="Ví dụ: TAND Thành phố Hà Nội..."
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Ngày ban hành (dd/mm/yyyy)</label>
                                <input
                                  type="text"
                                  required
                                  value={editingJudgment?.date || ''}
                                  onChange={(e) => setEditingJudgment({ ...editingJudgment!, date: e.target.value })}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm"
                                  placeholder="Ví dụ: 15/05/2026..."
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Phân loại / Lĩnh vực</label>
                                <select
                                  value={editingJudgment?.category || 'Dân sự'}
                                  onChange={(e) => setEditingJudgment({ ...editingJudgment!, category: e.target.value })}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm"
                                >
                                  <option value="Dân sự">Dân sự</option>
                                  <option value="Hình sự">Hình sự</option>
                                  <option value="Thương mại">Kinh doanh thương mại</option>
                                  <option value="Hôn nhân">Hôn nhân & Gia định</option>
                                  <option value="Đất đai">Đất đai & Nhà ở</option>
                                  <option value="Lao động">Lao động</option>
                                  <option value="Khác">Khác</option>
                                </select>
                              </div>
                            </div>
                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1">Tóm tắt bản án</label>
                              <textarea
                                required
                                rows={2}
                                value={editingJudgment?.summary || ''}
                                onChange={(e) => setEditingJudgment({ ...editingJudgment!, summary: e.target.value })}
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm"
                                placeholder="Tóm tắt khái quát nội dung và kết quả phán quyết..."
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1">Nội dung bản án chi tiết</label>
                              <textarea
                                required
                                rows={10}
                                value={editingJudgment?.content || ''}
                                onChange={(e) => setEditingJudgment({ ...editingJudgment!, content: e.target.value })}
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none font-mono text-xs leading-relaxed"
                                placeholder="Nhập toàn bộ nội dung phán quyết công bố..."
                              />
                            </div>
                            <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                              <button
                                type="button"
                                onClick={() => { setEditingJudgment(null); setIsAdding(false); }}
                                className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors text-sm font-semibold"
                              >
                                Hủy bỏ
                              </button>
                              <button
                                type="submit"
                                className="flex items-center gap-2 px-6 py-2 bg-[var(--color-primary)] text-white rounded-lg hover:bg-[var(--color-primary-light)] transition-colors text-sm font-semibold"
                              >
                                <Save size={16} /> Lưu thay đổi
                              </button>
                            </div>
                          </form>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {judgments.map((judgment) => (
                              <div key={judgment.id} className="bg-white p-5 rounded-xl shadow-sm border border-slate-200/80 hover:shadow-md transition-all flex flex-col justify-between">
                                <div>
                                  <div className="flex justify-between items-start mb-3">
                                    <span className="bg-red-50 text-red-700 text-[10px] font-bold px-2 py-1 rounded-md font-mono">
                                      {judgment.code}
                                    </span>
                                    <span className="bg-slate-100 text-slate-700 text-[10px] font-semibold px-2 py-0.5 rounded-md">
                                      {judgment.category}
                                    </span>
                                  </div>
                                  <h4 className="font-bold font-serif text-slate-800 text-base mb-2 line-clamp-1">{judgment.title}</h4>
                                  <p className="text-[11px] text-slate-400 font-medium mb-2">🏛️ {judgment.court} • 📅 {judgment.date}</p>
                                  <p className="text-xs text-slate-500 leading-relaxed line-clamp-2 mb-4">{judgment.summary}</p>
                                </div>
                                {canEditContent && (
                                  <div className="border-t border-slate-100 pt-4 mt-5 flex items-center justify-between gap-3 w-full">
                                    <button
                                      onClick={() => setEditingJudgment(judgment)}
                                      className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-4 bg-[#e7f0ef] hover:bg-[#d2e3e1] text-[#01434e] text-xs font-bold rounded-xl transition-colors"
                                    >
                                      <Edit2 size={13} /> HIỆU CHỈNH
                                    </button>
                                    <button
                                      onClick={() => handleDeleteJudgment(judgment.id)}
                                      className="p-2.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl transition-colors"
                                      title="Xóa bản án"
                                    >
                                      <Trash2 size={15} />
                                    </button>
                                  </div>
                                )}
                              </div>
                            ))}
                            {judgments.length === 0 && (
                              <div className="col-span-full bg-slate-50 py-12 px-4 rounded-xl border-2 border-dashed border-slate-200 text-center text-slate-400 text-sm font-semibold">
                                Chưa có bản án nào được cập nhật.
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    )}

                    {/* 3. ÁN LỆ TỐI CAO SECTION */}
                    {toolsSubTab === 'precedents' && (
                      <>
                        {isAdding || editingPrecedent ? (
                          <form onSubmit={handleSavePrecedent} className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
                            <h4 className="font-bold text-slate-800 text-lg mb-4">{editingPrecedent?.id ? 'Hiệu chỉnh Án lệ' : 'Thêm Án lệ mới'}</h4>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Mã án lệ / Tên gọi chính thức</label>
                                <input
                                  type="text"
                                  required
                                  value={editingPrecedent?.code || ''}
                                  onChange={(e) => setEditingPrecedent({ ...editingPrecedent!, code: e.target.value })}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm font-semibold"
                                  placeholder="Ví dụ: Án lệ số 01/2026/AL..."
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Tiêu đề án lệ</label>
                                <input
                                  type="text"
                                  required
                                  value={editingPrecedent?.title || ''}
                                  onChange={(e) => setEditingPrecedent({ ...editingPrecedent!, title: e.target.value })}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm"
                                  placeholder="Ví dụ: Về bồi thường thiệt hại do nguồn nguy hiểm cao độ..."
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Ngày thông qua (dd/mm/yyyy)</label>
                                <input
                                  type="text"
                                  required
                                  value={editingPrecedent?.approvedDate || editingPrecedent?.approved_date || ''}
                                  onChange={(e) => setEditingPrecedent({ ...editingPrecedent!, approvedDate: e.target.value, approved_date: e.target.value })}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm"
                                  placeholder="Ví dụ: 24/02/2026..."
                                />
                              </div>
                            </div>
                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1">Khái quát nội dung án lệ (Tóm tắt)</label>
                              <textarea
                                required
                                rows={2}
                                value={editingPrecedent?.summary || ''}
                                onChange={(e) => setEditingPrecedent({ ...editingPrecedent!, summary: e.target.value })}
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm"
                                placeholder="Khái quát hoàn cảnh thực tế phát sinh tranh chấp..."
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1">Quy định pháp luật liên quan (Tình huống pháp lý)</label>
                              <textarea
                                required
                                rows={3}
                                value={editingPrecedent?.lawIssue || editingPrecedent?.law_issue || ''}
                                onChange={(e) => setEditingPrecedent({ ...editingPrecedent!, lawIssue: e.target.value, law_issue: e.target.value })}
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm"
                                placeholder="Tập hợp các điều khoản luật được viện dẫn giải quyết..."
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1">Giải pháp pháp lý (Nội dung án lệ)</label>
                              <textarea
                                required
                                rows={6}
                                value={editingPrecedent?.solution || ''}
                                onChange={(e) => setEditingPrecedent({ ...editingPrecedent!, solution: e.target.value })}
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm font-serif leading-relaxed"
                                placeholder="Phán quyết mang tính chuẩn mực làm giải pháp giải quyết tranh chấp tương tự..."
                              />
                            </div>
                            <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                              <button
                                type="button"
                                onClick={() => { setEditingPrecedent(null); setIsAdding(false); }}
                                className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors text-sm font-semibold"
                              >
                                Hủy bỏ
                              </button>
                              <button
                                type="submit"
                                className="flex items-center gap-2 px-6 py-2 bg-[var(--color-primary)] text-white rounded-lg hover:bg-[var(--color-primary-light)] transition-colors text-sm font-semibold"
                              >
                                <Save size={16} /> Lưu thay đổi
                              </button>
                            </div>
                          </form>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {precedents.map((precedent) => (
                              <div key={precedent.id} className="bg-white p-5 rounded-xl shadow-sm border border-slate-200/80 hover:shadow-md transition-all flex flex-col justify-between">
                                <div>
                                  <div className="flex justify-between items-start mb-3">
                                    <span className="bg-indigo-50 text-indigo-700 text-[10px] font-bold px-2 py-1 rounded-md font-mono">
                                      {precedent.code}
                                    </span>
                                    <span className="text-slate-400 text-[10px] font-semibold">
                                      📅 {precedent.approvedDate || precedent.approved_date}
                                    </span>
                                  </div>
                                  <h4 className="font-bold font-serif text-slate-800 text-sm mb-2 line-clamp-2 h-10">{precedent.title}</h4>
                                  <p className="text-xs text-slate-500 leading-relaxed line-clamp-2 mb-2 italic"><strong>Vấn đề pháp lý:</strong> {precedent.lawIssue || precedent.law_issue}</p>
                                  <p className="text-xs text-slate-500 leading-relaxed line-clamp-2 mb-4"><strong>Tóm tắt:</strong> {precedent.summary}</p>
                                </div>
                                {canEditContent && (
                                  <div className="border-t border-slate-100 pt-4 mt-5 flex items-center justify-between gap-3 w-full">
                                    <button
                                      onClick={() => setEditingPrecedent(precedent)}
                                      className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-4 bg-[#e7f0ef] hover:bg-[#d2e3e1] text-[#01434e] text-xs font-bold rounded-xl transition-colors"
                                    >
                                      <Edit2 size={13} /> HIỆU CHỈNH
                                    </button>
                                    <button
                                      onClick={() => handleDeletePrecedent(precedent.id)}
                                      className="p-2.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl transition-colors"
                                      title="Xóa án lệ"
                                    >
                                      <Trash2 size={15} />
                                    </button>
                                  </div>
                                )}
                              </div>
                            ))}
                            {precedents.length === 0 && (
                              <div className="col-span-full bg-slate-50 py-12 px-4 rounded-xl border-2 border-dashed border-slate-200 text-center text-slate-400 text-sm font-semibold">
                                Chưa có án lệ nào được cập nhật.
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    )}

                    {/* 4. BẢNG GIÁ ĐẤT SECTION */}
                    {toolsSubTab === 'land' && (
                      <>
                        {/* AI Scanner Panel for Land Prices */}
                        {!isAdding && !editingLandPrice && (
                          <div className="bg-amber-50 p-6 rounded-xl border border-amber-200/80 shadow-sm mb-6 space-y-4">
                            <div className="flex items-center gap-3">
                              <div className="p-2 bg-amber-600 text-white rounded-lg">
                                <Cpu size={20} />
                              </div>
                              <div>
                                <h4 className="font-bold text-amber-950 text-sm">Quét Văn Bản Quy Định Giá Đất Tự Động (Gemini AI)</h4>
                                <p className="text-amber-800 text-xs font-medium font-sans">Tải văn bản pháp lý / bảng giá đất địa phương (PDF/TXT/Doc) hoặc dán trực tiếp. AI tự động quét và phân tích để thêm dữ liệu.</p>
                              </div>
                            </div>
                            
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Tên Tỉnh / Thành phố áp dụng</label>
                                <select
                                  id="scan-land-province"
                                  className="w-full px-4 py-2 bg-white border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-amber-500 font-semibold cursor-pointer"
                                >
                                  <option value="">-- Chọn Tỉnh/Thành phố --</option>
                                  {PROVINCES_DATA.map(p => (
                                    <option key={p.Code} value={p.FullName}>{p.FullName}</option>
                                  ))}
                                </select>
                              </div>
                              <div className="md:col-span-2">
                                <label className="block text-xs font-bold text-slate-700 mb-1">Tải lên tệp văn bản (Quyết định / Bảng giá)</label>
                                <input
                                  id="scan-land-file"
                                  type="file"
                                  accept=".pdf,.doc,.docx,.txt"
                                  className="w-full text-xs text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-amber-100 file:text-amber-700 hover:file:bg-amber-200 cursor-pointer"
                                />
                              </div>
                            </div>

                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1">Hoặc dán nội dung văn bản quyết định giá đất</label>
                              <textarea
                                id="scan-land-text"
                                placeholder="Dán nội dung văn bản quy định giá đất cụ thể của phường/xã/quận/huyện vào đây..."
                                rows={3}
                                className="w-full px-4 py-2 bg-white border border-gray-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-amber-500 font-sans"
                              />
                            </div>

                            <div className="flex justify-end gap-3 pt-1">
                              <button
                                type="button"
                                disabled={isSavingLandDoc || isScanningLand}
                                onClick={() => {
                                  const provinceInput = document.getElementById("scan-land-province") as HTMLInputElement;
                                  const fileInput = document.getElementById("scan-land-file") as HTMLInputElement;
                                  const textInput = document.getElementById("scan-land-text") as HTMLTextAreaElement;
                                  const file = fileInput?.files?.[0] || null;
                                  const text = textInput?.value || "";
                                  handleSaveLandDocument(provinceInput?.value || "", file, text, 'price');
                                }}
                                className={`flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-sm transition-all ${isSavingLandDoc ? 'opacity-50 cursor-not-allowed' : ''}`}
                              >
                                {isSavingLandDoc ? (
                                  <>
                                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                    ĐANG LƯU TÀI LIỆU...
                                  </>
                                ) : (
                                  <>
                                    <Save size={14} /> LƯU TỆP LÀM CSDL ĐỊA PHƯƠNG
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                disabled={isScanningLand || isSavingLandDoc}
                                onClick={() => {
                                  const provinceInput = document.getElementById("scan-land-province") as HTMLInputElement;
                                  const fileInput = document.getElementById("scan-land-file") as HTMLInputElement;
                                  const textInput = document.getElementById("scan-land-text") as HTMLTextAreaElement;
                                  const file = fileInput?.files?.[0] || null;
                                  const text = textInput?.value || "";
                                  handleScanLandPrices(provinceInput?.value || "", file, text);
                                }}
                                className={`flex items-center gap-2 px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold shadow-sm transition-all ${isScanningLand ? 'opacity-50 cursor-not-allowed' : ''}`}
                              >
                                {isScanningLand ? (
                                  <>
                                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                    ĐANG QUÉT & TỰ ĐỘNG LƯU PHÂN TÍCH (AI)...
                                  </>
                                ) : (
                                  <>
                                    <Sparkles size={14} className="animate-pulse" /> BẮT ĐẦU TRÍCH XUẤT VỚI GEMINI AI
                                  </>
                                )}
                              </button>
                            </div>

                            {/* Saved local documents list for Prices */}
                            {landDocuments.filter(d => d.doc_type === 'price').length > 0 && (
                              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 mt-4 space-y-3">
                                <h5 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                                  📂 TÀI LIỆU CSDL ĐỊA PHƯƠNG ĐÃ LƯU ({landDocuments.filter(d => d.doc_type === 'price').length})
                                </h5>
                                <div className="divide-y divide-slate-200 max-h-40 overflow-y-auto pr-1">
                                  {landDocuments.filter(d => d.doc_type === 'price').map((doc) => (
                                    <div key={doc.id} className="py-2 flex items-center justify-between text-xs gap-4">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <span className="bg-blue-100 text-blue-800 font-bold px-1.5 py-0.5 rounded text-[10px] whitespace-nowrap">
                                          {doc.province_name}
                                        </span>
                                        <span className="text-slate-700 font-medium truncate" title={doc.file_name}>
                                          {doc.file_name}
                                        </span>
                                        <span className="text-slate-400 text-[10px] whitespace-nowrap">
                                          ({doc.uploaded_at})
                                        </span>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteLandDocument(doc.id)}
                                        className="text-red-500 hover:text-red-700 p-1 rounded hover:bg-red-50 transition-colors"
                                        title="Xóa tài liệu"
                                      >
                                        <Trash2 size={13} />
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {isAdding || editingLandPrice ? (
                          <form onSubmit={handleSaveLandPrice} className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
                            <h4 className="font-bold text-slate-800 text-lg mb-4">{editingLandPrice?.id ? 'Hiệu chỉnh Bảng giá đất' : 'Thêm Bản ghi giá đất mới'}</h4>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Tỉnh / Thành phố</label>
                                <select
                                  value={editingLandPrice?.province_name || ''}
                                  onChange={(e) => {
                                    const name = e.target.value;
                                    const code = PROVINCES_DATA.find(p => p.FullName === name)?.Code || 'HN';
                                    setEditingLandPrice({ 
                                      ...editingLandPrice!, 
                                      province_name: name, 
                                      province_code: code,
                                      ward_name: '' 
                                    });
                                  }}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm font-semibold cursor-pointer"
                                  required
                                >
                                  <option value="">-- Chọn Tỉnh/Thành phố --</option>
                                  {PROVINCES_DATA.map(p => (
                                    <option key={p.Code} value={p.FullName}>{p.FullName}</option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Phường / Xã / Thị trấn</label>
                                <select
                                  value={editingLandPrice?.ward_name || ''}
                                  onChange={(e) => setEditingLandPrice({ ...editingLandPrice!, ward_name: e.target.value })}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm font-semibold cursor-pointer"
                                  required
                                >
                                  <option value="">-- Chọn Phường/Xã --</option>
                                  {(PROVINCES_DATA.find(p => p.FullName === editingLandPrice?.province_name)?.Wards || []).map(w => (
                                    <option key={w.Code} value={w.FullName}>{w.FullName}</option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Mã Quận / Huyện (Ví dụ: HK, CG, Q1...)</label>
                                <input
                                  type="text"
                                  required
                                  value={editingLandPrice?.district_id || ''}
                                  onChange={(e) => setEditingLandPrice({ ...editingLandPrice!, district_id: e.target.value })}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm font-semibold font-mono uppercase"
                                  placeholder="Ví dụ: HK, CG, Q1, BT..."
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Tên Quận / Huyện</label>
                                <input
                                  type="text"
                                  required
                                  value={editingLandPrice?.district_name || ''}
                                  onChange={(e) => setEditingLandPrice({ ...editingLandPrice!, district_name: e.target.value })}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm font-semibold"
                                  placeholder="Ví dụ: Quận Hoàn Kiếm"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Tên Đường / Phố / Khu vực</label>
                                <input
                                  type="text"
                                  required
                                  value={editingLandPrice?.street_name || ''}
                                  onChange={(e) => setEditingLandPrice({ ...editingLandPrice!, street_name: e.target.value })}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm font-semibold"
                                  placeholder="Ví dụ: Phố Đinh Tiên Hoàng"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Đơn giá đất trung bình (VNĐ/m²)</label>
                                <input
                                  type="number"
                                  required
                                  value={editingLandPrice?.price || ''}
                                  onChange={(e) => setEditingLandPrice({ ...editingLandPrice!, price: Number(e.target.value) || 0 })}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm font-semibold"
                                  placeholder="Ví dụ: 162000000"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Giá Đất Ở (Ví dụ: 162.0 triệu/m²)</label>
                                <input
                                  type="text"
                                  required
                                  value={editingLandPrice?.residential_price || ''}
                                  onChange={(e) => setEditingLandPrice({ ...editingLandPrice!, residential_price: e.target.value })}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm font-semibold"
                                  placeholder="Ví dụ: 162.0 triệu/m²"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Giá Đất Thương Mại Dịch Vụ</label>
                                <input
                                  type="text"
                                  value={editingLandPrice?.commercial_price || ''}
                                  onChange={(e) => setEditingLandPrice({ ...editingLandPrice!, commercial_price: e.target.value })}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm font-semibold"
                                  placeholder="Ví dụ: 130.0 triệu/m² (Không bắt buộc)"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Giá Đất Phi Nông Nghiệp</label>
                                <input
                                  type="text"
                                  value={editingLandPrice?.non_agricultural_price || ''}
                                  onChange={(e) => setEditingLandPrice({ ...editingLandPrice!, non_agricultural_price: e.target.value })}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm font-semibold"
                                  placeholder="Ví dụ: 110.0 triệu/m² (Không bắt buộc)"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Giá Đất Nông Nghiệp</label>
                                <input
                                  type="text"
                                  value={editingLandPrice?.agricultural_price || ''}
                                  onChange={(e) => setEditingLandPrice({ ...editingLandPrice!, agricultural_price: e.target.value })}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm font-semibold"
                                  placeholder="Ví dụ: 200 nghìn/m² (Không bắt buộc)"
                                />
                              </div>
                            </div>
                            <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                              <button
                                type="button"
                                onClick={() => { setEditingLandPrice(null); setIsAdding(false); }}
                                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm font-semibold hover:bg-gray-50 transition-colors"
                              >
                                HỦY BỎ
                              </button>
                              <button
                                type="submit"
                                className="px-4 py-2 bg-[var(--color-primary)] text-white rounded-lg text-sm font-semibold hover:bg-[var(--color-primary-light)] transition-colors"
                              >
                                LƯU THÔNG TIN
                              </button>
                            </div>
                          </form>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {landPrices.map((item) => (
                              <div key={item.id} className="bg-white p-5 rounded-xl shadow-sm border border-slate-200/80 hover:shadow-md transition-all flex flex-col justify-between">
                                <div>
                                  <div className="flex justify-between items-start mb-3">
                                    <span className="bg-emerald-50 text-emerald-700 text-[10px] font-bold px-2 py-1 rounded-md font-mono uppercase">
                                      {item.province_code || 'TỈNH'} - {item.district_id || 'HUYỆN'}
                                    </span>
                                    <span className="text-slate-400 text-[10px] font-semibold font-mono">
                                      ID: #{item.id}
                                    </span>
                                  </div>
                                  <h4 className="font-bold font-serif text-slate-800 text-sm mb-2">{item.street_name}</h4>
                                  <p className="text-xs text-slate-500 mb-2"><strong>Khu vực:</strong> {item.ward_name ? `${item.ward_name}, ` : ''}{item.district_name}, {item.province_name}</p>
                                  
                                  <div className="space-y-1.5 border-t border-slate-100 pt-2.5 mt-2.5 text-xs font-medium">
                                    <div className="flex justify-between text-slate-500">
                                      <span>Đơn giá chuẩn:</span>
                                      <span className="text-slate-900 font-bold font-mono">{Number(item.price).toLocaleString('vi-VN')} đ/m²</span>
                                    </div>
                                    <div className="flex justify-between text-slate-500">
                                      <span>Giá đất ở:</span>
                                      <span className="text-emerald-700 font-bold font-mono">{item.residential_price || 'Chưa cập nhật'}</span>
                                    </div>
                                    <div className="flex justify-between text-slate-500">
                                      <span>Giá thương mại:</span>
                                      <span className="text-slate-700 font-bold font-mono">{item.commercial_price || 'Chưa cập nhật'}</span>
                                    </div>
                                    <div className="flex justify-between text-slate-500">
                                      <span>Phi nông nghiệp:</span>
                                      <span className="text-slate-700 font-bold font-mono">{item.non_agricultural_price || 'Chưa cập nhật'}</span>
                                    </div>
                                    <div className="flex justify-between text-slate-500">
                                      <span>Đất nông nghiệp:</span>
                                      <span className="text-amber-700 font-bold font-mono">{item.agricultural_price || 'Chưa cập nhật'}</span>
                                    </div>
                                  </div>
                                </div>
                                {canEditContent && (
                                  <div className="border-t border-slate-100 pt-4 mt-5 flex items-center justify-between gap-3 w-full">
                                    <button
                                      onClick={() => setEditingLandPrice(item)}
                                      className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-4 bg-[#e7f0ef] hover:bg-[#d2e3e1] text-[#01434e] text-xs font-bold rounded-xl transition-colors"
                                    >
                                      <Edit2 size={13} /> HIỆU CHỈNH
                                    </button>
                                    <button
                                      onClick={() => handleDeleteLandPrice(item.id)}
                                      className="p-2.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl transition-colors"
                                      title="Xóa giá đất"
                                    >
                                      <Trash2 size={15} />
                                    </button>
                                  </div>
                                )}
                              </div>
                            ))}
                            {landPrices.length === 0 && (
                              <div className="col-span-full bg-slate-50 py-12 px-4 rounded-xl border-2 border-dashed border-slate-200 text-center text-slate-400 text-sm font-semibold">
                                Chưa có thông tin giá đất nào được cập nhật.
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    )}

                    {/* 5. TÁCH THỬA & ĐẤT Ở SECTION */}
                    {toolsSubTab === 'subdivision' && (
                      <>
                        {/* AI Scanner Panel for Subdivision Limits */}
                        {!isAdding && !editingSubdivisionLimit && (
                          <div className="bg-gradient-to-r from-indigo-50 to-blue-50 p-6 rounded-xl border border-indigo-200/80 shadow-sm mb-6 space-y-4">
                            <div className="flex items-center gap-3">
                              <div className="p-2 bg-indigo-600 text-white rounded-lg">
                                <Cpu size={20} />
                              </div>
                              <div>
                                <h4 className="font-bold text-indigo-950 text-sm">Quét Văn Bản Hạn Mức Tách Thửa & Giao Đất Ở Tự Động (Gemini AI)</h4>
                                <p className="text-indigo-800 text-xs font-medium font-sans">Tải lên quyết định hạn mức đất ở, tách thửa tối thiểu (PDF/TXT/Doc) hoặc dán văn bản trực tiếp. AI tự động trích xuất các quy định.</p>
                              </div>
                            </div>
                            
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Tên Tỉnh / Thành phố áp dụng</label>
                                <select
                                  id="scan-sub-province"
                                  className="w-full px-4 py-2 bg-white border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500 font-semibold cursor-pointer"
                                >
                                  <option value="">-- Chọn Tỉnh/Thành phố --</option>
                                  {PROVINCES_DATA.map(p => (
                                    <option key={p.Code} value={p.FullName}>{p.FullName}</option>
                                  ))}
                                </select>
                              </div>
                              <div className="md:col-span-2">
                                <label className="block text-xs font-bold text-slate-700 mb-1">Tải lên văn bản pháp lý (Quyết định UBND tỉnh)</label>
                                <input
                                  id="scan-sub-file"
                                  type="file"
                                  accept=".pdf,.doc,.docx,.txt"
                                  className="w-full text-xs text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-indigo-100 file:text-indigo-700 hover:file:bg-indigo-200 cursor-pointer"
                                />
                              </div>
                            </div>

                            <div>
                              <label className="block text-xs font-bold text-slate-700 mb-1">Hoặc dán nội dung văn bản quyết định tách thửa</label>
                              <textarea
                                id="scan-sub-text"
                                placeholder="Dán nội dung văn bản quy định tách thửa hoặc hạn mức công nhận đất ở của tỉnh/thành phố vào đây..."
                                rows={3}
                                className="w-full px-4 py-2 bg-white border border-gray-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-indigo-500 font-sans"
                              />
                            </div>

                            <div className="flex justify-end gap-3 pt-1">
                              <button
                                type="button"
                                disabled={isSavingLandDoc || isScanningSubdivision}
                                onClick={() => {
                                  const provinceInput = document.getElementById("scan-sub-province") as HTMLInputElement;
                                  const fileInput = document.getElementById("scan-sub-file") as HTMLInputElement;
                                  const textInput = document.getElementById("scan-sub-text") as HTMLTextAreaElement;
                                  const file = fileInput?.files?.[0] || null;
                                  const text = textInput?.value || "";
                                  handleSaveLandDocument(provinceInput?.value || "", file, text, 'subdivision');
                                }}
                                className={`flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-sm transition-all ${isSavingLandDoc ? 'opacity-50 cursor-not-allowed' : ''}`}
                              >
                                {isSavingLandDoc ? (
                                  <>
                                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                    ĐANG LƯU TÀI LIỆU...
                                  </>
                                ) : (
                                  <>
                                    <Save size={14} /> LƯU TỆP LÀM CSDL ĐỊA PHƯƠNG
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                disabled={isScanningSubdivision || isSavingLandDoc}
                                onClick={() => {
                                  const provinceInput = document.getElementById("scan-sub-province") as HTMLInputElement;
                                  const fileInput = document.getElementById("scan-sub-file") as HTMLInputElement;
                                  const textInput = document.getElementById("scan-sub-text") as HTMLTextAreaElement;
                                  const file = fileInput?.files?.[0] || null;
                                  const text = textInput?.value || "";
                                  handleScanSubdivisionLimits(provinceInput?.value || "", file, text);
                                }}
                                className={`flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold shadow-sm transition-all ${isScanningSubdivision ? 'opacity-50 cursor-not-allowed' : ''}`}
                              >
                                {isScanningSubdivision ? (
                                  <>
                                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                    ĐANG QUÉT & TỰ ĐỘNG LƯU QUY ĐỊNH (AI)...
                                  </>
                                ) : (
                                  <>
                                    <Sparkles size={14} className="animate-pulse" /> BẮT ĐẦU TRÍCH XUẤT VỚI GEMINI AI
                                  </>
                                )}
                              </button>
                            </div>

                            {/* Saved local documents list for Subdivision Limits */}
                            {landDocuments.filter(d => d.doc_type === 'subdivision').length > 0 && (
                              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 mt-4 space-y-3">
                                <h5 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                                  📂 TÀI LIỆU CSDL ĐỊA PHƯƠNG ĐÃ LƯU ({landDocuments.filter(d => d.doc_type === 'subdivision').length})
                                </h5>
                                <div className="divide-y divide-slate-200 max-h-40 overflow-y-auto pr-1">
                                  {landDocuments.filter(d => d.doc_type === 'subdivision').map((doc) => (
                                    <div key={doc.id} className="py-2 flex items-center justify-between text-xs gap-4">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <span className="bg-blue-100 text-blue-800 font-bold px-1.5 py-0.5 rounded text-[10px] whitespace-nowrap">
                                          {doc.province_name}
                                        </span>
                                        <span className="text-slate-700 font-medium truncate" title={doc.file_name}>
                                          {doc.file_name}
                                        </span>
                                        <span className="text-slate-400 text-[10px] whitespace-nowrap">
                                          ({doc.uploaded_at})
                                        </span>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteLandDocument(doc.id)}
                                        className="text-red-500 hover:text-red-700 p-1 rounded hover:bg-red-50 transition-colors"
                                        title="Xóa tài liệu"
                                      >
                                        <Trash2 size={13} />
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {isAdding || editingSubdivisionLimit ? (
                          <form onSubmit={handleSaveSubdivisionLimit} className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
                            <h4 className="font-bold text-slate-800 text-lg mb-4">{editingSubdivisionLimit?.id ? 'Hiệu chỉnh Quy định tách thửa' : 'Thêm Quy định tách thửa mới'}</h4>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Tỉnh / Thành phố áp dụng</label>
                                <select
                                  value={editingSubdivisionLimit?.province_name || ''}
                                  onChange={(e) => {
                                    setEditingSubdivisionLimit({ 
                                      ...editingSubdivisionLimit!, 
                                      province_name: e.target.value,
                                      ward_name: ''
                                    });
                                  }}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm font-semibold cursor-pointer"
                                  required
                                >
                                  <option value="">-- Chọn Tỉnh/Thành phố --</option>
                                  {PROVINCES_DATA.map(p => (
                                    <option key={p.Code} value={p.FullName}>{p.FullName}</option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Phường / Xã / Thị trấn áp dụng</label>
                                <select
                                  value={editingSubdivisionLimit?.ward_name || ''}
                                  onChange={(e) => setEditingSubdivisionLimit({ ...editingSubdivisionLimit!, ward_name: e.target.value })}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm font-semibold cursor-pointer"
                                  required
                                >
                                  <option value="">-- Chọn Phường/Xã --</option>
                                  {(PROVINCES_DATA.find(p => p.FullName === editingSubdivisionLimit?.province_name)?.Wards || []).map(w => (
                                    <option key={w.Code} value={w.FullName}>{w.FullName}</option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Tên Quận / Huyện</label>
                                <input
                                  type="text"
                                  required
                                  value={editingSubdivisionLimit?.district_name || ''}
                                  onChange={(e) => setEditingSubdivisionLimit({ ...editingSubdivisionLimit!, district_name: e.target.value })}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm font-semibold"
                                  placeholder="Ví dụ: Quận Hoàn Kiếm, hoặc Huyện Gia Lâm..."
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1">Quy định diện tích tối thiểu được phép tách thửa</label>
                                <input
                                  type="text"
                                  required
                                  value={editingSubdivisionLimit?.subdivision_area || ''}
                                  onChange={(e) => setEditingSubdivisionLimit({ ...editingSubdivisionLimit!, subdivision_area: e.target.value })}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm font-semibold"
                                  placeholder="Ví dụ: Tối thiểu 30 m² và chiều rộng mặt tiền >= 3m"
                                />
                              </div>
                              <div className="md:col-span-2">
                                <label className="block text-xs font-bold text-slate-700 mb-1">Hạn mức đất ở / Diện tích đất ở tối đa hoặc hạn mức giao</label>
                                <input
                                  type="text"
                                  required
                                  value={editingSubdivisionLimit?.residential_limit || ''}
                                  onChange={(e) => setEditingSubdivisionLimit({ ...editingSubdivisionLimit!, residential_limit: e.target.value })}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm font-semibold"
                                  placeholder="Ví dụ: Hạn mức công nhận tối đa 120 m²"
                                />
                              </div>
                            </div>
                            <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                              <button
                                type="button"
                                onClick={() => { setEditingSubdivisionLimit(null); setIsAdding(false); }}
                                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm font-semibold hover:bg-gray-50 transition-colors"
                              >
                                HỦY BỎ
                              </button>
                              <button
                                type="submit"
                                className="px-4 py-2 bg-[var(--color-primary)] text-white rounded-lg text-sm font-semibold hover:bg-[var(--color-primary-light)] transition-colors"
                              >
                                LƯU QUY ĐỊNH
                              </button>
                            </div>
                          </form>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {subdivisionLimits.map((item) => (
                              <div key={item.id} className="bg-white p-5 rounded-xl shadow-sm border border-slate-200/80 hover:shadow-md transition-all flex flex-col justify-between">
                                <div>
                                  <div className="flex justify-between items-start mb-3">
                                    <span className="bg-indigo-50 text-indigo-700 text-[10px] font-bold px-2.5 py-1 rounded-md font-sans uppercase">
                                      {item.province_name}
                                    </span>
                                    <span className="text-slate-400 text-[10px] font-semibold font-mono">
                                      ID: #{item.id}
                                    </span>
                                  </div>
                                  <h4 className="font-bold font-serif text-slate-800 text-sm mb-1">{item.district_name}</h4>
                                  <p className="text-xs text-slate-500 mb-3"><strong>Khu vực:</strong> {item.ward_name ? `${item.ward_name}, ` : ''}{item.district_name}, {item.province_name}</p>
                                  
                                  <div className="space-y-1.5 border-t border-slate-100 py-3 my-3">
                                    <div className="flex flex-col text-xs font-semibold gap-1">
                                      <span className="text-slate-500">Diện tích tách thửa tối thiểu:</span>
                                      <span className="text-slate-800 font-sans">{item.subdivision_area || 'Chưa cập nhật'}</span>
                                    </div>
                                    <div className="flex flex-col text-xs font-semibold gap-1 pt-2 border-t border-dashed border-slate-100">
                                      <span className="text-slate-500">Hạn mức công nhận giao đất ở:</span>
                                      <span className="text-amber-700 font-sans">{item.residential_limit || 'Chưa cập nhật'}</span>
                                    </div>
                                  </div>

                                  {item.note && (
                                    <p className="text-xs text-slate-500 italic line-clamp-2 mt-2 leading-relaxed">
                                      <strong>Ghi chú:</strong> {item.note}
                                    </p>
                                  )}
                                </div>
                                {canEditContent && (
                                  <div className="border-t border-slate-100 pt-4 mt-5 flex items-center justify-between gap-3 w-full">
                                    <button
                                      onClick={() => setEditingSubdivisionLimit(item)}
                                      className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-4 bg-[#e7f0ef] hover:bg-[#d2e3e1] text-[#01434e] text-xs font-bold rounded-xl transition-colors"
                                    >
                                      <Edit2 size={13} /> HIỆU CHỈNH
                                    </button>
                                    <button
                                      onClick={() => handleDeleteSubdivisionLimit(item.id)}
                                      className="p-2.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl transition-colors"
                                      title="Xóa quy định"
                                    >
                                      <Trash2 size={15} />
                                    </button>
                                  </div>
                                )}
                              </div>
                            ))}
                            {subdivisionLimits.length === 0 && (
                              <div className="col-span-full bg-slate-50 py-12 px-4 rounded-xl border-2 border-dashed border-slate-200 text-center text-slate-400 text-sm font-semibold">
                                Chưa có thông tin quy định tách thửa nào được cập nhật.
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    )}


                  </div>
                )}

                {/* Testimonials / Clients Tab (Quản lý đánh giá) */}
                {activeTab === 'clients' && (
                  <ClientTestimonialsTab
                    isAdding={isAdding}
                    setIsAdding={setIsAdding}
                    editingTestimonial={editingTestimonial}
                    setEditingTestimonial={setEditingTestimonial}
                    canEditContent={canEditContent}
                    testimonials={testimonials}
                    testimonialSourceFilter={testimonialSourceFilter}
                    setTestimonialSourceFilter={setTestimonialSourceFilter}
                    onSaveTestimonial={handleSaveTestimonial}
                    onModerateTestimonial={handleModerateTestimonial}
                    onDeleteTestimonial={handleDeleteTestimonial}
                  />
                )}

                {/* Services Tab (Lĩnh Vực Hoạt Động) */}
                {activeTab === 'services' && (
                  <ServicesTab
                    services={services}
                    isAdding={isAdding}
                    editingService={editingService}
                    canEditContent={canEditContent}
                    setIsAdding={setIsAdding}
                    setEditingService={setEditingService}
                    onSave={handleSaveService}
                    onFileUpload={handleServiceFileUpload}
                    onDelete={handleDeleteService}
                  />
                  )}

                  {/* Legal Services Tab (Dịch Vụ) */}
                  {activeTab === 'legal_services' && (
                    <LegalServicesTab
                      legalServices={legalServices}
                      isAdding={isAdding}
                      editingLegalService={editingLegalService}
                      legalServiceSearch={legalServiceSearch}
                      canEditContent={canEditContent}
                      setIsAdding={setIsAdding}
                      setEditingLegalService={setEditingLegalService}
                      setLegalServiceSearch={setLegalServiceSearch}
                      onSave={handleSaveLegalService}
                      onFileUpload={handleLegalServiceFileUpload}
                      onDelete={handleDeleteLegalService}
                    />
                  )}

                  {/* News Tab (Tin tức và sự kiện) */}
                  {activeTab === 'news' && (
                    <div className="space-y-6">
                      <div className="flex justify-between items-center">
                        <h3 className="text-xl font-bold text-[var(--color-text-dark)]">Danh sách tin tức và sự kiện</h3>
                        {!isAdding && !editingNews && canEditContent && (
                          <button
                            onClick={() => {
                              setEditingNews({ id: 0, title: '', description: '', icon: 'FileText', category: 'TIN TỨC', related_service: '' });
                              setIsAdding(true);
                            }}
                            className="flex items-center gap-2 px-4 py-2 bg-[var(--color-primary)] text-white rounded-lg hover:bg-[var(--color-primary-light)] transition-colors"
                          >
                            <Plus size={18} /> Thêm mới
                          </button>
                        )}
                      </div>

                      {(isAdding || editingNews) ? (
                        <NewsEditorForm
                          isAdding={isAdding}
                          editingNews={editingNews}
                          services={services}
                          legalServices={legalServices}
                          onNewsChange={setEditingNews}
                          onFileUpload={handleNewsFileUpload}
                          onSubmit={handleSaveNews}
                          onCancel={() => { setEditingNews(null); setIsAdding(false); }}
                        />
                      ) : (
                        <div className="space-y-4">
                          <div className="flex bg-gray-100 p-1 rounded-lg w-full md:w-fit overflow-x-auto gap-1">
                            <button
                                onClick={() => { setAdminNewsFilter('ALL'); setAdminNewsSubFilter('ALL'); }}
                                className={`whitespace-nowrap px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                                    adminNewsFilter === 'ALL'
                                    ? 'bg-white text-[var(--color-text-dark)] shadow-sm'
                                    : 'text-gray-600 hover:text-[var(--color-text-dark)] hover:bg-gray-200'
                                }`}
                            >
                                Tất cả
                            </button>
                            <button
                                onClick={() => { setAdminNewsFilter('TIN_TUC_CHUNG'); setAdminNewsSubFilter('ALL'); }}
                                className={`whitespace-nowrap px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                                    adminNewsFilter === 'TIN_TUC_CHUNG'
                                    ? 'bg-white text-blue-600 shadow-sm'
                                    : 'text-gray-600 hover:text-[var(--color-text-dark)] hover:bg-gray-200'
                                }`}
                            >
                                Tin tức chung
                            </button>
                            <button
                                onClick={() => { setAdminNewsFilter('CHUC_MUNG_SINH_NHAT'); setAdminNewsSubFilter('ALL'); }}
                                className={`whitespace-nowrap px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                                    adminNewsFilter === 'CHUC_MUNG_SINH_NHAT'
                                    ? 'bg-white text-pink-600 shadow-sm'
                                    : 'text-gray-600 hover:text-[var(--color-text-dark)] hover:bg-gray-200'
                                }`}
                            >
                                🎂 Sinh nhật
                            </button>
                            <button
                                onClick={() => { setAdminNewsFilter('HOAT_DONG_NOI_BO'); setAdminNewsSubFilter('ALL'); }}
                                className={`whitespace-nowrap px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                                    adminNewsFilter === 'HOAT_DONG_NOI_BO'
                                    ? 'bg-white text-indigo-600 shadow-sm'
                                    : 'text-gray-600 hover:text-[var(--color-text-dark)] hover:bg-gray-200'
                                }`}
                            >
                                📸 Nội bộ
                            </button>
                            <button
                                onClick={() => { setAdminNewsFilter('LINH_VUC_HOAT_DONG'); setAdminNewsSubFilter('ALL'); }}
                                className={`whitespace-nowrap px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                                    adminNewsFilter === 'LINH_VUC_HOAT_DONG'
                                    ? 'bg-white text-[var(--color-primary)] shadow-sm'
                                    : 'text-gray-600 hover:text-[var(--color-text-dark)] hover:bg-gray-200'
                                }`}
                            >
                                Lĩnh vực hoạt động
                            </button>
                            <button
                                onClick={() => { setAdminNewsFilter('DICH_VU_PHAP_LY'); setAdminNewsSubFilter('ALL'); }}
                                className={`whitespace-nowrap px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                                    adminNewsFilter === 'DICH_VU_PHAP_LY'
                                    ? 'bg-white text-purple-600 shadow-sm'
                                    : 'text-gray-600 hover:text-[var(--color-text-dark)] hover:bg-gray-200'
                                }`}
                            >
                                Dịch vụ
                            </button>
                          </div>
                          
                          

<NewsList
                          news={news}
                          services={services}
                          legalServices={legalServices}
                          canEditContent={canEditContent}
                          filter={adminNewsFilter}
                          subFilter={adminNewsSubFilter}
                          onSubFilterChange={setAdminNewsSubFilter}
                          onEdit={setEditingNews}
                          onDelete={handleDeleteNews}
                        />
                        </div>
                      )}
                    </div>
                  )}

                  {/* Recruitment Tab (Tuyển dụng) */}
                  {activeTab === 'recruitment' && (
                    <div className="space-y-6">
                      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                        <div>
                          <h3 className="text-xl font-bold text-[var(--color-text-dark)]">Quản lý Tuyển Dụng</h3>
                          <p className="text-xs text-gray-500 mt-1">Cập nhật tin tuyển dụng, chế độ đãi ngộ và quy trình phỏng vấn</p>
                        </div>
                        {!isAdding && !editingRecruitment && !editingBenefit && !editingProcessStep && canEditContent && (
                          <button
                            onClick={() => {
                              setIsAdding(true);
                              if (recruitmentSubTab === 'positions') {
                                setEditingRecruitment({ id: 0, title: '', location: 'Hà Nội', type: 'Toàn thời gian', salary: '', description: '', content: '' });
                              } else if (recruitmentSubTab === 'benefits') {
                                setEditingBenefit({ title: '', description: '', icon: 'Coins' });
                              } else {
                                setEditingProcessStep({ step: (recruitmentProcess.length + 1).toString().padStart(2, '0'), title: '', description: '' });
                              }
                            }}
                            className="flex items-center gap-2 px-4 py-2 bg-[var(--color-primary)] text-white rounded-lg hover:bg-[var(--color-primary-light)] transition-colors self-end md:self-auto"
                          >
                            <Plus size={18} /> Thêm mới
                          </button>
                        )}
                      </div>

                      {/* Sub Tabs switcher inside Recruitment section */}
                      <div className="flex border-b border-gray-200 gap-6">
                        <button
                          onClick={() => { setRecruitmentSubTab('positions'); setIsAdding(false); setEditingRecruitment(null); setEditingBenefit(null); setEditingProcessStep(null); }}
                          className={`pb-3 border-b-2 font-medium text-sm transition-colors whitespace-nowrap ${
                            recruitmentSubTab === 'positions'
                              ? 'border-[var(--color-primary)] text-[var(--color-primary)] font-semibold'
                              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                          }`}
                        >
                          Tin tuyển dụng ({recruitment.length})
                        </button>
                        <button
                          onClick={() => { setRecruitmentSubTab('benefits'); setIsAdding(false); setEditingRecruitment(null); setEditingBenefit(null); setEditingProcessStep(null); }}
                          className={`pb-3 border-b-2 font-medium text-sm transition-colors whitespace-nowrap ${
                            recruitmentSubTab === 'benefits'
                              ? 'border-[var(--color-primary)] text-[var(--color-primary)] font-semibold'
                              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                          }`}
                        >
                          Chế độ đãi ngộ ({recruitmentBenefits.length})
                        </button>
                        <button
                          onClick={() => { setRecruitmentSubTab('process'); setIsAdding(false); setEditingRecruitment(null); setEditingBenefit(null); setEditingProcessStep(null); }}
                          className={`pb-3 border-b-2 font-medium text-sm transition-colors whitespace-nowrap ${
                            recruitmentSubTab === 'process'
                              ? 'border-[var(--color-primary)] text-[var(--color-primary)] font-semibold'
                              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                          }`}
                        >
                          Quy trình tuyển dụng ({recruitmentProcess.length})
                        </button>
                      </div>

                      {/* 1. POSITIONS SECTION */}
                      {recruitmentSubTab === 'positions' && (
                        <>
                          {(isAdding || editingRecruitment) ? (
                            <form onSubmit={handleSaveRecruitment} className="bg-white p-6 rounded-lg shadow-md space-y-4">
                              <h4 className="font-bold text-lg mb-4">{isAdding ? 'Thêm tin tuyển dụng mới' : 'Chỉnh sửa tin tuyển dụng'}</h4>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                  <label className="block text-sm font-medium text-gray-700 mb-1">Vị trí tuyển dụng</label>
                                  <div className="relative">
                                    <Type className="absolute left-3 top-3 text-gray-400" size={18} />
                                    <select
                                      required
                                      value={editingRecruitment?.title || ''}
                                      onChange={(e) => setEditingRecruitment({ ...editingRecruitment!, title: e.target.value })}
                                      className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none appearance-none bg-white"
                                    >
                                      <option value="">Chọn vị trí tuyển dụng</option>
                                      {SYSTEM_TITLES.map((title, index) => (
                                        <option key={index} value={title}>{title}</option>
                                      ))}
                                    </select>
                                  </div>
                                </div>
                                <div>
                                  <label className="block text-sm font-medium text-gray-700 mb-1">Địa điểm làm việc</label>
                                  <select
                                    value={editingRecruitment?.location || 'Hà Nội'}
                                    onChange={(e) => setEditingRecruitment({ ...editingRecruitment!, location: e.target.value })}
                                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none bg-white"
                                  >
                                    <option value="Hà Nội">Hà Nội</option>
                                    <option value="Đà Nẵng">Đà Nẵng</option>
                                    <option value="TP. Hồ Chí Minh">TP. Hồ Chí Minh</option>
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-sm font-medium text-gray-700 mb-1">Loại hình công việc</label>
                                  <select
                                    value={editingRecruitment?.type || 'Toàn thời gian'}
                                    onChange={(e) => setEditingRecruitment({ ...editingRecruitment!, type: e.target.value })}
                                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none bg-white"
                                  >
                                    <option value="Toàn thời gian">Toàn thời gian</option>
                                    <option value="Bán thời gian">Bán thời gian</option>
                                    <option value="Thực tập">Thực tập</option>
                                    <option value="Cộng tác viên">Cộng tác viên</option>
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-sm font-medium text-gray-700 mb-1">Mức lương</label>
                                  <input
                                    type="text"
                                    required
                                    value={editingRecruitment?.salary || ''}
                                    onChange={(e) => setEditingRecruitment({ ...editingRecruitment!, salary: e.target.value })}
                                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none"
                                    placeholder="Ví dụ: Thỏa thuận"
                                  />
                                </div>
                              </div>
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Mô tả ngắn</label>
                                <div className="relative">
                                  <AlignLeft className="absolute left-3 top-3 text-gray-400" size={18} />
                                  <textarea
                                    required
                                    rows={2}
                                    value={editingRecruitment?.description || ''}
                                    onChange={(e) => setEditingRecruitment({ ...editingRecruitment!, description: e.target.value })}
                                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none"
                                    placeholder="Nhập mô tả ngắn về công việc..."
                                  ></textarea>
                                </div>
                              </div>
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Chi tiết công việc & Yêu cầu</label>
                                <div className="relative">
                                  <AlignLeft className="absolute left-3 top-3 text-gray-400" size={18} />
                                  <textarea
                                    rows={8}
                                    value={editingRecruitment?.content || ''}
                                    onChange={(e) => setEditingRecruitment({ ...editingRecruitment!, content: e.target.value })}
                                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none"
                                    placeholder="Nhập chi tiết công việc, yêu cầu, quyền lợi (hỗ trợ định dạng Markdown)..."
                                  ></textarea>
                                </div>
                              </div>
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Tài liệu đính kèm (JD)</label>
                                <div className="space-y-2">
                                  <input 
                                    type="file" 
                                    onChange={handleRecruitmentFileUpload}
                                    className="block w-full text-sm text-gray-600 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-[var(--color-primary)] file:text-white hover:file:bg-[var(--color-primary-light)]"
                                  />
                                  {editingRecruitment?.file_name && (
                                    <div className="text-sm text-gray-600 flex items-center gap-2">
                                      <span>File hiện tại: <strong>{editingRecruitment.file_name}</strong></span>
                                      <button 
                                        type="button"
                                        onClick={() => setEditingRecruitment({...editingRecruitment!, file_url: '', file_name: ''})}
                                        className="text-red-500 hover:text-red-700"
                                      >
                                        <Trash2 size={14} />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                              <div className="flex justify-end gap-3 pt-4">
                                <button
                                  type="button"
                                  onClick={() => { setEditingRecruitment(null); setIsAdding(false); }}
                                  className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                                >
                                  Hủy bỏ
                                </button>
                                <button
                                  type="submit"
                                  className="flex items-center gap-2 px-6 py-2 bg-[var(--color-primary)] text-white rounded-lg hover:bg-[var(--color-primary-light)] transition-colors"
                                >
                                  <Save size={18} /> Lưu thay đổi
                                </button>
                              </div>
                            </form>
                          ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                              {recruitment.map((job) => (
                                <div key={job.id} className="bg-white p-4 rounded-lg shadow-sm border border-gray-100 flex flex-col justify-between">
                                  <div>
                                    <div className="flex justify-between items-start mb-2">
                                      <span className="bg-blue-100 text-blue-800 text-xs font-bold px-2 py-1 rounded-lg uppercase">
                                        {job.type}
                                      </span>
                                      <span className="text-xs text-gray-600">{job.location}</span>
                                    </div>
                                    <h4 className="font-bold text-[var(--color-text-dark)] mb-2">{job.title}</h4>
                                    <p className="text-sm text-gray-600 line-clamp-2 mb-2">{job.description}</p>
                                    <p className="text-xs text-gray-600 mb-2">Lương: <span className="font-semibold text-green-600 font-mono">{job.salary}</span></p>
                                    {job.file_name && (
                                      <div className="flex items-center gap-2 text-xs text-blue-600 bg-blue-50 p-2 rounded-lg mt-auto">
                                        <FileText size={14} />
                                        <span className="truncate max-w-[200px]">{job.file_name}</span>
                                      </div>
                                    )}
                                  </div>
                                  {canEditContent && (
                                    <div className="border-t border-gray-100 pt-4 mt-5 flex items-center justify-between gap-3 w-full">
                                      <button
                                        onClick={() => setEditingRecruitment(job)}
                                        className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-4 bg-[#e7f0ef] hover:bg-[#d2e3e1] text-[#01434e] text-xs font-bold rounded-xl transition-colors"
                                      >
                                        <Edit2 size={13} /> HIỆU CHỈNH
                                      </button>
                                      <button
                                        onClick={() => handleDeleteRecruitment(job.id)}
                                        className="p-2.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl transition-colors"
                                        title="Xóa tin tuyển dụng"
                                      >
                                        <Trash2 size={15} />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              ))}
                              {recruitment.length === 0 && (
                                <div className="col-span-full bg-white p-8 rounded-lg border border-dashed border-gray-200 text-center text-gray-500">
                                  Chưa có tin tuyển dụng nào được đăng.
                                </div>
                              )}
                            </div>
                          )}
                        </>
                      )}

                      {/* 2. BENEFITS SECTION */}
                      {recruitmentSubTab === 'benefits' && (
                        <>
                          {(isAdding || editingBenefit) ? (
                            <form onSubmit={handleSaveBenefit} className="bg-white p-6 rounded-lg shadow-md space-y-4">
                              <h4 className="font-bold text-lg mb-4">{isAdding ? 'Thêm đãi ngộ mới' : 'Chỉnh sửa đãi ngộ'}</h4>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                  <label className="block text-sm font-medium text-gray-700 mb-1">Tiêu đề đãi ngộ</label>
                                  <input
                                    type="text"
                                    required
                                    value={editingBenefit?.title || ''}
                                    onChange={(e) => setEditingBenefit({ ...editingBenefit!, title: e.target.value })}
                                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none"
                                    placeholder="Ví dụ: Lương Thưởng Vượt Trội"
                                  />
                                </div>
                                <div>
                                  <label className="block text-sm font-medium text-gray-700 mb-1">Biểu tượng (Icon)</label>
                                  <select
                                    value={editingBenefit?.icon || 'Coins'}
                                    onChange={(e) => setEditingBenefit({ ...editingBenefit!, icon: e.target.value })}
                                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none bg-white"
                                  >
                                    <option value="Coins">Coins (Lương thưởng)</option>
                                    <option value="TrendingUp">TrendingUp (Thăng tiến)</option>
                                    <option value="BookOpen">BookOpen (Đào tạo)</option>
                                    <option value="Heart">Heart (Phúc lợi)</option>
                                  </select>
                                </div>
                              </div>
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Mô tả đãi ngộ</label>
                                <textarea
                                  required
                                  rows={4}
                                  value={editingBenefit?.description || ''}
                                  onChange={(e) => setEditingBenefit({ ...editingBenefit!, description: e.target.value })}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none"
                                  placeholder="Nhập mô tả cụ thể về đãi ngộ, chế độ làm việc..."
                                ></textarea>
                              </div>
                              <div className="flex justify-end gap-3 pt-4">
                                <button
                                  type="button"
                                  onClick={() => { setEditingBenefit(null); setIsAdding(false); }}
                                  className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                                >
                                  Hủy bỏ
                                </button>
                                <button
                                  type="submit"
                                  className="flex items-center gap-2 px-6 py-2 bg-[var(--color-primary)] text-white rounded-lg hover:bg-[var(--color-primary-light)] transition-colors"
                                >
                                  <Save size={18} /> Lưu đãi ngộ
                                </button>
                              </div>
                            </form>
                          ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                              {recruitmentBenefits.map((b) => (
                                <div key={b.id} className="bg-white p-4 rounded-lg shadow-sm border border-gray-100 flex flex-col justify-between">
                                  <div>
                                    <div className="flex justify-between items-start mb-2">
                                      <span className="bg-amber-100 text-amber-800 text-xs font-bold px-2.5 py-1 rounded-full uppercase flex items-center gap-1">
                                        Icon: {b.icon}
                                      </span>
                                    </div>
                                    <h4 className="font-bold text-[var(--color-text-dark)] mb-2">{b.title}</h4>
                                    <p className="text-sm text-gray-600 line-clamp-3 mb-2">{b.description}</p>
                                  </div>
                                  {canEditContent && (
                                    <div className="flex justify-end gap-2 mt-4 pt-4 border-t border-gray-100">
                                      <button
                                        onClick={() => setEditingBenefit(b)}
                                        className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                      >
                                        <Edit2 size={18} />
                                      </button>
                                      <button
                                        onClick={() => handleDeleteBenefit(b.id!)}
                                        className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                      >
                                        <Trash2 size={18} />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              ))}
                              {recruitmentBenefits.length === 0 && (
                                <div className="col-span-full bg-white p-8 rounded-lg border border-dashed border-gray-200 text-center text-gray-500">
                                  Chưa có chế độ đãi ngộ nào được thiết lập.
                                </div>
                              )}
                            </div>
                          )}
                        </>
                      )}

                      {/* 3. PROCESS SECTION */}
                      {recruitmentSubTab === 'process' && (
                        <>
                          {(isAdding || editingProcessStep) ? (
                            <form onSubmit={handleSaveProcessStep} className="bg-white p-6 rounded-lg shadow-md space-y-4">
                              <h4 className="font-bold text-lg mb-4">{isAdding ? 'Thêm bước quy trình mới' : 'Chỉnh sửa bước quy trình'}</h4>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                  <label className="block text-sm font-medium text-gray-700 mb-1">Mã bước (Ví dụ: 01, 02)</label>
                                  <input
                                    type="text"
                                    required
                                    value={editingProcessStep?.step || ''}
                                    onChange={(e) => setEditingProcessStep({ ...editingProcessStep!, step: e.target.value })}
                                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none"
                                    placeholder="Ví dụ: 01"
                                  />
                                </div>
                                <div>
                                  <label className="block text-sm font-medium text-gray-700 mb-1">Tên bước</label>
                                  <input
                                    type="text"
                                    required
                                    value={editingProcessStep?.title || ''}
                                    onChange={(e) => setEditingProcessStep({ ...editingProcessStep!, title: e.target.value })}
                                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none"
                                    placeholder="Ví dụ: Phỏng vấn chuyên sâu"
                                  />
                                </div>
                              </div>
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Mô tả quy trình</label>
                                <textarea
                                  required
                                  rows={4}
                                  value={editingProcessStep?.description || ''}
                                  onChange={(e) => setEditingProcessStep({ ...editingProcessStep!, description: e.target.value })}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none"
                                  placeholder="Nhập mô tả chi tiết quy trình thực hiện ở bước này..."
                                ></textarea>
                              </div>
                              <div className="flex justify-end gap-3 pt-4">
                                <button
                                  type="button"
                                  onClick={() => { setEditingProcessStep(null); setIsAdding(false); }}
                                  className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                                >
                                  Hủy bỏ
                                </button>
                                <button
                                  type="submit"
                                  className="flex items-center gap-2 px-6 py-2 bg-[var(--color-primary)] text-white rounded-lg hover:bg-[var(--color-primary-light)] transition-colors"
                                >
                                  <Save size={18} /> Lưu bước quy trình
                                </button>
                              </div>
                            </form>
                          ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                              {recruitmentProcess.map((item) => (
                                <div key={item.id} className="bg-white p-4 rounded-lg shadow-sm border border-gray-100 flex flex-col justify-between">
                                  <div>
                                    <div className="flex justify-between items-start mb-2">
                                      <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-1 rounded-full uppercase">
                                        Bước {item.step}
                                      </span>
                                    </div>
                                    <h4 className="font-bold text-[var(--color-text-dark)] mb-2">{item.title}</h4>
                                    <p className="text-sm text-gray-600 line-clamp-3 mb-2">{item.description}</p>
                                  </div>
                                  {canEditContent && (
                                    <div className="flex justify-end gap-2 mt-4 pt-4 border-t border-gray-100">
                                      <button
                                        onClick={() => setEditingProcessStep(item)}
                                        className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                      >
                                        <Edit2 size={18} />
                                      </button>
                                      <button
                                        onClick={() => handleDeleteProcessStep(item.id!)}
                                        className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                      >
                                        <Trash2 size={18} />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              ))}
                              {recruitmentProcess.length === 0 && (
                                <div className="col-span-full bg-white p-8 rounded-lg border border-dashed border-gray-200 text-center text-gray-500">
                                  Chưa có bước quy trình nào được thiết lập.
                                </div>
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {/* Team Tab */}
                  {activeTab === 'team' && (
                    <div className="space-y-6">
                      <div className="flex justify-between items-center border-b border-gray-100 pb-4">
                        <div>
                          <h3 className="text-2xl font-serif font-bold text-slate-900">
                            {(isAdding || editingTeam) ? (isAdding ? 'Thêm thành viên mới' : 'Hiệu chỉnh nội dung chi tiết') : 'Danh sách thành viên'}
                          </h3>
                          <p className="text-xs text-slate-500 mt-1">
                            {(isAdding || editingTeam) ? 'Nhập thông tin chi tiết và lưu hồ sơ chuyên môn' : 'Quản lý thông tin hồ sơ và danh sách hội đồng luật sư'}
                          </p>
                        </div>
                        
                        {(isAdding || editingTeam) ? (
                          <button
                            type="button"
                            onClick={() => { setEditingTeam(null); setIsAdding(false); }}
                            className="text-xs font-bold text-slate-400 hover:text-slate-600 uppercase tracking-wider flex items-center gap-1 transition-colors"
                          >
                            <X size={14} /> HỦY BỎ
                          </button>
                        ) : (
                          canEditContent && (
                            <button
                              onClick={() => {
                                setEditingTeam({ id: 0, name: '', title: '', description: '', image: '', email: '', phone: '', specialties: '', degrees: '' });
                                setIsAdding(true);
                              }}
                              className="flex items-center gap-2 px-5 py-2.5 bg-slate-900 text-white rounded-xl hover:bg-slate-800 transition-all font-semibold text-sm shadow-sm"
                            >
                              <Plus size={16} /> Thêm mới
                            </button>
                          )
                        )}
                      </div>

                      {(isAdding || editingTeam) ? (
                        <TeamEditorForm
                          member={editingTeam}
                          systemTitles={SYSTEM_TITLES}
                          onMemberChange={setEditingTeam}
                          onImageUpload={handleImageUpload}
                          onSubmit={handleSaveTeam}
                          onCancel={() => { setEditingTeam(null); setIsAdding(false); }}
                        />
                      ) : (
                        <div className="space-y-6">
                          {canEditContent && (
                            <div className="bg-amber-50/40 border border-amber-200/50 p-5 rounded-2xl">
                              <div className="flex justify-between items-center">
                                <div className="flex items-center gap-2">
                                  <Edit2 className="text-amber-700" size={16} />
                                  <div>
                                    <h4 className="font-bold text-slate-800 text-sm">Chỉnh sửa tiêu đề & Mô tả phần Đội Ngũ</h4>
                                    <p className="text-xs text-slate-500">Cập nhật subtitle, title (dùng **để tô vàng**) và mô tả hiển thị ở trang chủ</p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setIsEditingTeamHeader(!isEditingTeamHeader)}
                                  className="px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-800 font-bold text-xs rounded-lg transition-colors"
                                >
                                  {isEditingTeamHeader ? 'Thu gọn' : 'Chỉnh sửa'}
                                </button>
                              </div>
                              
                              {isEditingTeamHeader && (
                                <div className="mt-4 space-y-4 bg-white p-5 rounded-xl border border-amber-100 shadow-sm">
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Subtitle (Tiêu đề nhỏ)</label>
                                      <input
                                        type="text"
                                        value={teamHeaderSettings.team_subtitle}
                                        onChange={(e) => setTeamHeaderSettings({...teamHeaderSettings, team_subtitle: e.target.value})}
                                        className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm text-slate-800"
                                      />
                                    </div>
                                    <div>
                                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Title (Tiêu đề chính - Dùng **để tô vàng**)</label>
                                      <input
                                        type="text"
                                        value={teamHeaderSettings.team_title}
                                        onChange={(e) => setTeamHeaderSettings({...teamHeaderSettings, team_title: e.target.value})}
                                        className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm text-slate-800"
                                        placeholder="Đội Ngũ **Luật Sư Cộng Sự** Cấp Cao"
                                      />
                                    </div>
                                  </div>
                                  <div>
                                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Description (Mô tả chi tiết)</label>
                                    <textarea
                                      value={teamHeaderSettings.team_description}
                                      onChange={(e) => setTeamHeaderSettings({...teamHeaderSettings, team_description: e.target.value})}
                                      rows={3}
                                      className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-[var(--color-primary)] outline-none text-sm text-slate-800"
                                    />
                                  </div>
                                  <div className="flex justify-end gap-2">
                                    <button
                                      type="button"
                                      disabled={isSavingTeamHeader}
                                      onClick={handleSaveTeamHeader}
                                      className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition-all flex items-center gap-1.5"
                                    >
                                      {isSavingTeamHeader ? 'Đang lưu...' : 'Lưu tiêu đề'}
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}

                          <TeamMemberGrid
                            members={team}
                            canEdit={canEditContent}
                            onEdit={setEditingTeam}
                            onDelete={handleDeleteTeam}
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {/* Messages Tab */}
                  {activeTab === 'messages' && (
                    <div className="flex flex-col border border-gray-200 rounded-lg overflow-hidden bg-white">
                      
                      <div className="flex border-b border-gray-200 p-2 gap-2 bg-gray-50/50">
                        <button 
                          onClick={() => setActiveMessageTab('live')}
                          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${activeMessageTab === 'live' ? 'bg-white shadow-sm text-blue-800' : 'text-gray-600 hover:bg-gray-200'}`}
                        >
                          Danh sách Chat Trực tuyến
                        </button>
                        <button 
                          onClick={() => setActiveMessageTab('form')}
                          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors flex items-center gap-2 ${activeMessageTab === 'form' ? 'bg-white shadow-sm text-blue-800' : 'text-gray-600 hover:bg-gray-200'}`}
                        >
                          Yêu cầu từ Form Liên hệ
                          {formMessages.filter(m => !m.is_read).length > 0 && (
                            <span className="bg-red-500 text-white text-[10px] px-2 py-0.5 rounded-lg">{formMessages.filter(m => !m.is_read).length}</span>
                          )}
                        </button>
                      </div>

                    {activeMessageTab === 'live' ? (
                      <div className="h-[600px] flex bg-white">
                        {/* Threads List Sidebar */}
                        <div className="w-1/3 border-r border-gray-200 flex flex-col bg-gray-50/50">
                          <div className="p-4 border-b border-gray-200 bg-white">
                            <h3 className="font-bold text-[var(--color-text-dark)]">Danh sách Chat</h3>
                          </div>
                          <div className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-2">
                            {messages.map((thread: any) => (
                              <div 
                                key={thread.visitor_id}
                                onClick={() => setActiveVisitorId(thread.visitor_id)}
                                className={`p-3 rounded-lg cursor-pointer transition-colors ${activeVisitorId === thread.visitor_id ? 'bg-[var(--color-primary)] text-white shadow-md' : 'bg-white border border-gray-100 hover:border-blue-300 hover:shadow-sm'}`}
                              >
                                <div className="flex justify-between items-start mb-1">
                                  <span className="font-semibold text-sm truncate flex-1">Khách: {thread.visitor_id.substring(0,8)}</span>
                                  {thread.unread_count > 0 && (
                                    <span className="bg-red-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-lg ml-2 shrink-0">
                                      {thread.unread_count} mới
                                    </span>
                                  )}
                                </div>
                                <p className={`text-xs truncate ${activeVisitorId === thread.visitor_id ? 'text-gray-100' : 'text-gray-600'} ${thread.unread_count > 0 ? 'font-bold' : ''}`}>
                                  {thread.last_sender === 'admin' ? 'Bạn: ' : ''}{thread.last_message || 'File đính kèm'}
                                </p>
                                <div className={`text-[10px] mt-2 text-right ${activeVisitorId === thread.visitor_id ? 'text-gray-200' : 'text-gray-400'}`}>
                                  {new Date(thread.last_message_time).toLocaleString('vi-VN')}
                                </div>
                              </div>
                            ))}
                            {messages.length === 0 && (
                              <div className="text-center p-4 text-gray-600 text-sm">Chưa có cuộc trò chuyện nào</div>
                            )}
                          </div>
                        </div>

                        {/* Chat Window */}
                        <div className="flex-1 flex flex-col bg-slate-50">
                        {activeVisitorId ? (
                           <>
                             <div className="p-4 border-b border-gray-200 bg-white shadow-sm z-10 flex justify-between items-center shrink-0">
                               <div className="flex items-center gap-3">
                                 <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center text-blue-600 font-bold">
                                   KH
                                 </div>
                                 <div>
                                   <h4 className="font-bold text-[var(--color-text-dark)]">Khách: {activeVisitorId.substring(0,8)}</h4>
                                   <span className="text-xs text-green-500 flex items-center gap-1">
                                     <span className="w-2 h-2 rounded-full bg-green-500 inline-block"></span> Đang trực tuyến
                                   </span>
                                 </div>
                               </div>
                             </div>

                             <div className="flex-1 p-4 overflow-y-auto custom-scrollbar flex flex-col gap-4">
                               {visitorMessages.map((msg, i) => {
                                 const isAdmin = msg.sender_type === 'admin';
                                 return (
                                   <div key={i} className={`flex max-w-[70%] ${isAdmin ? 'self-end' : 'self-start'}`}>
                                     {!isAdmin && (
                                       <div className="w-8 h-8 rounded-full bg-blue-500 shrink-0 flex items-center justify-center text-white mr-2 mt-auto text-xs font-bold shadow-sm">
                                         KH
                                       </div>
                                     )}
                                     <div className={`flex flex-col gap-1 ${isAdmin ? 'items-end' : 'items-start'}`}>
                                       <div 
                                         className={`px-4 py-2.5 text-sm shadow-sm ${
                                           isAdmin 
                                             ? 'bg-[var(--color-primary)] text-white rounded-lg rounded-lg' 
                                             : 'bg-white text-[var(--color-text-dark)] rounded-lg rounded-lg border border-gray-100'
                                         }`}
                                       >
                                         {msg.content}
                                         {(msg.file_url || msg.fileUrl) && (
                                           <a 
                                             href={msg.file_url || msg.fileUrl} 
                                             target="_blank" 
                                             rel="noopener noreferrer"
                                             aria-label={`Mở tệp đính kèm: ${msg.file_name || msg.fileName || 'Tệp đính kèm'}`}
                                             className={`mt-2 flex items-center gap-2 p-2 rounded-lg ${isAdmin ? 'bg-black/10' : 'bg-gray-50 border border-gray-100'} hover:opacity-80 transition-opacity`}
                                           >
                                             {(msg.file_url || msg.fileUrl).match(/\.(jpeg|jpg|gif|png|webp)$/i) ? (
                                               <div aria-hidden="true" className="h-[150px] w-[250px] rounded-lg bg-black/10 cursor-pointer" />
                                             ) : (
                                               <>
                                                <FileText size={16} />
                                                <span className="text-sm truncate max-w-[200px] font-medium">{msg.file_name || msg.fileName || 'Tệp đính kèm'}</span>
                                               </>
                                             )}
                                           </a>
                                         )}
                                       </div>
                                       <span className="text-[10px] text-gray-400 px-1 font-medium select-none">
                                         {new Date(msg.created_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                                       </span>
                                     </div>
                                   </div>
                                 )
                               })}
                               <div ref={visitorEndRef} />
                             </div>

                             <div className="p-4 bg-white border-t border-gray-200 shrink-0">
                               <div className="flex items-end gap-2 bg-gray-50 rounded-lg border border-gray-200 p-2 focus-within:border-[var(--color-primary)] focus-within:ring-1 focus-within:ring-[var(--color-primary)] transition-all">
                                 <button 
                                   onClick={() => adminFileInputRef.current?.click()}
                                   disabled={isUploadingObj}
                                   className="p-2.5 text-gray-600 hover:text-[var(--color-primary)] hover:bg-white rounded-lg transition-colors shrink-0"
                                   title="Đính kèm tệp"
                                 >
                                   <Paperclip size={20} />
                                 </button>
                                 <input 
                                   type="file" 
                                   ref={adminFileInputRef} 
                                   className="hidden" 
                                   onChange={handleAdminFileUpload}
                                 />
                                 
                                 <textarea 
                                   value={adminInput}
                                   onChange={(e) => setAdminInput(e.target.value)}
                                   onKeyDown={(e) => {
                                     if (e.key === 'Enter' && !e.shiftKey) {
                                       e.preventDefault();
                                       sendAdminMessage();
                                     }
                                   }}
                                   placeholder={isUploadingObj ? "Đang tải tệp lên..." : "Nhập phản hồi cho khách hàng..."}
                                   className="w-full bg-transparent border-none outline-none resize-none max-h-32 text-sm py-3 px-2 placeholder:text-gray-400"
                                   rows={Math.min(4, adminInput.split('\n').length || 1)}
                                   disabled={isUploadingObj}
                                 />
                                 
                                 <button 
                                   onClick={sendAdminMessage}
                                   disabled={(!adminInput.trim() && !isUploadingObj) || isUploadingObj}
                                   className="p-2.5 bg-[var(--color-primary)] text-white gap-2 rounded-lg hover:bg-[var(--color-primary-light)] transition-colors disabled:opacity-50 shrink-0 shadow-sm flex items-center font-medium"
                                   title="Gửi tin nhắn"
                                 >
                                   <Send size={18} /> Gửi
                                 </button>
                               </div>
                             </div>
                           </>
                        ) : (
                          <div className="h-full flex flex-col items-center justify-center text-gray-400 space-y-4">
                            <MessageSquare size={64} className="text-gray-300" />
                            <p>Chọn một cuộc trò chuyện để bắt đầu phản hồi</p>
                          </div>
                        )}
                      </div>
                    </div>
                    ) : (
                      <div className="flex-1 p-6 overflow-y-auto custom-scrollbar h-[600px] bg-white">
                        <div className="mb-4">
                          <h3 className="font-bold text-[var(--color-text-dark)] text-lg">Danh sách Yêu cầu từ Form Liên hệ</h3>
                          <p className="text-sm text-gray-600">Các tin nhắn được gửi từ biểu mẫu ngoài trang web.</p>
                        </div>
                        {formMessages.length === 0 ? (
                          <div className="text-center p-8 text-gray-600 border border-dashed border-gray-200 rounded-lg">Chưa có yêu cầu tư vấn nào</div>
                        ) : (
                          <div className="space-y-4">
                            {formMessages.map((msg: any) => (
                              <div key={msg.id} className={`p-4 border rounded-lg overflow-hidden shadow-sm transition-all ${msg.is_read ? 'bg-gray-50 border-gray-100' : 'bg-white border-blue-200 ring-1 ring-blue-50'}`}>
                                <div className="flex justify-between items-start mb-3">
                                  <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-full bg-[var(--color-primary)] text-white flex items-center justify-center font-bold text-sm">
                                      {msg.name?.substring(0, 2).toUpperCase() || 'KH'}
                                    </div>
                                    <div>
                                      <h4 className="font-bold text-[var(--color-text-dark)] flex items-center gap-2">
                                        {msg.name}
                                        {!msg.is_read && <span className="bg-blue-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-lg">Mới</span>}
                                      </h4>
                                      <div className="flex items-center gap-3 text-xs text-gray-600 mt-1">
                                        <span className="flex items-center gap-1"><Phone size={12}/> {msg.phone}</span>
                                        {msg.email && <span className="flex items-center gap-1"><Mail size={12}/> {msg.email}</span>}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="text-xs text-gray-400 flex flex-col items-end gap-2">
                                    {new Date(msg.created_at).toLocaleString('vi-VN')}
                                    {!msg.is_read && (
                                      <button 
                                        onClick={async () => {
                                          await fetchApi(`/api/messages/${msg.id}`, {
                                            method: 'PUT',
                                            headers: {'Content-Type': 'application/json'},
                                            body: JSON.stringify({ is_read: true })
                                          });
                                          // Refresh data
                                          const t = Date.now();
                                          const formMsgsRes = await fetchApi(`/api/messages?t=${t}`);
                                          if (formMsgsRes.ok) setFormMessages(await formMsgsRes.json());
                                          fetchData();
                                        }}
                                        className="text-blue-600 hover:text-blue-800 font-medium bg-blue-50 px-2 py-1 rounded-lg"
                                      >
                                        Đánh dấu đã đọc
                                      </button>
                                    )}
                                  </div>
                                </div>
                                <div className="p-3 bg-gray-50 rounded-lg text-sm text-gray-700 whitespace-pre-wrap border border-gray-100 mt-2">
                                  {msg.content}
                                  {msg.file_url && (
                                    <div className="mt-3 pt-3 border-t border-gray-200 flex items-center justify-between">
                                      <div className="flex items-center gap-2 text-xs text-gray-600 bg-white px-3 py-2 rounded border border-gray-100">
                                        <FileText size={16} className="text-blue-500" />
                                        <span className="font-medium max-w-xs truncate">{msg.file_name || 'Tài liệu đính kèm'}</span>
                                      </div>
                                      <a
                                        href={msg.file_url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold px-3 py-1.5 rounded transition flex items-center gap-1"
                                      >
                                        Xem tài liệu
                                      </a>
                                    </div>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                    </div>
                  )}

                  {/* Dashboard Overview Tab */}
                  {activeTab === 'dashboard_overview' && (
                    <DashboardOverview
                      user={user}
                      language={language}
                    />
                  )}

                  {/* Stats Tab */}
                  {activeTab === 'stats' && (
                    <div className="space-y-8">
                      {/* Top Header & Range Controls */}
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-xl border border-gray-100 shadow-sm">
                        <div>
                          <h3 className="text-xl font-bold text-[var(--color-text-dark)] flex items-center gap-2">
                            <BarChart3 className="text-[var(--color-primary)]" size={24} />
                            Thống kê Truy cập Website & Hiệu suất Dịch vụ Pháp lý
                          </h3>
                          <p className="text-sm text-gray-500 mt-1">
                            Phân tích lưu lượng truy cập hàng ngày của khách hàng và hiệu quả của các dịch vụ pháp lý
                          </p>
                        </div>

                        <div className="flex items-center gap-2 self-start md:self-auto bg-gray-100 p-1.5 rounded-lg text-xs font-semibold">
                          <button
                            type="button"
                            onClick={() => setStatsRange('7d')}
                            className={`px-3 py-1.5 rounded-md transition-all cursor-pointer ${statsRange === '7d' ? 'bg-white text-[var(--color-primary)] shadow-sm font-bold' : 'text-gray-600 hover:text-gray-900'}`}
                          >
                            7 Ngày
                          </button>
                          <button
                            type="button"
                            onClick={() => setStatsRange('14d')}
                            className={`px-3 py-1.5 rounded-md transition-all cursor-pointer ${statsRange === '14d' ? 'bg-white text-[var(--color-primary)] shadow-sm font-bold' : 'text-gray-600 hover:text-gray-900'}`}
                          >
                            14 Ngày
                          </button>
                          <button
                            type="button"
                            onClick={() => setStatsRange('30d')}
                            className={`px-3 py-1.5 rounded-md transition-all cursor-pointer ${statsRange === '30d' ? 'bg-white text-[var(--color-primary)] shadow-sm font-bold' : 'text-gray-600 hover:text-gray-900'}`}
                          >
                            30 Ngày
                          </button>
                          <button
                            type="button"
                            onClick={() => setStatsRange('all')}
                            className={`px-3 py-1.5 rounded-md transition-all cursor-pointer ${statsRange === 'all' ? 'bg-white text-[var(--color-primary)] shadow-sm font-bold' : 'text-gray-600 hover:text-gray-900'}`}
                          >
                            Tất cả
                          </button>
                        </div>
                      </div>

                      <StatisticsSummary chartData={filteredChartData} legalPerformance={legalPerfData} />

                      <WebsiteTrafficChart
                        data={filteredChartData}
                        chartType={websiteChartType}
                        onChartTypeChange={setWebsiteChartType}
                      />

                      {/* Chart 2 & 3: Hiệu Suất Các Dịch Vụ Pháp Lý */}
                      <ServicePerformanceCharts
                        legalPerformance={legalPerfData}
                        metric={serviceChartMetric}
                        onMetricChange={setServiceChartMetric}
                      />

                      {/* Chart 4: Xu Hướng Nhu Cầu Dịch Vụ Pháp Lý Theo Tháng */}
                      <MonthlyDemandChart data={monthlyTrendData} />

                      {/* Bảng Chi Tiết Hiệu Suất Dịch Vụ Pháp Lý */}
                      <LegalPerformanceReport items={legalPerfData} />

                    </div>
                  )}

                  {activeTab === 'users' && canAccessUserWorkspace && (
                    <UsersManagementTab
                      users={users}
                      editingUser={editingUser}
                      usersSubTab={usersSubTab}
                      setUsersSubTab={setUsersSubTab}
                      isAdding={isAdding}
                      setIsAdding={setIsAdding}
                      setEditingUser={setEditingUser}
                      createOnlyUserAccounts={createOnlyUserAccounts}
                      canManageUsers={canManageUsers}
                      offices={offices}
                      language={language}
                      showPracticeDropdown={showPracticeDropdown}
                      setShowPracticeDropdown={setShowPracticeDropdown}
                      departmentPermissions={departmentPermissions}
                      setDepartmentPermissions={setDepartmentPermissions}
                      handleSaveUser={handleSaveUser}
                      handleEmployeeAvatarUpload={handleEmployeeAvatarUpload}
                      isUploadingEmployeeAvatar={isUploadingEmployeeAvatar}
                      handleDeleteUser={handleDeleteUser}
                      handleResetUserAccount={handleResetUserAccount}
                      setBusinessCardUser={setBusinessCardUser}
                      setEmployeeCardUser={setEmployeeCardUser}
                      generateStaffCode={generateStaffCode}
                    />
                  )}



                  {/* Offices Tab */}
                  {activeTab === 'offices' && canManageUsers && (
                    <div className="space-y-6 animate-in fade-in duration-200">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <h3 className="text-2xl font-bold text-slate-800 font-serif">Hệ Thống Văn Phòng</h3>
                          <p className="text-slate-500 mt-1">Quản lý mạng lưới chi nhánh, trụ sở và toạ độ bản đồ</p>
                        </div>
                        {!editingOffice && !isAdding && (
                          <button
                            onClick={() => {
                              setEditingOffice({
                                name: '',
                                short_name: '',
                                region: 'south',
                                address: '',
                                phone: '',
                                email: '',
                                map_url: '',
                                is_headquarters: 0,
                                latitude: 10.784206,
                                longitude: 106.666993
                              });
                              setIsAdding(true);
                            }}
                            className="bg-[var(--color-primary)] text-white font-bold py-2.5 px-5 rounded-lg flex items-center gap-2 hover:bg-slate-800 transition-colors shadow-sm text-sm cursor-pointer"
                          >
                            <Plus size={18} /> Thêm văn phòng
                          </button>
                        )}
                      </div>

                      {editingOffice || isAdding ? (
                        <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
                          <div className="p-6 border-b border-slate-200">
                            <h4 className="text-xl font-bold text-[var(--color-primary)] font-serif">
                              {editingOffice?.id ? 'Chỉnh sửa văn phòng' : 'Thêm văn phòng mới'}
                            </h4>
                          </div>
                          <form onSubmit={handleSaveOffice} className="p-6 space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div className="space-y-1">
                                <label className="block text-sm font-semibold text-slate-700">Tên văn phòng <span className="text-red-500">*</span></label>
                                <input type="text" required value={editingOffice?.name || ''} onChange={e => setEditingOffice({ ...editingOffice, name: e.target.value })} placeholder="Ví dụ: Chi nhánh Đà Nẵng" className="w-full px-3.5 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-500 text-sm" />
                              </div>
                              <div className="space-y-1">
                                <label className="block text-sm font-semibold text-slate-700">Tên viết tắt (hiển thị tab) <span className="text-red-500">*</span></label>
                                <input type="text" required value={editingOffice?.short_name || ''} onChange={e => setEditingOffice({ ...editingOffice, short_name: e.target.value })} placeholder="Ví dụ: Đà Nẵng" className="w-full px-3.5 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-500 text-sm" />
                              </div>
                              <div className="space-y-1">
                                <label className="block text-sm font-semibold text-slate-700">Khu vực <span className="text-red-500">*</span></label>
                                <select value={editingOffice?.region || 'south'} onChange={e => setEditingOffice({ ...editingOffice, region: e.target.value })} className="w-full px-3.5 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-500 text-sm">
                                  <option value="north">Miền Bắc</option>
                                  <option value="central">Miền Trung</option>
                                  <option value="south">Miền Nam</option>
                                </select>
                              </div>

                              <div className="space-y-1">
                                <label className="block text-sm font-semibold text-slate-700">Số điện thoại <span className="text-red-500">*</span></label>
                                <input
                                  type="text"
                                  required
                                  value={editingOffice?.phone || ''}
                                  onChange={e => setEditingOffice({ ...editingOffice, phone: e.target.value })}
                                  placeholder="Ví dụ: 1900 3330"
                                  className="w-full px-3.5 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-500 text-sm"
                                />
                              </div>

                              <div className="space-y-1">
                                <label className="block text-sm font-semibold text-slate-700">Email liên hệ <span className="text-red-500">*</span></label>
                                <input
                                  type="email"
                                  required
                                  value={editingOffice?.email || ''}
                                  onChange={e => setEditingOffice({ ...editingOffice, email: e.target.value })}
                                  placeholder="Ví dụ: info@anhduonglaw.vn"
                                  className="w-full px-3.5 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-500 text-sm"
                                />
                              </div>

                              <div className="space-y-1">
                                <label className="block text-sm font-semibold text-slate-700">Đường dẫn Google Maps (Liên kết ngoài)</label>
                                <input
                                  type="text"
                                  value={editingOffice?.map_url || ''}
                                  onChange={e => setEditingOffice({ ...editingOffice, map_url: e.target.value })}
                                  placeholder="https://maps.google.com/?q=..."
                                  className="w-full px-3.5 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-500 text-sm"
                                />
                              </div>

                              <div className="space-y-1">
                                <label className="block text-sm font-semibold text-slate-700">Kinh độ (Latitude trên bản đồ)</label>
                                <input
                                  type="number"
                                  step="any"
                                  value={editingOffice?.latitude || 10.784206}
                                  onChange={e => setEditingOffice({ ...editingOffice, latitude: parseFloat(e.target.value) || 0 })}
                                  className="w-full px-3.5 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-500 text-sm"
                                />
                              </div>

                              <div className="space-y-1">
                                <label className="block text-sm font-semibold text-slate-700">Vĩ độ (Longitude trên bản đồ)</label>
                                <input
                                  type="number"
                                  step="any"
                                  value={editingOffice?.longitude || 106.666993}
                                  onChange={e => setEditingOffice({ ...editingOffice, longitude: parseFloat(e.target.value) || 0 })}
                                  className="w-full px-3.5 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-500 text-sm"
                                />
                              </div>
                            </div>

                            <div className="space-y-1">
                              <label className="block text-sm font-semibold text-slate-700">Địa chỉ cụ thể <span className="text-red-500">*</span></label>
                              <textarea
                                required
                                rows={2}
                                value={editingOffice?.address || ''}
                                onChange={e => setEditingOffice({ ...editingOffice, address: e.target.value })}
                                placeholder="Địa chỉ chi tiết của chi nhánh..."
                                className="w-full px-3.5 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-500 text-sm resize-none"
                              />
                            </div>

                            <div className="flex items-center gap-2 pt-2">
                              <input
                                id="is_headquarters"
                                type="checkbox"
                                checked={!!editingOffice?.is_headquarters}
                                onChange={e => setEditingOffice({ ...editingOffice, is_headquarters: e.target.checked ? 1 : 0 })}
                                className="h-4 w-4 text-amber-600 focus:ring-amber-500 border-slate-300 rounded cursor-pointer"
                              />
                              <label htmlFor="is_headquarters" className="text-sm font-bold text-amber-800 select-none cursor-pointer">
                                Đặt làm Trụ sở chính (Các văn phòng khác sẽ tự động chuyển thành chi nhánh)
                              </label>
                            </div>

                            <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingOffice(null);
                                  setIsAdding(false);
                                }}
                                className="px-4 py-2 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-lg text-sm font-bold transition-colors cursor-pointer"
                              >
                                Hủy bỏ
                              </button>
                              <button
                                type="submit"
                                className="px-5 py-2 bg-[var(--color-primary)] text-white hover:bg-slate-800 rounded-lg text-sm font-bold transition-colors shadow-sm cursor-pointer"
                              >
                                Lưu lại
                              </button>
                            </div>
                          </form>
                        </div>
                      ) : (
                        <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
                          {offices.length === 0 ? (
                            <div className="p-12 text-center text-slate-500">
                              <Building2 size={48} className="mx-auto text-slate-300 mb-3" />
                              <p className="font-bold">Chưa có văn phòng nào</p>
                              <p className="text-sm mt-1 text-slate-400">Vui lòng nhấp vào nút "Thêm văn phòng" để tạo mới chi nhánh.</p>
                            </div>
                          ) : (
                            <div className="overflow-x-auto">
                              <table className="w-full text-left border-collapse">
                                <thead>
                                  <tr className="bg-slate-50 text-slate-500 text-xs font-bold uppercase tracking-wider border-b border-slate-200">
                                    <th className="p-4 pl-6">Tên văn phòng</th>
                                    <th className="p-4">Khu vực</th>
                                    <th className="p-4">Thông tin liên hệ</th>
                                    <th className="p-4">Bản đồ (Tọa độ)</th>
                                    <th className="p-4 pr-6 text-right">Thao tác</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-sm text-slate-700 font-medium">
                                  {offices.map((off) => (
                                    <tr key={off.id} className="hover:bg-slate-50/55 transition-colors">
                                      <td className="p-4 pl-6">
                                        <div className="flex items-center gap-2">
                                          <span className="font-bold text-slate-800">{off.name}</span>
                                          {off.is_headquarters === 1 && (
                                            <span className="text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200 px-2.5 py-0.5 rounded-full">
                                              Trụ sở chính
                                            </span>
                                          )}
                                        </div>
                                        <div className="text-xs text-slate-500 font-normal mt-1 max-w-sm line-clamp-2">
                                          {off.address}
                                        </div>
                                      </td>
                                      <td className="p-4">
                                        {off.region === 'north' && <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-100">Miền Bắc</span>}
                                        {off.region === 'central' && <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-orange-50 text-orange-700 border border-orange-100">Miền Trung</span>}
                                        {off.region === 'south' && <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-100">Miền Nam</span>}
                                      </td>
                                      <td className="p-4 text-xs space-y-0.5">
                                        <div className="flex items-center gap-1.5">
                                          <Phone size={12} className="text-slate-400" />
                                          <span>{off.phone}</span>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                          <Mail size={12} className="text-slate-400" />
                                          <span>{off.email}</span>
                                        </div>
                                      </td>
                                      <td className="p-4 text-xs font-mono text-slate-500">
                                        <div>Lat: {off.latitude}</div>
                                        <div>Lng: {off.longitude}</div>
                                      </td>
                                      <td className="p-4 pr-6 text-right">
                                        <div className="flex items-center justify-end gap-2">
                                          <button
                                            onClick={() => {
                                              setEditingOffice(off);
                                              setIsAdding(false);
                                            }}
                                            className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                                            title="Sửa"
                                          >
                                            <Edit2 size={16} />
                                          </button>
                                          <button
                                            onClick={() => handleDeleteOffice(off.id)}
                                            className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                            title="Xóa"
                                          >
                                            <Trash2 size={16} />
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}




{/* Contact & CMS Management Tab */}
                  {activeTab === 'contacts' && (canManageUsers || canEditContent) && (
                    <div className="space-y-6 animate-in fade-in duration-200">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <h3 className="text-2xl font-bold text-slate-800 font-serif">Quản lý nội dung Website</h3>
                          <p className="text-slate-500 mt-1">Quản lý logo Website, CMS, cổng Khách hàng; cập nhật Banner Hero, nội dung Giới thiệu và thông tin liên hệ</p>
                        </div>
                      </div>

                      {/* Sub-tabs bar for CMS */}
                      <div className="flex items-center gap-2 border-b border-slate-200 overflow-x-auto pb-3 custom-scrollbar">
                        <button
                          type="button"
                          onClick={() => setCmsSubTab('logo')}
                          className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 cursor-pointer transition-all whitespace-nowrap ${
                            cmsSubTab === 'logo'
                              ? 'bg-[var(--color-primary)] text-white shadow-md'
                              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                          }`}
                        >
                          <ImageIcon size={16} />
                          <span>Logo Website / CMS / Cổng Khách hàng</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setCmsSubTab('hero')}
                          className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 cursor-pointer transition-all whitespace-nowrap ${
                            cmsSubTab === 'hero'
                              ? 'bg-[var(--color-primary)] text-white shadow-md'
                              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                          }`}
                        >
                          <Layout size={16} />
                          <span>1. Banner Hero</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setCmsSubTab('about')}
                          className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 cursor-pointer transition-all whitespace-nowrap ${
                            cmsSubTab === 'about'
                              ? 'bg-[var(--color-primary)] text-white shadow-md'
                              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                          }`}
                        >
                          <FileText size={16} />
                          <span>2. Hình ảnh Giới thiệu</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setCmsSubTab('contact')}
                          className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 cursor-pointer transition-all whitespace-nowrap ${
                            cmsSubTab === 'contact'
                              ? 'bg-[var(--color-primary)] text-white shadow-md'
                              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                          }`}
                        >
                          <Phone size={16} />
                          <span>3. Hotline & Mạng Xã Hội</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                        {/* Configuration Form */}
                        <div className="lg:col-span-7 bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                          <form 
                            onSubmit={async (e) => {
                              e.preventDefault();
                              setIsSavingContacts(true);
                              setSaveContactsSuccess(null);
                              try {
                                const res = await fetchApi('/api/settings', {
                                  method: 'PUT',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify(contactSettings)
                                });
                                if (res.ok) {
                                  setSaveContactsSuccess(true);
                                  window.dispatchEvent(new Event('contact-settings-updated'));
                                  setTimeout(() => setSaveContactsSuccess(null), 3000);
                                } else {
                                  setSaveContactsSuccess(false);
                                }
                              } catch (err) {
                                console.error(err);
                                setSaveContactsSuccess(false);
                              } finally {
                                setIsSavingContacts(false);
                              }
                            }}
                            className="p-6 space-y-6"
                          >
                            {/* 1. LOGO TAB */}
                            {cmsSubTab === 'logo' && (
                              <div className="space-y-6 animate-in fade-in duration-150">
                                <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                                  <div className="p-2 bg-amber-500/10 text-amber-600 rounded-lg">
                                    <ImageIcon size={20} />
                                  </div>
                                  <div>
                                    <h4 className="text-base font-bold text-slate-800">Cấu hình Logo Hệ thống</h4>
                                    <p className="text-xs text-slate-500">Tùy chỉnh riêng biệt logo hiển thị trên Website chính, thanh tiêu đề quản trị CMS và cổng Khách Hàng</p>
                                  </div>
                                </div>

                                {/* 1.1 LOGO WEBSITE CHÍNH */}
                                <div className="p-4 bg-slate-50/50 rounded-xl border border-slate-150 space-y-4">
                                  <div className="flex items-center gap-2">
                                    <span className="p-1 bg-amber-50 text-amber-600 rounded-md"><Building2 size={14} /></span>
                                    <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">1. Logo chính của Website (Công ty)</span>
                                  </div>
                                  
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-3">
                                      <div>
                                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Tải ảnh lên từ máy tính</label>
                                        <div className="flex flex-wrap items-center gap-2">
                                          <label className="px-3.5 py-1.5 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 rounded-lg font-bold text-xs cursor-pointer flex items-center gap-1.5 transition-all">
                                            <Upload size={14} />
                                            <span>Tải mới</span>
                                            <input 
                                              type="file" 
                                              accept="image/*" 
                                              onChange={(e) => handleCmsFileUpload(e, 'logo_url')}
                                              className="hidden" 
                                            />
                                          </label>
                                          <button
                                            type="button"
                                            onClick={() => restoreDefaultCmsImage('logo_url', OFFICIAL_BRAND_LOGO_URL)}
                                            className="px-3 py-1.5 border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 rounded-lg text-[11px] font-semibold"
                                          >
                                            Khôi phục mặc định
                                          </button>
                                          {isUploadingImage && <span className="text-[11px] font-semibold text-indigo-600 animate-pulse">Đang tải...</span>}
                                        </div>
                                      </div>
                                      
                                      <div>
                                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Hoặc đường dẫn URL ảnh</label>
                                        <input
                                          type="text"
                                          value={contactSettings.logo_url || ''}
                                          onChange={(e) => setContactSettings({ ...contactSettings, logo_url: e.target.value })}
                                          placeholder={`Ví dụ: ${OFFICIAL_BRAND_LOGO_URL} hoặc https://...`}
                                          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:border-[var(--color-primary)] text-slate-800 bg-white text-xs font-mono"
                                        />
                                      </div>
                                    </div>
                                    
                                    <div className="bg-slate-900 rounded-lg p-3 flex flex-col justify-between border border-slate-800">
                                      <span className="text-[9px] font-bold text-slate-100 uppercase tracking-wider block mb-1.5">Xem trước trên nền tối (Navbar / Website)</span>
                                      <div className="flex items-center gap-3 bg-slate-950/80 p-2 rounded border border-slate-800">
                                        {contactSettings.logo_url && <CmsPreviewImage src={contactSettings.logo_url} alt="Logo Website" className="h-8 object-contain" loading="eager" />}
                                        <span className="text-white font-serif font-bold text-xs">ÁNH DƯƠNG <span className="text-amber-400">LAW</span></span>
                                      </div>
                                    </div>
                                  </div>
                                </div>

                                {/* 1.2 LOGO HỆ THỐNG CMS */}
                                <div className="p-4 bg-slate-50/50 rounded-xl border border-slate-150 space-y-4">
                                  <div className="flex items-center gap-2">
                                    <span className="p-1 bg-emerald-50 text-emerald-600 rounded-md"><LayoutDashboard size={14} /></span>
                                    <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">2. Logo Hệ thống Quản lý CMS</span>
                                  </div>
                                  
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-3">
                                      <div>
                                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Tải ảnh lên từ máy tính</label>
                                        <div className="flex flex-wrap items-center gap-2">
                                          <label className="px-3.5 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded-lg font-bold text-xs cursor-pointer flex items-center gap-1.5 transition-all">
                                            <Upload size={14} />
                                            <span>Tải mới</span>
                                            <input 
                                              type="file" 
                                              accept="image/*" 
                                              onChange={(e) => handleCmsFileUpload(e, 'logo_cms_url')}
                                              className="hidden" 
                                            />
                                          </label>
                                          <button
                                            type="button"
                                            onClick={() => restoreDefaultCmsImage('logo_cms_url', contactSettings.logo_url || OFFICIAL_BRAND_LOGO_URL)}
                                            className="px-3 py-1.5 border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 rounded-lg text-[11px] font-semibold"
                                          >
                                            Thay mới / Mặc định
                                          </button>
                                          {isUploadingImage && <span className="text-[11px] font-semibold text-emerald-600 animate-pulse">Đang tải...</span>}
                                        </div>
                                      </div>
                                      
                                      <div>
                                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Hoặc đường dẫn URL ảnh</label>
                                        <input
                                          type="text"
                                          value={contactSettings.logo_cms_url || ''}
                                          onChange={(e) => setContactSettings({ ...contactSettings, logo_cms_url: e.target.value })}
                                          placeholder={`Ví dụ: ${OFFICIAL_BRAND_LOGO_URL} hoặc https://...`}
                                          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:border-[var(--color-primary)] text-slate-800 bg-white text-xs font-mono"
                                        />
                                      </div>
                                    </div>
                                    
                                    <div className="bg-slate-100 rounded-lg p-3 flex flex-col justify-between border border-slate-200">
                                      <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5">Xem trước trên thanh tiêu đề CMS (Nền sáng)</span>
                                      <div className="flex items-center gap-3 bg-white p-2 rounded border border-slate-150 shadow-sm">
                                        {contactSettings.logo_cms_url && <CmsPreviewImage src={contactSettings.logo_cms_url} alt="Logo CMS" className="h-8 object-contain" loading="eager" />}
                                        <span className="text-slate-800 font-serif font-bold text-xs">Ánh Dương <span className="text-amber-600">Law CMS</span></span>
                                      </div>
                                    </div>
                                  </div>
                                </div>

                                {/* 1.3 LOGO CỔNG KHÁCH HÀNG & QUẢN LÝ KHÁCH */}
                                <div className="p-4 bg-slate-50/50 rounded-xl border border-slate-150 space-y-4">
                                  <div className="flex items-center gap-2">
                                    <span className="p-1 bg-blue-50 text-blue-600 rounded-md"><Users size={14} /></span>
                                    <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">3. Logo Quản lý & Cổng Khách Hàng</span>
                                  </div>
                                  
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-3">
                                      <div>
                                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Tải ảnh lên từ máy tính</label>
                                        <div className="flex flex-wrap items-center gap-2">
                                          <label className="px-3.5 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 rounded-lg font-bold text-xs cursor-pointer flex items-center gap-1.5 transition-all">
                                            <Upload size={14} />
                                            <span>Tải mới</span>
                                            <input 
                                              type="file" 
                                              accept="image/*" 
                                              onChange={(e) => handleCmsFileUpload(e, 'logo_portal_url')}
                                              className="hidden" 
                                            />
                                          </label>
                                          <button
                                            type="button"
                                            onClick={() => restoreDefaultCmsImage('logo_portal_url', contactSettings.logo_url || OFFICIAL_BRAND_LOGO_URL)}
                                            className="px-3 py-1.5 border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 rounded-lg text-[11px] font-semibold"
                                          >
                                            Thay mới / Mặc định
                                          </button>
                                          {isUploadingImage && <span className="text-[11px] font-semibold text-blue-600 animate-pulse">Đang tải...</span>}
                                        </div>
                                      </div>
                                      
                                      <div>
                                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Hoặc đường dẫn URL ảnh</label>
                                        <input
                                          type="text"
                                          value={contactSettings.logo_portal_url || ''}
                                          onChange={(e) => setContactSettings({ ...contactSettings, logo_portal_url: e.target.value })}
                                          placeholder={`Ví dụ: ${OFFICIAL_BRAND_LOGO_URL} hoặc https://...`}
                                          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:border-[var(--color-primary)] text-slate-800 bg-white text-xs font-mono"
                                        />
                                      </div>
                                    </div>
                                    
                                    <div className="bg-slate-100 rounded-lg p-3 flex flex-col justify-between border border-slate-200">
                                      <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5">Xem trước trên Cổng Khách Hàng (Nền sáng)</span>
                                      <div className="flex items-center gap-3 bg-white p-2 rounded border border-slate-150 shadow-sm">
                                        {contactSettings.logo_portal_url && <CmsPreviewImage src={contactSettings.logo_portal_url} alt="Logo Portal" className="h-8 object-contain" loading="eager" />}
                                        <span className="text-slate-800 font-serif font-bold text-xs">Cổng Khách Hàng</span>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* 2. HERO BANNER TAB */}
                            {cmsSubTab === 'hero' && (
                              <div className="space-y-6 animate-in fade-in duration-150">
                                <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                                  <div className="p-2 bg-blue-500/10 text-blue-600 rounded-lg">
                                    <Layout size={20} />
                                  </div>
                                  <div>
                                    <h4 className="text-base font-bold text-slate-800">Quản lý Hình Ảnh & Nội Dung Banner Hero</h4>
                                    <p className="text-xs text-slate-500">Thay đổi hình nền lớn, tiêu đề chính, phụ đề và đoạn giới thiệu ở trang chủ</p>
                                  </div>
                                </div>

                                <div>
                                  <label className="block text-sm font-semibold text-slate-700 mb-2">
                                    Tải hình ảnh Banner Hero từ máy tính
                                  </label>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <label className="px-4 py-2.5 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 rounded-lg font-bold text-xs cursor-pointer flex items-center gap-2 transition-all">
                                      <Upload size={16} />
                                      <span>Tải tệp hình nền Hero...</span>
                                      <input 
                                        type="file" 
                                        accept="image/*" 
                                        onChange={(e) => handleCmsFileUpload(e, 'hero_image_url')}
                                        className="hidden" 
                                      />
                                    </label>
                                    <button type="button" onClick={() => restoreDefaultCmsImage('hero_image_url', 'https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?q=60&w=1280&auto=format&fit=crop')} className="px-3 py-2 border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 rounded-lg text-xs font-semibold">
                                      Khôi phục mặc định
                                    </button>
                                    {isUploadingImage && <span className="text-xs font-semibold text-blue-600 animate-pulse">Đang tải...</span>}
                                  </div>
                                </div>

                                <div>
                                  <label className="block text-xs font-semibold text-slate-700 mb-1">URL Hình ảnh Hero</label>
                                  <input
                                    type="text"
                                    value={contactSettings.hero_image_url || ''}
                                    onChange={(e) => setContactSettings({ ...contactSettings, hero_image_url: e.target.value })}
                                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-blue-500 bg-slate-50/30 font-mono"
                                  />
                                </div>

                                <div className="space-y-2">
                                  <div className="flex items-center justify-between gap-3">
                                    <label htmlFor="hero-image-opacity" className="block text-xs font-semibold text-slate-700">Độ mờ lớp phủ hình nền</label>
                                    <output htmlFor="hero-image-opacity" className="min-w-12 text-right text-xs font-bold tabular-nums text-blue-700">
                                      {normalizeHeroImageOpacity(contactSettings.hero_image_opacity)}%
                                    </output>
                                  </div>
                                  <input
                                    id="hero-image-opacity"
                                    type="range"
                                    min={0}
                                    max={100}
                                    step={1}
                                    value={normalizeHeroImageOpacity(contactSettings.hero_image_opacity)}
                                    onChange={(e) => setContactSettings({ ...contactSettings, hero_image_opacity: Number(e.target.value) })}
                                    className="w-full accent-blue-700"
                                    aria-label="Độ mờ lớp phủ Hero từ 0 đến 100 phần trăm"
                                  />
                                  <div className="flex justify-between text-[10px] text-slate-400"><span>0% · Không phủ</span><span>100% · Phủ đậm</span></div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                  <div>
                                    <label className="block text-xs font-semibold text-slate-700 mb-1">Phụ đề trên cùng (Subtitle)</label>
                                    <input
                                      type="text"
                                      value={contactSettings.hero_subtitle || ''}
                                      onChange={(e) => setContactSettings({ ...contactSettings, hero_subtitle: e.target.value })}
                                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-blue-500 bg-slate-50/30"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-xs font-semibold text-slate-700 mb-1">Dòng tiêu đề chính 1</label>
                                    <input
                                      type="text"
                                      value={contactSettings.hero_title_1 || ''}
                                      onChange={(e) => setContactSettings({ ...contactSettings, hero_title_1: e.target.value })}
                                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-blue-500 bg-slate-50/30 font-bold"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-xs font-semibold text-slate-700 mb-1">Dòng tiêu đề nổi bật 2</label>
                                    <input
                                      type="text"
                                      value={contactSettings.hero_title_2 || ''}
                                      onChange={(e) => setContactSettings({ ...contactSettings, hero_title_2: e.target.value })}
                                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-blue-500 bg-slate-50/30 font-bold text-amber-600"
                                    />
                                  </div>

                                  <div className="sm:col-span-2">
                                    <label className="block text-xs font-semibold text-slate-700 mb-1">Mô tả ngắn bên dưới</label>
                                    <textarea
                                      rows={3}
                                      value={contactSettings.hero_description || ''}
                                      onChange={(e) => setContactSettings({ ...contactSettings, hero_description: e.target.value })}
                                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-blue-500 bg-slate-50/30"
                                    />
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* 3. ABOUT SECTION TAB */}
                            {cmsSubTab === 'about' && (
                              <div className="space-y-6 animate-in fade-in duration-150">
                                <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                                  <div className="p-2 bg-purple-500/10 text-purple-600 rounded-lg">
                                    <FileText size={20} />
                                  </div>
                                  <div>
                                    <h4 className="text-base font-bold text-slate-800">Quản lý Hình Ảnh & Nội Dung Giới Thiệu</h4>
                                    <p className="text-xs text-slate-500">Cập nhật hình ảnh văn phòng, huy hiệu số năm kinh nghiệm và nội dung Tầm nhìn / Sứ mệnh</p>
                                  </div>
                                </div>

                                <div>
                                  <label className="block text-sm font-semibold text-slate-700 mb-2">
                                    Tải hình ảnh Giới thiệu từ máy tính
                                  </label>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <label className="px-4 py-2.5 bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200 rounded-lg font-bold text-xs cursor-pointer flex items-center gap-2 transition-all">
                                      <Upload size={16} />
                                      <span>Tải tệp hình ảnh Giới thiệu...</span>
                                      <input 
                                        type="file" 
                                        accept="image/*" 
                                        onChange={(e) => handleCmsFileUpload(e, 'about_image_url')}
                                        className="hidden" 
                                      />
                                    </label>
                                    <button type="button" onClick={() => restoreDefaultCmsImage('about_image_url', 'https://images.unsplash.com/photo-1556761175-5973dc0f32e7?q=60&w=800&auto=format&fit=crop')} className="px-3 py-2 border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 rounded-lg text-xs font-semibold">
                                      Khôi phục mặc định
                                    </button>
                                    {isUploadingImage && <span className="text-xs font-semibold text-purple-600 animate-pulse">Đang tải...</span>}
                                  </div>
                                </div>

                                <div>
                                  <label className="block text-xs font-semibold text-slate-700 mb-1">URL Hình ảnh Giới thiệu</label>
                                  <input
                                    type="text"
                                    value={contactSettings.about_image_url || ''}
                                    onChange={(e) => setContactSettings({ ...contactSettings, about_image_url: e.target.value })}
                                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-purple-500 bg-slate-50/30 font-mono"
                                  />
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                  <div>
                                    <label className="block text-xs font-semibold text-slate-700 mb-1">Số kinh nghiệm (Huy hiệu góc)</label>
                                    <input
                                      type="text"
                                      value={contactSettings.about_years_exp || ''}
                                      onChange={(e) => setContactSettings({ ...contactSettings, about_years_exp: e.target.value })}
                                      placeholder="15+"
                                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-purple-500 bg-slate-50/30 font-bold"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-xs font-semibold text-slate-700 mb-1">Nhãn kinh nghiệm</label>
                                    <input
                                      type="text"
                                      value={contactSettings.about_years_label || ''}
                                      onChange={(e) => setContactSettings({ ...contactSettings, about_years_label: e.target.value })}
                                      placeholder="NĂM KINH NGHIỆM VỮNG CHẮC"
                                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-purple-500 bg-slate-50/30 font-semibold"
                                    />
                                  </div>

                                  <div className="sm:col-span-2">
                                    <label className="block text-xs font-semibold text-slate-700 mb-1">Nội dung Tầm nhìn (Vision)</label>
                                    <input
                                      type="text"
                                      value={contactSettings.about_vision_text || ''}
                                      onChange={(e) => setContactSettings({ ...contactSettings, about_vision_text: e.target.value })}
                                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-purple-500 bg-slate-50/30"
                                    />
                                  </div>

                                  <div className="sm:col-span-2">
                                    <label className="block text-xs font-semibold text-slate-700 mb-1">Nội dung Sứ mệnh (Mission)</label>
                                    <input
                                      type="text"
                                      value={contactSettings.about_mission_text || ''}
                                      onChange={(e) => setContactSettings({ ...contactSettings, about_mission_text: e.target.value })}
                                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-purple-500 bg-slate-50/30"
                                    />
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* 4. CONTACT & SOCIAL TAB */}
                            {cmsSubTab === 'contact' && (
                              <div className="space-y-6 animate-in fade-in duration-150">
                                <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                                  <div className="p-2 bg-emerald-500/10 text-emerald-600 rounded-lg">
                                    <Phone size={20} />
                                  </div>
                                  <div>
                                    <h4 className="text-base font-bold text-slate-800">Cấu hình Hotline, Email & Mạng xã hội</h4>
                                    <p className="text-xs text-slate-500">Thiết lập các số đường dây nóng tư vấn, khiếu nại và các liên kết mạng xã hội chính thức</p>
                                  </div>
                                </div>

                                <div className="space-y-4">
                                  <div>
                                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                                      Hotline Tư Vấn Luật <span className="text-red-500">*</span>
                                    </label>
                                    <input
                                      type="text"
                                      value={contactSettings.hotline_consult || ''}
                                      onChange={(e) => setContactSettings({ ...contactSettings, hotline_consult: e.target.value })}
                                      placeholder="Ví dụ: 1900 3330"
                                      className="w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:outline-none focus:border-[var(--color-primary)] text-slate-800 bg-slate-50/30 font-semibold"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                                      Hotline Kế Toán Thuế
                                    </label>
                                    <input
                                      type="text"
                                      value={contactSettings.hotline_accounting || ''}
                                      onChange={(e) => setContactSettings({ ...contactSettings, hotline_accounting: e.target.value })}
                                      placeholder="Ví dụ: 084.696.7979"
                                      className="w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:outline-none focus:border-[var(--color-primary)] text-slate-800 bg-slate-50/30 font-semibold"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                                      Góp Ý Chất Lượng DV
                                    </label>
                                    <input
                                      type="text"
                                      value={contactSettings.hotline_feedback || ''}
                                      onChange={(e) => setContactSettings({ ...contactSettings, hotline_feedback: e.target.value })}
                                      placeholder="Ví dụ: 090.999.3330"
                                      className="w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:outline-none focus:border-[var(--color-primary)] text-slate-800 bg-slate-50/30 font-semibold"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                                      Email Liên Hệ Toàn Diện
                                    </label>
                                    <input
                                      type="email"
                                      value={contactSettings.email || ''}
                                      onChange={(e) => setContactSettings({ ...contactSettings, email: e.target.value })}
                                      placeholder="Ví dụ: info@anhduonglaw.vn"
                                      className="w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:outline-none focus:border-[var(--color-primary)] text-slate-800 bg-slate-50/30 font-semibold"
                                    />
                                  </div>

                                  {/* Social Media Links Section */}
                                  <div className="pt-4 border-t border-slate-200">
                                    <h5 className="font-bold text-slate-800 mb-3 flex items-center gap-2">
                                      <Share2 size={18} className="text-blue-600" /> Liên Kết Mạng Xã Hội
                                    </h5>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                      <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">Trang Facebook (Fanpage)</label>
                                        <input
                                          type="text"
                                          value={contactSettings.facebook_url || ''}
                                          onChange={(e) => setContactSettings({ ...contactSettings, facebook_url: e.target.value })}
                                          placeholder="https://facebook.com/anhduonglaw.vn"
                                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-blue-500 bg-slate-50/30"
                                        />
                                      </div>

                                      <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">Facebook Messenger (m.me)</label>
                                        <input
                                          type="text"
                                          value={contactSettings.messenger_url || ''}
                                          onChange={(e) => setContactSettings({ ...contactSettings, messenger_url: e.target.value })}
                                          placeholder="https://m.me/anhduonglaw.vn"
                                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-blue-500 bg-slate-50/30"
                                        />
                                      </div>

                                      <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">Link Zalo Official Account</label>
                                        <input
                                          type="text"
                                          value={contactSettings.zalo_url || ''}
                                          onChange={(e) => setContactSettings({ ...contactSettings, zalo_url: e.target.value })}
                                          placeholder="https://zalo.me/0846967979"
                                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-blue-500 bg-slate-50/30"
                                        />
                                      </div>

                                      <div>
                                        <label className="block text-xs font-semibold text-slate-700 mb-1">Kênh YouTube</label>
                                        <input
                                          type="text"
                                          value={contactSettings.youtube_url || ''}
                                          onChange={(e) => setContactSettings({ ...contactSettings, youtube_url: e.target.value })}
                                          placeholder="https://youtube.com/@anhduonglaw"
                                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-red-500 bg-slate-50/30"
                                        />
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            )}

                            <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-4">
                              <div>
                                {imageUploadError && (
                                  <span role="alert" className="text-xs font-semibold text-red-600">{imageUploadError}</span>
                                )}
                                {saveContactsSuccess === true && (
                                  <span className="text-sm font-semibold text-emerald-600 flex items-center gap-1.5 animate-bounce">
                                    <CheckCircle2 size={16} /> Lưu cấu hình thành công trên toàn bộ hệ thống!
                                  </span>
                                )}
                                {saveContactsSuccess === false && (
                                  <span className="text-sm font-semibold text-red-600 flex items-center gap-1.5">
                                    <X size={16} /> Lưu thất bại. Vui lòng kiểm tra lại.
                                  </span>
                                )}
                              </div>

                              <button
                                type="submit"
                                disabled={isSavingContacts}
                                className="px-6 py-2.5 bg-[var(--color-primary)] hover:bg-[var(--color-primary-light)] text-white font-semibold rounded-lg shadow-md hover:shadow-lg transition-all text-sm flex items-center gap-2 cursor-pointer"
                              >
                                {isSavingContacts ? (
                                  <>
                                    <RefreshCw size={16} className="animate-spin" />
                                    Đang lưu...
                                  </>
                                ) : (
                                  <>
                                    <Save size={16} />
                                    Lưu tất cả cấu hình CMS
                                  </>
                                )}
                              </button>
                            </div>
                          </form>
                        </div>

                        {/* Live Real-time Preview Area */}
                        <div className="lg:col-span-5 bg-slate-50 rounded-xl p-6 border border-slate-200 space-y-6">
                          <div>
                            <h4 className="text-lg font-bold text-slate-800 font-serif">Xem trước thực tế CMS</h4>
                            <p className="text-xs text-slate-500 mt-0.5">Hiển thị thời gian thực Banner, Giới thiệu & Hotline</p>
                          </div>

                          <div className="space-y-4">
                             {/* Logo preview is managed in the dedicated brand identity section. */}
                             {cmsSubTab === 'logo' && <div className="bg-slate-900 text-white p-4 rounded-xl border border-slate-800 space-y-4">
                               <div>
                                 <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider block">1. Xem trước các Logo Hệ thống</span>
                                 <p className="text-[10px] text-slate-200 mt-0.5">Tải tệp ảnh hoặc đổi đường dẫn để cập nhật trực tiếp</p>
                               </div>
                               
                               <div className="space-y-3">
                                 {/* 1.1 Website Logo */}
                                 <div className="space-y-1">
                                   <span className="text-[9px] text-slate-200 font-semibold block">Logo Website chính (Navbar/Footer):</span>
                                   <div className="flex items-center gap-2.5 bg-slate-950 p-2 rounded-lg border border-slate-800">
                                     {contactSettings.logo_url && <CmsPreviewImage src={contactSettings.logo_url} alt="Logo Website Preview" className="h-6 object-contain" loading="eager" />}
                                     <span className="text-xs font-serif font-bold text-white">ÁNH DƯƠNG <span className="text-amber-400">LAW</span></span>
                                   </div>
                                 </div>

                                 {/* 1.2 CMS Logo */}
                                 <div className="space-y-1">
                                   <span className="text-[9px] text-slate-200 font-semibold block">Logo Hệ thống CMS:</span>
                                   <div className="flex items-center gap-2.5 bg-slate-950 p-2 rounded-lg border border-slate-800">
                                     {contactSettings.logo_cms_url && <CmsPreviewImage src={contactSettings.logo_cms_url} alt="Logo CMS Preview" className="h-6 object-contain" loading="eager" />}
                                     <span className="text-xs font-serif font-bold text-white">Ánh Dương <span className="text-emerald-400">Law CMS</span></span>
                                   </div>
                                 </div>

                                 {/* 1.3 Portal Logo */}
                                 <div className="space-y-1">
                                   <span className="text-[9px] text-slate-200 font-semibold block">Logo Cổng Khách Hàng / Quản lý:</span>
                                   <div className="flex items-center gap-2.5 bg-slate-950 p-2 rounded-lg border border-slate-800">
                                     {contactSettings.logo_portal_url && <CmsPreviewImage src={contactSettings.logo_portal_url} alt="Logo Portal Preview" className="h-6 object-contain" loading="eager" />}
                                     <span className="text-xs font-serif font-bold text-white">Cổng Khách Hàng</span>
                                   </div>
                                 </div>
                               </div>
                             </div>}

                            {/* Hero Banner Preview */}
                            <div className="relative rounded-xl overflow-hidden border border-slate-200 shadow-sm h-36 flex items-center justify-center p-4 text-center">
                              <CmsPreviewImage src={contactSettings.hero_image_url || 'https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?q=60&w=1280&auto=format&fit=crop'} alt="Hero Background" className="absolute inset-0 w-full h-full object-cover" fallbackSrc="https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?q=60&w=1280&auto=format&fit=crop" />
                              <div className="absolute inset-0" style={getHeroImageOverlayStyle(contactSettings.hero_image_opacity)} />
                              <div className="relative z-10 text-white space-y-1">
                                <span className="text-[9px] uppercase tracking-wider px-2 py-0.5 border border-amber-400 text-amber-300 rounded inline-block">
                                  {contactSettings.hero_subtitle || 'Công ty Luật TNHH Ánh Dương'}
                                </span>
                                <h5 className="text-sm font-serif font-bold text-white">
                                  {contactSettings.hero_title_1 || 'Vững Pháp Lý'} <span className="text-[var(--color-hero-gold)]">{contactSettings.hero_title_2 || 'Sáng Tương Lai'}</span>
                                </h5>
                              </div>
                            </div>

                            {/* About Preview */}
                            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
                              <CmsPreviewImage src={contactSettings.about_image_url || 'https://images.unsplash.com/photo-1556761175-5973dc0f32e7?q=60&w=800&auto=format&fit=crop'} alt="About Preview" className="w-16 h-16 rounded-lg object-cover shrink-0" fallbackSrc="https://images.unsplash.com/photo-1556761175-5973dc0f32e7?q=60&w=800&auto=format&fit=crop" />
                              <div className="min-w-0">
                                <span className="text-[10px] font-bold text-purple-600 uppercase tracking-wider block">3. Giới thiệu</span>
                                <div className="text-xs font-bold text-slate-800 truncate">{contactSettings.about_years_exp || '15+'} {contactSettings.about_years_label || 'NĂM KINH NGHIỆM VỮNG CHẮC'}</div>
                                <div className="text-[10px] text-slate-500 italic truncate">{contactSettings.about_vision_text || 'Tầm nhìn biểu tượng...'}</div>
                              </div>
                            </div>

                            {/* Hotline Card Preview */}
                            <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex items-center gap-4">
                              <div className="w-10 h-10 rounded-full bg-[var(--color-primary)]/10 text-[var(--color-primary)] flex items-center justify-center shrink-0">
                                <Phone size={18} className="stroke-[2.5]" />
                              </div>
                              <div>
                                <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider block">Hotline Tư Vấn Luật</span>
                                <span className="text-base font-bold text-[var(--color-primary)] block">
                                  {contactSettings.hotline_consult || '1900 3330'}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}




{/* Brand identity settings */}
                  {activeTab === 'brand' && (canManageUsers || canEditContent || canManageBrandIdentity) && (
                    <section className="space-y-6">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <h3 className="text-2xl font-bold text-slate-800 font-serif">Logo & bộ nhận diện thương hiệu</h3>
                        <button
                          type="button"
                          onClick={() => void saveCmsLogoSettings()}
                          disabled={isSavingContacts || isUploadingImage}
                          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--color-primary)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-primary-light)] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {saveContactsSuccess === true ? <Check size={16} /> : <Save size={16} />}
                          {isSavingContacts ? "Đang lưu..." : saveContactsSuccess === true ? "Đã lưu cấu hình logo" : "Lưu cấu hình logo"}
                        </button>
                      </div>
                      {canManageBrandIdentity
                        ? <BrandIdentityManager logoSettingsPanel={cmsLogoSettingsPanel} />
                        : cmsLogoSettingsPanel}
                    </section>
                  )}
                  {activeTab === 'company_culture' && canManageCompanyCulture && <CompanyCultureManager />}
{/* Settings Tab */}
                  {activeTab === 'releases' && canManageReleases && <AdminReleaseManager />}
                  {activeTab === 'licenses' && canManageLicenses && <LicenseManager />}
                  {activeTab === 'settings' && (canManageUsers || canEditContent) && (
                    <div className="space-y-6">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <h3 className="text-2xl font-bold text-slate-800 font-serif">Cài đặt</h3>
                          <p className="text-slate-500 mt-1">Quản lý cấu hình & bảo mật hệ thống</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        {/* Cài đặt chung */}
                        <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
                          <div className="p-6 border-b border-slate-200 flex items-center gap-3">
                            <Settings size={28} className="text-[var(--color-primary)]" />
                            <h4 className="text-xl font-bold text-[var(--color-primary)] font-serif">Cài đặt chung</h4>
                          </div>

                          <div className="p-6 space-y-6">
                            {/* Avatar */}
                            <div className="bg-[var(--color-text-light)] rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-slate-100">
                              <div className="flex items-center gap-4">
                                <div className="w-14 h-14 rounded-full bg-slate-200 overflow-hidden shrink-0 border-2 border-white shadow-sm flex items-center justify-center">
                                  {user?.avatar ? (
                                    <img src={user.avatar} alt={user.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                                  ) : (
                                    <UserCircle size={28} className="text-slate-400" />
                                  )}
                                </div>
                                <div>
                                  <h5 className="text-base font-medium text-slate-800">Ảnh đại diện</h5>
                                  <p className="text-sm text-slate-500 mt-0.5">Cập nhật ảnh của bạn</p>
                                </div>
                              </div>
                              <div>
                                <input 
                                  type="file" 
                                  ref={fileInputRef}
                                  onChange={handleProfileAvatarChange}
                                  accept="image/*"
                                  className="hidden"
                                />
                                <button 
                                  onClick={() => fileInputRef.current?.click()}
                                  className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-medium transition-colors text-sm shadow-sm"
                                >
                                  Tải ảnh lên
                                </button>
                              </div>
                            </div>

                            {/* Dark Mode */}
                            <div className="bg-[var(--color-text-light)] rounded-lg p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border border-slate-100">
                              <div className="min-w-0">
                                <h5 className="text-base font-medium text-slate-800">Giao diện tối (Dark Mode)</h5>
                                <p className="text-sm text-slate-500 mt-0.5">Chuyển sang nền tối</p>
                              </div>
                              <button 
                                onClick={() => handleToggleDarkMode(!darkMode)}
                                className={`relative inline-flex h-7 w-12 items-center rounded-lg transition-colors ${darkMode ? 'bg-[var(--color-primary)]' : 'bg-slate-200'}`}
                              >
                                <span className={`inline-block h-5 w-5 transform rounded-lg bg-white transition-transform ${darkMode ? 'translate-x-6' : 'translate-x-1'}`} />
                              </button>
                            </div>

                            {/* Email Notifications */}
                            <div className="bg-[var(--color-text-light)] rounded-lg p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border border-slate-100">
                              <div className="min-w-0">
                                <h5 className="text-base font-medium text-slate-800">Thông báo Email</h5>
                                <p className="text-sm text-slate-500 mt-0.5">Nhận email khi có cập nhật</p>
                              </div>
                              <button 
                                onClick={() => setEmailNotifications(!emailNotifications)}
                                className={`relative inline-flex h-7 w-12 items-center rounded-lg transition-colors ${emailNotifications ? 'bg-[var(--color-primary)]' : 'bg-slate-200'}`}
                              >
                                <span className={`inline-block h-5 w-5 transform rounded-lg bg-white transition-transform ${emailNotifications ? 'translate-x-6' : 'translate-x-1'}`} />
                              </button>
                            </div>

                            {/* Language */}
                            <div className="bg-[var(--color-text-light)] rounded-lg p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border border-slate-100">
                              <div className="min-w-0">
                                <h5 className="text-base font-medium text-slate-800">Ngôn ngữ</h5>
                                <p className="text-sm text-slate-500 mt-0.5">Ngôn ngữ hiển thị</p>
                              </div>
                              <div className="relative">
                                <select 
                                  value={language}
                                  onChange={(e) => setLanguage(e.target.value)}
                                  className="min-w-0 max-w-full appearance-none bg-white border border-slate-200 text-slate-700 py-2 pl-3 pr-8 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent cursor-pointer font-medium text-sm shadow-sm"
                                >
                                  <option value="vi">Tiếng Việt</option>
                                  <option value="en">English</option>
                                </select>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Bảo mật & Đăng nhập */}
                        <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
                          <div className="p-6 border-b border-slate-200 flex items-center gap-3">
                            <Shield size={28} className="text-[var(--color-primary)]" />
                            <h4 className="text-xl font-bold text-[var(--color-primary)] font-serif">Bảo mật & Đăng nhập</h4>
                          </div>

                          <div className="p-6 space-y-6">
                            {/* 2FA */}
                            <div className="bg-[var(--color-text-light)] rounded-lg p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border border-slate-100">
                              <div className="flex min-w-0 items-start gap-4">
                                <div className="bg-blue-100 p-2.5 rounded-lg text-blue-600 mt-0.5 shrink-0">
                                  <Smartphone size={20} />
                                </div>
                                <div className="min-w-0">
                                  <h5 className="text-base font-medium text-slate-800">Xác thực 2 bước (2FA)</h5>
                                  <p className="text-sm text-slate-500 mt-0.5 max-w-[200px] leading-snug">Bảo vệ tài khoản bằng mã OTP gửi về điện thoại</p>
                                </div>
                              </div>
                              <button 
                                onClick={() => setTwoFactorAuth(!twoFactorAuth)}
                                className={`relative inline-flex h-7 w-12 items-center rounded-lg transition-colors shrink-0 ${twoFactorAuth ? 'bg-[var(--color-primary)]' : 'bg-slate-200'}`}
                              >
                                <span className={`inline-block h-5 w-5 transform rounded-lg bg-white transition-transform shadow-sm ${twoFactorAuth ? 'translate-x-6' : 'translate-x-1'}`} />
                              </button>
                            </div>

                            {/* Cảnh báo đăng nhập lạ */}
                            <div className="bg-[var(--color-text-light)] rounded-lg p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border border-slate-100">
                              <div className="flex min-w-0 items-start gap-4">
                                <div className="bg-amber-100 p-2.5 rounded-lg text-amber-600 mt-0.5 shrink-0">
                                  <Info size={20} />
                                </div>
                                <div className="min-w-0">
                                  <h5 className="text-base font-medium text-slate-800">Cảnh báo đăng nhập</h5>
                                  <p className="text-sm text-slate-500 mt-0.5 max-w-[200px] leading-snug">Thông báo khi có thiết bị mới đăng nhập</p>
                                </div>
                              </div>
                              <button 
                                onClick={() => setLoginAlerts(!loginAlerts)}
                                className={`relative inline-flex h-7 w-12 items-center rounded-lg transition-colors shrink-0 ${loginAlerts ? 'bg-[var(--color-primary)]' : 'bg-slate-200'}`}
                              >
                                <span className={`inline-block h-5 w-5 transform rounded-lg bg-white transition-transform shadow-sm ${loginAlerts ? 'translate-x-6' : 'translate-x-1'}`} />
                              </button>
                            </div>

                            {/* Auto logout */}
                            <div className="bg-[var(--color-text-light)] rounded-lg p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border border-slate-100">
                              <div className="flex min-w-0 items-start gap-4">
                                <div className="bg-purple-100 p-2.5 rounded-lg text-purple-600 mt-0.5 shrink-0">
                                  <Clock size={20} />
                                </div>
                                <div className="min-w-0">
                                  <h5 className="text-base font-medium text-slate-800">Tự động đăng xuất</h5>
                                  <p className="text-sm text-slate-500 mt-0.5 max-w-[200px] leading-snug">Sau khoảng thời gian không hoạt động</p>
                                </div>
                              </div>
                              <div className="relative shrink-0">
                                <select 
                                  value={autoLogout}
                                  onChange={(e) => setAutoLogout(e.target.value)}
                                  className="min-w-0 max-w-full appearance-none bg-white border border-slate-200 text-slate-700 py-2 pl-3 pr-8 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent cursor-pointer font-medium text-sm shadow-sm"
                                >
                                  <option value="15">15 Phút</option>
                                  <option value="30">30 Phút</option>
                                  <option value="60">1 Giờ</option>
                                  <option value="never">Không bao giờ</option>
                                </select>
                              </div>
                            </div>
                            
                            {/* Phân quyền Data backup */}
                            <div className="bg-[var(--color-text-light)] rounded-lg p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border border-slate-100">
                              <div className="flex min-w-0 items-start gap-4">
                                <div className="bg-emerald-100 p-2.5 rounded-lg text-emerald-600 mt-0.5 shrink-0">
                                  <Key size={20} />
                                </div>
                                <div className="min-w-0">
                                  <h5 className="text-base font-medium text-slate-800">Cập nhật mật khẩu</h5>
                                  <p className="text-sm text-slate-500 mt-0.5 max-w-[200px] leading-snug">Đổi mật khẩu định kỳ để an toàn hơn</p>
                                </div>
                              </div>
                              <button 
                                onClick={() => setActiveTab('profile')}
                                className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-medium transition-colors text-sm shadow-sm whitespace-nowrap sm:shrink-0"
                              >
                                Đổi mật khẩu
                              </button>
                            </div>
                            
                          </div>
                        </div>

                        {/* Cấu hình AI Module & API Keys */}
                        <div className="lg:col-span-2 bg-white rounded-lg shadow-sm border border-indigo-100 overflow-hidden mt-2">
                          <div className="p-6 border-b border-indigo-100 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between bg-gradient-to-r from-indigo-50/80 to-purple-50/80">
                            <div className="flex min-w-0 items-center gap-3">
                              <div className="p-2.5 bg-indigo-600 text-white rounded-xl shadow-md">
                                <Cpu size={24} />
                              </div>
                              <div className="min-w-0">
                                <h4 className="text-xl font-bold text-slate-800 font-serif flex flex-wrap items-center gap-2">
                                  <span>Cấu hình AI Module & Gateway API</span>
                                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-700 uppercase tracking-wide">
                                    Legal OS AI
                                  </span>
                                </h4>
                                <p className="text-xs text-slate-500 mt-0.5">Quản lý API Key, AI Models, Temperature & Tích hợp dịch vụ trí tuệ nhân tạo</p>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                onClick={handleTestAiConnection}
                                disabled={isTestingAiSettings}
                                className="px-4 py-2.5 bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 font-medium text-sm rounded-lg transition-all flex items-center gap-2 disabled:opacity-50"
                              >
                                {isTestingAiSettings ? <RefreshCw size={16} className="animate-spin" /> : <Sparkles size={16} />}
                                <span>{isTestingAiSettings ? "Đang kiểm tra..." : "Kiểm tra AI thực tế"}</span>
                              </button>
                              <button
                                onClick={handleSaveAiSettings}
                                disabled={isSavingAiSettings}
                                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-sm rounded-lg transition-all shadow-sm flex items-center gap-2 disabled:opacity-50"
                              >
                                {isSavingAiSettings ? (
                                  <>
                                    <RefreshCw size={16} className="animate-spin" />
                                    <span>Đang lưu...</span>
                                  </>
                                ) : (
                                  <>
                                    <Save size={16} />
                                    <span>Lưu cấu hình AI</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>

                          {saveAiSuccess === true && (
                            <div className="m-6 mb-0 p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg flex items-center gap-3 text-sm">
                              <CheckCircle2 size={20} className="text-emerald-600 shrink-0" />
                              <span>Đã cập nhật cấu hình AI Module & API Keys thành công!</span>
                            </div>
                          )}

                          {saveAiSuccess === false && (
                            <div className="m-6 mb-0 p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg flex items-center gap-3 text-sm">
                              <Info size={20} className="text-rose-600 shrink-0" />
                              <span>{saveAiError || "Không thể lưu cấu hình AI. Vui lòng kiểm tra lại kết nối mạng."}</span>
                            </div>
                          )}

                          {aiConnectionResult && (
                            <div className={`mx-6 mt-4 p-4 rounded-lg flex items-center gap-3 text-sm ${aiConnectionResult.success ? "bg-emerald-50 border border-emerald-200 text-emerald-800" : "bg-rose-50 border border-rose-200 text-rose-800"}`} role="status">
                              {aiConnectionResult.success ? <CheckCircle2 size={18} className="shrink-0" /> : <Info size={18} className="shrink-0" />}
                              <span>{aiConnectionResult.message}</span>
                            </div>
                          )}

                          <div className="p-6 space-y-6">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                              {/* Gemini / AI API Key Input */}
                              <div className="md:col-span-2 space-y-2">
                                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block flex items-center justify-between">
                                  <span>Khóa API AI (Gemini / Custom Provider Key)</span>
                                  <span className="text-[11px] font-normal text-indigo-600">{aiApiKeyConfigured ? 'Key đã được lưu phía máy chủ' : 'Chưa cấu hình key riêng'}</span>
                                </label>
                                <div className="relative">
                                  <input
                                    type={showAiKey ? "text" : "password"}
                                    value={aiSettings.api_key}
                                    onChange={(e) => setAiSettings({ ...aiSettings, api_key: e.target.value })}
                                    placeholder={aiApiKeyConfigured ? 'Key đã lưu; nhập key mới để thay thế' : 'AIzaSy... hoặc nhập Custom AI API Key'}
                                    className="w-full pl-10 pr-24 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 font-mono text-sm bg-slate-50/50"
                                  />
                                  <Key size={18} className="absolute left-3 top-3 text-slate-400" />
                                  <button
                                    type="button"
                                    onClick={() => setShowAiKey(!showAiKey)}
                                    className="absolute right-3 top-2.5 px-2.5 py-1 text-xs text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded flex items-center gap-1"
                                  >
                                    {showAiKey ? <EyeOff size={14} /> : <Eye size={14} />}
                                    <span>{showAiKey ? "Ẩn" : "Hiện"}</span>
                                  </button>
                                </div>
                                <p className="text-[11px] text-slate-500">
                                  Key hiện tại không được đọc lại về trình duyệt. Để giữ key đã lưu, hãy để trống; nhập key mới để thay thế. Nếu chưa có key riêng, gateway sẽ dùng <code className="bg-slate-100 px-1 py-0.5 rounded text-indigo-700">GEMINI_API_KEY</code> trên máy chủ.
                                </p>
                              </div>

                              {/* AI Model Provider */}
                              <div className="space-y-2">
                                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                                  Mô hình AI mặc định (Default Model)
                                </label>
                                <select
                                  value={aiSettings.model}
                                  onChange={(e) => setAiSettings({ ...aiSettings, model: e.target.value, provider: e.target.value })}
                                  className="w-full min-w-0 max-w-full px-3 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 text-sm bg-white font-medium"
                                >
                                  <option value="gemini-2.5-flash">Google Gemini 2.5 Flash (Tối ưu tốc độ & phản hồi nhanh)</option>
                                  <option value="gemini-2.5-pro">Google Gemini 2.5 Pro (Phân tích chuyên sâu & pháp lý)</option>
                                </select>
                              </div>

                              {/* AI Temperature */}
                              <div className="space-y-2">
                                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block flex items-center justify-between">
                                  <span>Mức độ sáng tạo (Temperature)</span>
                                  <span className="font-mono text-indigo-600 font-bold">{aiSettings.temperature}</span>
                                </label>
                                <input
                                  type="range"
                                  min="0"
                                  max="1"
                                  step="0.05"
                                  value={aiSettings.temperature}
                                  onChange={(e) => setAiSettings({ ...aiSettings, temperature: e.target.value })}
                                  className="w-full accent-indigo-600 cursor-pointer"
                                />
                                <div className="flex justify-between text-[10px] text-slate-400 font-medium">
                                  <span>0.0 (Chính xác / Pháp lý)</span>
                                  <span>0.5 (Cân bằng)</span>
                                  <span>1.0 (Sáng tạo)</span>
                                </div>
                              </div>
                            </div>

                            {/* Feature Toggles */}
                            <div className="border-t border-slate-100 pt-5 space-y-4">
                              <h5 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                                <Sparkles size={16} className="text-indigo-600" />
                                <span>Tính năng AI được kích hoạt toàn hệ thống</span>
                              </h5>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-between">
                                  <div>
                                    <p className="text-sm font-semibold text-slate-800">Tóm tắt hồ sơ vụ án tự động</p>
                                    <p className="text-xs text-slate-500">Tóm tắt văn bản pháp lý & tiến độ tố tụng</p>
                                  </div>
                                  <input
                                    type="checkbox"
                                    checked={aiSettings.auto_summary}
                                    onChange={(e) => setAiSettings({ ...aiSettings, auto_summary: e.target.checked })}
                                    className="w-5 h-5 accent-indigo-600 rounded cursor-pointer"
                                  />
                                </div>

                                <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-between">
                                  <div>
                                    <p className="text-sm font-semibold text-slate-800">OCR & Bóc tách Hợp đồng</p>
                                    <p className="text-xs text-slate-500">Trích xuất điều khoản từ ảnh scan & PDF</p>
                                  </div>
                                  <input
                                    type="checkbox"
                                    checked={aiSettings.contract_ocr}
                                    onChange={(e) => setAiSettings({ ...aiSettings, contract_ocr: e.target.checked })}
                                    className="w-5 h-5 accent-indigo-600 rounded cursor-pointer"
                                  />
                                </div>

                                <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-between">
                                  <div>
                                    <p className="text-sm font-semibold text-slate-800">Tra cứu Văn bản & Án lệ AI</p>
                                    <p className="text-xs text-slate-500">Tìm kiếm ngữ nghĩa pháp luật thông minh</p>
                                  </div>
                                  <input
                                    type="checkbox"
                                    checked={aiSettings.legal_search}
                                    onChange={(e) => setAiSettings({ ...aiSettings, legal_search: e.target.checked })}
                                    className="w-5 h-5 accent-indigo-600 rounded cursor-pointer"
                                  />
                                </div>

                                <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-between">
                                  <div>
                                    <p className="text-sm font-semibold text-slate-800">Bot Tư vấn tự động cho Khách hàng</p>
                                    <p className="text-xs text-slate-500">Trả lời câu hỏi sơ bộ trên Website & Portal</p>
                                  </div>
                                  <input
                                    type="checkbox"
                                    checked={aiSettings.consultation_bot}
                                    onChange={(e) => setAiSettings({ ...aiSettings, consultation_bot: e.target.checked })}
                                    className="w-5 h-5 accent-indigo-600 rounded cursor-pointer"
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Multi-Model AI Gateway & API Management Section */}
                        <div className="lg:col-span-2">
                          <AiProviderManager fetchApi={fetchApi} />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Profile Tab */}
                  {activeTab === 'profile' && (
                    <div className="max-w-4xl mx-auto space-y-6">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <h3 className="text-2xl font-bold text-slate-800 font-serif">Hồ sơ cá nhân</h3>
                          <p className="text-slate-500 mt-1">Quản lý thông tin cá nhân và bảo mật tài khoản</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        {/* Left Column: Profile Card */}
                        <ProfileSummaryCard
                          user={user}
                          roleLabel={translateRole(user?.title || user?.role || 'Nhân sự', language)}
                          isUploadingAvatar={isUploadingAvatar}
                          avatarInputRef={profileAvatarRef}
                          onAvatarUpload={handleProfileAvatarChange}
                          onShowEmployeeCard={() => user && setEmployeeCardUser(user)}
                          onShowBusinessCard={() => user && setBusinessCardUser(user)}
                        />

                        {/* Right Column: Forms */}
                        <div className="lg:col-span-2 space-y-6">
                          <ProfileEditForm
                            username={user?.username || ''}
                            profileForm={profileForm}
                            setProfileForm={setProfileForm}
                            onSubmit={handleSaveProfile}
                            onDeleteAccount={handleDeleteOwnAccount}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                </>
              )}
          </div>
        </main>
      </div>

      {employeeCardUser && <EmployeeIDCardModal
        user={employeeCardUser}
        onClose={() => setEmployeeCardUser(null)}
        onSaved={updatedUser => setEmployeeCardUser(current => current?.id === updatedUser.id ? { ...current, ...updatedUser } : current)}
      />}
        {businessCardUser && <BusinessCardModal user={businessCardUser} onClose={() => setBusinessCardUser(null)} />}
      {canEditContent && showReminder && (
        <div className="fixed bottom-6 right-6 bg-red-500 text-white px-6 py-4 rounded-lg shadow-2xl z-[100] animate-bounce flex items-center gap-3">
          <MessageSquare size={24} />
          <div>
            <div className="font-bold">Nhắc nhở</div>
            <div className="text-sm">Bạn có {stats?.summary?.unreadMessages || 0} tin nhắn chưa đọc!</div>
            <button 
              onClick={() => {
                setActiveTab('messages');
                setShowReminder(false);
              }} 
              className="text-xs underline hover:text-red-100 mt-1 inline-block"
            >
              Xem ngay
            </button>
          </div>
          <button onClick={() => setShowReminder(false)} className="ml-4 p-1 hover:bg-red-600 rounded-lg transition-all duration-300">
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
