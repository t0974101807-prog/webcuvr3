 import React, { useState, useEffect, useRef, useMemo, lazy, Suspense } from "react";
import DocumentScanner from "./DocumentScanner";
import {
  ModuleErrorBoundary,
  DatePickerInput,
  YeastarSoftphone,
  RealtimeMonitoringDashboard,
  EnhancedStatisticsView,
  DossierBrainCenter,
  ContractsView,
  CustomCalendar,
  ERPRecordCaseDetails,
  SpecializedRecordsView,
  CaseAssignmentTool,
  RecycleBinView,
  ActivityLogsView,
  ERPRecordFilters,
  ERPRecordToolbar,
  ERPRecordHeader,
  ERPRecordStatusBar,
  ERPRecordGridView,
  ERPRecordListView,
  ERPRecordBasicInfo,
  ERPRecordContractInfo,
  ERPRecordWorkContent,
  ERPRecordStatusCase,
  ERPRecordDocumentSections,
  ERPContractDetailsModal,
  ERPDeleteConfirmModal,
  ERPAIAnalysisModal,
  ERPChatModals,
  ERPProfileEditModal,
  QRProfileManager,
  LegalDocumentsManager,
  ToolsPage,
  SupervisionDashboard,
  ExecutiveDashboard,
  SecurityView,
  CccdOcrScanner,
  FinanceManagementView,
  ConsultationCenter,
  AITrainingStudio,
  VideoMeetingModal,
  IotSmartGateway,
  GlobalSearch,
  SyncStatusDashboard,
  ErpLegalMeetingWorkspace,
  MemoryMonitorView,
  LiveChatModal,
  InternalChatModal,
} from "./erp/ERPModuleRegistry";
import { io } from "../utils/socket-client";
import { motion, AnimatePresence } from "motion/react";
import type { DashboardFinanceSummary, DashboardRecordSummary } from "../modules/system/dashboardStats";
import {
  Users,
  Shuffle,
  Camera,
  Briefcase,
  FileText,
  DollarSign,
  Calculator,
  Upload,
  MessageSquare,
  LogOut,
  Shield,
  FileSearch,
  Activity,
  Menu,
  X,
  LayoutDashboard,
  Calendar,
  CalendarDays,
  FolderOpen,
  BarChart3,
  FileSpreadsheet,
  ShieldCheck,
  FileType,
  Bell,
  Settings,
  User,
  ChevronLeft,
  Search,
  Plus,
  Filter,
  Download,
  UploadCloud,
  MoreVertical,
  CheckCircle2,
  Landmark,
  XCircle,
  Clock,
  PieChart,
  Edit2,
  Trash2,
  RotateCcw,
  Check,
  Share2,
  Copy,
  ChevronDown,
  RefreshCw,
  AlertCircle,
  Save,
  Printer,
  MapPin,
  Map,
  Building2,
  Phone,
  Eye,
  Send,
  Star,
  ArrowLeft,
  ArrowRightLeft,
  Inbox,
  Trello,
  FileCheck,
  Scale,
  Gavel,
  BookOpen,
  BellRing,
  Wand2,
  TrendingUp,
  Image as ImageIcon,
  Video,
  Paperclip,
  AlertTriangle,
  CheckCircle,
  QrCode,
  Info,
  Loader2,
  Database,
  Zap,
  Sparkles,
  Moon,
  Sun,
  Cpu,
  Server,
  Maximize2,
  Minimize2,
  Bot,
  History,
  Network,
  Mail,
} from "lucide-react";
import { useFullscreen } from "../hooks/useFullscreen";
import { mapRoleToDb } from "../utils/role";
import { formatLocalDateISO } from "../utils/dateFormat";
import { getReminderSignature, isNotificationUnread } from "../utils/notifications";
import { filterNonAdminPersonnel, formatPersonnelLabel, isAdminAccount } from "../utils/personnelFilters";
import Markdown from "react-markdown";
import JSZip from "jszip";
import html2canvas from "html2canvas";
import {
  handleDownloadContract,
  processUploadedContract,
} from "../utils/contractUtils";
import { Views } from "react-big-calendar";
import { format } from "date-fns";
import { BigCalendarComponent, cn, localizer } from "./erp/erpUiHelpers";
import { numberToWords } from "../utils/numberToWords";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart as RechartsPieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  AreaChart,
  Area,
  ComposedChart,
  LabelList,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
} from "recharts";
import "react-big-calendar/lib/css/react-big-calendar.css";
import { Document, Packer, Paragraph, TextRun, AlignmentType } from "docx";
import QRCode from "qrcode";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import * as XLSX from "@e965/xlsx";
import {
  BRANCH_OPTIONS,
  CATEGORY_OPTIONS,
  CONSULTING_STEP_OPTIONS,
  COURT_OPTIONS,
  DOMAIN_OPTIONS,
  GENDER_OPTIONS,
  PRIORITY_OPTIONS,
  ROLE_OPTIONS,
  STATUS_OPTIONS,
  STEP_OPTIONS,
  Combobox,
} from "./erp/ERPFormControls";
import { api } from "./erp/erpApi";
import { fetchApi as fetchAuthenticatedApi } from "../utils/api";
import { findUpdatedEvents } from "../utils/eventPersistence";
import { NavItem } from "./erp/NavItem";
import ERPWorkspaceFullscreenToolbar from "./erp/ERPWorkspaceFullscreenToolbar";
import { getERPTabTitle } from "./erp/erpTabTitles";
import { getAllowedERPModules, getFirstLegalPracticeModule } from "./erp/erpAccess";
import { formatUserDisplayName, getUserTitleWithPracticeAreas, translateRole } from "./erp/erpUserFormatters";
import {
  AdminModule,
  AIPlatformModule,
  CRMModule,
  ConsultationModule,
  DashboardModule,
  DocumentCenterModule,
  FinanceModule,
  HRModule,
  LegalCaseModule,
  WorkflowModule,
} from "./modules/ERPModuleRegistry";
import { ReportsView } from "./modules/ReportsView";
import { CRMBoard } from "./modules/CRMBoard";
export { translateRole } from "./erp/erpUserFormatters";
import { calculateFullPayroll, calculatePayrollTaxes } from "./erp/payrollCalculations";
import {
  DEFAULT_BRANCH_OPTIONS,
  filterPersonnelByBranch,
  isManagerLikePersonnel,
  isStaffLikePersonnel,
  isUserInBranch,
  normalizeBranchName,
} from "./erp/branchHelpers";
import {
  buildLegalCaseAnalysisPrompt,
  formatMoneyNumber,
  getRemainingPaymentValue,
  syncContractDetailsFromClientData,
} from "./erp/erpDomainHelpers";
import {
  dedupeRecordsById,
  filterDeletedRecords,
  filterLitigationRecords,
} from "./erp/recordHelpers";
import { formatCaseCode, formatDisplayDate } from "./erp/erpFormatters";
import { getLunarDate } from "./erp/lunarDate";
import {
  getRevenueValue,
  sumRecordRevenue,
} from "./erp/financeHelpers";
import {
  canUserDeleteRecord,
  canUserEditRecord,
  checkPersonalAccess as isPersonalAccessAllowed,
  getRecordRevenueValue,
  isRecordOverdue,
  matchesRecordSearch,
} from "./erp/recordAccessHelpers";
import { getRecordBlacklistViolations } from "./erp/blacklist";

const LazyERPOverviewModules = lazy(() => import("./erp/ERPOverviewModules").then((module) => ({ default: module.ERPOverviewModules })));
const LazyERPEventsModule = lazy(() => import("./modules/ERPEventsModule").then((module) => ({ default: module.ERPEventsModule })));
const LazyERPHRModule = lazy(() => import("./modules/ERPHRModule").then((module) => ({ default: module.ERPHRModule })));
const LazyERPFinanceModule = lazy(() => import("./modules/ERPFinanceModule").then((module) => ({ default: module.ERPFinanceModule })));
const LazyERPLegalPracticeModule = lazy(() => import("./modules/ERPLegalPracticeModule").then((module) => ({ default: module.ERPLegalPracticeModule })));
const LazyERPAdminModule = lazy(() => import("./modules/ERPAdminModule").then((module) => ({ default: module.ERPAdminModule })));
const LazyERPCommunicationModule = lazy(() => import("./modules/ERPCommunicationModule").then((module) => ({ default: module.ERPCommunicationModule })));
const LazyERPNotificationsView = lazy(() => import("../modules/Notifications/NotificationsView"));
const LazyERPRecordTypesView = lazy(() => import("../modules/RecordTypes/RecordTypesView"));
const LazyERPAIAssistant = lazy(() => import("../modules/ai/AIAssistant"));
const LazyERPRecordsView = lazy(() => import("../modules/Records/RecordsView"));
const LazyVideoMeetingWorkspace = lazy(() => import("../modules/VideoMeeting/VideoMeetingWorkspace"));

const ModuleLoadingFallback = ({ label }: { label: string }) => (
  <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
    <div className="flex items-center gap-3">
      <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-blue-600" />
      <p className="text-sm font-semibold text-slate-600">Đang tải {label}...</p>
    </div>
  </div>
);

import { getMappedPathId, toRouteSlug } from '../utils/routes';

interface ERPProps {
  onBack: () => void;
  user: {
    id: number;
    username: string;
    name: string;
    role?: string;
    title?: string;
    avatar?: string;
    phone?: string;
    email?: string;
    dob?: string;
    gender?: string;
    address?: string;
    practice_areas?: string;
    [key: string]: any;
  } | null;
  onProfileClick?: () => void;
  onUpdateUser?: (user: any) => void;
  onChangePasswordClick?: () => void;
  onManageUsers?: () => void;
}

export const syncToFirebase = async (record: any) => {
  // ERP mutations are persisted through the authenticated API before this helper is called.
  return record;
};


function getGreetingText(user: any, language: string = 'vi') {
  if (!user) return language === 'vi' ? "Kính chào Quý khách" : "Welcome, Guest";
  const displayName = formatUserDisplayName(user);
  if (language === 'vi') {
    return `Xin chào, ${displayName || user.name || "Quản trị viên"}`;
  } else {
    return `Hello, ${displayName || user.name || "Administrator"}`;
  }
}

export default function ERP({ onBack, user, onProfileClick, onUpdateUser, onManageUsers }: ERPProps) {
  const [activeTab, setActiveTab] = useState(() => getMappedPathId(window.location.pathname, {
    'tong-quan': 'dashboard',
    'trung-tam-dieu-hanh': 'executive_center',
    'giam-sat': 'supervision',
    'bao-cao': 'reports',
    'kenh-chat': 'kenh_chat',
    'thong-ke-cuoc-goi': 'call_center_analytics',
    'tu-van': 'consultation_center',
    'crm': 'crm',
    'lich': 'calendar',
    'su-kien': 'events',
    'thong-bao': 'notifications',
    'hop-truc-tuyen': 'video_meeting',
    'meetily-ai': 'meetily_ai',
    'vibevoice': 'vibevoice',
    'dao-tao-ai': 'ai_training',
    'tro-ly-ai': 'ai',
    'bang-luong': 'payroll',
    'tai-chinh': 'finance',
    'nhan-su': 'employees',
    'ho-so': 'records',
    'ho-so-chuyen-biet': 'specialized_records',
    'hop-dong': 'contracts',
    'thong-ke': 'statistics',
    'thu-vien-loai-ho-so': 'record_types',
    'loai-ho-so': 'record_types',
    'tim-kiem': 'global_search',
    'phan-cong-ho-so': 'case_assignment',
    'dong-bo': 'sync_management',
    'nhat-ky-hoat-dong': 'activity_logs',
    'activity-logs': 'activity_logs',
    'memory-monitor': 'memory_monitor',
    'lan-topology': 'lan_topology',
    'company-settings': 'company_settings',
    'iot': 'iot_gateway',
    'thung-rac': 'recycle_bin',
  }, 'dashboard'));

  const getERPModuleTone = (tab: string): "overview" | "records" | "communication" | "documents" | "schedule" | "ai" | "finance" | "administration" => {
    if (["records", "specialized_records", "contracts", "case_assignment", "record_types", "qr_profiles", "dossier_brain", "statistics"].includes(tab)) return "records";
    if (["kenh_chat", "call_center_analytics", "consultation_center", "crm", "notifications", "video_meeting", "meetily_ai", "vibevoice"].includes(tab)) return "communication";
    if (["legal_tools", "data_analysis", "document_scanner", "document_registry", "legal_docs", "global_search"].includes(tab)) return "documents";
    if (["calendar", "events"].includes(tab)) return "schedule";
    if (["ai_training", "ai"].includes(tab)) return "ai";
    if (["payroll", "finance", "finance_kpi"].includes(tab)) return "finance";
    if (["company_settings", "activity_logs", "security", "memory_monitor", "lan_topology", "iot_gateway", "sync_management", "recycle_bin", "supervision", "reports"].includes(tab)) return "administration";
    if (["executive_center"].includes(tab)) return "overview";
    return "overview";
  };

  const erpModuleTone = getERPModuleTone(activeTab);

  useEffect(() => {
    const applyUrlTab = () => {
      const tabSlugs: Record<string, string> = {
        'tong-quan': 'dashboard',
        'trung-tam-dieu-hanh': 'executive_center',
        'giam-sat': 'supervision',
        'bao-cao': 'reports',
        'kenh-chat': 'kenh_chat',
        'thong-ke-cuoc-goi': 'call_center_analytics',
        'tu-van': 'consultation_center',
        'crm': 'crm',
        'lich': 'calendar',
        'su-kien': 'events',
        'thong-bao': 'notifications',
        'hop-truc-tuyen': 'video_meeting',
        'meetily-ai': 'meetily_ai',
        'vibevoice': 'vibevoice',
        'dao-tao-ai': 'ai_training',
        'tro-ly-ai': 'ai',
        'bang-luong': 'payroll',
        'tai-chinh': 'finance',
        'nhan-su': 'employees',
        'ho-so': 'records',
        'ho-so-chuyen-biet': 'specialized_records',
        'hop-dong': 'contracts',
        'thong-ke': 'statistics',
        'thu-vien-loai-ho-so': 'record_types',
        'loai-ho-so': 'record_types',
        'tim-kiem': 'global_search',
        'phan-cong-ho-so': 'case_assignment',
        'dong-bo': 'sync_management',
        'nhat-ky-hoat-dong': 'activity_logs',
        'activity-logs': 'activity_logs',
        'memory-monitor': 'memory_monitor',
        'lan-topology': 'lan_topology',
        'company-settings': 'company_settings',
        'iot': 'iot_gateway',
        'thung-rac': 'recycle_bin',
      };
      setActiveTab(getMappedPathId(window.location.pathname, tabSlugs, 'dashboard'));
    };
    applyUrlTab();
    window.addEventListener('popstate', applyUrlTab);
    return () => window.removeEventListener('popstate', applyUrlTab);
  }, []);

  useEffect(() => {
    if (window.location.pathname === '/erp' || window.location.pathname.startsWith('/erp/')) {
      const tabSlugs: Record<string, string> = {
        dashboard: 'tong-quan',
        executive_center: 'trung-tam-dieu-hanh',
        supervision: 'giam-sat',
        reports: 'bao-cao',
        kenh_chat: 'kenh-chat',
        call_center_analytics: 'thong-ke-cuoc-goi',
        consultation_center: 'tu-van',
        crm: 'crm',
        calendar: 'lich',
        events: 'su-kien',
        notifications: 'thong-bao',
        video_meeting: 'hop-truc-tuyen',
        meetily_ai: 'hop-truc-tuyen/meetily-ai',
        vibevoice: 'hop-truc-tuyen/vibevoice',
        ai_training: 'dao-tao-ai',
        ai: 'tro-ly-ai',
        payroll: 'bang-luong',
        finance: 'tai-chinh',
        employees: 'nhan-su',
        records: 'ho-so',
        specialized_records: 'ho-so-chuyen-biet',
        contracts: 'hop-dong',
        statistics: 'thong-ke',
        record_types: 'loai-ho-so',
        global_search: 'tim-kiem',
        case_assignment: 'phan-cong-ho-so',
        sync_management: 'dong-bo',
        activity_logs: 'nhat-ky-hoat-dong',
        memory_monitor: 'memory-monitor',
        lan_topology: 'lan-topology',
        company_settings: 'company-settings',
        iot_gateway: 'iot',
        recycle_bin: 'thung-rac',
      };
      window.history.replaceState({}, '', `/erp/${tabSlugs[activeTab] || toRouteSlug(activeTab)}`);
    }
  }, [activeTab]);
  const [activeModule, setActiveModule] = useState<string>("tranh_tung");
  const [isTabFS, setIsTabFS] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsTabFS(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    setIsTabFS(false);
  }, [activeTab]);

  const allowedModules = useMemo(() => {
    return getAllowedERPModules(user);
  }, [user]);

  useEffect(() => {
    if (allowedModules.length > 0 && !allowedModules.includes(activeModule)) {
      setActiveModule(allowedModules[0]);
    }
  }, [allowedModules, activeModule]);

  // Auto-redirect legal practice staff (Phòng Nghiệp vụ: tư vấn, tranh tụng, đại diện ngoài tố tụng, nội bộ, trọng tài/hòa giải) to their dossier view
  useEffect(() => {
    if (user) {
      const r = mapRoleToDb(user?.role);
      const isAdminOrDir = ["admin", "director", "deputyDirector", "controller", "prosecutor"].includes(r);
      if (!isAdminOrDir) {
        const matchedModule = getFirstLegalPracticeModule(user);

        if (matchedModule) {
          setActiveModule(matchedModule);
          if (matchedModule === "tranh_tung") {
            setActiveTab("records");
          } else {
            setActiveTab("specialized_records");
          }
        } else if (user.department && user.department.includes("Nghiệp vụ")) {
          setActiveModule("tranh_tung");
          setActiveTab("records");
        }
      }
    }
  }, [user]);
  const [showVideoMeetingModal, setShowVideoMeetingModal] = useState(false);
  const [selectedMeetingAppointment, setSelectedMeetingAppointment] = useState<any>(null);
  const [meetingAppointments, setMeetingAppointments] = useState<any[]>([]);
  const [meetingAppointmentToast, setMeetingAppointmentToast] = useState<any>(null);
  const [videoMeetingTheme, setVideoMeetingTheme] = useState<"light" | "dark">(() => {
    try {
      return document.documentElement.classList.contains("dark") ? "dark" : "light";
    } catch {}
    return "light";
  });

  const [meetingRooms, setMeetingRooms] = useState<any[]>(() => {
    try {
      const saved = localStorage.getItem('legal_meeting_rooms_v1');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return [];
  });

  const [showAddRoomModal, setShowAddRoomModal] = useState(false);
  const [selectedMeetingRoom, setSelectedMeetingRoom] = useState<any>(null);
  const [roomToDelete, setRoomToDelete] = useState<any>(null);
  const [newRoomData, setNewRoomData] = useState({
    code: '',
    title: '',
    desc: '',
    status: '🟢 Đang mở'
  });

  const handleConfirmDeleteRoom = () => {
    if (!roomToDelete) return;
    const updated = meetingRooms.filter(r => r.id !== roomToDelete.id);
    setMeetingRooms(updated);
    try {
      localStorage.setItem('legal_meeting_rooms_v1', JSON.stringify(updated));
    } catch (e) {}
    alert(language === "vi" ? `Đã xóa phòng họp ${roomToDelete.code} khỏi cơ sở dữ liệu!` : `Deleted meeting room ${roomToDelete.code}!`);
    setRoomToDelete(null);
  };

  const handleCreateRoom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomData.title.trim()) return;
    const roomCode = newRoomData.code.trim() || `LEGAL-ROOM-0${meetingRooms.length + 1}`;
    const statusBg = 
      newRoomData.status.includes('Đang mở') ? 'bg-emerald-100 text-emerald-700 border-emerald-200' :
      newRoomData.status.includes('Trực ban') ? 'bg-blue-100 text-blue-700 border-blue-200' :
      'bg-purple-100 text-purple-700 border-purple-200';

    const newRoom = {
      id: `ROOM-${Date.now()}`,
      code: roomCode,
      title: newRoomData.title.trim(),
      desc: newRoomData.desc.trim() || 'Phòng họp tư vấn trực tuyến chuyên dụng',
      status: newRoomData.status,
      statusClass: statusBg
    };

    const updated = [...meetingRooms, newRoom];
    setMeetingRooms(updated);
    try {
      localStorage.setItem('legal_meeting_rooms_v1', JSON.stringify(updated));
    } catch (e) {}
    setShowAddRoomModal(false);
    setNewRoomData({ code: '', title: '', desc: '', status: '🟢 Đang mở' });
  };
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem("lawfirm_theme_mode");
      if (saved) return saved === "dark";
      return document.documentElement.classList.contains("dark");
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const handleGlobalThemeEvent = (e: any) => {
      if (e.detail && typeof e.detail.isDarkMode === "boolean") {
        if (e.detail.isDarkMode !== isDarkMode) {
          setIsDarkMode(e.detail.isDarkMode);
        }
      }
    };
    window.addEventListener("global-theme-changed", handleGlobalThemeEvent);
    return () => window.removeEventListener("global-theme-changed", handleGlobalThemeEvent);
  }, [isDarkMode]);

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("lawfirm_theme_mode", "dark");
      localStorage.setItem("theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("lawfirm_theme_mode", "light");
      localStorage.setItem("theme", "light");
    }
    window.dispatchEvent(new CustomEvent("global-theme-changed", { detail: { isDarkMode } }));
  }, [isDarkMode]);

  const [activeUserWarnings, setActiveUserWarnings] = useState<any[]>([]);
  const [showProfileEditModal, setShowProfileEditModal] = useState(false);
  const [showAttendanceToast, setShowAttendanceToast] = useState(false);
  const [isCheckedInToday, setIsCheckedInToday] = useState(false);
  const [profileEditData, setProfileEditData] = useState({
    name: "",
    title: "",
    avatar: "",
    phone: "",
    email: "",
    dob: "",
    gender: "",
    address: ""
  });

  useEffect(() => {
    if (user) {
      setProfileEditData({
        name: user.name || "",
        title: user.title || "",
        avatar: user.avatar || "",
        phone: user.phone || "",
        email: user.email || "",
        dob: user.dob || "",
        gender: user.gender || "",
        address: user.address || ""
      });
    }
  }, [user]);

  useEffect(() => {
    if (!user?.name) return;
    const fetchUserWarnings = () => {
      try {
        const saved = localStorage.getItem("supervision_staff_warnings");
        if (saved) {
          const allWarns = JSON.parse(saved);
          const userWarns = allWarns.filter(
            (w: any) => user?.name && w.staffName.toLowerCase().trim() === user.name.toLowerCase().trim() && !w.acknowledged
          );
          setActiveUserWarnings(userWarns);
        }
      } catch (e) {
        console.warn("Error reading warnings in ERP:", e);
      }
    };

    fetchUserWarnings();
    const interval = setInterval(fetchUserWarnings, 5000);
    return () => clearInterval(interval);
  }, [user?.name]);

  const handleAcknowledgeWarningInERP = (warnId: string) => {
    try {
      const saved = localStorage.getItem("supervision_staff_warnings");
      if (saved) {
        const allWarns = JSON.parse(saved);
        const updated = allWarns.map((w: any) => {
          if (w.id === warnId) {
            return { ...w, acknowledged: true, acknowledgedAt: new Date().toISOString() };
          }
          return w;
        });
        localStorage.setItem("supervision_staff_warnings", JSON.stringify(updated));
        setActiveUserWarnings(updated.filter(
          (w: any) => user?.name && w.staffName.toLowerCase().trim() === user.name.toLowerCase().trim() && !w.acknowledged
        ));
        alert(language === "vi" 
          ? "Đã ký biên bản cam kết khắc phục thành công!" 
          : "Commitment to correction signed successfully!");
      }
    } catch (e) {
      console.error(e);
    }
  };
  const [activeLegalToolsTab, setActiveLegalToolsTab] = useState("fee");
  const [isLegalToolsExpanded, setIsLegalToolsExpanded] = useState(true);
  const [supervisionSearchQuery, setSupervisionSearchQuery] = useState("");
  const [selectedSupervisionDossierId, setSelectedSupervisionDossierId] = useState("");
  const [controllerFeedbackText, setControllerFeedbackText] = useState<Record<string, string>>({});
  const [mediationExpls, setMediationExpls] = useState<Record<string, string>>({});
  const [mediationUnlocked, setMediationUnlocked] = useState<Record<string, boolean>>({});
  const [activePillarTab, setActivePillarTab] = useState("pillar1");
  const [aiInitialPrompt, setAiInitialPrompt] = useState("");
  const isLawyerOrBelow = useMemo(() => {
    if (!user) return true;
    const r = mapRoleToDb(user.role);
    return ["lawyer", "specialist", "legal_associate", "traineeLawyer", "intern", "consultant", "user"].includes(r);
  }, [user]);
  const [previousTab, setPreviousTab] = useState<string | null>(null);
  const [selectedReport, setSelectedReport] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedBranch, setSelectedBranch] = useState("");
  const [selectedAssignee, setSelectedAssignee] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("");
  const [selectedPriority, setSelectedPriority] = useState("");
  const [selectedSortBy, setSelectedSortBy] = useState("newest");
  const [itemsPerPage, setItemsPerPage] = useState(20);
  const [headerInfo, setHeaderInfo] = useState<{title: string, subtitle: React.ReactNode, rightContent?: React.ReactNode} | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  useEffect(() => { setIsMobileMenuOpen(false); }, [activeTab]);
  const [contractToView, setContractToView] = useState<{
    record: any;
    type: "HĐDVPL" | "HĐUQ";
  } | null>(null);
  const [notifications, setNotifications] = useState<any[]>(() => {
    try {
      const saved = localStorage.getItem("erp_notifications_v3");
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });

  useEffect(() => {
    api.req("/api/meetings/appointments")
      .then((data) => {
        if (Array.isArray(data)) setMeetingAppointments(data);
      })
      .catch((error) => console.warn("Failed to load meeting appointments", error));
  }, []);

  useEffect(() => {
    localStorage.setItem("erp_notifications_v3", JSON.stringify(notifications));
  }, [notifications]);

  const [showReminder, setShowReminder] = useState(false);
  const [dismissedReminderKey, setDismissedReminderKey] = useState("");
  const [unreadLiveMessages, setUnreadLiveMessages] = useState(0);
  const [unreadInternalChats, setUnreadInternalChats] = useState<Record<string, number>>({});
  const [totalUnreadInternal, setTotalUnreadInternal] = useState(0);
  const unreadNotifications = useMemo(() => notifications.filter(isNotificationUnread), [notifications]);
  const totalUnreadCount = unreadNotifications.length + unreadLiveMessages + totalUnreadInternal;

  const [language, setLanguage] = useState<"vi" | "en">(() => {
    try {
      const saved = localStorage.getItem("erp_user_settings");
      if (saved) {
        return JSON.parse(saved).language || "vi";
      }
    } catch (e) {}
    return "vi";
  });

  const [records, setRecords] = useState<any[]>([]);
  const unviewedRecords = useMemo(() => records.filter((record) => record.viewed === false), [records]);
  const reminderKey = useMemo(
    () => getReminderSignature(notifications, records, unreadLiveMessages, totalUnreadInternal),
    [notifications, records, unreadLiveMessages, totalUnreadInternal],
  );
  const [dashboardRecords, setDashboardRecords] = useState<any[]>([]);
  const [dashboardCounts, setDashboardCounts] = useState<{ records: number; clients: number; personnel: number; auditLogs: number; recordStats?: DashboardRecordSummary; financialStats?: DashboardFinanceSummary } | null>(null);
  const [offices, setOffices] = useState<any[]>([]);
  const [isInitialLoadDone, setIsInitialLoadDone] = useState(false);

  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasNextPage, setHasNextPage] = useState<boolean>(false);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [recordsLoadError, setRecordsLoadError] = useState<string | null>(null);
  const [autoLoadCount, setAutoLoadCount] = useState<number>(0);
  const observerTargetRef = useRef<HTMLDivElement | null>(null);

  async function fetchRecords(reset: boolean = true) {
    try {
      setIsLoadingMore(true);
      setRecordsLoadError(null);
      if (reset) {
        setAutoLoadCount(0);
      } else {
        setAutoLoadCount((prev) => prev + 1);
      }
      const cursorToUse = reset ? "" : (nextCursor || "");
      const limit = itemsPerPage || 20;

      const params = new URLSearchParams({
        limit: String(limit),
        cursor: cursorToUse,
        q: searchQuery || "",
        category: selectedCategory || "",
        branch: selectedBranch || "",
        mainAssignee: selectedAssignee || "",
        status: selectedStatus || "",
        priority: selectedPriority || "",
        activeTab: activeTab === "qr_profiles" ? "records" : activeTab || "",
        sortBy: selectedSortBy || "newest"
      });

      const response = await api.req(`/api/erp-records?${params.toString()}`);
      if (response?.success && Array.isArray(response.data)) {
        const newRecords = dedupeRecordsById(response.data || []);
        
        // Healing: if the server returns active records, they are not deleted.
        // Remove their IDs from deletedRecordIds and localStorage to prevent stale filter issues.
        if (newRecords.length > 0) {
          const activeIds = newRecords.map((r: any) => String(r.id));
          setDeletedRecordIds((prev) => {
            const next = prev.filter((id) => !activeIds.includes(id));
            if (next.length !== prev.length) {
              try {
                localStorage.setItem("erp_deleted_record_ids", JSON.stringify(next));
              } catch {}
            }
            return next;
          });
        }

        setRecords((prev) => {
          if (reset) {
            return dedupeRecordsById(newRecords);
          } else {
            const existingIds = new Set(prev.map(r => r.id));
            const filteredNew = newRecords.filter((r: any) => !existingIds.has(r.id));
            return dedupeRecordsById([...prev, ...filteredNew]);
          }
        });
        setNextCursor(response.pagination?.nextCursor || null);
        setHasNextPage(response.pagination?.hasNextPage || false);
      } else {
        throw new Error("Không thể tải danh sách hồ sơ.");
      }
    } catch (err) {
      console.error("Failed to load paginated records:", err);
      setRecordsLoadError("Không thể tải danh sách hồ sơ. Vui lòng đăng nhập lại hoặc thử lại sau.");
    } finally {
      setIsLoadingMore(false);
      setIsInitialLoadDone(true);
    }
  }

  const fetchDashboardRecords = async () => {
    try {
      const response = await api.req("/api/system/dashboard/overview");
      if (response?.success && Array.isArray(response.records)) {
        setDashboardRecords(dedupeRecordsById(response.records));
        setDashboardCounts(response.counts || null);
      }
    } catch (error) {
      console.warn("Failed to load Control Center snapshot:", error);
    }
  };

  useEffect(() => {
    if (activeTab !== "dashboard") return;
    fetchDashboardRecords();
    const timer = window.setInterval(fetchDashboardRecords, 30000);
    return () => window.clearInterval(timer);
  }, [activeTab]);

  const fetchRecordsRef = useRef(fetchRecords);
  fetchRecordsRef.current = fetchRecords;
  const fetchDashboardRecordsRef = useRef(fetchDashboardRecords);
  fetchDashboardRecordsRef.current = fetchDashboardRecords;

  useEffect(() => {
    const handleFirestoreUpdate = (event: Event) => {
      const table = (event as CustomEvent<{ table?: string }>).detail?.table;
      if (table === "erp_records") fetchRecordsRef.current(true);
      if (table === "cases" || table === "clients") fetchDashboardRecordsRef.current();
    };
    window.addEventListener("firestore-data-updated", handleFirestoreUpdate);
    return () => window.removeEventListener("firestore-data-updated", handleFirestoreUpdate);
  }, []);

  useEffect(() => {
    if (!hasNextPage || isLoadingMore) return;
    if (autoLoadCount >= 5) return; // Cap auto infinite scroll to prevent runaways

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          fetchRecords(false);
        }
      },
      { threshold: 0.1, rootMargin: "150px" }
    );

    const currentTarget = observerTargetRef.current;
    if (currentTarget) {
      observer.observe(currentTarget);
    }

    return () => {
      if (currentTarget) {
        observer.unobserve(currentTarget);
      }
    };
  }, [hasNextPage, isLoadingMore, autoLoadCount, nextCursor]);

  const renderLoadMoreControls = (displayCount?: number) => {
    const uniqueRecordCount = displayCount ?? dedupeRecordsById(records).length;
    if (!hasNextPage && uniqueRecordCount === 0) return null;

    return (
      <div id="records_load_more_container" className="mt-8 mb-4 flex flex-col items-center justify-center gap-3 py-6 border-t border-slate-100 bg-slate-50/20 rounded-2xl p-4">
        {/* Infinite Scroll Sentinel element */}
        {hasNextPage && <div ref={observerTargetRef} className="h-2 w-full" />}

        <div className="text-sm text-slate-500 font-medium">
          {language === "vi" 
            ? `Đang hiển thị ${uniqueRecordCount} hồ sơ` 
            : `Showing ${uniqueRecordCount} records`
          }
        </div>

        {isLoadingMore && (
          <div className="w-full max-w-md py-4 space-y-3 animate-pulse">
            <div className="h-4 bg-slate-200/70 rounded-lg w-3/4 mx-auto"></div>
            <div className="h-3 bg-slate-200/50 rounded-lg w-1/2 mx-auto"></div>
            <div className="flex justify-center gap-2 pt-2">
              <div className="w-2.5 h-2.5 bg-[#0a2d37]/30 rounded-full animate-bounce"></div>
              <div className="w-2.5 h-2.5 bg-[#0a2d37]/30 rounded-full animate-bounce [animation-delay:0.2s]"></div>
              <div className="w-2.5 h-2.5 bg-[#0a2d37]/30 rounded-full animate-bounce [animation-delay:0.4s]"></div>
            </div>
          </div>
        )}

        {hasNextPage ? (
          autoLoadCount >= 5 ? (
            <div className="flex flex-col items-center gap-2 text-center max-w-sm mt-2">
              <span className="text-xs text-slate-400 font-semibold italic">
                {language === "vi"
                  ? "ⓘ Cuộn tự động tạm dừng để tối ưu hóa hiệu năng"
                  : "ⓘ Auto-scroll paused to optimize performance"}
              </span>
              <button
                onClick={() => {
                  setAutoLoadCount(0); // Reset count so they can scroll again
                  fetchRecords(false);
                }}
                className="px-6 py-2.5 bg-[#01434e] hover:bg-[#0d5b66] active:scale-95 text-white rounded-xl shadow-md font-semibold text-sm transition-all duration-300 flex items-center gap-2 cursor-pointer"
              >
                {language === "vi" ? "Tải thêm hồ sơ" : "Load More Records"}
              </button>
            </div>
          ) : (
            !isLoadingMore && (
              <button
                onClick={() => fetchRecords(false)}
                className="px-6 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1.5"
              >
                <span>{language === "vi" ? "Tải thêm hồ sơ" : "Load More Records"}</span>
              </button>
            )
          )
        ) : (
          <div className="text-xs text-slate-400 font-semibold uppercase tracking-wider mt-2">
            {language === "vi" ? "✓ Đã tải đầy đủ hồ sơ từ máy chủ" : "✓ All records loaded from server"}
          </div>
        )}
      </div>
    );
  };

  const [deletedRecordIds, setDeletedRecordIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem("erp_deleted_record_ids");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [trashToast, setTrashToast] = useState<{
    message: string;
    recordId: string;
    recordData: any;
    type: 'delete' | 'restore';
  } | null>(null);

  useEffect(() => {
    if (trashToast) {
      const timer = setTimeout(() => {
        setTrashToast(null);
      }, 7000); // Auto-hide after 7 seconds
      return () => clearTimeout(timer);
    }
  }, [trashToast]);

  const handleUndoTrash = async (recordId: string, recordData: any) => {
    try {
      const strId = String(recordId);

      const restoreResult = await api.req(`/api/recycle-bin/${encodeURIComponent(strId)}/restore`, "POST");
      if (!restoreResult?.success) {
        throw new Error(restoreResult?.error || restoreResult?.message || "Không thể khôi phục hồ sơ từ máy chủ.");
      }
      const restoredRecord = restoreResult.data?.data || restoreResult.data || recordData;

      // Remove from deleted list
      setDeletedRecordIds((prev) => {
        const restoredIds = [
          strId,
          restoredRecord?.id,
          restoredRecord?.systemId,
          restoredRecord?.contractId,
          restoredRecord?.authContractId,
          restoredRecord?.masterId,
        ].filter(Boolean).map(String);
        const next = prev.filter((id) => filterDeletedRecords([{ id }], restoredIds).length > 0);
        try {
          localStorage.setItem("erp_deleted_record_ids", JSON.stringify(next));
        } catch {}
        return next;
      });

      // Re-add to local state if missing
      if (restoredRecord) {
        setRecords((prev) => {
          const activeRecords = filterDeletedRecords(prev, [
            strId,
            restoredRecord.id,
            restoredRecord.systemId,
            restoredRecord.contractId,
            restoredRecord.authContractId,
            restoredRecord.masterId,
          ].filter(Boolean).map(String));
          return dedupeRecordsById([restoredRecord, ...activeRecords]);
        });
      }

      setTrashToast({
        message: language === "vi" ? "Đã khôi phục hồ sơ thành công!" : "Undo successful! Record restored.",
        recordId: strId,
        recordData: null,
        type: 'restore'
      });
    } catch (err) {
      console.error("Failed to undo delete:", err);
    }
  };

  const deletedRecordIdsRef = useRef<string[]>([]);
  deletedRecordIdsRef.current = deletedRecordIds;

  useEffect(() => {
    try {
      localStorage.setItem("erp_deleted_record_ids", JSON.stringify(deletedRecordIds));
    } catch {}
  }, [deletedRecordIds]);

  const mergeRecords = (data: any[], customDeletedIds?: string[]) => {
    const activeDeletedIds = customDeletedIds || deletedRecordIdsRef.current;
    const unique = dedupeRecordsById(data);
    return filterDeletedRecords(unique, activeDeletedIds);
  };

  const dynamicBranchOptions = useMemo(() => {
    if (offices && offices.length > 0) {
      return offices.map((o: any) => normalizeBranchName(o.name));
    }
    return DEFAULT_BRANCH_OPTIONS;
  }, [offices]);

  const updateRecords = (newRecords: any[], recordsToSync?: any | any[], deletedId?: string) => {
    let currentDeletedIds = deletedRecordIds;
    if (deletedId) {
      const deletedStr = String(deletedId);
      const targetRec =
        recordsToSync && typeof recordsToSync === "object" && !Array.isArray(recordsToSync)
          ? recordsToSync
          : records.find(
              (r) =>
                String(r.id) === deletedStr ||
                String(r.contractId) === deletedStr ||
                String(r.systemId) === deletedStr
            );

      const allTargetIds = [
        deletedStr,
        targetRec?.id && String(targetRec.id),
        targetRec?.contractId && String(targetRec.contractId),
        targetRec?.systemId && String(targetRec.systemId)
      ].filter(Boolean) as string[];

      const nextDeletedIds = Array.from(new Set([...deletedRecordIds, ...allTargetIds]));
      currentDeletedIds = nextDeletedIds;
      setDeletedRecordIds(nextDeletedIds);
      try {
        localStorage.setItem("erp_deleted_record_ids", JSON.stringify(nextDeletedIds));
      } catch {}
      
      api.req(`/api/erp-records/${deletedStr}`, "DELETE", {
        data: targetRec,
        reason: "Người dùng thực hiện xóa hồ sơ"
      })
        .then(() => {
        })
        .catch((err: any) => {
          console.warn("Failed to soft-delete record on server via updateRecords:", deletedStr, err);
          
          // Revert deletedRecordIds and re-fetch to restore record in UI
          setDeletedRecordIds((prev) => {
            const next = prev.filter(id => id !== deletedStr);
            try {
              localStorage.setItem("erp_deleted_record_ids", JSON.stringify(next));
            } catch {}
            
            api.req("/api/erp-records")
              .then((data) => {
                if (data && Array.isArray(data)) {
                  const unique = mergeRecords(data, next);
                  setRecords(unique);
                }
              })
              .catch(() => {});
              
            return next;
          });

          // Show specific error from backend constraints
          alert(err.message || "Không thể thực hiện thao tác xóa hồ sơ do vi phạm ràng buộc dữ liệu hoặc lỗi phân quyền.");
        });
    }
    const mergedRecords = mergeRecords(newRecords, currentDeletedIds);
    const newlyAdded = isInitialLoadDone ? mergedRecords.filter(nr => !records.some(r => r.id === nr.id)) : [];
    
    setRecords(mergedRecords);
    
    if (newlyAdded.length > 0) {
      setTimeout(() => {
        const todayStr = formatLocalDateISO();
        const timeString = new Date().toLocaleTimeString("vi-VN", { hour: '2-digit', minute: '2-digit' }) + " - " + new Date().toLocaleDateString("vi-VN");
        
        newlyAdded.forEach(nr => {
          if (nr.viewed === false) {
            // 1. Create Calendar Event mapped/synced to this record
            const mappedEvent = {
              id: Date.now() + Math.random(),
              title: `${nr.category}: ${nr.title}`,
              date: todayStr,
              startDate: todayStr,
              start: "09:00",
              startTime: "09:00",
              end: "10:00",
              endTime: "10:00",
              type: "Khác",
              location: nr.court || "Văn phòng Luật",
              priority: nr.priority || "Bình thường",
              allDay: true,
              reminder: "15_min",
              notes: `Hồ sơ ID: ${nr.id}. Khách hàng: ${nr.client}. Lĩnh vực: ${nr.category}. Người phụ trách: ${nr.mainAssignee || 'Chưa rõ'}.`,
              color: "emerald",
              icon: "Briefcase"
            };
            setEvents(prev => [...prev, mappedEvent]);
            
            // 2. Create System Notification for this record
            const mappedNotification = {
              id: Date.now() + Math.random(),
              title: `Hồ sơ mới chưa xử lý: ${nr.title}`,
              content: `Hồ sơ có mã ${nr.id} vừa được tiếp nhận thuộc lĩnh vực ${nr.category}. Vui lòng kiểm tra thông tin chi tiết.`,
              time: timeString,
              read: false,
              importance: "high",
              sendTo: "all",
              selectedUsers: [],
              selectedCases: [nr.id],
              sender: "Hệ thống",
              displaySendTo: "Tất cả",
            };
            setNotifications(prev => [mappedNotification, ...prev]);
          }
        });
        
      }, 50);
    }

    const toSync = recordsToSync ? (Array.isArray(recordsToSync) ? recordsToSync : [recordsToSync]) : newRecords;

    toSync.forEach((r) => {
      if (!r) return;
      const primaryId = String(r.id || r.systemId || r.contractId || "");
      if (!primaryId || currentDeletedIds.includes(primaryId)) {
        return;
      }

      api
        .req("/api/erp-records", "POST", { id: primaryId, data: { ...r, id: primaryId } })
        .catch((e) => console.warn("Failed to sync record", primaryId, e));
    });
  };

  // Synchronized Cursor Pagination retrieval on mount and state changes
  useEffect(() => {
    fetchRecords(true);
  }, [
    searchQuery,
    selectedCategory,
    selectedBranch,
    selectedAssignee,
    selectedStatus,
    selectedPriority,
    activeTab,
    selectedSortBy,
    itemsPerPage
  ]);

  useEffect(() => {
    api
      .req("/api/events")
      .then((data) => {
        if (Array.isArray(data)) setEvents(data);
      })
      .catch(() => {});

    api
      .req("/api/notifications")
      .then((data) => {
        if (Array.isArray(data)) setNotifications(data);
      })
      .catch(() => {});
  }, []);

  const [unlockRequests, setUnlockRequests] = useState<any[]>([]);

  const fetchUnlockRequests = () => {
    api.req("/api/unlock-requests")
      .then((data) => {
        if (Array.isArray(data)) {
          setUnlockRequests(data);
        }
      })
      .catch((e) => console.warn("Failed to fetch unlock requests", e));
  };

  useEffect(() => {
    fetchUnlockRequests();
    const interval = setInterval(fetchUnlockRequests, 15000);
    return () => clearInterval(interval);
  }, []);

  const isDossierReportLocked = (record: any) => {
    if (!record || !record.lastWorkDate) return false;
    
    // Check if unlocked by controller
    const isUnlocked = unlockRequests && unlockRequests.some(
      (req: any) => req.dossier_id === record.id && req.status === "approved"
    );
    if (isUnlocked) return false;

    const now = new Date();
    const dateStr = record.lastWorkDate;
    const parts = dateStr.split("/");
    let eventDate: Date;
    if (parts.length === 3) {
      // DD/MM/YYYY
      eventDate = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
    } else {
      eventDate = new Date(dateStr);
    }
    
    if (isNaN(eventDate.getTime())) return false;

    const dayOfWeek = eventDate.getDay(); // 5 is Friday

    if (dayOfWeek === 5) {
      // Friday: locks Mon 08:00
      const lockTime = new Date(eventDate);
      lockTime.setDate(eventDate.getDate() + 3);
      lockTime.setHours(8, 0, 0, 0);
      return now > lockTime;
    } else {
      // Standard: locks next day at 17:00
      const lockTime = new Date(eventDate);
      lockTime.setDate(eventDate.getDate() + 1);
      lockTime.setHours(17, 0, 0, 0);
      return now > lockTime;
    }
  };

  const [users, setUsers] = useState<any[]>([]);
  const [caseTypes, setCaseTypes] = useState<string[]>(DOMAIN_OPTIONS);

  const dynamicStaffOptions = React.useMemo(() => {
    return users.map((u: any) => u.name || u.username);
  }, [users]);

  const dynamicUserAccountOptions = React.useMemo(() => {
    return users.map((u: any) => {
      const translatedRole = u.role === 'admin' ? 'Quản trị viên' : u.role === 'controller' ? 'Kiểm soát viên' : 'Nhân viên';
      return `${u.name || u.username} (${translatedRole})`;
    });
  }, [users]);


  const [events, setEvents] = useState<any[]>(() => {
    try {
      const saved = localStorage.getItem("erp_events_v3");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const cleaned = parsed.filter((e: any) => 
            e.title !== "Phiên tòa tranh chấp hợp đồng thương mại" &&
            e.title !== "Họp giao ban tuần văn phòng" &&
            e.title !== "Tiệc" &&
            e.title !== "họp" &&
            !e.title?.includes("Tiệc")
          );
          return cleaned;
        }
      }
    } catch (e) {
      console.warn("Could not load events from localStorage:", e);
    }
    return [];
  });

  const customSetEvents = (value: any[] | ((prev: any[]) => any[])) => {
    setEvents(prev => {
      const next = typeof value === 'function' ? value(prev) : value;
      
      const addedEvents = next.filter(ne => !prev.some(pe => pe.id === ne.id));
      if (addedEvents.length > 0) {
        addedEvents.forEach(evt => {
          api.req("/api/events", "POST", evt).catch(console.warn);
          if (evt.adversarialReview) {
            api.req("/api/meetings/reviews/prepare", "POST", {
              title: evt.title,
              category: evt.adversarialReview.category,
              caseIds: evt.adversarialReview.caseIds,
              primaryUserId: user?.id,
              supportCount: 1,
              objective: evt.adversarialReview.objective,
              questions: evt.adversarialReview.questions,
              sourceType: "calendar_event",
              sourceId: String(evt.id),
              selectedGroups: evt.adversarialReview.selectedGroups || [],
            }).then((review) => {
              if (review?.error) throw new Error(review.error.message || review.error);
              setEvents((current) => current.map((item) => item.id === evt.id
                ? { ...item, adversarialReview: { ...item.adversarialReview, result: review } }
                : item));
            }).catch((error) => {
              console.error("Không thể tạo phiên phản biện cho sự kiện:", error);
            });
          }

          const cleanEvtTitle = evt.title ? evt.title.replace(/\[\s*Ánh\s*xạ\s*[^\]]*\]/gi, "").replace(/Ánh\s*xạ\s*/gi, "").trim() : "";
          if (evt.origin !== "notification" && !cleanEvtTitle.startsWith("[Hồ sơ]")) {
            const timeString = new Date().toLocaleTimeString("vi-VN", { hour: '2-digit', minute: '2-digit' }) + " - " + new Date().toLocaleDateString("vi-VN");
            const newNotification = {
              id: Date.now() + Math.random(),
              title: `Sự kiện mới được tạo: ${evt.title}`,
              content: `Sự kiện "${evt.title}" được lên lịch vào ngày ${evt.date || evt.startDate} lúc ${evt.start || evt.startTime || '---'}.`,
              time: timeString,
              read: false,
              importance: "normal",
              sendTo: "all",
              selectedUsers: [],
              selectedCases: [],
              sender: "Hệ thống",
              displaySendTo: "Tất cả",
            };
            api.req("/api/notifications", "POST", newNotification).catch(console.warn);
          }
        });
      }

      const updatedEvents = findUpdatedEvents(prev, next);
      updatedEvents.forEach((evt) => {
         api.req("/api/events", "POST", evt).catch((error) => {
           console.error(`Failed to persist updated event ${String(evt.id)}:`, error);
         });
      });

      const deletedEvents = prev.filter(pe => !next.some(ne => ne.id === pe.id));
      if (deletedEvents.length > 0) {
        deletedEvents.forEach(evt => {
          api.req(`/api/events/${evt.id}`, "DELETE").catch(console.warn);
        });
      }

      return next;
    });
  };

  useEffect(() => {
    try {
      localStorage.setItem("erp_events_v3", JSON.stringify(events));
    } catch (e) {
      console.warn("Could not save events to localStorage:", e);
    }
  }, [events]);

  const [myPermissions, setMyPermissions] = useState<any>(null);
  const canViewLegalRecords =
    myPermissions?.viewPersonalRecords ||
    myPermissions?.viewAllRecords ||
    ["admin", "director", "deputyDirector", "head_of_department", "manager", "prosecutor", "lawyer", "specialist", "legal_associate", "traineeLawyer", "intern", "uploader", "user"].includes(mapRoleToDb(user?.role));
  const legalCaseNavItems: {
    key: string;
    sortLabel: string;
    icon: React.ReactNode;
    active: boolean;
    onClick: () => void;
  }[] = [];

  if (canViewLegalRecords) {
    for (const mod of allowedModules) {
      let label = mod;
      let icon: React.ReactNode = <FolderOpen />;
      if (mod === "tranh_tung") {
        label = language === "vi" ? "Tố tụng" : "Litigation";
        icon = <Gavel />;
      } else if (mod === "tu_van") {
        label = language === "vi" ? "Tư vấn pháp lý" : "Legal Consultancy";
        icon = <FolderOpen />;
      } else if (mod === "dai_dien_ngoai_to_tung") {
        label = language === "vi" ? "Đại diện ngoài tố tụng" : "Out-of-court Rep";
        icon = <Users />;
      } else if (mod === "noi_bo") {
        label = language === "vi" ? "Pháp chế và nội bộ" : "In-house Legal";
        icon = <Shield />;
      } else if (mod === "trong_tai_hoa_giai") {
        label = language === "vi" ? "Trọng tài và hòa giải" : "Arbitration / Med";
        icon = <Scale />;
      } else if (mod === "ban_giam_doc") {
        label = language === "vi" ? "Ban Giám đốc" : "Board of Directors";
        icon = <Briefcase />;
      }

      legalCaseNavItems.push({
        key: mod,
        sortLabel: label,
        icon,
        active: activeModule === mod && (activeTab === "records" || activeTab === "specialized_records"),
        onClick: () => {
          setActiveModule(mod);
          setActiveTab(mod === "tranh_tung" ? "records" : "specialized_records");
        },
      });
    }

    legalCaseNavItems.push({
      key: "global_search",
      sortLabel: language === "vi" ? "Tìm kiếm Toàn cục" : "Global Search",
      icon: <Search />,
      active: activeTab === "global_search",
      onClick: () => setActiveTab("global_search"),
    });
  }

  if (["admin", "director", "deputyDirector", "manager", "head_of_department", "controller"].includes(mapRoleToDb(user?.role))) {
    legalCaseNavItems.push({
      key: "case_assignment",
      sortLabel: language === "vi" ? "Phân chia hồ sơ" : "Round-robin case assignment",
      icon: <Shuffle />,
      active: activeTab === "case_assignment",
      onClick: () => setActiveTab("case_assignment"),
    });
  }

  const legalCaseNavOrder = [
    "tranh_tung",
    "tu_van",
    "dai_dien_ngoai_to_tung",
    "noi_bo",
    "trong_tai_hoa_giai",
    "case_assignment",
    "global_search",
    "ban_giam_doc",
  ];
  legalCaseNavItems.sort(
    (left, right) => legalCaseNavOrder.indexOf(left.key) - legalCaseNavOrder.indexOf(right.key),
  );

  useEffect(() => {
    api.req("/api/users/employees").then(setUsers).catch(console.error);
    api.req("/api/offices").then((data) => {
      if (Array.isArray(data)) {
        setOffices(data);
      }
    }).catch(console.error);
    
    const applyFallbackPermissions = () => {
      const roleKey = mapRoleToDb(user?.role);
      if (roleKey === "admin" || roleKey === "director" || roleKey === "deputyDirector") {
        setMyPermissions({
          manageUsers: true,
          viewAllRecords: true,
          editAllRecords: true,
          deleteRecords: true,
          viewPersonalRecords: true,
          manageFinance: roleKey !== "deputyDirector",
          viewReports: true,
          manageWeb: true,
          manageEvents: true,
          manageLegalDocs: true,
          viewEventHistory: true,
          editPersonalRecords: true,
        });
      } else if (roleKey === "controller") {
        setMyPermissions({
          manageUsers: false,
          viewAllRecords: false,
          editAllRecords: false,
          deleteRecords: false,
          viewPersonalRecords: false,
          manageFinance: false,
          viewReports: false,
          manageWeb: false,
          manageEvents: false,
          manageLegalDocs: false,
          viewEventHistory: false,
          editPersonalRecords: false,
        });
      } else if (roleKey === "prosecutor") {
        setMyPermissions({
          manageUsers: false,
          viewAllRecords: false,
          editAllRecords: false,
          deleteRecords: false,
          viewPersonalRecords: true,
          manageFinance: false,
          viewReports: true,
          manageWeb: false,
          manageEvents: true,
          manageLegalDocs: true,
          viewEventHistory: true,
          editPersonalRecords: true,
        });
      } else if (roleKey === "head_of_department" || roleKey === "manager") {
        setMyPermissions({
          manageUsers: false,
          viewAllRecords: false,
          editAllRecords: false,
          deleteRecords: false,
          viewPersonalRecords: true,
          manageFinance: false,
          viewReports: true,
          manageWeb: false,
          manageEvents: true,
          manageLegalDocs: true,
          viewEventHistory: true,
          editPersonalRecords: true,
        });
      } else if (roleKey === "accountant") {
        setMyPermissions({
          manageUsers: false,
          viewAllRecords: false,
          editAllRecords: false,
          deleteRecords: false,
          viewPersonalRecords: false,
          manageFinance: true,
          viewReports: true,
          manageWeb: false,
          manageEvents: false,
          manageLegalDocs: false,
          viewEventHistory: false,
          editPersonalRecords: false,
        });
      } else if (roleKey === "editor") {
        setMyPermissions({
          manageUsers: false,
          viewAllRecords: false,
          editAllRecords: false,
          deleteRecords: false,
          viewPersonalRecords: false,
          manageFinance: false,
          viewReports: false,
          manageWeb: true,
          manageEvents: false,
          manageLegalDocs: false,
          viewEventHistory: false,
          editPersonalRecords: false,
        });
      } else if (roleKey === "uploader") {
        setMyPermissions({
          manageUsers: false,
          viewAllRecords: false,
          editAllRecords: false,
          deleteRecords: false,
          viewPersonalRecords: true,
          manageFinance: false,
          viewReports: false,
          manageWeb: false,
          manageEvents: false,
          manageLegalDocs: false,
          viewEventHistory: false,
          editPersonalRecords: false,
        });
      } else {
        // lawyer, specialist, legal_associate, traineeLawyer, intern, consultant, user
        setMyPermissions({
          manageUsers: false,
          viewAllRecords: false,
          editAllRecords: false,
          deleteRecords: false,
          manageEvents: false,
          manageLegalDocs: ["lawyer", "legal_associate"].includes(roleKey),
          manageFinance: false,
          manageWeb: false,
          viewEventHistory: ["lawyer", "legal_associate"].includes(roleKey),
          viewReports: false,
          viewPersonalRecords: true,
          editPersonalRecords: roleKey !== "consultant",
        });
      }
    };

    api.req("/api/permissions/me").then((data) => {
      const roleKey = mapRoleToDb(user?.role);
      if (roleKey === "admin" || roleKey === "director") {
        setMyPermissions({
          manageUsers: true,
          viewAllRecords: true,
          editAllRecords: true,
          deleteRecords: true,
          viewPersonalRecords: true,
          manageFinance: true,
          viewReports: true,
          manageWeb: true,
          manageEvents: true,
          manageLegalDocs: true,
          viewEventHistory: true,
          editPersonalRecords: true,
        });
      } else if (data && Object.keys(data).length > 0) {
        setMyPermissions(data);
      } else {
        setMyPermissions({});
      }
    }).catch((e) => {
      console.warn("Failed to fetch permissions:", e);
      setMyPermissions({});
    });
  }, [user?.role]);

  useEffect(() => {
    let s: any = null;
    const fetchStats = () => {
      // Fetch unread count specific to this user's assigned cases
      api
        .req("/api/unread-chats")
        .then((data) => {
          setUnreadLiveMessages(data?.unread || 0);
        })
        .catch(() => {});
        
      api
        .req("/api/internal-unread")
        .then((data) => {
          if (data) {
             setTotalUnreadInternal(data.totalUnread || 0);
             setUnreadInternalChats(data.unreadByRecord || {});
          }
        })
        .catch(() => {});
    };
    
    fetchStats();

    try {
      s = io();
      s.on("connect", () => {
        s.emit("join_admin");
        s.emit("join_erp");
      });
      s.on("receive_message", () => fetchStats());
      s.on("messages_read", () => fetchStats());
      s.on("internal_message_notification", (msg: any) => {
        fetchStats();
      });
      s.on("internal_messages_read", () => fetchStats());
      
      // Real-time offices update listener
      s.on("offices_updated", () => {
        api.req("/api/offices").then((data) => {
          if (Array.isArray(data)) {
            setOffices(data);
          }
        }).catch(console.error);
      });
      
      // Real-time record update listener
      const applyRecordUpdate = (payload: any) => {
        if (payload?.id && payload?.data) {
          const targetId = payload.data.id || payload.id;
          setRecords((prev) => {
            const exists = prev.some((r) => String(r.id) === String(targetId));
            if (exists) {
              return prev.map((r) => (String(r.id) === String(targetId) ? payload.data : r));
            }
            return [payload.data, ...prev];
          });
          setDashboardRecords((prev) => {
            const exists = prev.some((r) => String(r.id) === String(targetId));
            return exists
              ? prev.map((r) => String(r.id) === String(targetId) ? payload.data : r)
              : [payload.data, ...prev];
          });
        } else {
          fetchRecordsRef.current(true);
          fetchDashboardRecords();
        }
      };

      const applyRecordDelete = (payload: any) => {
        const deletedRecord = payload?.data?.data || payload?.data || payload?.record || {};
        const deletedIds = Array.from(new Set([
          payload?.id,
          payload?.systemId,
          payload?.contractId,
          deletedRecord.id,
          deletedRecord.systemId,
          deletedRecord.contractId,
          deletedRecord.authContractId,
          deletedRecord.masterId,
        ].filter((id) => id !== null && id !== undefined && String(id).trim()).map(String)));
        if (deletedIds.length === 0) {
          fetchRecordsRef.current(true);
          fetchDashboardRecords();
          return;
        }

        setDeletedRecordIds((prev) => Array.from(new Set([...prev, ...deletedIds])));
        setRecords((currentRecords) => filterDeletedRecords(currentRecords, deletedIds));
        setDashboardRecords((currentRecords) => filterDeletedRecords(currentRecords, deletedIds));
      };

      s.on("erp_record_updated", applyRecordUpdate);
      s.on("erp_record_deleted", applyRecordDelete);

      // Real-time record deletion listener
      // Real-time record restoration listener
      s.on("erp_record_restored", (payload: any) => {
        if (payload?.id) {
          const restoredRecord = payload.data?.data || payload.data || payload.record;
          const restoredIds = Array.from(new Set([
            payload.id,
            restoredRecord?.id,
            restoredRecord?.systemId,
            restoredRecord?.contractId,
            restoredRecord?.authContractId,
            restoredRecord?.masterId,
          ].filter((id) => id !== null && id !== undefined && String(id).trim()).map(String)));
          setDeletedRecordIds((prev) => {
            const next = prev.filter((id) => filterDeletedRecords([{ id }], restoredIds).length > 0);
            try {
              localStorage.setItem("erp_deleted_record_ids", JSON.stringify(next));
            } catch {}
            if (restoredRecord) {
              setRecords((currentRecords) => {
                const filtered = filterDeletedRecords(currentRecords, restoredIds);
                return dedupeRecordsById([restoredRecord, ...filtered]);
              });
              setDashboardRecords((currentRecords) => {
                const filtered = filterDeletedRecords(currentRecords, restoredIds);
                return dedupeRecordsById([restoredRecord, ...filtered]);
              });
            } else {
              fetchRecordsRef.current(true);
              fetchDashboardRecords();
            }
            return next;
          });
        } else {
          fetchRecordsRef.current(true);
          fetchDashboardRecords();
        }
      });

      // Real-time finance update listener
      s.on("finance_updated", () => {
        window.dispatchEvent(new CustomEvent("finance-data-updated"));
      });

      // Real-time events update listener
      s.on("events_updated", () => {
        api.req("/api/events").then((data) => {
          if (Array.isArray(data)) setEvents(data);
        }).catch(() => {});
      });

      // Real-time notifications listener
      s.on("notifications_updated", () => {
        api.req("/api/notifications").then((data) => {
          if (Array.isArray(data)) setNotifications(data);
        }).catch(() => {});
      });

      const refreshMeetingAppointments = (payload?: { appointmentId?: string }) => {
        api.req("/api/meetings/appointments")
          .then((data) => {
            if (!Array.isArray(data)) return;
            setMeetingAppointments(data);
            const startedAppointment = data.find((appointment: any) =>
              appointment.id === payload?.appointmentId && appointment.status === "live"
            );
            if (startedAppointment) setMeetingAppointmentToast(startedAppointment);
          })
          .catch((error) => console.warn("Failed to refresh meeting appointments", error));
      };
      s.on("meeting_appointments_updated", () => refreshMeetingAppointments());
      s.on("meeting_appointment_started", refreshMeetingAppointments);

      // Real-time unlock requests listener
      s.on("unlock_requests_updated", () => {
        fetchUnlockRequests();
      });

      // Real-time settings update listener
      s.on("settings_updated", () => {
        window.dispatchEvent(new CustomEvent("contact-settings-updated"));
      });
    } catch (e) {}

    // 12-second resilient background sync loop
    const syncInterval = setInterval(() => {
      fetchRecordsRef.current(true).catch(() => {});
    }, 12000);

    return () => {
      if (s) s.disconnect();
      clearInterval(syncInterval);
    };
  }, [user?.role]);

  useEffect(() => {
    if (!reminderKey) {
      setShowReminder(false);
      setDismissedReminderKey("");
      return;
    }
    setShowReminder(reminderKey !== dismissedReminderKey);
  }, [reminderKey, dismissedReminderKey]);

  const workspaceFullscreenAction = (
    <ERPWorkspaceFullscreenToolbar
      isFullscreen={isTabFS}
      language={language}
      onToggle={() => setIsTabFS((current) => !current)}
    />
  );

  return (
    <div className="flex h-screen bg-slate-50 font-sans text-slate-900 overflow-hidden">
      {/* Sidebar */}
      
      {/* Mobile overlay */}
      {isMobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}
      
      {/* Sidebar */}
      <aside id="erp_sidebar" className={[
        'fixed inset-y-0 left-0 z-50 w-64 bg-[var(--color-primary)] text-white flex flex-col flex-shrink-0 transform transition-transform duration-300 ease-in-out',
        isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full',
        'lg:translate-x-0 lg:static lg:inset-auto lg:left-auto lg:right-auto'
      ].join(' ')} onClick={() => setIsMobileMenuOpen(false)}>
        <div className="p-6 flex items-center gap-3 border-b border-white/5 bg-black/10">
          <div className="w-10 h-10 bg-gradient-to-tr from-[var(--color-accent)] to-amber-300 rounded-xl flex items-center justify-center shadow-[0_4px_12px_rgba(212,175,55,0.25)] border border-white/10 transition-transform duration-300 hover:rotate-3" style={{ backgroundColor: "var(--color-accent)" }}>
            <Gavel size={20} className="text-[var(--color-primary)] font-bold" />
          </div>
          <div className="flex flex-col">
            <span className="font-extrabold text-base tracking-wider uppercase leading-none text-white">
              LawFirm ERP
            </span>
            <span className="text-[10px] text-white/50 font-bold uppercase tracking-widest mt-1">
              {language === "vi" ? "HỆ THỐNG QUẢN TRỊ" : "ADMIN PORTAL"}
            </span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto py-4 px-3 space-y-1 scrollbar-thin scrollbar-thumb-[var(--color-primary-light)] hover:scrollbar-thumb-[var(--color-primary-light)]/80">
          {/* 1. DASHBOARD & ANALYTICS */}
          <div className="pt-2 pb-1 px-3">
            <p className="text-[10px] font-extrabold text-[var(--color-accent)] dark:text-[#F2D27A] tracking-widest uppercase">
              1. {language === "vi" ? "DASHBOARD & ĐIỀU HÀNH" : "DASHBOARD & ANALYTICS"}
            </p>
          </div>
          <NavItem
            icon={<LayoutDashboard />}
            label={language === "vi" ? "Tổng quan Hệ thống" : "Overview"}
            active={activeTab === "dashboard"}
            onClick={() => setActiveTab("dashboard")}
          />
          {["admin", "director", "deputyDirector", "manager", "head_of_department", "prosecutor"].includes(mapRoleToDb(user?.role)) && (
            <NavItem
              icon={<BarChart3 />}
              label={language === "vi" ? "Trung tâm Điều hành" : "Executive Dashboard"}
              active={activeTab === "executive_center"}
              onClick={() => setActiveTab("executive_center")}
            />
          )}
          {["admin", "director", "deputyDirector", "manager", "head_of_department", "prosecutor"].includes(mapRoleToDb(user?.role)) && (
            <NavItem
              icon={<Activity />}
              label={
                <span className="flex items-center justify-between w-full">
                  <span>{language === "vi" ? "Giám sát Tiến độ (SLA)" : "SLA Supervision"}</span>
                  <span className="bg-emerald-950 text-emerald-400 border border-emerald-500/30 text-[9px] font-bold px-1.5 py-0.5 rounded-md font-mono shrink-0 animate-pulse uppercase ml-2">
                    Live
                  </span>
                </span>
              }
              active={activeTab === "supervision"}
              onClick={() => setActiveTab("supervision")}
            />
          )}
          {/* Removed duplicate Statistics tab to avoid overlap with Executive Dashboard & Overview */}
          {(myPermissions?.viewReports || ["admin", "director", "deputyDirector", "head_of_department", "manager", "accountant"].includes(mapRoleToDb(user?.role))) && (
            <NavItem
              icon={<FileSpreadsheet />}
              label={language === "vi" ? "Báo cáo Vận hành" : "Operational Reports"}
              active={activeTab === "reports"}
              onClick={() => setActiveTab("reports")}
            />
          )}
          {/* 2. LEGAL CASES */}
          <div className="pt-4 pb-1 px-3">
            <p className="text-[10px] font-extrabold text-[var(--color-accent)] dark:text-[#F2D27A] tracking-widest uppercase">
              2. {language === "vi" ? "HỒ SƠ VỤ VIỆC & TỐ TỤNG" : "LEGAL CASES"}
            </p>
          </div>
          <div className="mx-2 mb-2 mt-1">
            {legalCaseNavItems.map((item) => (
              <NavItem
                key={item.key}
                icon={item.icon}
                label={item.sortLabel}
                active={item.active}
                onClick={item.onClick}
              />
            ))}
          </div>

          {/* 3. CONSULTATION CENTER */}
          {(["consultant", "lawyer", "specialist", "head_of_department", "manager", "prosecutor", "director", "deputyDirector", "admin", "legal_associate"].includes(mapRoleToDb(user?.role)) || myPermissions?.viewAllRecords) && (
            <>
              <div className="pt-4 pb-1 px-3">
                <p className="text-[10px] font-extrabold text-[var(--color-accent)] dark:text-[#F2D27A] tracking-widest uppercase">
                  3. {language === "vi" ? "TRUNG TÂM TƯ VẤN" : "CONSULTATION CENTER"}
                </p>
              </div>
              <NavItem
                icon={<MessageSquare />}
                label={language === "vi" ? "Kênh Chat" : "Chat Channel"}
                active={activeTab === "kenh_chat"}
                onClick={() => setActiveTab("kenh_chat")}
              />
              <NavItem
                icon={<BarChart3 />}
                label={language === "vi" ? "Phân tích Call Center" : "Call Center Analytics"}
                active={activeTab === "call_center_analytics"}
                onClick={() => setActiveTab("call_center_analytics")}
              />
              <NavItem
                icon={<Phone />}
                label={language === "vi" ? "Tổng đài & Tư vấn" : "Consultation Center"}
                active={activeTab === "consultation_center"}
                onClick={() => setActiveTab("consultation_center")}
              />
              <NavItem
                icon={<Users />}
                label={language === "vi" ? "CRM Khách hàng" : "Client CRM"}
                active={activeTab === "crm"}
                onClick={() => setActiveTab("crm")}
              />
            </>
          )}

          {/* 4. DOCUMENT CENTER */}
          <div className="pt-4 pb-1 px-3">
            <p className="text-[10px] font-extrabold text-[var(--color-accent)] dark:text-[#F2D27A] tracking-widest uppercase">
              4. {language === "vi" ? "TRUNG TÂM TÀI LIỆU" : "DOCUMENT CENTER"}
            </p>
          </div>
          {[
            {
              tab: "legal_tools",
              icon: <Scale />,
              label: language === "vi" ? "Công cụ & Biểu mẫu" : "Legal Tools & Templates",
            },
            {
              tab: "data_analysis",
              icon: <BarChart3 />,
              label: language === "vi" ? "Phân tích dữ liệu" : "Data Analysis",
            },
            {
              tab: "document_scanner",
              icon: <Camera />,
              label: language === "vi" ? "Quét & Số hóa Paperless" : "Paperless Scan & Digitize",
            },
            ...(myPermissions?.readDocumentRegistry || ["admin", "director"].includes(mapRoleToDb(user?.role))
              ? [{
                  tab: "document_registry",
                  icon: <FileCheck />,
                  label: language === "vi" ? "Sổ đăng ký văn bản" : "Document Registry",
                }]
              : []),
            {
              tab: "qr_profiles",
              icon: <QrCode />,
              label: language === "vi" ? "Tra cứu Hồ sơ QR" : "QR Profile Search",
            },
            {
              tab: "legal_docs",
              icon: <BookOpen />,
              label: language === "vi" ? "Văn bản Pháp luật" : "Legal Documents",
            },
          ]
            .sort((left, right) => left.label.localeCompare(right.label, language === "vi" ? "vi" : "en"))
            .map(({ tab, icon, label }) => (
              <NavItem
                key={tab}
                icon={icon}
                label={label}
                active={activeTab === tab}
                onClick={() => setActiveTab(tab)}
              />
            ))}

          {/* 5. WORKFLOW & SCHEDULE */}
          <div className="pt-4 pb-1 px-3">
            <p className="text-[10px] font-extrabold text-[var(--color-accent)] dark:text-[#F2D27A] tracking-widest uppercase">
              5. {language === "vi" ? "QUY TRÌNH & LỊCH BIỂU" : "WORKFLOW & SCHEDULE"}
            </p>
          </div>
          <NavItem
            icon={<Calendar />}
            label={language === "vi" ? "Lịch" : "Calendar"}
            active={activeTab === "calendar"}
            onClick={() => setActiveTab("calendar")}
          />
          <NavItem
            icon={<CalendarDays />}
            label={language === "vi" ? "Sự kiện & Hạn Tố tụng" : "Litigation Events"}
            active={activeTab === "events"}
            onClick={() => setActiveTab("events")}
          />
          <NavItem
            icon={<Bell />}
            label={language === "vi" ? "Thông báo & Cảnh báo" : "Notifications"}
            active={activeTab === "notifications"}
            onClick={() => setActiveTab("notifications")}
          />

          {/* 6. AI PLATFORM */}
          <div className="pt-4 pb-1 px-3">
            <p className="text-[10px] font-extrabold text-[var(--color-accent)] dark:text-[#F2D27A] tracking-widest uppercase">
              6. {language === "vi" ? "NỀN TẢNG TRÍ TUỆ AI & TRUYỀN THÔNG" : "AI PLATFORM & MEETING"}
            </p>
          </div>
          <NavItem
            icon={<Camera />}
            label={language === "vi" ? "Họp trực tuyến" : "Online Meeting"}
            active={activeTab === "video_meeting"}
            onClick={() => {
              setActiveTab("video_meeting");
              setShowVideoMeetingModal(true);
            }}
          />
          <NavItem
            icon={<Sparkles />}
            label={language === "vi" ? "Huấn luyện Trợ lý AI" : "AI Training Studio"}
            active={activeTab === "ai_training"}
            onClick={() => setActiveTab("ai_training")}
          />
          <NavItem
            icon={<MessageSquare />}
            label={language === "vi" ? "Trợ lý AI" : "Legal AI Assistant"}
            active={activeTab === "ai"}
            onClick={() => setActiveTab("ai")}
          />

          {/* 7. FINANCE & PAYROLL */}
          {(myPermissions?.viewPersonalRecords || myPermissions?.manageFinance || ["director", "admin"].includes(mapRoleToDb(user?.role))) && (
            <>
              <div className="pt-4 pb-1 px-3">
                <p className="text-[10px] font-extrabold text-[var(--color-accent)] dark:text-[#F2D27A] tracking-widest uppercase">
                  7. {language === "vi" ? "TÀI CHÍNH & KẾ TOÁN" : "FINANCE & PAYROLL"}
                </p>
              </div>
              {(myPermissions?.viewPersonalRecords || myPermissions?.manageFinance || ["director", "admin"].includes(mapRoleToDb(user?.role))) && (
                <NavItem
                  icon={<DollarSign />}
                  label={language === "vi" ? "Bảng lương" : "Payroll"}
                  active={activeTab === "payroll"}
                  onClick={() => setActiveTab("payroll")}
                />
              )}
              {(myPermissions?.manageFinance || ["director", "admin"].includes(mapRoleToDb(user?.role))) && (
                <NavItem
                  icon={<TrendingUp />}
                  label={language === "vi" ? "Quản lý Tài chính" : "Finance Management"}
                  active={activeTab === "finance"}
                  onClick={() => setActiveTab("finance")}
                />
              )}
            </>
          )}

          {/* 8. HUMAN RESOURCES */}
          {(myPermissions?.manageUsers || myPermissions?.manageHR || ["admin", "director", "deputyDirector", "controller", "head_of_department", "manager"].includes(mapRoleToDb(user?.role))) && (
            <>
              <div className="pt-4 pb-1 px-3">
                <p className="text-[10px] font-extrabold text-[var(--color-accent)] dark:text-[#F2D27A] tracking-widest uppercase">
                  8. {language === "vi" ? "NHÂN SỰ & TỔ CHỨC" : "HUMAN RESOURCES"}
                </p>
              </div>
              <NavItem
                icon={<Users />}
                label={language === "vi" ? "Hồ sơ Nhân sự & KPI" : "Personnel Directory"}
                active={activeTab === "employees"}
                onClick={() => setActiveTab("employees")}
              />
            </>
          )}

          {/* 9. INFRASTRUCTURE & DATA */}
          <div className="pt-4 pb-1 px-3">
            <p className="text-[10px] font-extrabold text-[var(--color-accent)] dark:text-[#F2D27A] tracking-widest uppercase">
              9. {language === "vi" ? "HẠ TẦNG & DỮ LIỆU" : "INFRASTRUCTURE & DATA"}
            </p>
          </div>
          <NavItem
            icon={<Database />}
            label={
              <span className="flex items-center justify-between w-full">
                <span>{language === "vi" ? "Đồng bộ Đám mây" : "Cloud Sync Status"}</span>
                <span className="bg-slate-800 text-slate-300 border border-slate-600/40 text-[9px] font-bold px-1.5 py-0.5 rounded-md font-mono shrink-0 ml-2 uppercase">
                  SQLite
                </span>
              </span>
            }
            active={activeTab === "sync_management"}
            onClick={() => setActiveTab("sync_management")}
          />
          {(myPermissions?.manageUsers || myPermissions?.manageHR || ["admin", "director", "deputyDirector", "controller", "head_of_department", "manager"].includes(mapRoleToDb(user?.role))) && mapRoleToDb(user?.role) !== "hr_admin" && (
            <NavItem
              icon={<Cpu />}
              label={language === "vi" ? "Smart IoT" : "Smart IoT"}
              active={activeTab === "iot_gateway"}
              onClick={() => setActiveTab("iot_gateway")}
            />
          )}
          {["admin", "director", "deputyDirector", "manager", "head_of_department", "prosecutor", "lawyer", "legal_assistant", "staff"].includes(mapRoleToDb(user?.role)) && (
            <NavItem
              icon={<Trash2 />}
              label={language === "vi" ? "Thùng rác Hệ thống" : "Recycle Bin"}
              active={activeTab === "recycle_bin"}
              onClick={() => setActiveTab("recycle_bin")}
            />
          )}

          {/* 10. SYSTEM ADMINISTRATION */}
          {(myPermissions?.manageWeb || ["admin", "director", "deputyDirector", "editor"].includes(mapRoleToDb(user?.role))) && (
            <>
              <div className="pt-4 pb-1 px-3">
                <p className="text-[10px] font-extrabold text-[var(--color-accent)] dark:text-[#F2D27A] tracking-widest uppercase">
                  10. {language === "vi" ? "QUẢN TRỊ HỆ THỐNG" : "SYSTEM ADMINISTRATION"}
                </p>
              </div>
              {[
                ...(["admin", "director", "deputyDirector"].includes(mapRoleToDb(user?.role))
                  ? [{
                      key: "security",
                      sortLabel: language === "vi" ? "Bảo mật & Nhật ký Audit" : "Security & Audit Logs",
                      icon: <Shield />,
                    }]
                  : []),
                ...((myPermissions?.manageWeb || ["admin", "director", "deputyDirector", "editor", "uploader"].includes(mapRoleToDb(user?.role)))
                  ? [{
                      key: "record_types",
                      sortLabel: language === "vi" ? "Cấu hình Loại hồ sơ" : "Record Types Config",
                      icon: <FileType />,
                    }]
                  : []),
                ...(["admin", "director", "deputyDirector"].includes(mapRoleToDb(user?.role))
                  ? [
                      {
                        key: "memory_monitor",
                        sortLabel: language === "vi" ? "Giám sát Bộ nhớ & OOM" : "Memory & OOM Monitor",
                        icon: <Cpu />,
                      },
                      {
                        key: "lan_topology",
                        sortLabel: language === "vi" ? "Giám sát mạng LAN" : "LAN Topology Monitor",
                        icon: <Network />,
                      },
                      {
                        key: "activity_logs",
                        sortLabel: language === "vi" ? "Nhật ký Hoạt động" : "Activity Logs",
                        icon: <History />,
                      },
                      {
                        key: "company_settings",
                        sortLabel: "Mail Center",
                        icon: <Mail />,
                      },
                    ]
                  : []),
                ...(["admin", "director", "deputyDirector", "controller"].includes(mapRoleToDb(user?.role)) && !["admin", "director", "deputyDirector"].includes(mapRoleToDb(user?.role))
                  ? [{
                      key: "lan_topology",
                      sortLabel: language === "vi" ? "Giám sát mạng LAN" : "LAN Topology Monitor",
                      icon: <Network />,
                    }]
                  : []),
              ]
                .sort((left, right) => left.sortLabel.localeCompare(right.sortLabel, language))
                .map(({ key, sortLabel, icon }) => (
                  <NavItem
                    key={key}
                    icon={icon}
                    label={sortLabel}
                    active={activeTab === key}
                    onClick={() => setActiveTab(key)}
                  />
                ))}
            </>
          )}
        </div>

        <div className="p-4 border-t border-white/10 mt-auto bg-black/10">
          <button
            className="flex items-center gap-3 w-full text-left p-2.5 rounded-xl transition-all duration-300 hover:bg-white/10 border border-transparent hover:border-white/5 active:scale-[0.98] group"
            onClick={onProfileClick || (() => setShowProfileEditModal(true))}
          >
            <div className="relative">
              <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-[var(--color-primary-light)] to-[var(--color-primary)] flex items-center justify-center overflow-hidden flex-shrink-0 shadow-inner border border-white/20 group-hover:scale-105 transition-transform duration-300">
                {user?.avatar ? (
                  <img
                    src={user.avatar}
                    alt={user.name}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <User size={20} className="text-white" />
                )}
              </div>
              <span className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 border-2 border-[var(--color-primary)] rounded-full shadow-[0_0_8px_rgba(16,185,129,0.6)]" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-white truncate group-hover:text-[var(--color-accent)] dark:text-[#F2D27A] transition-colors duration-300">
                {formatUserDisplayName(user) || "Administrator"}
              </p>
              <p className="text-xs text-white/70 truncate flex items-center gap-1.5 mt-0.5">
                <span className="inline-block w-1 h-1 bg-white/40 rounded-full" />
                {getUserTitleWithPracticeAreas(user, language)}
              </p>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden w-full relative">
        {/* Top Header */}
        <header className="bg-[#fffdfb]/95 border-b border-[rgba(15,47,61,0.08)] flex flex-wrap items-center justify-between gap-y-2 px-4 md:px-8 py-3 md:py-4 sticky top-0 z-30 transition-all duration-300 backdrop-blur-xl shadow-[0_10px_30px_rgba(15,47,61,0.04)]">
          <div className="flex w-full min-w-0 flex-col gap-1 sm:w-auto sm:flex-1 sm:flex-row sm:items-center sm:gap-4">
            <button
              onClick={() => setIsMobileMenuOpen(true)}
              aria-label="Mở menu điều hướng"
              aria-expanded={isMobileMenuOpen}
              aria-controls="erp_sidebar"
              className="lg:hidden p-2 -ml-2 text-slate-500 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <Menu size={24} />
            </button>
            {headerInfo && activeTab === "events" ? (
              <div className="flex flex-col flex-1 w-full relative">
                <div className="flex sm:items-center flex-col sm:flex-row gap-4 justify-between w-full">
                   <div className="flex flex-col">
                      <h2 className="text-base sm:text-lg md:text-xl font-bold text-[var(--color-text-dark)] font-serif line-clamp-1 flex items-center gap-4">
                         {headerInfo.title}
                         {headerInfo.rightContent && (
                            <div className="hidden sm:block">
                               {headerInfo.rightContent}
                            </div>
                         )}
                      </h2>
                      <div className="flex items-center gap-2 text-sm text-slate-600 hidden sm:flex mt-1">
                        <CalendarDays size={16} className="text-slate-400" />
                        <div>{headerInfo.subtitle}</div>
                      </div>
                   </div>
                </div>
              </div>
            ) : (
              <div>
                <h2 className="text-base sm:text-lg md:text-xl font-bold text-[var(--color-text-dark)] font-serif line-clamp-1">
                  {getGreetingText(user, language)}
                </h2>
                <p className="text-sm text-gray-600 mt-1">
                  {(() => {
                    const daysVi = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
                    const daysEn = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
                    const date = new Date();
                    const dayName = language === 'vi' ? daysVi[date.getDay()] : daysEn[date.getDay()];
                    const dd = String(date.getDate()).padStart(2, '0');
                    const mm = String(date.getMonth() + 1).padStart(2, '0');
                    const yyyy = date.getFullYear();
                    return `${dayName}, ${dd}/${mm}/${yyyy}`;
                  })()}
                </p>
              </div>
            )}
          </div>

          <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-end sm:gap-3 md:gap-4">
            {/* Theme Mode Toggle Button */}
            <button
              onClick={() => setIsDarkMode(!isDarkMode)}
              className={`px-3 py-1.5 rounded-xl border flex items-center gap-2 text-xs font-bold transition-all duration-300 active:scale-95 cursor-pointer shadow-xs ${
                isDarkMode
                  ? "bg-slate-800 text-amber-300 border-slate-700 hover:bg-slate-700 shadow-amber-500/10"
                  : "bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200 hover:text-slate-900"
              }`}
              title={isDarkMode ? (language === "vi" ? "Chuyển sang Giao diện Sáng (Light Mode)" : "Switch to Light Mode") : (language === "vi" ? "Chuyển sang Giao diện Tối (Dark Mode)" : "Switch to Dark Mode")}
            >
              {isDarkMode ? (
                <>
                  <Sun size={16} className="text-amber-400 shrink-0" />
                  <span className="hidden sm:inline">{language === "vi" ? "Giao diện Sáng" : "Light Mode"}</span>
                </>
              ) : (
                <>
                  <Moon size={16} className="text-indigo-600 shrink-0" />
                  <span className="hidden sm:inline">{language === "vi" ? "Giao diện Tối" : "Dark Mode"}</span>
                </>
              )}
            </button>

            <div className="flex items-center gap-1.5 text-sm font-bold text-slate-700">
              <span
                onClick={() => setLanguage("vi")}
                className={`px-2 py-1 border rounded-lg cursor-pointer transition-all duration-300 active:scale-95 ${language === "vi" ? "border-slate-200 bg-slate-50 text-slate-700" : "border-transparent text-slate-400 hover:text-slate-600"}`}
              >
                VI
              </span>
              <span
                onClick={() => setLanguage("en")}
                className={`px-2 py-1 border rounded-lg cursor-pointer transition-all duration-300 active:scale-95 ${language === "en" ? "border-slate-200 bg-slate-50 text-slate-700" : "border-transparent text-slate-400 hover:text-slate-600"}`}
              >
                EN
              </span>
            </div>
            <button
              aria-label={
                language === "vi"
                  ? `Mở thông báo${totalUnreadCount > 0 ? `, ${totalUnreadCount} mục chưa đọc` : ""}`
                  : `Open notifications${totalUnreadCount > 0 ? `, ${totalUnreadCount} unread items` : ""}`
              }
              onClick={() => setActiveTab("notifications")}
              className="relative p-2 text-slate-400 hover:text-slate-600 transition-all duration-300 active:scale-95"
            >
              <Bell size={20} />
              {totalUnreadCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-red-600 rounded-full border-2 border-white flex items-center justify-center text-[10px] leading-none text-white font-extrabold shadow-sm"
                >
                  {Math.min(totalUnreadCount, 99)}
                </span>
              )}
            </button>
            <button
              onClick={() => {
                if (activeTab === "reports" && selectedReport) {
                  setSelectedReport(null);
                } else if (contractToView) {
                  setContractToView(null);
                } else {
                  onBack();
                }
              }}
              className="flex items-center gap-2 px-3.5 py-2 border border-slate-200 hover:border-slate-300 text-slate-600 hover:text-slate-800 hover:bg-slate-50 rounded-xl transition-all duration-300 active:scale-95 group font-medium text-xs sm:text-sm"
              title={language === "vi" ? "Quay lại trang chủ" : "Back to Home"}
            >
              <ArrowLeft size={16} className="transition-transform group-hover:-translate-x-0.5" />
              <span className="hidden sm:inline">{language === "vi" ? "Quay lại trang chủ" : "Back to Home"}</span>
            </button>
          </div>
        </header>

        {/* Scrollable Content Area */}
        <main className="flex-1 min-w-0 overflow-x-hidden overflow-y-auto p-4 md:p-6 surface-page">
          {activeUserWarnings.length > 0 && (
            <div className="mb-6 space-y-4">
              {activeUserWarnings.map((warn) => (
                <motion.div
                  key={warn.id}
                  initial={{ opacity: 0, y: -20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-rose-50 border-2 border-rose-500/30 rounded-2xl p-5 shadow-lg flex flex-col md:flex-row justify-between items-start md:items-center gap-5"
                >
                  <div className="space-y-2 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="bg-rose-600 text-white text-[10px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider animate-pulse">
                        ⚠️ CẢNH CÁO NGHIỆP VỤ KHẨN (URGENT REPRIMAND)
                      </span>
                      <span className="text-xs font-bold text-rose-700 font-mono">
                        {language === "vi" ? `Ban hành bởi: ${warn.issuedBy}` : `Issued by: ${warn.issuedBy}`}
                      </span>
                    </div>
                    <h4 className="text-sm font-black text-slate-900 leading-snug">
                      {warn.reason}
                    </h4>
                    <p className="text-xs text-rose-800 font-semibold bg-rose-100/50 p-2.5 rounded-xl border border-rose-200/50 font-mono">
                      <span className="font-extrabold">{language === "vi" ? "BIỆN PHÁP CHẾ TÀI: " : "PENALTY: "}</span>
                      {warn.penalty}
                    </p>
                  </div>
                  <button
                    onClick={() => handleAcknowledgeWarningInERP(warn.id)}
                    className="w-full md:w-auto bg-rose-600 hover:bg-rose-700 text-white text-xs font-black px-5 py-3 rounded-xl transition-all duration-300 shadow-md whitespace-nowrap active:scale-95 font-sans"
                  >
                    {language === "vi" ? "Tôi đã đọc quyết định & cam kết khắc phục" : "I acknowledge & commit to correct"}
                  </button>
                </motion.div>
              ))}
            </div>
          )}

          <div data-erp-tone={erpModuleTone} className={`erp-shell ${
            isTabFS
              ? "fixed inset-0 z-[9999] w-screen h-screen overflow-y-auto surface-page text-primary-token flex flex-col animate-in fade-in duration-300"
              : "min-h-full relative"
          }`}>
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.25, ease: "easeInOut" }}
                className="w-full min-w-0 min-h-full rounded-xl border border-slate-200 bg-white p-[10px] shadow-sm"
              >
                <ModuleErrorBoundary moduleName={getERPTabTitle(activeTab, language)}>
                {[
                  "dashboard",
                  "global_search",
                  "sync_management",
                  "qr_profiles",
                  "document_scanner",
                  "legal_docs",
                  "document_registry",
                  "legal_tools",
                  "data_analysis",
                  "calendar",
                  "ai_training",
                ].includes(activeTab) && (
                  <DashboardModule
                    title={getERPTabTitle(activeTab, language)}
                    subtitle={activeTab === "dashboard"
                      ? (language === "vi" ? "Dashboard · báo cáo · điều hành" : "Dashboard · reporting · operations")
                      : activeTab === "data_analysis"
                        ? (language === "vi" ? "Thống kê · biểu đồ · xu hướng" : "Statistics · charts · trends")
                        : (language === "vi" ? "Quản lý · tra cứu · nghiệp vụ" : "Management · search · operations")}
                    actions={(
                      <ERPWorkspaceFullscreenToolbar
                        isFullscreen={isTabFS}
                        language={language}
                        onToggle={() => setIsTabFS((current) => !current)}
                      />
                    )}
                  >
                    <Suspense fallback={<ModuleLoadingFallback label="mô-đun tổng quan" />}>
                      <LazyERPOverviewModules
                        activeTab={activeTab}
                        language={language}
                        user={user}
                        users={users}
                        records={records}
                        isLoadingRecords={isLoadingMore}
                        recordsLoadError={recordsLoadError}
                        dashboardRecords={dashboardRecords}
                        dashboardCounts={dashboardCounts}
                        events={events}
                        notifications={notifications}
                        myPermissions={myPermissions}
                        setActiveTab={setActiveTab}
                        customSetEvents={customSetEvents}
                        setHeaderInfo={setHeaderInfo}
                        updateRecords={updateRecords}
                        fetchDashboardRecords={fetchDashboardRecords}
                      />
                    </Suspense>
                  </DashboardModule>
                )}
            {activeTab === "events" && (
              <WorkflowModule
                title={language === "vi" ? "Quy trình & lịch biểu" : "Workflow & calendar"}
                subtitle={language === "vi" ? "Sự kiện · lịch công tác · nhắc nhở" : "Events · work calendar · reminders"}
                actions={workspaceFullscreenAction}
              >
                <Suspense fallback={<ModuleLoadingFallback label="sự kiện & lịch công tác" />}>
                  <LazyERPEventsModule
                    language={language}
                    user={user}
                    records={records}
                    users={users}
                    events={events}
                    setEvents={customSetEvents}
                    myPermissions={myPermissions}
                    setHeaderInfo={setHeaderInfo}
                  />
                </Suspense>
              </WorkflowModule>
            )}
            {activeTab === "crm" && (
              <CRMModule
                title={language === "vi" ? "CRM Khách hàng & Cơ hội" : "Client CRM & Pipeline"}
                subtitle={language === "vi" ? "Lead · tư vấn · đề xuất · nhắc việc" : "Leads · consultations · proposals · follow-ups"}
                actions={workspaceFullscreenAction}
              >
                <CRMBoard
                  language={language}
                  canLinkEntities={Boolean(myPermissions?.viewAllRecords) || mapRoleToDb(user?.role) === "admin"}
                />
              </CRMModule>
            )}
            {["payroll", "employees", "hr_overview", "hr_profiles"].includes(activeTab) && (
              <HRModule
                title={language === "vi" ? "Nhân sự & KPI" : "Human resources"}
                subtitle={language === "vi" ? "Nhân sự · lương · hiệu suất" : "People · payroll · KPIs"}
                actions={workspaceFullscreenAction}
              >
                <Suspense fallback={<ModuleLoadingFallback label="HR & payroll" />}>
                  <LazyERPHRModule
                    activeTab={activeTab}
                    language={language}
                    user={user}
                    records={records}
                    users={users}
                    events={events}
                    offices={offices}
                    myPermissions={myPermissions}
                  />
                </Suspense>
              </HRModule>
            )}
            {["finance", "finance_kpi"].includes(activeTab) && (
              <FinanceModule
                title={language === "vi" ? "Tài chính & kế toán" : "Finance & accounting"}
                subtitle={language === "vi" ? "Doanh thu · chi phí · báo cáo" : "Revenue · expenses · reporting"}
                actions={workspaceFullscreenAction}
              >
                <Suspense fallback={<ModuleLoadingFallback label="tài chính" />}>
                  <LazyERPFinanceModule
                    activeTab={activeTab}
                    language={language}
                    user={user}
                    records={records}
                    users={users}
                    events={events}
                    offices={offices}
                  />
                </Suspense>
              </FinanceModule>
            )}
            {activeTab === "records" && (
              <LegalCaseModule
                title={language === "vi" ? "Quản lý hồ sơ pháp lý" : "Legal case management"}
                subtitle={language === "vi" ? "Tranh tụng · lưu hồ sơ · tiến độ" : "Litigation · case tracking · progress"}
                actions={workspaceFullscreenAction}
              >
                <Suspense fallback={<ModuleLoadingFallback label="hồ sơ" />}>
                  <LazyERPRecordsView
                    activeModule={activeModule}
                    language={language}
                    user={user}
                    users={users}
                    caseTypes={caseTypes}
                    records={filterLitigationRecords(records)}
                    updateRecords={updateRecords}
                    contractToView={contractToView}
                    setContractToView={setContractToView}
                    myPermissions={myPermissions}
                    unreadInternalChats={unreadInternalChats}
                    selectedCategoryProp={selectedCategory}
                    setSelectedCategoryProp={setSelectedCategory}
                    isDossierReportLocked={isDossierReportLocked}
                    unlockRequests={unlockRequests}
                    fetchUnlockRequests={fetchUnlockRequests}
                    events={events}
                    dynamicBranchOptions={dynamicBranchOptions}
                    setEvents={setEvents}
                    notifications={notifications}
                    setNotifications={setNotifications}
                    onDeleteRecord={(id) => setDeletedRecordIds(prev => prev.includes(String(id)) ? prev : [...prev, String(id)])}
                    onCloseContractDetails={() => {
                      if (previousTab) {
                        setActiveTab(previousTab);
                        setPreviousTab(null);
                      }
                    }}
                    searchQueryProp={searchQuery}
                    setSearchQueryProp={setSearchQuery}
                    selectedBranchProp={selectedBranch}
                    setSelectedBranchProp={setSelectedBranch}
                    selectedAssigneeProp={selectedAssignee}
                    setSelectedAssigneeProp={setSelectedAssignee}
                    selectedStatusProp={selectedStatus}
                    setSelectedStatusProp={setSelectedStatus}
                    selectedPriorityProp={selectedPriority}
                    setSelectedPriorityProp={setSelectedPriority}
                    selectedSortByProp={selectedSortBy}
                    setSelectedSortByProp={setSelectedSortBy}
                    itemsPerPageProp={itemsPerPage}
                    setItemsPerPageProp={setItemsPerPage}
                    trashToast={trashToast}
                    setTrashToast={setTrashToast}
                    renderLoadMoreControls={renderLoadMoreControls}
                    hasNextPageProp={hasNextPage}
                  />
                </Suspense>
              </LegalCaseModule>
            )}
            {activeTab === "case_assignment" && (
              <LegalCaseModule
                title={language === "vi" ? "Phân chia hồ sơ" : "Round-robin case assignment"}
                subtitle={language === "vi" ? "Phân hồ sơ theo lĩnh vực hoặc cân bằng ngẫu nhiên" : "Assign by practice area or balanced random selection"}
                actions={workspaceFullscreenAction}
              >
                <Suspense fallback={<ModuleLoadingFallback label="phân chia hồ sơ" />}>
                  <CaseAssignmentTool onManageUsers={onManageUsers} />
                </Suspense>
              </LegalCaseModule>
            )}
            {activeTab === "specialized_records" && (
              <CRMModule
                title={language === "vi" ? "Phân loại hồ sơ chuyên sâu" : "Specialized records"}
                subtitle={language === "vi" ? "Luồng nghiệp vụ · nhánh chuyên môn" : "Practice streams · domain views"}
                actions={workspaceFullscreenAction}
              >
                <SpecializedRecordsView
                  language={language}
                  user={user}
                  records={records}
                  updateRecords={updateRecords}
                  users={users}
                  offices={offices}
                  activeModule={activeModule}
                  deletedRecordIds={deletedRecordIds}
                />
              </CRMModule>
            )}
            {activeTab === "contracts" && (
              <CRMModule
                title={language === "vi" ? "Hợp đồng & tài liệu" : "Contracts & documents"}
                subtitle={language === "vi" ? "Soạn thảo · đối chiếu · lưu trữ" : "Drafting · review · archiving"}
                actions={workspaceFullscreenAction}
              >
                <ContractsView
                  language={language}
                  user={user}
                  records={records}
                  setRecords={updateRecords}
                  onOpenContractDetails={(record, type) => {
                    setPreviousTab("contracts");
                    setContractToView({ record, type });
                    setActiveTab("records");
                  }}
                  onDownloadContract={handleDownloadContract}
                  myPermissions={myPermissions}
                />
              </CRMModule>
            )}
            {activeTab === "statistics" && (
              <DashboardModule
                title={language === "vi" ? "Thống kê & phân tích" : "Statistics & analysis"}
                subtitle={language === "vi" ? "Số liệu · xu hướng · KPI" : "Data · trends · KPI"}
                actions={workspaceFullscreenAction}
              >
                <StatisticsView
                  language={language}
                  user={user}
                  records={records}
                  events={events}
                  myPermissions={myPermissions}
                />
              </DashboardModule>
            )}
            {activeTab === "reports" && (
              <DashboardModule
                title={language === "vi" ? "Báo cáo vận hành" : "Operational reports"}
                subtitle={language === "vi" ? "Báo cáo · doanh thu · hiệu suất" : "Reports · revenue · performance"}
                actions={workspaceFullscreenAction}
              >
                <ReportsView
                  language={language}
                  user={user}
                  records={records}
                  events={events}
                  users={users}
                  myPermissions={myPermissions}
                  selectedReport={selectedReport}
                  setSelectedReport={setSelectedReport}
                  onOpenContractDetails={(record, type) => {
                    setPreviousTab("reports");
                    setContractToView({
                      record,
                      type: (type ?? "HĐDVPL") as "HĐDVPL" | "HĐUQ",
                    });
                    setActiveTab("records");
                  }}
                />
              </DashboardModule>
            )}
            {["iot_gateway", "company_settings", "activity_logs", "security", "memory_monitor", "lan_topology"].includes(activeTab) && (
              <AdminModule
                title={activeTab === "company_settings"
                  ? "Mail Center"
                  : (language === "vi" ? "Quản trị hệ thống" : "System administration")}
                subtitle={activeTab === "company_settings"
                  ? (language === "vi" ? "Quản lý hộp thư chung và cá nhân · gửi và nhận thư" : "Manage shared and personal mailboxes · send and receive")
                  : (language === "vi" ? "Thiết lập · bảo mật · giám sát" : "Configuration · security · monitoring")}
                actions={workspaceFullscreenAction}
              >
                <Suspense fallback={<ModuleLoadingFallback label="quản trị" />}>
                  <LazyERPAdminModule
                    activeTab={activeTab as "iot_gateway" | "company_settings" | "activity_logs" | "security" | "memory_monitor" | "lan_topology"}
                    language={language}
                    user={user}
                    records={records}
                    users={users}
                    events={events}
                    offices={offices}
                    canManageAccounts={Boolean(myPermissions?.manageUsers) || mapRoleToDb(user?.role) === "admin"}
                  />
                </Suspense>
              </AdminModule>
            )}
            {activeTab === "record_types" && (
              <DocumentCenterModule
                title={language === "vi" ? "Loại hồ sơ" : "Record types"}
                subtitle={language === "vi" ? "Tùy biến thanh toán · loại dữ liệu" : "Customization · record taxonomy"}
                actions={workspaceFullscreenAction}
              >
                <Suspense fallback={<ModuleLoadingFallback label="loại hồ sơ" />}>
                  <LazyERPRecordTypesView
                    language={language}
                    myPermissions={myPermissions}
                    setActiveTab={setActiveTab}
                    setSelectedCategory={setSelectedCategory}
                    records={records}
                  />
                </Suspense>
              </DocumentCenterModule>
            )}
            {activeTab === "notifications" && (
              <WorkflowModule
                title={language === "vi" ? "Thông báo & cảnh báo" : "Notifications & alerts"}
                subtitle={language === "vi" ? "Nội bộ · nhắc nhở · sự kiện" : "Internal · reminders · alerts"}
                actions={workspaceFullscreenAction}
              >
                <Suspense fallback={<ModuleLoadingFallback label="thông báo" />}>
                  <LazyERPNotificationsView
                    language={language}
                    notifications={notifications}
                    setNotifications={setNotifications}
                    records={records}
                    currentUser={user}
                    users={users}
                    events={events}
                    setEvents={setEvents}
                  />
                </Suspense>
              </WorkflowModule>
            )}
            {activeTab === "executive_center" && (
              <DashboardModule
                title={language === "vi" ? "Trung tâm điều hành" : "Executive center"}
                subtitle={language === "vi" ? "SLA · KPI · hiệu suất" : "SLA · KPI · performance"}
                actions={workspaceFullscreenAction}
              >
                <ExecutiveDashboard
                  language={language}
                  user={user}
                  records={records}
                  updateRecords={updateRecords}
                  users={users}
                  events={events}
                  api={api}
                  notifications={notifications}
                  setNotifications={setNotifications}
                  offices={offices}
                />
              </DashboardModule>
            )}
            {activeTab === "dossier_brain" && (
              <DashboardModule
                title={language === "vi" ? "Dossier Brain" : "Dossier brain"}
                subtitle={language === "vi" ? "Phân tích hồ sơ · AI support" : "Case analysis · AI support"}
                actions={workspaceFullscreenAction}
              >
                <DossierBrainCenter
                  records={records}
                  onUpdateRecord={(id, updatedRecord) => {
                    const updatedList = records.map((r) => r.id === id ? updatedRecord : r);
                    updateRecords(updatedList, updatedRecord);
                  }}
                  users={users}
                  language={language}
                  currentUser={user}
                  offices={offices}
                />
              </DashboardModule>
            )}
            {["supervision", "consultation_center"].includes(activeTab) && (
              <ConsultationModule
                title={language === "vi" ? "Trung tâm tư vấn & giám sát" : "Consultation & supervision"}
                subtitle={language === "vi" ? "Tư vấn · giám sát · hội nghị" : "Consulting · supervision · meetings"}
                actions={workspaceFullscreenAction}
              >
                <Suspense fallback={<ModuleLoadingFallback label="thực thi pháp lý" />}>
                  <LazyERPLegalPracticeModule
                    activeTab={activeTab as "supervision" | "consultation_center"}
                    language={language}
                    user={user}
                    records={records}
                    events={events}
                    users={users}
                    updateRecords={updateRecords}
                    setEvents={customSetEvents}
                    setViewingRecord={(record) => setContractToView({ record, type: record.category || "HĐDVPL" })}
                    onNavigateToRecord={(record) => {
                      setPreviousTab("consultation_center");
                      setContractToView({ record, type: record.category || "HĐDVPL" });
                      setActiveTab("records");
                    }}
                    setActiveTab={setActiveTab}
                    onStartMeeting={() => setShowVideoMeetingModal(true)}
                  />
                </Suspense>
              </ConsultationModule>
            )}
            {activeTab === "recycle_bin" && (
              <DashboardModule
                title={language === "vi" ? "Thùng rác hệ thống" : "System recycle bin"}
                subtitle={language === "vi" ? "Khôi phục · xóa · lưu trữ" : "Restore · delete · archive"}
                actions={workspaceFullscreenAction}
              >
                <RecycleBinView
                  language={language}
                  user={user}
                  onRestoreSuccess={(restoredId) => {
                    if (restoredId) {
                      const restoredStr = String(restoredId);
                      setDeletedRecordIds((prev) => {
                        const next = prev.filter(id => id !== restoredStr);
                        try {
                          localStorage.setItem("erp_deleted_record_ids", JSON.stringify(next));
                        } catch {}
                        api.req("/api/erp-records")
                          .then((data) => {
                            if (data && Array.isArray(data)) {
                              const unique = mergeRecords(data, next);
                              setRecords(unique);
                            }
                          })
                          .catch(() => {});
                        return next;
                      });
                    } else {
                      api.req("/api/erp-records")
                        .then((data) => {
                          if (data && Array.isArray(data)) {
                              const unique = mergeRecords(data);
                            setRecords(unique);
                          }
                        })
                        .catch(() => {});
                    }
                  }}
                />
              </DashboardModule>
            )}
            {activeTab === "ai" && (
              <AIPlatformModule
                title={language === "vi" ? "Nền tảng AI" : "AI platform"}
                subtitle={language === "vi" ? "Tư vấn pháp lý · hợp đồng · hỗ trợ" : "Legal advice · contracts · support"}
                actions={workspaceFullscreenAction}
              >
                <Suspense fallback={<ModuleLoadingFallback label="trợ lý AI" />}>
                  <LazyERPAIAssistant
                    language={language}
                    initialPrompt={aiInitialPrompt}
                    setInitialPrompt={setAiInitialPrompt}
                  />
                </Suspense>
              </AIPlatformModule>
            )}
            {["call_center_analytics", "kenh_chat"].includes(activeTab) && (
              <Suspense fallback={<ModuleLoadingFallback label="giao tiếp" />}>
                <LazyERPCommunicationModule
                  activeTab={activeTab as "call_center_analytics" | "kenh_chat"}
                  language={language}
                  user={user}
                  users={users}
                  actions={workspaceFullscreenAction}
                />
              </Suspense>
            )}
            {["video_meeting", "meetily_ai", "vibevoice"].includes(activeTab) && (
              <AIPlatformModule
                title={language === "vi" ? "Họp trực tuyến" : "Video meeting"}
                subtitle={language === "vi" ? "Cuộc họp · phòng họp · liên lạc" : "Meetings · rooms · communication"}
                actions={workspaceFullscreenAction}
              >
                <Suspense fallback={<ModuleLoadingFallback label="phòng họp trực tuyến" />}>
                  {activeTab === "meetily_ai" ? (
                    <ErpLegalMeetingWorkspace externalActiveTab="MEETILY_AI" language={language} user={user} hideHeader />
                  ) : activeTab === "vibevoice" ? (
                    <ErpLegalMeetingWorkspace externalActiveTab="VIBEVOICE_SIMULATOR" language={language} user={user} hideHeader />
                  ) : (
                    <LazyVideoMeetingWorkspace
                    language={language}
                    videoMeetingTheme={videoMeetingTheme}
                    setVideoMeetingTheme={setVideoMeetingTheme}
                    setShowVideoMeetingModal={setShowVideoMeetingModal}
                    meetingRooms={meetingRooms}
                    setShowAddRoomModal={setShowAddRoomModal}
                    setRoomToDelete={setRoomToDelete}
                    setSelectedMeetingRoom={setSelectedMeetingRoom}
                    showAddRoomModal={showAddRoomModal}
                    newRoomData={newRoomData}
                    setNewRoomData={setNewRoomData}
                    handleCreateRoom={handleCreateRoom}
                    roomToDelete={roomToDelete}
                    handleConfirmDeleteRoom={handleConfirmDeleteRoom}
                    users={users}
                    currentUser={user}
                    appointments={meetingAppointments}
                    setAppointments={setMeetingAppointments}
                    setSelectedMeetingAppointment={(appointment) => {
                      setSelectedMeetingAppointment(appointment);
                      setSelectedMeetingRoom(null);
                      setShowVideoMeetingModal(true);
                      setMeetingAppointmentToast(null);
                    }}
                  />
                  )}
                </Suspense>
              </AIPlatformModule>
            )}
                </ModuleErrorBoundary>
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>

      {/* Floating Yellow Attendance Toast */}
      <AnimatePresence>
        {showAttendanceToast && !isCheckedInToday && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ duration: 0.3 }}
            className="fixed bottom-28 right-6 bg-amber-400 text-amber-950 px-5 py-4 rounded-2xl shadow-2xl z-[100] flex items-start gap-3.5 max-w-sm border-2 border-amber-300 font-sans"
          >
            <div className="p-2 bg-amber-500/30 rounded-xl shrink-0">
              <Clock size={20} className="text-amber-950 animate-pulse" />
            </div>
            
            <div className="flex-1 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-xs uppercase tracking-wider font-mono text-amber-950">CHẤM CÔNG</span>
                <span className="text-[10px] font-mono text-amber-900/90 font-bold">
                  {new Date().toLocaleTimeString('vi-VN', {hour:'2-digit', minute:'2-digit'})} {new Date().toLocaleDateString('vi-VN')}
                </span>
              </div>
              <p className="text-xs font-bold leading-snug text-amber-950">
                {language === "vi" ? "Bạn chưa chấm công, vui lòng bấm vào chấm công!" : "You haven't checked in today. Please click to check in!"}
              </p>
              
              <button
                onClick={async () => {
                  try {
                    const todayStr = formatLocalDateISO();
                    const nowTime = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
                    await api.req("/api/attendance/check-in", "POST", {
                      userId: user?.id,
                      staffCode: user?.staff_code || `NV${user?.id || 1}`,
                      staffName: user?.name || user?.username,
                      role: user?.role,
                      date: todayStr,
                      status: "present",
                      checkInTime: nowTime,
                      explanation: "",
                      proofFile: ""
                    });
                    setIsCheckedInToday(true);
                    setShowAttendanceToast(false);
                    alert("Chấm công đúng giờ thành công!");
                  } catch (err) {
                    setIsCheckedInToday(true);
                    setShowAttendanceToast(false);
                    alert("Ghi nhận chấm công thành công!");
                  }
                }}
                className="mt-2 w-full py-1.5 bg-amber-950 hover:bg-amber-900 text-white rounded-xl text-xs font-black shadow transition-all active:scale-95"
              >
                {language === "vi" ? "📌 Bấm Vào Chấm Công" : "📌 Click To Check In"}
              </button>
            </div>

            <button
              onClick={() => setShowAttendanceToast(false)}
              className="p-1 hover:bg-amber-500/30 rounded-lg transition-colors text-amber-950 font-bold"
            >
              <X size={16} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Global Reminder Toast */}
      <AnimatePresence>
        {showReminder && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            role="alert"
            aria-live="assertive"
            aria-atomic="true"
            className="fixed bottom-6 right-6 bg-[#b91c1c] text-white px-5 py-4 rounded-xl shadow-2xl z-[100] flex items-start gap-4 max-w-sm border border-red-300"
          >
            <div className="bg-white/10 p-2 rounded-lg mt-0.5">
              <BellRing size={20} className="text-white animate-pulse" />
            </div>
            
            <div className="flex-1">
              <div className="font-bold text-base tracking-wide">
                {language === "vi" ? "Nhắc nhở" : "Reminder"}
              </div>
              <div className="text-sm mt-1 leading-relaxed opacity-90">
                {unviewedRecords.length > 0 && (
                  <div className="font-medium">
                    {language === "vi"
                      ? `Bạn có ${unviewedRecords.length} hồ sơ mới chưa xem!`
                      : `You have ${unviewedRecords.length} unviewed records!`}
                  </div>
                )}
                {unreadNotifications.length > 0 && (
                  <div className="font-medium">
                    {language === "vi"
                      ? `Bạn có ${unreadNotifications.length} thông báo chưa đọc!`
                      : `You have ${unreadNotifications.length} unread notifications!`}
                  </div>
                )}
                {unreadLiveMessages > 0 && (
                  <div className="font-medium">
                    {language === "vi"
                      ? `Bạn có ${unreadLiveMessages} tin nhắn Live Chat!`
                      : `You have ${unreadLiveMessages} live messages!`}
                  </div>
                )}
                {totalUnreadInternal > 0 && (
                  <div className="font-medium">
                    {language === "vi"
                      ? `Bạn có ${totalUnreadInternal} tin nhắn Nội bộ chưa đọc!`
                      : `You have ${totalUnreadInternal} unread internal messages!`}
                  </div>
                )}
              </div>
              
              <button
                onClick={() => {
                  if (unviewedRecords.length > 0) {
                    setActiveTab("records");
                  } else {
                    setActiveTab("notifications");
                  }
                  setDismissedReminderKey(reminderKey);
                  setShowReminder(false);
                }}
                className="text-xs font-semibold underline hover:text-red-100 mt-2.5 inline-block transition-colors"
              >
                {language === "vi" ? "Xem ngay" : "View now"}
              </button>
            </div>
            
            <button
              aria-label={language === "vi" ? "Đóng nhắc nhở" : "Dismiss reminder"}
              onClick={() => {
                setDismissedReminderKey(reminderKey);
                setShowReminder(false);
              }}
              className="p-1 hover:bg-white/15 rounded-lg transition-colors ml-1 mt-0.5"
            >
              <X size={16} className="text-white opacity-80 hover:opacity-100" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <ERPProfileEditModal
        showProfileEditModal={showProfileEditModal}
        language={language}
        user={user}
        profileEditData={profileEditData}
        setProfileEditData={setProfileEditData}
        onClose={() => setShowProfileEditModal(false)}
        onSubmit={(e) => {
          e.preventDefault();
          api.req(`/api/users/${user?.id}`, "PUT", profileEditData)
            .then(() => {
              if (onUpdateUser) {
                onUpdateUser({ ...user, ...profileEditData });
              }
              setShowProfileEditModal(false);
              alert(language === "vi" ? "Cập nhật thông tin thành công!" : "Profile updated successfully!");
              window.location.reload();
            })
            .catch((err) => {
              console.error("Update failed:", err);
              alert(language === "vi" ? "Cập nhật thất bại" : "Update failed");
            });
        }}
      />

      {/* Video Meeting Modal */}
      <VideoMeetingModal
        isOpen={showVideoMeetingModal}
        onClose={() => {
          setShowVideoMeetingModal(false);
          setSelectedMeetingRoom(null);
          setSelectedMeetingAppointment(null);
        }}
        language={language}
        themeMode={videoMeetingTheme}
        onThemeModeChange={setVideoMeetingTheme}
        initialRoomTitle={selectedMeetingAppointment?.title || selectedMeetingRoom?.title}
        appointmentId={selectedMeetingAppointment?.id}
        dossierId={selectedMeetingRoom?.code || ""}
        currentUser={user || undefined}
        records={records}
        events={events}
        setEvents={customSetEvents}
        updateRecords={updateRecords}
      />

      {meetingAppointmentToast && !showVideoMeetingModal && (
        <div role="status" className="fixed right-5 top-5 z-[80] flex max-w-md items-center gap-4 rounded-xl border border-emerald-200 bg-white p-4 text-slate-900 shadow-xl">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold">Cuộc họp đã đến giờ</p>
            <p className="mt-1 truncate text-sm text-slate-600">{meetingAppointmentToast.title}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSelectedMeetingAppointment(meetingAppointmentToast);
              setSelectedMeetingRoom(null);
              setMeetingAppointmentToast(null);
              setShowVideoMeetingModal(true);
            }}
            className="shrink-0 rounded-lg bg-teal-800 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-900"
          >
            Mở phòng họp
          </button>
          <button
            type="button"
            aria-label="Đóng thông báo cuộc họp"
            onClick={() => setMeetingAppointmentToast(null)}
            className="rounded-md px-2 py-1 text-slate-500 hover:bg-slate-100"
          >
            ×
          </button>
        </div>
      )}

      {trashToast && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white rounded-xl px-5 py-4 shadow-2xl flex items-center gap-4 animate-bounce-short border border-slate-800 max-w-sm">
          <div className="p-2 bg-slate-800 rounded-lg text-rose-400">
            {trashToast.type === 'delete' ? (
              <Trash2 size={20} />
            ) : (
              <RotateCcw size={20} />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold tracking-wide">{trashToast.message}</p>
            {trashToast.type === 'delete' && (
              <p className="text-xs text-slate-400 mt-0.5 truncate">ID: {trashToast.recordId}</p>
            )}
          </div>
          {trashToast.type === 'delete' && trashToast.recordData && (
            <button
              onClick={() => handleUndoTrash(trashToast.recordId, trashToast.recordData)}
              className="px-3 py-1.5 bg-[#01434e] hover:bg-[#0d5b66] text-white text-xs font-bold rounded-lg transition-all active:scale-95 flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw size={12} />
              <span>{language === "vi" ? "Hoàn tác" : "Undo"}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

const renderTaxDetails = (row: any, language: string) => {
  const gross = row.gross || 0;
  const dependents = row.dependents || 0;
  const baseSalary = 2340000;
  const regionMinWage = 4960000;
  const bhxh_bhyt_cap = baseSalary * 20;
  const bhtn_cap = regionMinWage * 20;

  const bhxh = Math.round(Math.min(gross, bhxh_bhyt_cap) * 0.08);
  const bhyt = Math.round(Math.min(gross, bhxh_bhyt_cap) * 0.015);
  const bhtn = Math.round(Math.min(gross, bhtn_cap) * 0.01);

  const insurance = bhxh + bhyt + bhtn;

  const personalDeduction = 15500000;
  const dependentDeduction = 6200000 * dependents;
  const incomeBeforeTax = gross - insurance;

  // Thu nhập tính thuế = Tổng thu nhập - Bảo hiểm - Các khoản giảm trừ
  // Should be zero if negative
  const taxableIncome = Math.max(
    0,
    incomeBeforeTax - personalDeduction - dependentDeduction,
  );

  const taxBrackets = [
    { label: language === 'vi' ? 'Đến 10 triệu VNĐ' : 'Up to 10M VND', rate: 5, max: 10000000 },
    { label: language === 'vi' ? 'Trên 10 triệu đến 30 triệu' : 'Over 10M up to 30M', rate: 10, max: 20000000 },
    { label: language === 'vi' ? 'Trên 30 triệu đến 50 triệu' : 'Over 30M up to 50M', rate: 20, max: 20000000 },
    { label: language === 'vi' ? 'Trên 60 triệu đến 100 triệu' : 'Over 60M up to 100M', rate: 30, max: 40000000 },
    { label: language === 'vi' ? 'Trên 100 triệu' : 'Over 100M', rate: 35, max: Infinity },
  ];

  let remainingTaxable = taxableIncome;
  let totalTax = 0;

  const breakdownRows = taxBrackets.map((b) => {
    const amountInBracket = Math.min(remainingTaxable, b.max);
    const taxInBracket = amountInBracket * (b.rate / 100);
    remainingTaxable -= amountInBracket;
    if (remainingTaxable < 0) remainingTaxable = 0;
    totalTax += taxInBracket;

    return {
      label: b.label,
      rate: b.rate + "%",
      amount: amountInBracket,
      tax: taxInBracket,
    };
  });

  return (
    <div className="mt-8 border-t border-slate-200 pt-6 space-y-6">
      <h3 className="font-bold text-slate-800 text-lg uppercase mb-4">
        {language === "vi"
          ? "(*) Chi tiết thuế thu nhập cá nhân (VNĐ)"
          : "(*) Personal Income Tax Details (VND)"}
      </h3>

      <div className="overflow-x-auto border border-slate-200 rounded-lg custom-scrollbar touch-pan-x">
        <table className="w-full min-w-max text-left bg-white text-sm">
          <thead className="bg-[#01434e] shadow-md text-white">
            <tr>
              <th className="px-4 py-3 border-r border-[#1a6681]">
                {language === "vi" ? "Mức chịu thuế" : "Tax Bracket"}
              </th>
              <th className="px-4 py-3 border-r border-[#1a6681] text-center">
                {language === "vi" ? "Thuế suất" : "Rate"}
              </th>
              <th className="px-4 py-3 border-r border-[#1a6681] text-right">
                {language === "vi" ? "Lương chịu thuế" : "Taxable Amount"}
              </th>
              <th className="px-4 py-3 text-right">
                {language === "vi" ? "Tiền nộp" : "Tax Amount"}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 font-mono">
            {breakdownRows.map((tr, idx) => (
              <tr key={idx} className={tr.amount > 0 ? "bg-amber-50/50" : ""}>
                <td className="px-4 py-2 border-r border-slate-200 font-sans text-slate-700">
                  {tr.label}
                </td>
                <td className="px-4 py-2 border-r border-slate-200 text-center">
                  {tr.rate}
                </td>
                <td className="px-4 py-2 border-r border-slate-200 text-right">
                  {tr.amount > 0 ? tr.amount.toLocaleString("en-US") : "0"}
                </td>
                <td className="px-4 py-2 text-right font-bold text-[var(--color-primary)]">
                  {tr.tax > 0 ? tr.tax.toLocaleString("en-US") : "0"}
                </td>
              </tr>
            ))}
            {(() => {
              const actualTax = row.tax || 0;
              const roundedTotalTax = Math.round(totalTax);
              if (actualTax !== roundedTotalTax) {
                const diff = actualTax - roundedTotalTax;
                return (
                  <tr className="bg-rose-50/30">
                    <td className="px-4 py-2 border-r border-slate-200 font-sans text-slate-700 font-medium">
                      {language === "vi" ? "Điều chỉnh / Các khoản khác" : "Adjustments / Other"}
                    </td>
                    <td className="px-4 py-2 border-r border-slate-200 text-center">-</td>
                    <td className="px-4 py-2 border-r border-slate-200 text-right">-</td>
                    <td className="px-4 py-2 text-right font-bold text-rose-600">
                      {diff > 0 ? "+" : ""}{diff.toLocaleString("en-US")}
                    </td>
                  </tr>
                );
              }
              return null;
            })()}
            <tr className="bg-slate-100">
              <td colSpan={3} className="px-4 py-3 border-r border-slate-200 font-sans text-slate-900 font-bold text-right uppercase">
                {language === "vi" ? "Tổng thuế TNCN" : "Total PIT"}
              </td>
              <td className="px-4 py-3 text-right font-bold text-[var(--color-primary)] text-base mt-2">
                {(row.tax || Math.round(totalTax)).toLocaleString("en-US")}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="overflow-x-auto border border-slate-200 rounded-lg shrink-0 custom-scrollbar touch-pan-x">
        <table className="w-full min-w-max text-left bg-white text-[15px]">
          <tbody className="divide-y divide-slate-100">
            <tr>
              <td className="px-5 py-3 font-medium text-slate-700">
                {language === "vi" ? "Lương cơ bản" : "Gross Salary"}
              </td>
              <td className="px-5 py-3 text-right font-mono font-bold">
                {gross.toLocaleString("en-US")}
              </td>
            </tr>
            <tr className="bg-slate-50/50">
              <td className="px-5 py-3 font-medium text-slate-700">
                {language === "vi"
                  ? "Bảo hiểm xã hội (8%)"
                  : "Social Insurance (8%)"}
              </td>
              <td className="px-5 py-3 text-right font-mono text-red-600">
                -{bhxh.toLocaleString("en-US")}
              </td>
            </tr>
            <tr className="bg-slate-50/50">
              <td className="px-5 py-3 font-medium text-slate-700">
                {language === "vi"
                  ? "Bảo hiểm y tế (1.5%)"
                  : "Health Insurance (1.5%)"}
              </td>
              <td className="px-5 py-3 text-right font-mono text-red-600">
                -{bhyt.toLocaleString("en-US")}
              </td>
            </tr>
            <tr className="bg-slate-50/50">
              <td className="px-5 py-3 font-medium text-slate-700">
                {language === "vi"
                  ? "Bảo hiểm thất nghiệp (1%)"
                  : "Unemployment Insurance (1%)"}
              </td>
              <td className="px-5 py-3 text-right font-mono text-red-600">
                -{bhtn.toLocaleString("en-US")}
              </td>
            </tr>
            <tr>
              <td className="px-5 py-3 font-bold text-[var(--color-primary)]">
                {language === "vi"
                  ? "Thu nhập trước thuế"
                  : "Income before tax"}
              </td>
              <td className="px-5 py-3 text-right font-mono font-bold text-[var(--color-primary)]">
                {incomeBeforeTax.toLocaleString("en-US")}
              </td>
            </tr>
            <tr className="bg-emerald-50/30">
              <td className="px-5 py-3 font-medium text-slate-700">
                {language === "vi"
                  ? "Giảm trừ gia cảnh bản thân"
                  : "Personal Deduction"}
              </td>
              <td className="px-5 py-3 text-right font-mono text-emerald-700">
                -{personalDeduction.toLocaleString("en-US")}
              </td>
            </tr>
            <tr className="bg-emerald-50/30">
              <td className="px-5 py-3 font-medium text-slate-700">
                {language === "vi"
                  ? "Giảm trừ gia cảnh người phụ thuộc"
                  : "Dependent Deduction"}
              </td>
              <td className="px-5 py-3 text-right font-mono text-emerald-700">
                -{dependentDeduction.toLocaleString("en-US")}
              </td>
            </tr>
            <tr>
              <td className="px-5 py-3 font-medium text-slate-700">
                {language === "vi" ? "Thu nhập chịu thuế" : "Taxable Income"}
              </td>
              <td className="px-5 py-3 text-right font-mono font-bold">
                {taxableIncome.toLocaleString("en-US")}
              </td>
            </tr>
            <tr className="bg-red-50/50">
              <td className="px-5 py-3 font-bold text-[var(--color-primary)]">
                {language === "vi"
                  ? "Thuế thu nhập cá nhân(*)"
                  : "Personal Income Tax"}
              </td>
              <td className="px-5 py-3 text-right font-mono font-bold text-red-600">
                -{totalTax.toLocaleString("en-US")}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-slate-700 space-y-3">
        <h4 className="font-bold text-amber-900">
          {language === "vi" ? "Công thức tính thuế TNCN đang áp dụng" : "Applied personal income tax formula"}
        </h4>
        <p>{language === "vi" ? "Thu nhập tính thuế = Thu nhập chịu thuế - BHXH - BHYT - BHTN - Giảm trừ bản thân - Giảm trừ người phụ thuộc." : "Taxable income = taxable earnings - social/health/unemployment insurance - personal deduction - dependent deduction."}</p>
        <p>{language === "vi" ? "Giảm trừ bản thân: 15.500.000 VNĐ/tháng; mỗi người phụ thuộc: 6.200.000 VNĐ/tháng." : "Personal deduction: VND 15,500,000/month; each dependent: VND 6,200,000/month."}</p>
        <p>{language === "vi" ? "Biểu thuế lũy tiến 5 bậc: đến 10 triệu 5%; trên 10 đến 30 triệu 10%; trên 30 đến 60 triệu 20%; trên 60 đến 100 triệu 30%; trên 100 triệu 35%." : "Five progressive brackets: up to 10M at 5%; 10M-30M at 10%; 30M-60M at 20%; 60M-100M at 30%; above 100M at 35%."}</p>
        <p className="font-semibold text-amber-900">{language === "vi" ? "Số thuế trong bảng được đối chiếu với số thuế thực tế đã lưu trên bảng lương." : "The calculated tax is compared with the actual tax stored on the payroll record."}</p>
      </div>
    </div>
  );
};







function StatisticsView({
  language,
  user,
  records,
  events,
  myPermissions,
}: {
  language: "vi" | "en";
  user?: any;
  records: any[];
  events: any[];
  myPermissions?: any;
}) {
  return (
    <EnhancedStatisticsView
      language={language}
      user={user}
      records={records}
      events={events}
      myPermissions={myPermissions}
    />
  );
}
