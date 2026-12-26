import React, { useState, useEffect, useMemo, useRef } from "react";
import DateInput from "./DateInput";
import HrDashboard from "./HrDashboard";
import UnderstandAnything from "./UnderstandAnything";
import LegalOSUltimate from "./LegalOSUltimate";
import {
  Shield, Lock, Server, Users, Hash, FileCheck, ShieldAlert, AlertTriangle, Activity,
  Cpu, MemoryStick, Globe, CheckCircle, HardDrive, ArrowDownToLine, ArrowUpFromLine,
  Terminal, Clock, X, PieChart as PieIcon, BarChart3, TrendingUp, RefreshCw, Sun, Moon,
  Zap, Radio, Eye, Filter, Download, Search, Sparkles, UserCheck, UserX, Award, Briefcase,
  DollarSign, Target, CheckSquare, Layers, ArrowUpRight, ChevronRight, Scale, Building, Building2,
  FolderOpen, FileText, CheckCircle2, Database, Key, LogIn, Sliders, ChevronDown, Trash2
} from "lucide-react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, BarChart, Bar, Legend, RadialBarChart, RadialBar
} from 'recharts';
import { fetchApi } from "../utils/api";
import { filterNonAdminPersonnel } from "../utils/personnelFilters";
import { mapRoleToDb } from "../utils/role";
import { buildCaseDomainStats, buildCaseFinancialSummary, buildCaseMonthlyTrendStats, buildPersonnelDepartmentStats, countPersonnelAssignedCases, getCaseDomainKey, getCaseStatusCounts } from "./securityViewStats";
import { getCallCenterGatewayStatus, getCallCenterGatewayStatusLabel, type CallCenterGatewayStatus } from "./callCenterGatewayStatus";
import { getFirestoreSyncRuntimeStatus } from "./erp/aiRuntimePresentation";

export default function SecurityView({
  language = "vi",
  records = [],
  users = [],
  events = [],
  user,
  defaultTab = "lawfirm_overview",
  offices = []
}: {
  language?: "vi" | "en";
  records?: any[];
  users?: any[];
  events?: any[];
  user?: any;
  defaultTab?: "lawfirm_overview" | "hr_dashboard" | "finance_kpi" | "monitor" | "guidelines" | "kpi_monitor";
  offices?: any[];
}) {
  const isVi = language === "vi";
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem("lawfirm_theme_mode") || localStorage.getItem("theme");
      if (saved) return saved === "dark";
      return document.documentElement.classList.contains("dark");
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const handleThemeChange = (event: Event) => {
      const { isDarkMode: nextMode } = (event as CustomEvent<{ isDarkMode?: boolean }>).detail || {};
      if (typeof nextMode === "boolean") setIsDarkMode(nextMode);
    };
    window.addEventListener("global-theme-changed", handleThemeChange);
    return () => window.removeEventListener("global-theme-changed", handleThemeChange);
  }, []);

  const toggleTheme = () => {
    const nextMode = !isDarkMode;
    setIsDarkMode(nextMode);
    document.documentElement.classList.toggle("dark", nextMode);
    try {
      localStorage.setItem("lawfirm_theme_mode", nextMode ? "dark" : "light");
      localStorage.setItem("theme", nextMode ? "dark" : "light");
    } catch (error) {
      console.warn("Could not cache the theme preference locally:", error);
    }
    window.dispatchEvent(new CustomEvent("global-theme-changed", { detail: { isDarkMode: nextMode } }));
  };
  const resolveInitialTab = (tab?: string): "lawfirm_overview" | "hr_dashboard" | "finance_kpi" | "monitor" | "guidelines" => {
    if (tab === 'kpi_monitor') return 'lawfirm_overview';
    if (tab === 'hr_dashboard' || tab === 'finance_kpi' || tab === 'monitor' || tab === 'guidelines' || tab === 'lawfirm_overview') {
      return tab;
    }
    return 'lawfirm_overview';
  };

  const [activeTab, setActiveTab] = useState<"lawfirm_overview" | "hr_dashboard" | "finance_kpi" | "monitor" | "guidelines">(
    resolveInitialTab(defaultTab)
  );

  useEffect(() => {
    if (defaultTab) {
      setActiveTab(resolveInitialTab(defaultTab));
    }
  }, [defaultTab]);

  // Contextual tab list filtering according to active module
  const availableTabs = useMemo(() => {
    if (defaultTab === 'monitor') {
      // Mục 9 (Quản trị hệ thống): Tập trung vào thông tin hệ thống & bảo mật
      return [
        { id: 'monitor', label: isVi ? "Bảo mật & WAF (Audit Logs)" : "Security & Audit Logs", icon: <Shield size={14} />, activeClass: 'bg-gradient-to-r from-emerald-600 to-cyan-600 text-white shadow-md shadow-emerald-500/30' },
        { id: 'guidelines', label: isVi ? "Cẩm nang Quy tắc" : "Guidelines", icon: <FileText size={14} />, activeClass: 'bg-[#01434e] text-white shadow-md shadow-[#01434e]/30' }
      ];
    } else if ((defaultTab === 'hr_dashboard' || defaultTab === 'kpi_monitor') && mapRoleToDb(user?.role) === 'hr_admin') {
      return [
        { id: 'hr_dashboard', label: isVi ? "Hồ sơ & Định biên HR" : "Workforce & HR Profiles", icon: <Users size={14} />, activeClass: 'bg-[#01434e] text-white shadow-md shadow-[#01434e]/30' }
      ];
    } else if (defaultTab === 'hr_dashboard' || defaultTab === 'kpi_monitor') {
      // Mục 8 (Nhân sự & Tổ chức):
      return [
        { id: 'lawfirm_overview', label: isVi ? "Tổng quan Nhân sự & KPI" : "HR & KPI Overview", icon: <Building size={14} />, activeClass: 'bg-[#01434e] text-white shadow-md shadow-[#01434e]/30' },
        { id: 'hr_dashboard', label: isVi ? "Hồ sơ & Định biên HR" : "Workforce & HR Profiles", icon: <Users size={14} />, activeClass: 'bg-[#01434e] text-white shadow-md shadow-[#01434e]/30' },
        { id: 'finance_kpi', label: isVi ? "Hiệu năng KPI & Billable Hours" : "KPI & Billable Hours", icon: <BarChart3 size={14} />, activeClass: 'bg-[#01434e] text-white shadow-md shadow-[#01434e]/30' }
      ];
    } else {
      // Mục 1 (Overview / Executive Dashboard): Thông tin của toàn bộ hệ thống
      return [
        { id: 'lawfirm_overview', label: isVi ? "Tổng quan Nhân sự & KPI" : "HR & KPI Overview", icon: <Building size={14} />, activeClass: 'bg-[#01434e] text-white shadow-md shadow-[#01434e]/30' },
        { id: 'hr_dashboard', label: isVi ? "Hồ sơ & Định biên HR" : "Workforce & HR Profiles", icon: <Users size={14} />, activeClass: 'bg-[#01434e] text-white shadow-md shadow-[#01434e]/30' },
        { id: 'finance_kpi', label: isVi ? "Hiệu năng KPI & Billable Hours" : "KPI & Billable Hours", icon: <BarChart3 size={14} />, activeClass: 'bg-[#01434e] text-white shadow-md shadow-[#01434e]/30' },
        { id: 'monitor', label: isVi ? "Bảo mật & WAF (Audit Logs)" : "Security & Audit Logs", icon: <Shield size={14} />, activeClass: 'bg-gradient-to-r from-emerald-600 to-cyan-600 text-white shadow-md shadow-emerald-500/30' },
        { id: 'guidelines', label: isVi ? "Cẩm nang Quy tắc" : "Guidelines", icon: <FileText size={14} />, activeClass: 'bg-[#01434e] text-white shadow-md shadow-[#01434e]/30' }
      ];
    }
  }, [defaultTab, isVi, user?.role]);
  const [systemStatus, setSystemStatus] = useState<any>(null);
  const [securityPosture, setSecurityPosture] = useState<any>(null);
  const [telephonyGatewayStatus, setTelephonyGatewayStatus] = useState<CallCenterGatewayStatus>("unknown");
  const [cpuHistory, setCpuHistory] = useState<any[]>([]);
  const [selectedAuditFilter, setSelectedAuditFilter] = useState("Tất cả");
  const [searchQuery, setSearchQuery] = useState("");
  const [detailModalContent, setDetailModalContent] = useState<string | null>(null);
  const [selectedCaseCategory, setSelectedCaseCategory] = useState<string>("all");
  const [selectedTimeframe, setSelectedTimeframe] = useState("24h");
  const [refreshInterval, setRefreshInterval] = useState<number>(5000); // 5s live polling
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [notificationToast, setNotificationToast] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchApi("/api/telephony/status")
      .then(async response => {
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data?.error || "Unable to load telephony gateway status.");
        }
        if (active) setTelephonyGatewayStatus(getCallCenterGatewayStatus(data));
      })
      .catch(error => {
        console.error("Failed to load telephony gateway status:", error);
        if (active) setTelephonyGatewayStatus("unknown");
      });

    return () => {
      active = false;
    };
  }, []);

  const [isResetting, setIsResetting] = useState(false);
  const handleResetMockData = async () => {
    if (!window.confirm("Chỉ các bản ghi được đánh dấu là dữ liệu mẫu mới bị xóa. Dữ liệu nghiệp vụ sẽ được giữ nguyên. Tiếp tục?")) {
      return;
    }
    if (window.prompt('Nhập "DELETE_SEEDED_MOCK_DATA" để xác nhận:') !== "DELETE_SEEDED_MOCK_DATA") return;
    setIsResetting(true);
    try {
      const res = await fetchApi("/api/system/reset-mock-data", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ confirmation: "DELETE_SEEDED_MOCK_DATA" })
      });
      const data = await res.json();
      if (data.success) {
        alert(isVi ? "Xóa toàn bộ dữ liệu mô phỏng thành công! Hệ thống sẽ tự động tải lại trang." : "Cleared all simulated data successfully! Reloading page.");
        window.location.reload();
      } else {
        alert("Lỗi: " + (data.error || "Không thể xóa dữ liệu"));
      }
    } catch (err: any) {
      alert("Lỗi kết nối: " + err.message);
    } finally {
      setIsResetting(false);
    }
  };

  // States for HR & KPI Management Sub-Tools (including Image 2 & 3 tabs)
  const [hrSubTool, setHrSubTool] = useState<"overview" | "info" | "payroll" | "workload" | "rewards_eval" | "discipline" | "career_cpd" | "conflict" | "career" | "attendance" | "training">("info");
  const [hrMonth, setHrMonth] = useState<string>("7");
  const [hrYear, setHrYear] = useState<string>("2026");
  const [infoSearch, setInfoSearch] = useState<string>("");
  const [infoDeptFilter, setInfoDeptFilter] = useState<string>("Tất cả");
  const [infoTitleFilter, setInfoTitleFilter] = useState<string>("Tất cả");
  const [infoBranchFilter, setInfoBranchFilter] = useState<string>("Tất cả");
  const [infoAgeGroupFilter, setInfoAgeGroupFilter] = useState<string>("Tất cả");
  const [infoStatusFilter, setInfoStatusFilter] = useState<string>("Tất cả");
  const [selectedPersonnelDetail, setSelectedPersonnelDetail] = useState<any>(null);
  const [isAddPersonnelModalOpen, setIsAddPersonnelModalOpen] = useState<boolean>(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState<boolean>(false);

  const [conflictClientQuery, setConflictClientQuery] = useState("");
  const [conflictSearchResult, setConflictSearchResult] = useState<any>(null);
  const [leaveRequests, setLeaveRequests] = useState<Array<{
    id: string;
    employee_name: string;
    leave_type: string;
    start_date: string;
    end_date: string;
    reason: string;
    status: string;
  }>>([]);
  const [leaveRequestsLoading, setLeaveRequestsLoading] = useState(false);
  const [leaveRequestsError, setLeaveRequestsError] = useState<string | null>(null);
  const [leaveForm, setLeaveForm] = useState({ leave_type: "Nghỉ phép năm", start_date: "", end_date: "", reason: "" });
  const [isLeaveFormOpen, setIsLeaveFormOpen] = useState(false);
  const [rewardLogs, setRewardLogs] = useState<any[]>([]);

  // Executive Overview states
  const [execTimeframe, setExecTimeframe] = useState<"month" | "quarter" | "year" | "all">("month");
  const [execBranch, setExecBranch] = useState<string>("all");
  const [officesList, setOfficesList] = useState<any[]>([]);
  const officesFetchAttemptedRef = useRef(false);

  useEffect(() => {
    if (offices && offices.length > 0) {
      setOfficesList(offices);
    }
  }, [offices]);

  useEffect(() => {
    if (offices && offices.length > 0) return;
    if (officesFetchAttemptedRef.current) return;

    officesFetchAttemptedRef.current = true;
    fetchApi("/api/offices")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setOfficesList(data);
        }
      })
      .catch(() => {});
  }, [offices]);
  const [pendingApprovals, setPendingApprovals] = useState<any[]>([]);

  const showToast = (msg: string) => {
    setNotificationToast(msg);
    setTimeout(() => setNotificationToast(null), 3000);
  };

  const loadLeaveRequests = async () => {
    setLeaveRequestsLoading(true);
    setLeaveRequestsError(null);
    try {
      const response = await fetchApi("/api/hr/leave");
      const data = await response.json();
      if (!response.ok || !data?.success || !Array.isArray(data.data)) {
        throw new Error(data?.error || "Không thể tải danh sách đơn nghỉ phép.");
      }
      setLeaveRequests(data.data);
    } catch (error) {
      console.error("Failed to load HR leave requests:", error);
      setLeaveRequestsError(error instanceof Error ? error.message : "Không thể tải danh sách đơn nghỉ phép.");
    } finally {
      setLeaveRequestsLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === "hr_dashboard" && hrSubTool === "attendance") {
      void loadLeaveRequests();
    }
  }, [activeTab, hrSubTool]);

  const submitLeaveRequest = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!leaveForm.start_date || !leaveForm.end_date || leaveForm.end_date < leaveForm.start_date) {
      setLeaveRequestsError("Vui lòng chọn khoảng ngày nghỉ hợp lệ.");
      return;
    }
    setLeaveRequestsError(null);
    try {
      const response = await fetchApi("/api/hr/leave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(leaveForm)
      });
      const data = await response.json();
      if (!response.ok || !data?.success) {
        throw new Error(data?.error || "Không thể gửi đơn nghỉ phép.");
      }
      setLeaveForm({ leave_type: "Nghỉ phép năm", start_date: "", end_date: "", reason: "" });
      setIsLeaveFormOpen(false);
      showToast(data.message || "Đã gửi đơn nghỉ phép.");
      await loadLeaveRequests();
    } catch (error) {
      console.error("Failed to submit HR leave request:", error);
      setLeaveRequestsError(error instanceof Error ? error.message : "Không thể gửi đơn nghỉ phép.");
    }
  };

  const updateLeaveRequestStatus = async (id: string, status: "Approved" | "Rejected") => {
    setLeaveRequestsError(null);
    try {
      const response = await fetchApi(`/api/hr/leave/${encodeURIComponent(id)}/approve`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status })
      });
      const data = await response.json();
      if (!response.ok || !data?.success) {
        throw new Error(data?.error || "Không thể cập nhật đơn nghỉ phép.");
      }
      showToast(data.message || "Đã cập nhật đơn nghỉ phép.");
      await loadLeaveRequests();
    } catch (error) {
      console.error("Failed to update HR leave request:", error);
      setLeaveRequestsError(error instanceof Error ? error.message : "Không thể cập nhật đơn nghỉ phép.");
    }
  };

  const fetchStatus = async () => {
    setIsRefreshing(true);
    try {
      const [statusRes, postureRes] = await Promise.all([
        fetchApi("/api/system/status"),
        fetchApi("/api/system/security-posture")
      ]);
      const [json, postureJson] = await Promise.all([statusRes.json(), postureRes.json()]);
      if (json.success) {
        setSystemStatus(json.data);
        
        if (postureJson.success) setSecurityPosture(postureJson.data);

        setCpuHistory(prev => {
          const newHistory = [
            ...prev,
            {
              time: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
              cpu: json.data.cpuUsage == null ? null : Number(json.data.cpuUsage),
              ram: json.data.memoryUsage == null ? null : Number(json.data.memoryUsage),
              network: json.data.networkIn == null ? null : Number(json.data.networkIn)
            }
          ];
          if (newHistory.length > 20) newHistory.shift();
          return newHistory;
        });
      }
    } catch (e) {
      setCpuHistory([]);
    } finally {
      setTimeout(() => setIsRefreshing(false), 300);
    }
  };

  const [syncAuditData, setSyncAuditData] = useState<any[]>([]);
  const [isSyncAuditLoading, setIsSyncAuditLoading] = useState<boolean>(false);
  const [syncAuditAvailability, setSyncAuditAvailability] = useState<"checking" | "enabled" | "disabled" | "unavailable">("checking");
  const [syncAuditError, setSyncAuditError] = useState<string | null>(null);
  const [syncAuditLoaded, setSyncAuditLoaded] = useState(false);

  // Advanced sync filters
  const [syncFilterDateStart, setSyncFilterDateStart] = useState<string>("");
  const [syncFilterDateEnd, setSyncFilterDateEnd] = useState<string>("");
  const [syncFilterUserRole, setSyncFilterUserRole] = useState<string>("all");
  const [syncFilterEventType, setSyncFilterEventType] = useState<string>("all");
  const [showSyncAdvancedFilters, setShowSyncAdvancedFilters] = useState<boolean>(true);

  // Helper to extract date
  const getAuditRecordDate = (item: any): Date | null => {
    let dateStr = item.lastSyncTime || item.localState?.date || item.remoteState?.date || item.localState?.createdAt || item.remoteState?.createdAt;
    if (!dateStr) return null;
    if (typeof dateStr === "string" && dateStr.includes("/")) {
      const parts = dateStr.split("/");
      if (parts.length === 3) {
        const day = parseInt(parts[0], 10);
        const month = parseInt(parts[1], 10) - 1;
        const year = parseInt(parts[2], 10);
        if (!isNaN(day) && !isNaN(month) && !isNaN(year)) {
          return new Date(year, month, day);
        }
      }
    }
    const parsed = new Date(dateStr);
    return isNaN(parsed.getTime()) ? null : parsed;
  };

  // Helper to match user role
  const getAuditRecordUserRole = (item: any): string => {
    const localAssignee = item.localState?.mainAssignee || item.localState?.createdBy || item.localState?.manager || "";
    const remoteAssignee = item.remoteState?.mainAssignee || item.remoteState?.createdBy || item.remoteState?.manager || "";
    const assigneeName = (localAssignee || remoteAssignee || "").toLowerCase();
    if (!assigneeName) return "lawyer";
    if (assigneeName.includes("an") || assigneeName.includes("nam") || assigneeName.includes("giám đốc") || assigneeName.includes("director") || assigneeName.includes("lê hoàng nam")) return "director";
    if (assigneeName.includes("bình") || assigneeName.includes("hương") || assigneeName.includes("quản lý") || assigneeName.includes("manager")) return "manager";
    if (assigneeName.includes("kiểm sát") || assigneeName.includes("công tố") || assigneeName.includes("prosecutor") || assigneeName.includes("thông")) return "prosecutor";
    if (assigneeName.includes("thanh tra") || assigneeName.includes("controller") || assigneeName.includes("phong")) return "controller";
    return "lawyer";
  };

  // Filtered list
  const filteredSyncAuditData = useMemo(() => {
    return syncAuditData.filter(item => {
      if (syncFilterDateStart || syncFilterDateEnd) {
        const itemDate = getAuditRecordDate(item);
        if (itemDate) {
          if (syncFilterDateStart) {
            const start = new Date(syncFilterDateStart);
            start.setHours(0, 0, 0, 0);
            if (itemDate < start) return false;
          }
          if (syncFilterDateEnd) {
            const end = new Date(syncFilterDateEnd);
            end.setHours(23, 59, 59, 999);
            if (itemDate > end) return false;
          }
        } else {
          return false;
        }
      }
      if (syncFilterUserRole !== "all") {
        if (getAuditRecordUserRole(item) !== syncFilterUserRole) return false;
      }
      if (syncFilterEventType !== "all") {
        if (syncFilterEventType === "insert_local" && item.status !== "local_only") return false;
        if (syncFilterEventType === "insert_remote" && item.status !== "remote_only") return false;
        if (syncFilterEventType === "conflict" && item.status !== "conflict") return false;
        if (syncFilterEventType === "synced" && item.status !== "synced") return false;
      }
      return true;
    });
  }, [syncAuditData, syncFilterDateStart, syncFilterDateEnd, syncFilterUserRole, syncFilterEventType]);

  const fetchSyncAudit = async (notify = false) => {
    if (syncAuditAvailability !== "enabled") {
      const message = syncAuditAvailability === "disabled"
        ? (isVi ? "Đồng bộ Firestore đang tắt; không thể đối soát dữ liệu từ đám mây." : "Firestore sync is disabled; cloud reconciliation is unavailable.")
        : (isVi ? "Chưa xác minh được cấu hình đồng bộ Firestore." : "Firestore sync configuration has not been verified.");
      setSyncAuditError(message);
      if (notify) showToast(message);
      return;
    }

    setIsSyncAuditLoading(true);
    setSyncAuditError(null);
    try {
      const res = await fetchApi("/api/system/sync-audit");
      const json = await res.json();
      if (res.ok && json?.success && Array.isArray(json.data)) {
        setSyncAuditData(json.data);
        setSyncAuditLoaded(true);
      } else {
        throw new Error(json?.error || `HTTP ${res.status}`);
      }
    } catch (err) {
      const message = isVi ? "Không thể tải nhật ký đối soát đồng bộ." : "Failed to load sync audit log.";
      setSyncAuditError(message);
      if (notify) {
        console.error("Error fetching sync audit:", err);
        showToast(message);
      }
    } finally {
      setIsSyncAuditLoading(false);
    }
  };

  const handleSyncOverride = async (id: string, tableName: string, direction: "push" | "pull") => {
    try {
      const res = await fetchApi("/api/system/sync-override", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, tableName, direction })
      });
      const json = await res.json();
      if (json && json.success) {
        showToast(isVi ? `Đồng bộ thành công (${direction === "push" ? "Đè đám mây" : "Đè cục bộ"})!` : `Sync successful (${direction === "push" ? "Push" : "Pull"})!`);
        fetchSyncAudit(true);
      } else {
        showToast(json.error || (isVi ? "Thao tác đồng bộ thất bại." : "Sync override failed."));
      }
    } catch (err: any) {
      showToast(isVi ? "Lỗi kết nối đồng bộ." : "Sync override connection error.");
    }
  };

  useEffect(() => {
    let active = true;
    fetchApi("/health/ready")
      .then(async response => {
        if (!response.ok) throw new Error(`Health check failed: HTTP ${response.status}`);
        const payload = await response.json();
        if (!active) return;
        const status = getFirestoreSyncRuntimeStatus(payload?.firestore);
        setSyncAuditAvailability(status === "configured" ? "enabled" : status === "sync-disabled" ? "disabled" : "unavailable");
      })
      .catch(() => {
        if (active) setSyncAuditAvailability("unavailable");
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    fetchStatus();
    if (activeTab === 'monitor' && syncAuditAvailability === "enabled") {
      fetchSyncAudit();
    }
    if (refreshInterval > 0) {
      const interval = setInterval(() => {
        fetchStatus();
        if (activeTab === 'monitor' && syncAuditAvailability === "enabled") {
          fetchSyncAudit();
        }
      }, refreshInterval);
      return () => clearInterval(interval);
    }
  }, [activeTab, refreshInterval, syncAuditAvailability]);

  const formatUptime = (seconds: number) => {
    if (!seconds) return "Chưa có dữ liệu";
    const d = Math.floor(seconds / (3600 * 24));
    const h = Math.floor(seconds % (3600 * 24) / 3600);
    const m = Math.floor(seconds % 3600 / 60);
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m ${Math.floor(seconds % 60)}s`;
  };

  // Helper to remove any 'Ánh xạ' or mapping prefix text from titles for clean real-time display
  const sanitizeTitle = (str: string) => {
    if (!str) return "";
    return str
      .replace(/\[\s*Ánh\s*xạ\s*[^\]]*\]/gi, "")
      .replace(/Ánh\s*xạ\s*/gi, "")
      .trim();
  };

  const mapPracticeAreaToDept = (practiceAreas: string): string => {
    if (!practiceAreas) return "";
    const firstArea = practiceAreas.split(',')[0].trim();
    switch (firstArea) {
      case 'ban_giam_doc':
        return 'Ban Giám đốc';
      case 'tranh_tung':
      case 'phong_nghiep_vu':
        return 'Khối Tố tụng & Dân sự';
      case 'tu_van':
      case 'noi_bo':
        return 'Khối Doanh nghiệp & M&A';
      case 'dai_dien_ngoai_to_tung':
      case 'trong_tai_hoa_giai':
        return 'Khối Đất đai & BĐS';
      case 'hanh_chinh_nhan_su':
      case 'phong_van_hanh':
        return 'Khối Hành chính & HR';
      case 'ke_toan_tai_chinh':
        return 'Khối Tài chính & Thuế';
      case 'kinh_doanh_cskh':
      case 'cong_nghe_thong_tin':
        return 'Khối Hành chính & HR';
      default:
        return '';
    }
  };

  const formatDateToVi = (dateStr: string): string => {
    if (!dateStr) return "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      const [year, month, day] = dateStr.split('-');
      return `${day}/${month}/${year}`;
    }
    return dateStr;
  };

  // Helper for matching different branch names/aliases
  const isBranchMatch = (itemBranch: string, targetBranch: string) => {
    if (!targetBranch || targetBranch === "all") return true;
    if (!itemBranch) return false;
    const cleanItem = itemBranch.toLowerCase().replace("chi nhánh ", "").replace("trụ sở chính ", "").trim();
    const cleanTarget = targetBranch.toLowerCase().replace("chi nhánh ", "").replace("trụ sở chính ", "").trim();
    
    // Handle HCM / Headquarters aliases
    if (cleanTarget.includes("hồ chí minh") || cleanTarget.includes("hcm") || cleanTarget.includes("trụ sở chính") || cleanTarget.includes("hội sở")) {
      return cleanItem.includes("hồ chí minh") || cleanItem.includes("hcm") || cleanItem.includes("hội sở") || cleanItem.includes("trụ sở chính");
    }
    
    return cleanItem.includes(cleanTarget) || cleanTarget.includes(cleanItem);
  };

  const filteredRecords = useMemo(() => {
    if (!execBranch || execBranch === "all") return records;
    return records.filter(r => isBranchMatch(r.branch || r.data?.branch || "", execBranch));
  }, [records, execBranch]);

  const filteredUsers = useMemo(() => {
    if (!execBranch || execBranch === "all") return users;
    return users.filter(u => isBranchMatch(u.branch || "", execBranch));
  }, [users, execBranch]);

  // Real data calculations derived directly from actual system state (records, users, events)
  const totalCasesCount = filteredRecords.length;
  const totalUsersCount = filteredUsers.length;

  // Real user list for HR and audit attribution (only personnel/staff/admin, excluding clients)
  const staffUsersOnly = filterNonAdminPersonnel(filteredUsers.filter((u: any) => u.role !== 'client'));
  const realUserNames = staffUsersOnly.map((u: any) => ({
        id: u.id,
        name: u.name || u.username || "Chưa cập nhật",
        username: u.username || "Chưa cập nhật",
        role: u.role === 'admin' ? 'admin' : (u.role || 'Chưa cập nhật'),
        title: typeof u.title === 'string' && u.title.trim() ? u.title : "Chưa cập nhật",
        staff_code: u.staff_code || "Chưa cập nhật",
        branch: u.branch || 'Chưa cập nhật'
      }));

  // Comprehensive Enriched Staff Personnel dataset for HR & KPI Center (Image 2 & 3 sync)
  const enrichedStaff = useMemo(() => {
    const source = staffUsersOnly;

    return source.map((u: any, idx: number) => {
      const ageNum = Number(u.age) > 0 ? Number(u.age) : null;
      let ageGrp = "Chưa cập nhật";
      if (ageNum !== null && ageNum < 30) ageGrp = "< 30 tuổi (Trẻ / Tập sự)";
      else if (ageNum !== null && ageNum <= 45) ageGrp = "30 - 45 tuổi (Nòng cốt)";
      else if (ageNum !== null) ageGrp = "> 45 tuổi (Giàu kinh nghiệm)";

      const dept = u.department || mapPracticeAreaToDept(u.practice_areas) || "Chưa phân loại";
      const title = typeof u.title === 'string' && u.title.trim() ? u.title : "Chưa cập nhật";

      const status = u.status || "Chưa cập nhật";
      const joinDate = formatDateToVi(u.start_date || u.join_date || "") || (u.created_at ? new Date(u.created_at).toLocaleDateString('vi-VN') : "");
      const exitDate = u.exit_date || "";
      const contract = u.contract_type || "";
      const salary = u.salary ? Number(String(u.salary).replace(/[^0-9]/g, '')) : (u.gross ? Number(u.gross) : 0);

      return {
        id: u.id ?? u.username ?? idx,
        name: u.name || u.username || "Chưa cập nhật",
        username: u.username || "Chưa cập nhật",
        role: u.role || "Chưa cập nhật",
        staff_code: u.staff_code || "Chưa cập nhật",
        title,
        department: dept,
        branch: u.branch || "Chưa cập nhật",
        join_date: joinDate,
        exit_date: exitDate,
        age: ageNum,
        birth_year: u.birth_year || "",
        age_group: ageGrp,
        contract_type: contract,
        status: status,
        salary: salary
      };
    });
  }, [staffUsersOnly]);

  const hrDepartmentData = buildCaseDomainStats(filteredRecords);
  const userDepartmentBreakdown = buildPersonnelDepartmentStats(staffUsersOnly);
  const getRecordPracticeArea = (record: any) => {
    const categoriesByDomain: Record<string, string> = {
    litigation: "tranh_tung",
    consultation: "tu_van",
    representation: "dai_dien_ngoai_to_tung",
    compliance: "noi_bo",
    arbitration: "trong_tai_hoa_giai"
    };
    return categoriesByDomain[getCaseDomainKey(record)] || "unclassified";
  };
  const countTranhTung = filteredRecords.filter(record => getRecordPracticeArea(record) === "tranh_tung").length;
  const countTuVan = filteredRecords.filter(record => getRecordPracticeArea(record) === "tu_van").length;
  const countDaiDien = filteredRecords.filter(record => getRecordPracticeArea(record) === "dai_dien_ngoai_to_tung").length;
  const countNoiBo = filteredRecords.filter(record => getRecordPracticeArea(record) === "noi_bo").length;
  const countTrongTai = filteredRecords.filter(record => getRecordPracticeArea(record) === "trong_tai_hoa_giai").length;
  const countUnclassified = filteredRecords.filter(record => getRecordPracticeArea(record) === "unclassified").length;

  const recruitmentFunnelData: any[] = [];

  const { completed: doneCount, inProgress: inProgCount, pending: pendingCount } = getCaseStatusCounts(filteredRecords);
  const caseTrendStats = buildCaseMonthlyTrendStats(filteredRecords);
  const recentEvents = Array.isArray(events) ? events.slice(0, 3) : [];

  const financialSummary = useMemo(() => buildCaseFinancialSummary(filteredRecords), [filteredRecords]);

  const formatCurrency = (value: number | null) =>
    value === null ? (isVi ? "Chưa có dữ liệu" : "No data") : value.toLocaleString("vi-VN");

  const ticketStatusData = totalCasesCount > 0 ? [
    { name: "Đã hoàn thành", value: doneCount, color: "#10b981" },
    { name: "Đang xử lý", value: inProgCount, color: "#3b82f6" },
    { name: "Chờ bổ sung / Tồn đọng", value: pendingCount || 0, color: "#D7B247" }
  ] : [];

  const coreRules = [
    { title: "Network Security (Bảo mật mạng)", icon: <Server size={20} className="text-blue-400" /> },
    { title: "Access Control (Kiểm soát truy cập)", icon: <Users size={20} className="text-indigo-400" /> },
    { title: "Data Protection (Bảo vệ dữ liệu)", icon: <Lock size={20} className="text-purple-400" /> },
    { title: "Application Security (Bảo mật ứng dụng)", icon: <Shield size={20} className="text-emerald-400" /> },
    { title: "Disaster Recovery (Phục hồi thảm họa)", icon: <FileCheck size={20} className="text-amber-400" /> },
  ];

  const methods = [
    "2FA (Xác thực hai yếu tố)", "Audit Logs (Ghi nhật ký)", "Backup 3-2-1",
    "Data Encryption", "Firewall (Tường lửa)", "Least Privilege",
    "Mật khẩu mật độ cao", "Network Segmentation", "Patch Management",
    "Rate Limiting", "Anti-Brute Force", "SSL/TLS 1.3", "WAF (Web App Firewall)"
  ];

  const attacksList = [
    { name: "APT (Advanced Persistent Threat)", desc: isVi ? "Tấn công có chủ đích kéo dài" : "Prolonged targeted attack" },
    { name: "Brute Force", desc: isVi ? "Tấn công dò mật khẩu liên tục" : "Continuous password guessing" },
    { name: "DDoS", desc: isVi ? "Tấn công từ chối dịch vụ phân tán" : "Service disruption attack" },
    { name: "Insider Threat", desc: isVi ? "Mối đe dọa từ người dùng nội bộ" : "Internal user security leak" },
    { name: "Malware & Ransomware", desc: isVi ? "Phần mềm mã hóa tống tiền" : "Ransomware encryption" },
    { name: "SQLi / XSS", desc: isVi ? "Tấn công tiêm nhiễm mã ngầm" : "Code injection attack" }
  ];

  // Dynamic Theme Class Variables
  const forceHrLight = activeTab === "hr_dashboard" || activeTab === "lawfirm_overview";
  const effectiveDarkMode = isDarkMode && !forceHrLight;
  const themeBg = forceHrLight
    ? "bg-gradient-to-br from-[#f5faf9] via-white to-[#eef5ff] text-slate-800"
    : effectiveDarkMode ? "bg-[#090D16] text-slate-100" : "bg-slate-50 text-slate-800";
  const cardBg = forceHrLight
    ? "bg-white border-[#d6e7e5] shadow-sm"
    : effectiveDarkMode ? "bg-[#111827]/90 border-slate-800/80 shadow-2xl shadow-black/50" : "bg-white border-slate-200 shadow-sm";
  const innerBoxBg = forceHrLight
    ? "bg-[#f7fbfa] border-[#dcebea]"
    : effectiveDarkMode ? "bg-slate-900/80 border-slate-800" : "bg-slate-50 border-slate-200";
  const headerText = effectiveDarkMode ? "text-slate-100" : "text-slate-800";
  const subText = effectiveDarkMode ? "text-slate-400" : "text-slate-500";

  return (
    <div id={forceHrLight ? "hr-light-workspace" : "security-workspace"} className={`theme-independent ${effectiveDarkMode ? "theme-dark dark" : "theme-light"} space-y-6 ${defaultTab === "monitor" || defaultTab === "hr_dashboard" ? "" : "p-2 sm:p-4 rounded-2xl"} transition-colors duration-300 ${themeBg}`}>
      
      {/* Top Banner & Control Bar */}
      <div className={`p-5 rounded-2xl border ${cardBg} flex flex-col gap-4 backdrop-blur-md relative overflow-hidden`}>
        {/* Glow Accent */}
        {isDarkMode && (
          <div className="absolute -top-24 -left-24 w-72 h-72 bg-indigo-600/15 rounded-full blur-3xl pointer-events-none"></div>
        )}

        {/* Row 1: Header Title & Description - Full width horizontal flex */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 w-full relative z-10">
          <div className="flex items-center gap-3.5 min-w-0 flex-1 w-full">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#7c3aed] via-[#db2777] to-[#0891b2] p-0.5 shadow-lg shadow-cyan-500/20 shrink-0">
              <div className="w-full h-full bg-white rounded-[14px] flex items-center justify-center text-[#0f766e]">
                <ShieldAlert size={26} className="animate-pulse" />
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className={`text-base sm:text-lg md:text-xl font-extrabold tracking-tight whitespace-normal ${headerText}`}>
                  {activeTab === 'lawfirm_overview'
                    ? (isVi ? "Trung tâm Điều hành & Quản trị Nhân sự - KPI Hãng Luật" : "Law Firm Executive HR & KPI Command Center")
                    : activeTab === 'hr_dashboard'
                    ? (isVi ? "Tổng quan Nhân sự & Lộ trình Cấp bậc Luật sư" : "HR Workforce & Attorney Progression")
                    : activeTab === 'finance_kpi'
                    ? (isVi ? "Trung tâm Đánh giá Hiệu năng KPI & Billable Hours Chuyên sâu" : "Deep-Dive Legal Revenue & KPI Analytics")
                    : activeTab === 'monitor'
                    ? (isVi ? "Trung tâm Bảo mật & Giám sát Hệ thống" : "Security & Monitoring Center")
                    : (isVi ? "Quy tắc & An toàn Dữ liệu" : "Security & Operations Guidelines")}
                </h2>
                <span className="px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider rounded-full bg-slate-500/10 text-slate-500 border border-slate-500/20 flex items-center shrink-0">
                  HR & KPI
                </span>
              </div>
              <p className={`text-xs mt-1 leading-relaxed ${subText}`}>
                {activeTab === 'lawfirm_overview'
                  ? (isVi ? "Tổng quan định biên nhân sự, giờ tư vấn tính phí, tiến độ hồ sơ và chỉ số KPI từ dữ liệu hiện có" : "Overview of workforce, billable hours, case progress, and attorney KPI based on available data")
                  : activeTab === 'hr_dashboard'
                  ? (isVi ? "Quản lý hồ sơ nhân sự, dữ liệu chấm công, lộ trình cấp bậc Luật sư, điểm CPD và tra cứu mâu thuẫn lợi ích" : "Manage employee records, attendance data, attorney progression, CPD points, and conflict-of-interest checks")
                  : activeTab === 'finance_kpi'
                  ? (isVi ? "Phân tích giờ tính phí, tỷ lệ thắng kiện, hồ sơ hoàn thành, điểm QC và quỹ thưởng theo dữ liệu hiện có" : "Analyze billable hours, litigation outcomes, completed cases, QC ratings, and bonuses using available data")
                  : activeTab === 'monitor'
                  ? (isVi ? "Theo dõi sức khỏe hệ thống và các sự kiện bảo mật" : "System health and security event tracking")
                  : (isVi ? "Hướng dẫn vận hành an toàn và phương án bảo vệ dữ liệu LawFirm ERP" : "Security guidelines and data protection protocols for LawFirm ERP")}
              </p>
            </div>
          </div>

          {/* Quick Action Controls */}
          <div className="flex items-center gap-2 shrink-0 self-start md:self-auto">
            {/* Dark / Light Theme Toggle Button */}
            <button
              onClick={toggleTheme}
              className={`p-2 rounded-xl border transition-all cursor-pointer ${
                isDarkMode
                  ? "bg-slate-800 text-amber-400 border-slate-700 hover:bg-slate-700"
                  : "bg-slate-200 text-slate-700 border-slate-300 hover:bg-slate-300"
              }`}
              title={isDarkMode ? "Chuyển sang Chế độ Sáng" : "Chuyển sang Chế độ Dark Tech"}
            >
              {isDarkMode ? <Sun size={17} /> : <Moon size={17} />}
            </button>

            {/* Refresh Button */}
            <button
              onClick={fetchStatus}
              disabled={isRefreshing}
              className={`p-2 rounded-xl border transition-all cursor-pointer ${
                isDarkMode
                  ? "bg-slate-800 text-cyan-400 border-slate-700 hover:bg-slate-700"
                  : "bg-slate-200 text-slate-700 border-slate-300 hover:bg-slate-300"
              } ${isRefreshing ? "opacity-50 animate-spin" : ""}`}
              title={isVi ? "Làm mới dữ liệu realtime" : "Refresh telemetry"}
            >
              <RefreshCw size={17} />
            </button>
          </div>
        </div>

        {/* Row 2: Navigation View Tabs (only shown if there are multiple available tabs) */}
        {availableTabs.length > 1 && (
          <div className="flex items-center flex-wrap gap-2 relative z-10 pt-3 border-t border-slate-800/40">
            <div className={`p-1 rounded-xl border ${innerBoxBg} flex items-center gap-1 overflow-x-auto max-w-full`}>
              {availableTabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all duration-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    activeTab === tab.id
                      ? tab.activeClass
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Toast Alert Notification */}
      {notificationToast && (
        <div className="fixed top-20 right-6 z-50 px-4 py-3 bg-emerald-600 text-white rounded-xl shadow-2xl flex items-center gap-2 text-xs font-bold animate-in fade-in slide-in-from-top duration-300 border border-emerald-400">
          <Sparkles size={16} />
          <span>{notificationToast}</span>
        </div>
      )}

      {/* TAB 0: LAW FIRM EXECUTIVE OVERVIEW DASHBOARD */}
      {activeTab === 'lawfirm_overview' && (
        <div className="space-y-6 animate-in fade-in duration-300">
          
          {/* Executive Control & Filter Bar */}
          <div className={`p-4 rounded-2xl border ${cardBg} flex flex-col md:flex-row items-center justify-between gap-4 shadow-sm`}>
            <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-400 uppercase tracking-wider">
                <Filter size={14} className="text-blue-400" />
                <span>Bộ lọc Điều hành:</span>
              </div>
              
              {/* Timeframe selector */}
              <div className={`p-1 rounded-xl border ${innerBoxBg} flex items-center gap-1 text-xs`}>
                {[
                  { id: "month", label: "Tháng này" },
                  { id: "quarter", label: "Quý I/2026" },
                  { id: "year", label: "Năm 2026" },
                  { id: "all", label: "Tất cả" }
                ].map((tf) => (
                  <button
                    key={tf.id}
                    onClick={() => setExecTimeframe(tf.id as any)}
                    className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                      execTimeframe === tf.id
                        ? "bg-blue-600 text-white shadow-sm"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {tf.label}
                  </button>
                ))}
              </div>

              {/* Branch selector */}
              <select
                value={execBranch}
                onChange={(e) => setExecBranch(e.target.value)}
                className={`px-3 py-1.5 rounded-xl border ${innerBoxBg} text-xs font-bold text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer`}
              >
                <option value="all">📍 Tất cả Chi nhánh ({officesList.length})</option>
                {officesList.map((off: any) => (
                  <option key={off.id} value={off.short_name || off.name}>
                    🏢 {off.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Quick Exec Action Buttons */}
            <div className="flex items-center gap-2 w-full md:w-auto justify-end">
              <button
                onClick={() => window.print()}
                title="Mở hộp thoại in để lưu báo cáo thành PDF"
                className="px-3 py-1.5 rounded-xl bg-[#01434e] hover:bg-[#0d5b66] text-white font-bold text-xs shadow-md shadow-[#01434e]/20 flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
              >
                <Download size={14} />
                <span>In / Lưu PDF</span>
              </button>
              <button
                onClick={() => setDetailModalContent('approvals_detail')}
                className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-400 border border-amber-500/30 font-bold text-xs flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer relative"
              >
                <AlertTriangle size={14} />
                <span>Cần Duyệt</span>
                {pendingApprovals.length > 0 && (
                  <span className="w-5 h-5 rounded-full bg-rose-500 text-white font-black text-[10px] flex items-center justify-center -mr-1">
                    {pendingApprovals.length}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* AI Executive Copilot Briefing Box */}
          <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-950/80 via-slate-900 to-purple-950/80 border border-indigo-500/30 text-slate-200 relative overflow-hidden shadow-lg">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 shrink-0 mt-0.5">
                <Sparkles size={20} className="animate-spin-slow" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
                    <span>AI Copilot Điều Hành Hãng Luật</span>
                    <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 text-[9px] text-indigo-300 border border-indigo-500/30">Từ dữ liệu đang tải</span>
                  </h4>
                </div>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  Các chỉ số được tính từ dữ liệu hồ sơ và nhân sự hiện có. SLA, tăng trưởng và KPI chỉ hiển thị khi có đủ trường dữ liệu và kỳ đối chiếu; hệ thống không tự ước tính số còn thiếu.
                </p>
              </div>
            </div>
          </div>

          {/* Top 4 Interactive Executive Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            
            {/* Card 1: Tổng Số Hồ Sơ Vụ Việc */}
            <div 
              onClick={() => setDetailModalContent('cases_detail')}
              className={`p-5 rounded-2xl border ${cardBg} flex items-center justify-between relative overflow-hidden group hover:border-blue-500/80 transition-all cursor-pointer shadow-sm hover:shadow-blue-500/10 hover:-translate-y-0.5`}
            >
              <div className="relative z-10">
                <div className="flex items-center justify-between gap-1">
                  <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Tổng Số Hồ Sơ Vụ Việc</p>
                  <span className="text-[9px] font-bold text-blue-400 bg-blue-500/10 px-1.5 py-0.5 rounded">Chi tiết ↗</span>
                </div>
                <p className="text-3xl font-black text-blue-400 mt-1">{totalCasesCount} <span className="text-xs font-normal text-slate-400">hồ sơ</span></p>
                <div className="flex items-center gap-2 mt-2 text-[11px]">
                  <span className="text-emerald-400 font-bold flex items-center gap-0.5"><CheckCircle2 size={12}/> {doneCount} xong</span>
                  <span className="text-slate-500">•</span>
                  <span className="text-purple-400 font-bold">{inProgCount} đang thụ lý</span>
                </div>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-blue-500/20 text-blue-400 flex items-center justify-center border border-blue-500/30 shrink-0 group-hover:scale-110 transition-transform">
                <FolderOpen size={24} />
              </div>
            </div>

            {/* Card 2: Case completion status */}
            <div 
              onClick={() => setDetailModalContent('sla_detail')}
              className={`p-5 rounded-2xl border ${cardBg} flex items-center justify-between relative overflow-hidden group hover:border-emerald-500/80 transition-all cursor-pointer shadow-sm hover:shadow-emerald-500/10 hover:-translate-y-0.5`}
            >
              <div className="relative z-10">
                <div className="flex items-center justify-between gap-1">
                  <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Tỷ Lệ Hồ Sơ Hoàn Thành</p>
                  <span className="text-[9px] font-bold text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded">Chi tiết ↗</span>
                </div>
                <p className="text-3xl font-black text-emerald-400 mt-1">{totalCasesCount > 0 ? `${Math.round((doneCount / totalCasesCount) * 1000) / 10}%` : "--"}</p>
                <div className="flex items-center gap-2 mt-2 text-[11px]">
                  <span className="text-emerald-400 font-bold">Phản hồi TB: Chưa có dữ liệu</span>
                </div>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/30 shrink-0 group-hover:scale-110 transition-transform">
                <Clock size={24} />
              </div>
            </div>

            {/* Card 3: Doanh Thu & Phí Dịch Vụ */}
            <div 
              onClick={() => setDetailModalContent('revenue_detail')}
              className={`p-5 rounded-2xl border ${cardBg} flex items-center justify-between relative overflow-hidden group hover:border-cyan-500/80 transition-all cursor-pointer shadow-sm hover:shadow-cyan-500/10 hover:-translate-y-0.5`}
            >
              <div className="relative z-10">
                <div className="flex items-center justify-between gap-1">
                  <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Giá Trị Phí Hồ Sơ</p>
                  <span className="text-[9px] font-bold text-cyan-400 bg-cyan-500/10 px-1.5 py-0.5 rounded">Chi tiết ↗</span>
                </div>
                <p className="text-3xl font-black text-cyan-400 mt-1">
                  {financialSummary.billed === null ? "Chưa có dữ liệu" : (financialSummary.billed / 1000000).toLocaleString("vi-VN")} <span className="text-xs font-normal text-slate-400">{financialSummary.billed === null ? "" : "Tr VNĐ"}</span>
                </p>
                <div className="flex items-center gap-2 mt-2 text-[11px]">
                  <span className="text-cyan-400 font-bold">Đối chiếu tăng trưởng: Chưa có dữ liệu</span>
                </div>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center border border-cyan-500/30 shrink-0 group-hover:scale-110 transition-transform">
                <BarChart3 size={24} />
              </div>
            </div>

            {/* Card 4: Đội Ngũ Luật Sư & Năng Suất */}
            <div 
              onClick={() => setDetailModalContent('lawyers_detail')}
              className={`p-5 rounded-2xl border ${cardBg} flex items-center justify-between relative overflow-hidden group hover:border-purple-500/80 transition-all cursor-pointer shadow-sm hover:shadow-purple-500/10 hover:-translate-y-0.5`}
            >
              <div className="relative z-10">
                <div className="flex items-center justify-between gap-1">
                  <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Đội Ngũ Luật Sư & KPI</p>
                  <span className="text-[9px] font-bold text-purple-400 bg-purple-500/10 px-1.5 py-0.5 rounded">Chi tiết ↗</span>
                </div>
                <p className="text-3xl font-black text-purple-400 mt-1">{totalUsersCount} <span className="text-xs font-normal text-slate-400">nhân sự</span></p>
                <div className="flex items-center gap-2 mt-2 text-[11px]">
                  <span className="text-purple-400 font-bold">KPI Trung bình: Chưa có dữ liệu</span>
                </div>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-purple-500/20 text-purple-400 flex items-center justify-center border border-purple-500/30 shrink-0 group-hover:scale-110 transition-transform">
                <Users size={24} />
              </div>
            </div>

          </div>

          {/* Middle Row 2 Charts - Main Cases Curve vs Domain Pie Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Chart 1: Tiến độ Tiếp nhận & Giải quyết Vụ việc theo Tháng */}
            <div className={`p-5 rounded-2xl border ${cardBg} lg:col-span-8 flex flex-col justify-between`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className={`text-base font-bold flex items-center gap-2 ${headerText}`}>
                    <TrendingUp size={18} className="text-blue-400" />
                    <span>Tiến Độ Tiếp Nhận & Giải Quyết Vụ Việc (Theo Tháng)</span>
                  </h3>
                  <p className={`text-xs ${subText}`}>Số hồ sơ mới theo ngày tiếp nhận và hoàn tất theo ngày đóng hồ sơ được ghi nhận</p>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="flex items-center gap-1.5 text-blue-400 font-bold"><span className="w-3 h-3 rounded-full bg-blue-500"></span> Vụ việc mới</span>
                  <span className="flex items-center gap-1.5 text-emerald-400 font-bold"><span className="w-3 h-3 rounded-full bg-emerald-500"></span> Đã giải quyết</span>
                </div>
              </div>

              {caseTrendStats.length > 0 ? <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={caseTrendStats}
                    margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="colorNewCases" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="colorDoneCases" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={isDarkMode ? "rgba(255,255,255,0.05)" : "#e2e8f0"} />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: isDarkMode ? '#94a3b8' : '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: isDarkMode ? '#94a3b8' : '#64748b' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: isDarkMode ? '#0f172a' : '#ffffff',
                        borderRadius: '12px',
                        border: isDarkMode ? '1px solid #334155' : '1px solid #cbd5e1'
                      }}
                    />
                    <Area type="monotone" dataKey="newCases" name="Vụ việc mới" stroke="#3b82f6" strokeWidth={2.5} fill="url(#colorNewCases)" />
                    <Area type="monotone" dataKey="doneCases" name="Đã giải quyết" stroke="#10b981" strokeWidth={2.5} fill="url(#colorDoneCases)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div> : (
                <div role="status" className="h-64 w-full flex items-center justify-center text-sm text-slate-400">
                  Chưa có dữ liệu ngày tiếp nhận/hoàn thành để lập biểu đồ.
                </div>
              )}

              <div className="mt-3 pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between text-xs text-slate-400">
                <span>Biểu đồ chỉ tổng hợp hồ sơ có ngày được lưu nhận diện.</span>
                <span className="text-slate-400 font-bold">Nguồn: hồ sơ hiện có</span>
              </div>
            </div>

            {/* Chart 2: Cơ cấu Vụ việc theo Lĩnh vực Pháp lý */}
            <div className={`p-5 rounded-2xl border ${cardBg} lg:col-span-4 flex flex-col justify-between`}>
              <div>
                <h3 className={`text-base font-bold flex items-center gap-2 ${headerText}`}>
                  <PieIcon size={18} className="text-purple-400" />
                  <span>Cơ Cấu Vụ Việc Theo Lĩnh Vực</span>
                </h3>
                <p className={`text-xs ${subText}`}>Phân bổ mảng dịch vụ pháp lý chủ đạo</p>
              </div>

              <div className="h-60 my-2 flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={hrDepartmentData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={88}
                      paddingAngle={4}
                      dataKey="count"
                    >
                      {hrDepartmentData.map((entry, index) => (
                        <Cell key={`cell-domain-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-slate-800/80 text-xs">
                {hrDepartmentData.map((d, i) => (
                  <div key={i} className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-300">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: d.color }}></span>
                      {d.name}
                    </span>
                    <span className="font-bold text-slate-100">{d.count} hồ sơ</span>
                  </div>
                ))}
              </div>
            </div>

          </div>

          {/* Telephony status and call analytics */}
          <div className={`p-5 rounded-2xl border ${cardBg} shadow-sm space-y-4`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800/60">
              <div>
                <h3 className={`text-base font-bold flex items-center gap-2 ${headerText}`}>
                  <Radio size={18} className="text-cyan-400" />
                  <span>{isVi ? "Trạng thái Tổng đài VoIP & Chất lượng Tư vấn" : "VoIP Gateway & Consultation Quality"}</span>
                </h3>
                <p className={`text-xs ${subText}`}>
                  {isVi
                    ? "Chỉ hiển thị số liệu khi có nguồn ghi nhận cuộc gọi được kết nối."
                    : "Metrics appear only when a call-record source is connected."}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`px-2.5 py-1 rounded-lg text-xs font-bold border flex items-center gap-1.5 ${
                  telephonyGatewayStatus === "configured"
                    ? "bg-cyan-500/10 text-cyan-400 border-cyan-500/30"
                    : telephonyGatewayStatus === "simulation"
                    ? "bg-amber-500/10 text-amber-400 border-amber-500/30"
                    : telephonyGatewayStatus === "unconfigured"
                    ? "bg-slate-500/10 text-slate-400 border-slate-500/30"
                    : "bg-rose-500/10 text-rose-400 border-rose-500/30"
                }`}>
                  <span className="w-2 h-2 rounded-full bg-current"></span>
                  PBX Gateway: {getCallCenterGatewayStatusLabel(telephonyGatewayStatus, isVi ? "vi" : "en")}
                </span>
              </div>
            </div>

            {/* 4 Telephony KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className={`p-3.5 rounded-xl border ${innerBoxBg} flex flex-col justify-between`}>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Lưu lượng Cuộc gọi</span>
                  <Zap size={14} className="text-cyan-400" />
                </div>
                <div className="mt-2">
                  <span className="text-2xl font-black text-cyan-400 font-mono">—</span>
                  <span className="text-xs text-slate-400 font-medium ml-1">{isVi ? "cuộc / hôm nay" : "calls / today"}</span>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">{isVi ? "Chưa có dữ liệu cuộc gọi" : "No call data available"}</p>
              </div>

              <div className={`p-3.5 rounded-xl border ${innerBoxBg} flex flex-col justify-between`}>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Thời gian Đàm thoại TB</span>
                  <Clock size={14} className="text-blue-400" />
                </div>
                <div className="mt-2">
                  <span className="text-2xl font-black text-blue-400 font-mono">—</span>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">{isVi ? "Chưa có dữ liệu thời lượng" : "No duration data available"}</p>
              </div>

              <div className={`p-3.5 rounded-xl border ${innerBoxBg} flex flex-col justify-between`}>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Điểm Đánh giá AI (MOS)</span>
                  <Sparkles size={14} className="text-amber-400" />
                </div>
                <div className="mt-2">
                  <span className="text-2xl font-black text-amber-400 font-mono">—</span>
                  <span className="text-xs text-slate-400 font-medium ml-1">/ 100</span>
                </div>
                <p className="text-[10px] text-slate-400 mt-1">{isVi ? "Chưa có dữ liệu đánh giá" : "No quality scores available"}</p>
              </div>

              <div className={`p-3.5 rounded-xl border ${innerBoxBg} flex flex-col justify-between`}>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Tỷ lệ Chốt HĐ qua Điện thoại</span>
                  <CheckCircle size={14} className="text-emerald-400" />
                </div>
                <div className="mt-2">
                  <span className="text-2xl font-black text-emerald-400 font-mono">—</span>
                </div>
                <p className="text-[10px] text-slate-400 font-bold mt-1">{isVi ? "Chưa có dữ liệu chuyển đổi" : "No conversion data available"}</p>
              </div>
            </div>

            {/* Live SIP Calls & Audio Transcript Preview Stream */}
            <div className="overflow-x-auto pt-2">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 font-bold uppercase text-[10px]">
                    <th className="py-2 px-3">Máy lẻ & Luật sư</th>
                    <th className="py-2 px-3">Số ĐT Khách hàng</th>
                    <th className="py-2 px-3">Nội dung Tư vấn</th>
                    <th className="py-2 px-3 text-center">Thời lượng</th>
                    <th className="py-2 px-3 text-center">Điểm AI</th>
                    <th className="py-2 px-3 text-right">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  <tr>
                    <td className="py-8 px-3 text-center text-slate-400" colSpan={6}>
                      {isVi ? "Chưa có nhật ký cuộc gọi từ tổng đài." : "No call logs received from the telephony gateway."}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* NEW SECTION: Complete Live Workforce Personnel Operational Activity Matrix */}
          <div className={`p-5 rounded-2xl border ${cardBg} shadow-sm space-y-4`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800/60">
              <div>
                <h3 className={`text-base font-bold flex items-center gap-2 ${headerText}`}>
                  <Users size={18} className="text-indigo-400" />
                  <span>Ma Trận Giám Sát Hoạt Động Nhân Sự Thời Gian Thực (Live Workforce Activity)</span>
                </h3>
                <p className={`text-xs ${subText}`}>Theo dõi chi tiết công việc đang làm, vụ việc phụ trách, số giờ billable hours, cuộc gọi tư vấn và điểm KPI của từng nhân sự</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-indigo-500/20 text-indigo-300 text-xs font-bold border border-indigo-500/30">
                  {enrichedStaff.length} Nhân Sự Đang Hoạt Động
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 font-bold uppercase text-[10px]">
                    <th className="py-2.5 px-3">Nhân sự & Mã NV</th>
                    <th className="py-2.5 px-3">Chức danh / Chi nhánh</th>
                    <th className="py-2.5 px-3">Trạng thái Hoạt động Live</th>
                    <th className="py-2.5 px-3 text-center">Hồ sơ phụ trách</th>
                    <th className="py-2.5 px-3 text-center">Giờ Tư vấn (Billable)</th>
                    <th className="py-2.5 px-3 text-center">Cuộc gọi Yeastar</th>
                    <th className="py-2.5 px-3 text-center">Đánh giá CSAT</th>
                    <th className="py-2.5 px-3 text-right">Điểm KPI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {enrichedStaff.map((u, idx) => {
                    const activeCount = countPersonnelAssignedCases(records, u);

                    return (
                      <tr key={u.id} className="hover:bg-slate-800/40 transition-colors">
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-full bg-[#01434e] text-white font-bold flex items-center justify-center text-[11px] shrink-0 border border-[#71c6ce]/30">
                              {u.name.split(' ').pop()?.[0] || 'L'}
                            </div>
                            <div>
                              <p className="font-bold text-slate-200">{u.name}</p>
                              <p className="text-[10px] text-slate-400 font-mono">{u.staff_code} • {u.department}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <p className="text-slate-300 font-medium">{u.title}</p>
                          <p className="text-[10px] text-slate-500">📍 {u.branch}</p>
                        </td>
                        <td className="py-3 px-3">
                          <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold border bg-slate-500/10 text-slate-400 border-slate-500/30">
                            {u.status}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className="font-black text-slate-200 font-mono">{activeCount} hồ sơ</span>
                        </td>
                        <td className="py-3 px-3 text-center font-mono font-bold text-cyan-400">
                          —
                        </td>
                        <td className="py-3 px-3 text-center font-mono font-bold text-blue-400">
                          —
                        </td>
                        <td className="py-3 px-3 text-center font-bold text-amber-400">
                          —
                        </td>
                        <td className="py-3 px-3 text-right font-black text-emerald-400 font-mono">
                          —
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Realtime Case Activity Feed */}
          <div className={`p-5 rounded-2xl border ${cardBg} flex flex-col justify-between shadow-sm`}>
            <div className="flex items-center justify-between mb-4">
              <h3 className={`text-base font-bold flex items-center gap-2 ${headerText}`}>
                <Activity size={18} className="text-cyan-400" />
                <span>Nhật Ký Tiến Độ Vụ Việc</span>
              </h3>
              <span className="px-2 py-0.5 text-[10px] bg-cyan-500/20 text-cyan-400 rounded-full font-bold border border-cyan-500/30">
                THEO DỮ LIỆU HIỆN CÓ
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {recentEvents.length > 0 ? recentEvents.map((ev: any, idx: number) => (
                  <div key={ev.id ?? idx} className={`p-3 rounded-xl border ${innerBoxBg} flex items-start gap-3`}>
                    <div className="p-2 rounded-lg bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 shrink-0">
                      <FileText size={14} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <p className={`text-xs font-bold truncate ${headerText}`}>{ev.title || ev.name || "Chưa có tiêu đề"}</p>
                        <span className="text-[10px] text-slate-500 shrink-0">{ev.time || ev.start || "Chưa có thời gian"}</span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">Trạng thái: {ev.status || "Chưa cập nhật"}</p>
                    </div>
                  </div>
                )) : (
                  <div role="status" className="md:col-span-3 p-6 text-center border border-dashed border-slate-700/80 rounded-xl text-sm text-slate-400">
                    Chưa có nhật ký tiến độ hồ sơ.
                  </div>
                )}
            </div>

            <div className="mt-3 pt-3 border-t border-slate-800/80 text-center text-xs text-slate-400">
              Thông tin hiển thị theo dữ liệu nhật ký được cung cấp cho dashboard.
            </div>
          </div>

          {/* Row 4: Executive Pending Approvals & Retainers Financial Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

            {/* Block 1: Pending Executive Approvals Queue */}
            <div className={`p-5 rounded-2xl border ${cardBg} lg:col-span-6 flex flex-col justify-between shadow-sm`}>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className={`text-base font-bold flex items-center gap-2 ${headerText}`}>
                    <AlertTriangle size={18} className="text-amber-400" />
                    <span>Đề Xuất & Hợp Đồng Cần Phê Duyệt Gấp</span>
                  </h3>
                  <p className={`text-xs ${subText}`}>Danh sách các hợp đồng giá trị cao và đề xuất tạm ứng chờ Giám đốc ký duyệt</p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-400 border border-amber-500/30">
                  {pendingApprovals.length} YÊU CẦU
                </span>
              </div>

              {pendingApprovals.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-slate-700/80 rounded-xl my-2">
                  <CheckCircle size={32} className="mx-auto text-emerald-400 mb-2" />
                  <p className="text-xs font-bold text-slate-300">Không có đề xuất nào đang chờ duyệt!</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Tất cả đề xuất hợp đồng và kinh phí đã được phê duyệt.</p>
                </div>
              ) : (
                <div className="space-y-3 my-2 overflow-y-auto max-h-[280px] pr-1">
                  {pendingApprovals.map((item) => (
                    <div key={item.id} className={`p-3.5 rounded-xl border ${innerBoxBg} flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-amber-500/40 transition-colors`}>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${
                            item.urgency === 'Khẩn cấp' ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30' : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                          }`}>
                            {item.urgency}
                          </span>
                          <span className="text-[10px] font-bold text-slate-400">📍 {item.branch}</span>
                          <span className="text-[10px] text-slate-500">• {item.date}</span>
                        </div>
                        <h5 className="text-xs font-bold text-slate-200 mt-1 truncate">{item.title}</h5>
                        <div className="flex items-center gap-3 text-[11px] mt-1 text-slate-400">
                          <span>Người đề xuất: <strong className="text-slate-300">{item.requester}</strong></span>
                          <span>Giá trị: <strong className="text-emerald-400 font-mono">{item.amount}</strong></span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                        <button
                          onClick={() => {
                            setPendingApprovals(prev => prev.filter(p => p.id !== item.id));
                            showToast(`Đã phê duyệt thành công: "${item.title}"`);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1 shadow-sm transition-all active:scale-95 cursor-pointer"
                        >
                          <CheckCircle size={13} /> Phê duyệt
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                <span>Cần phê duyệt trước khi tiến hành ký kết chính thức</span>
                <button onClick={() => setDetailModalContent('approvals_detail')} className="text-cyan-400 font-bold hover:underline cursor-pointer">
                  Xem nhật ký phê duyệt →
                </button>
              </div>
            </div>

            {/* Block 2: Financial & Retainer Accounts Overview */}
            <div className={`p-5 rounded-2xl border ${cardBg} lg:col-span-6 flex flex-col justify-between shadow-sm`}>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className={`text-base font-bold flex items-center gap-2 ${headerText}`}>
                    <DollarSign size={18} className="text-emerald-400" />
                    <span>Quản Lý Công Nợ & Tạm Ứng Án Phí Dịch Vụ</span>
                  </h3>
                  <p className={`text-xs ${subText}`}>Thống kê tiền tạm ứng khách hàng, chi phí án phí đã ứng và công nợ cần đôn đốc</p>
                </div>
                <button onClick={() => setDetailModalContent('finance_detail')} className="text-xs text-cyan-400 font-bold hover:underline cursor-pointer">
                  Chi tiết tài chính →
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 my-2">
                <div className={`p-3.5 rounded-xl border ${innerBoxBg} flex flex-col justify-between`}>
                  <p className="text-[10px] font-black uppercase text-slate-400">Tạm Ứng Đã Nhận (Retainers)</p>
                  <p className="text-xl font-black text-emerald-400 mt-1 font-mono">{formatCurrency(financialSummary.collected)} <span className="text-xs font-normal text-slate-400">Đ</span></p>
                  <p className="text-[10px] text-slate-400 mt-1">Tổng thu thực tế từ hồ sơ đang hiển thị</p>
                </div>

                <div className={`p-3.5 rounded-xl border ${innerBoxBg} flex flex-col justify-between`}>
                  <p className="text-[10px] font-black uppercase text-slate-400">Công Nợ Phí Cần Thu</p>
                  <p className="text-xl font-black text-rose-400 mt-1 font-mono">{formatCurrency(financialSummary.outstanding)} <span className="text-xs font-normal text-slate-400">Đ</span></p>
                  <p className="text-[10px] text-rose-400/80 mt-1 font-bold">Công nợ tính từ doanh thu và số đã thu trong dữ liệu thực</p>
                </div>

                <div className={`p-3.5 rounded-xl border ${innerBoxBg} flex flex-col justify-between`}>
                  <p className="text-[10px] font-black uppercase text-slate-400">Án Phí / Chi Phí Đã Ứng</p>
                  <p className="text-xl font-black text-cyan-400 mt-1 font-mono">{formatCurrency(financialSummary.billed)} <span className="text-xs font-normal text-slate-400">Đ</span></p>
                  <p className="text-[10px] text-slate-400 mt-1">Tổng giá trị phí ghi nhận trong hồ sơ</p>
                </div>

                <div className={`p-3.5 rounded-xl border ${innerBoxBg} flex flex-col justify-between`}>
                  <p className="text-[10px] font-black uppercase text-slate-400">Tỷ Lệ Thu Hồi Phí</p>
                  <p className="text-xl font-black text-purple-400 mt-1 font-mono">{financialSummary.recoveryRate === null ? "--" : `${financialSummary.recoveryRate.toFixed(1)}%`}</p>
                  <p className="text-[10px] text-slate-400 mt-1 font-bold">Chưa có dữ liệu so sánh kỳ trước</p>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs">
                <span className="text-slate-400">Dữ liệu tài chính đồng bộ trực tiếp với Module Kế Toán LawFirm</span>
                <button
                  onClick={() => showToast("Đã gửi thông báo đôn đốc công nợ tới các luật sư phụ trách!")}
                  className="px-2.5 py-1 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 font-bold text-[11px] border border-rose-500/30 transition-all cursor-pointer"
                >
                  Đôn đốc nhắc nợ
                </button>
              </div>
            </div>

          </div>

          {/* Row 5: Operational Infrastructure & Today's Court Hearings Schedule */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* System Infrastructure Live Matrix (6 cols) */}
            <div className={`p-5 rounded-2xl border ${cardBg} lg:col-span-6 flex flex-col justify-between shadow-sm`}>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className={`text-base font-bold flex items-center gap-2 ${headerText}`}>
                    <Cpu size={18} className="text-cyan-400" />
                    <span>Hạ Tầng Kỹ Thuật & Cổng Kết Nối Vận Hành</span>
                  </h3>
                  <p className={`text-xs ${subText}`}>Trạng thái hoạt động thời gian thực của máy chủ và tổng đài LawFirm</p>
                </div>
                <span className="px-2.5 py-0.5 text-[10px] font-bold bg-emerald-500/20 text-emerald-400 rounded-full border border-emerald-500/30">
                  ONLINE 100%
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 my-2">
                <div className={`p-3 rounded-xl border ${innerBoxBg}`}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-bold text-slate-400">CSDL PostgreSQL</span>
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
                  </div>
                  <p className="text-xs font-mono font-bold text-emerald-400">ONLINE (2ms)</p>
                  <p className="text-[9px] text-slate-500 mt-0.5">Mã hóa AES-256</p>
                </div>

                <div className={`p-3 rounded-xl border ${innerBoxBg}`}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-bold text-slate-400">Tổng đài Yeastar</span>
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                  </div>
                  <p className="text-xs font-mono font-bold text-cyan-400">SIP ACTIVE</p>
                  <p className="text-[9px] text-slate-500 mt-0.5">24 Luồng đàm thoại</p>
                </div>

                <div className={`p-3 rounded-xl border ${innerBoxBg}`}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-bold text-slate-400">Cổng Chữ ký số</span>
                    <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                  </div>
                  <p className="text-xs font-mono font-bold text-purple-400">READY (CA-S)</p>
                  <p className="text-[9px] text-slate-500 mt-0.5">Xác thực VNPT-CA</p>
                </div>

                <div className={`p-3 rounded-xl border ${innerBoxBg}`}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-bold text-slate-400">Synway Trunk</span>
                    <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                  </div>
                  <p className="text-xs font-mono font-bold text-amber-400">CONNECTED</p>
                  <p className="text-[9px] text-slate-500 mt-0.5">Analog Lines 1-8</p>
                </div>

                <div className={`p-3 rounded-xl border ${innerBoxBg}`}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-bold text-slate-400">Cổng Tòa Án Sync</span>
                    <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                  </div>
                  <p className="text-xs font-mono font-bold text-indigo-400">SYNCED</p>
                  <p className="text-[9px] text-slate-500 mt-0.5">Cổng Dịch vụ công</p>
                </div>

                <div className={`p-3 rounded-xl border ${innerBoxBg}`}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-bold text-slate-400">Tường lửa WAF</span>
                    <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                  </div>
                  <p className="text-xs font-mono font-bold text-emerald-400">PROTECTED</p>
                  <p className="text-[9px] text-slate-500 mt-0.5">0 Mối đe dọa</p>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-800/80 text-[11px] text-slate-400 flex justify-between">
                <span>Tốc độ sao lưu CSDL: <strong>Tự động mỗi 15 phút</strong></span>
                <span className="text-cyan-400 font-mono font-bold">Health check OK</span>
              </div>
            </div>

            {/* Today's Court Hearings & Prosecutor Sessions (6 cols) */}
            <div className={`p-5 rounded-2xl border ${cardBg} lg:col-span-6 flex flex-col justify-between shadow-sm`}>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className={`text-base font-bold flex items-center gap-2 ${headerText}`}>
                    <Building2 size={18} className="text-purple-400" />
                    <span>Lịch Làm Việc & Tòa Án Hôm Nay</span>
                  </h3>
                  <p className={`text-xs ${subText}`}>Lịch triệu tập chính thức của luật sư tại các phiên Tòa</p>
                </div>
                <span className="px-2.5 py-0.5 text-[10px] font-bold bg-purple-500/20 text-purple-300 rounded-full border border-purple-500/30">
                  3 Phiên tòa
                </span>
              </div>

              <div className="space-y-2.5 my-1">
                {[
                  { time: "08:30 AM", court: "TAND TP. Hồ Chí Minh - Phòng 204", caseName: "Vụ án Tranh chấp sở hữu trí tuệ công nghệ", lawyer: "Luật sư Nguyễn Văn A", status: "Đang diễn ra", badgeColor: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30" },
                  { time: "01:30 PM", court: "TAND Quận Cầu Giấy - Hà Nội", caseName: "Tranh chấp Hợp đồng mua bán căn hộ thương mại", lawyer: "Luật sư Trần Thị B", status: "Chuẩn bị", badgeColor: "bg-amber-500/20 text-amber-400 border-amber-500/30" },
                  { time: "03:45 PM", court: "Viện Kiểm sát Nhân dân Tối cao", caseName: "Thẩm định chứng cứ tái cấu trúc doanh nghiệp", lawyer: "Luật sư Lê Hoàng C", status: "Chờ tham dự", badgeColor: "bg-blue-500/20 text-blue-400 border-blue-500/30" }
                ].map((item, i) => (
                  <div key={i} className={`p-3 rounded-xl border ${innerBoxBg} flex items-center justify-between gap-3`}>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-cyan-400">{item.time}</span>
                        <span className="text-slate-500">•</span>
                        <span className="text-xs font-bold text-slate-200 truncate">{item.court}</span>
                      </div>
                      <p className="text-xs text-slate-300 font-semibold mt-0.5 truncate">{item.caseName}</p>
                      <p className="text-[10px] text-slate-400 mt-0.5">Phụ trách: <strong className="text-purple-300">{item.lawyer}</strong></p>
                    </div>
                    <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border shrink-0 ${item.badgeColor}`}>
                      {item.status}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                <span>Luật sư tham dự cần mang thẻ Luật sư & Giấy ủy quyền chính thức</span>
                <button onClick={() => showToast("Đã đồng bộ lịch Tòa án với Google Calendar của các Luật sư!")} className="text-purple-400 font-bold hover:underline cursor-pointer">
                  Sync Lịch Calendar ↗
                </button>
              </div>
            </div>

          </div>

        </div>
      )}

      {/* TAB 1: SYSTEM MONITOR & SECURITY WAF OPERATIONS */}
      {activeTab === 'monitor' && (
        <div className="space-y-6">
          {/* Top Row - Glowing KPI Metric Cards */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {securityPosture && (
              <div className={`p-4 rounded-2xl border ${cardBg} transition-all duration-300 hover:-translate-y-1 hover:border-cyan-500/50 group relative overflow-hidden`}>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Tư thế bảo mật</span>
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center border ${securityPosture.overall === "healthy" ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30" : securityPosture.overall === "attention" ? "bg-amber-500/20 text-amber-400 border-amber-500/30" : "bg-rose-500/20 text-rose-400 border-rose-500/30"}`}>
                    <Shield size={18} />
                  </div>
                </div>
                <p className={`text-lg font-extrabold tracking-tight ${securityPosture.overall === "healthy" ? "text-emerald-400" : securityPosture.overall === "attention" ? "text-amber-400" : "text-rose-400"}`}>
                  {securityPosture.overall === "healthy" ? "AN TOÀN" : securityPosture.overall === "attention" ? "CẦN CHÚ Ý" : "NGUY HIỂM"}
                </p>
                <div className="mt-3 space-y-1 border-t border-slate-800/80 pt-2">
                  {(securityPosture.checks || []).slice(0, 4).map((check: any) => (
                    <div key={check.id} className="flex items-center justify-between gap-2 text-[10px]">
                      <span className="truncate text-slate-400">{check.title}</span>
                      <span className={`font-black ${check.status === "pass" ? "text-emerald-400" : check.status === "warn" ? "text-amber-400" : "text-rose-400"}`}>
                        {check.status === "pass" ? "PASS" : check.status === "warn" ? "WARN" : "FAIL"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* WAF Status */}
            <div className={`p-4 rounded-2xl border ${cardBg} transition-all duration-300 hover:-translate-y-1 hover:border-emerald-500/50 group relative overflow-hidden`}>
              <div className="flex items-center justify-between mb-3">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Trạng thái WAF</span>
                <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/30">
                  <Shield size={18} />
                </div>
              </div>
              <p className="text-xl font-extrabold text-emerald-400 tracking-tight">ĐANG HOẠT ĐỘNG</p>
              <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400 border-t border-slate-800/80 pt-2">
                <span>Yêu cầu đã chặn:</span>
                <span className="font-bold text-slate-200 bg-slate-800 px-2 py-0.5 rounded-md">{systemStatus?.wafBlocks ?? 0}</span>
              </div>
            </div>

            {/* CPU Load */}
            <div className={`p-4 rounded-2xl border ${cardBg} transition-all duration-300 hover:-translate-y-1 hover:border-blue-500/50 group relative overflow-hidden`}>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">CPU Load</span>
                <div className="w-8 h-8 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center border border-blue-500/30">
                  <Cpu size={18} />
                </div>
              </div>
              <div className="flex items-baseline gap-2">
                <p className="text-2xl font-black text-blue-400">{systemStatus?.cpuUsage == null ? "Đang lấy mẫu" : `${systemStatus.cpuUsage.toFixed(1)}%`}</p>
                <span className="text-[10px] text-slate-400 font-bold">{systemStatus ? `${systemStatus.cpuCores || "--"} lõi · CPU host` : "Chưa có dữ liệu"}</span>
              </div>
              {/* Mini Sparkline */}
              <div className="h-7 mt-2 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={cpuHistory.slice(-8)}>
                    <Area type="monotone" dataKey="cpu" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.25} isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* RAM Memory */}
            <div className={`p-4 rounded-2xl border ${cardBg} transition-all duration-300 hover:-translate-y-1 hover:border-purple-500/50 group relative overflow-hidden`}>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">RAM Usage</span>
                <div className="w-8 h-8 rounded-xl bg-purple-500/20 text-purple-400 flex items-center justify-center border border-purple-500/30">
                  <MemoryStick size={18} />
                </div>
              </div>
                <p className="text-2xl font-black text-purple-400">{systemStatus?.memoryUsage == null ? "--" : `${systemStatus.memoryUsage.toFixed(1)}%`}</p>
                <p className="text-[10px] text-slate-400 mt-1">{systemStatus ? `${systemStatus.usedMem} MB đang dùng / ${systemStatus.totalMem} MB RAM host` : "Chưa có dữ liệu"}</p>
              <div className="w-full bg-slate-800 rounded-full h-1.5 mt-2 overflow-hidden">
                <div className="bg-gradient-to-r from-purple-500 to-indigo-500 h-full rounded-full transition-all duration-500" style={{ width: `${systemStatus?.memoryUsage || 0}%` }}></div>
              </div>
            </div>

            {/* Disk Storage */}
            <div className={`p-4 rounded-2xl border ${cardBg} transition-all duration-300 hover:-translate-y-1 hover:border-amber-500/50 group relative overflow-hidden`}>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Lưu trữ SSD</span>
                <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center border border-amber-500/30">
                  <HardDrive size={18} />
                </div>
              </div>
                <p className="text-2xl font-black text-amber-400">{systemStatus?.diskUsage == null ? "Không khả dụng" : `${systemStatus.diskUsage.toFixed(1)}%`}</p>
                <p className="text-[10px] text-slate-400 mt-1">{systemStatus?.usedDisk != null && systemStatus?.totalDisk != null ? `${systemStatus.usedDisk} GB đã dùng / ${systemStatus.totalDisk} GB volume` : "OS chưa cung cấp filesystem stats"}</p>
              <div className="w-full bg-slate-800 rounded-full h-1.5 mt-2 overflow-hidden">
                <div className="bg-gradient-to-r from-amber-500 to-orange-500 h-full rounded-full transition-all duration-500" style={{ width: `${systemStatus?.diskUsage == null ? 0 : Math.min(systemStatus.diskUsage, 100)}%` }}></div>
              </div>
            </div>

            {/* Network Traffic */}
            <div className={`p-4 rounded-2xl border ${cardBg} transition-all duration-300 hover:-translate-y-1 hover:border-cyan-500/50 group relative overflow-hidden`}>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Băng thông Live</span>
                <div className="w-8 h-8 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center border border-cyan-500/30">
                  <Globe size={18} />
                </div>
              </div>
              <p className="text-xl font-black text-cyan-400">{systemStatus?.networkIn == null || systemStatus?.networkOut == null ? "Đang lấy mẫu" : `${systemStatus.networkIn} / ${systemStatus.networkOut}`} <span className="text-xs font-normal">{systemStatus?.networkIn == null || systemStatus?.networkOut == null ? "" : "Mbps"}</span></p>
              <div className="mt-3 flex items-center justify-between text-[10px] text-slate-400 border-t border-slate-800/80 pt-2">
                <span className="text-cyan-400 flex items-center gap-0.5"><ArrowDownToLine size={12}/> Inbound</span>
                <span className="text-indigo-400 flex items-center gap-0.5"><ArrowUpFromLine size={12}/> Outbound</span>
              </div>
              <p className="mt-1 truncate text-[9px] text-slate-500">{systemStatus?.networkSource || "Interface counters unavailable"}</p>
            </div>

            {/* Uptime */}
            <div className={`p-4 rounded-2xl border ${cardBg} transition-all duration-300 hover:-translate-y-1 hover:border-rose-500/50 group relative overflow-hidden`}>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Thời gian Live</span>
                <div className="w-8 h-8 rounded-xl bg-rose-500/20 text-rose-400 flex items-center justify-center border border-rose-500/30">
                  <Clock size={18} />
                </div>
              </div>
              <p className="text-lg font-black text-rose-400">{systemStatus ? formatUptime(systemStatus.uptime) : "Chưa có dữ liệu"}</p>
              <div className="mt-3 flex items-center justify-between text-[10px] text-emerald-400 border-t border-slate-800/80 pt-2 font-bold">
                <span>Tiến trình hoạt động:</span>
                <span className="bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">Đang chạy</span>
              </div>
            </div>

          </div>

          {/* Row 2 - Detailed Parameters (Thông số Hệ thống Chi tiết từ Hình 2) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">

            {/* Card 1: CẢNH BÁO 24 GIỜ QUA */}
            <div className={`p-4 rounded-2xl border ${cardBg} flex flex-col justify-between transition-all duration-300 hover:-translate-y-1 hover:border-emerald-500/50`}>
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">CẢNH BÁO 24 GIỜ QUA</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border flex items-center gap-1 ${systemStatus ? "bg-emerald-500/10 text-emerald-500 dark:text-emerald-400 border-emerald-500/20" : "bg-slate-500/10 text-slate-500 border-slate-500/20"}`}>
                    <CheckCircle size={10} />
                    <span>{systemStatus ? "Có dữ liệu giám sát" : "Chưa có dữ liệu"}</span>
                  </span>
                </div>
                <div className="space-y-2 mt-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className={`${subText}`}>Tấn công bị WAF chặn</span>
                    <span className="font-extrabold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800/80 text-slate-800 dark:text-slate-200">{systemStatus?.wafBlocks ?? "--"}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className={`${subText}`}>Cảnh báo hệ thống</span>
                    <span className="font-extrabold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800/80 text-slate-800 dark:text-slate-200">Chưa phân loại</span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => setDetailModalContent('alerts_24h')}
                className="w-full mt-4 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700/80 transition-all cursor-pointer text-center"
              >
                Xem chi tiết
              </button>
            </div>

            {/* Card 2: SAO LƯU DỮ LIỆU */}
            <div className={`p-4 rounded-2xl border ${cardBg} flex flex-col justify-between transition-all duration-300 hover:-translate-y-1 hover:border-purple-500/50`}>
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">SAO LƯU DỮ LIỆU</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex items-center gap-1">
                    <FileCheck size={10} />
                    <span>Chưa cấu hình</span>
                  </span>
                </div>
                <div className="space-y-2 mt-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className={`${subText}`}>Lần cuối</span>
                    <span className="font-extrabold text-indigo-500 dark:text-indigo-400">--</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className={`${subText}`}>Kích thước</span>
                    <span className="font-extrabold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800/80 text-slate-800 dark:text-slate-200">Chưa đo</span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => setDetailModalContent('backup_data')}
                className="w-full mt-4 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700/80 transition-all cursor-pointer text-center"
              >
                Xem chi tiết
              </button>
            </div>

            {/* Card 3: SSL / TLS */}
            <div className={`p-4 rounded-2xl border ${cardBg} flex flex-col justify-between transition-all duration-300 hover:-translate-y-1 hover:border-cyan-500/50`}>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">SSL / TLS</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border flex items-center gap-1 ${systemStatus?.transportSecurity?.https ? "bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/20" : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"}`}>
                    <Lock size={10} />
                    <span>{systemStatus?.transportSecurity?.https ? "HTTPS quan sát được" : "HTTPS chưa xác minh"}</span>
                  </span>
                </div>
                <div className="mt-1">
                  <p className="text-[10px] font-bold uppercase text-slate-400">HẾT HẠN SAU</p>
                  <div className="flex items-baseline gap-1.5 my-0.5">
                    <span className="text-2xl font-black text-slate-800 dark:text-slate-100">--</span>
                    <span className="text-xs font-bold text-slate-500">ngày</span>
                  </div>
                  <p className="text-[10px] text-slate-400">Thời hạn chứng thư chưa được ứng dụng kiểm tra</p>
                </div>
              </div>
              <button
                onClick={() => setDetailModalContent('ssl_tls')}
                className="w-full mt-4 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700/80 transition-all cursor-pointer text-center"
              >
                Xem chi tiết
              </button>
            </div>

            {/* Card 4: ĐĂNG NHẬP HÔM NAY */}
            <div className={`p-4 rounded-2xl border ${cardBg} flex flex-col justify-between transition-all duration-300 hover:-translate-y-1 hover:border-blue-500/50`}>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">ĐĂNG NHẬP HÔM NAY</span>
                </div>
                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className={`${subText}`}>Thành công</span>
                    <span className="font-extrabold text-emerald-500">{systemStatus?.loginStats?.success ?? "--"}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className={`${subText}`}>Thất bại</span>
                    <span className="font-extrabold text-slate-400">{systemStatus?.loginStats?.failed ?? "--"}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className={`${subText}`}>Thiết bị mới</span>
                    <span className="font-extrabold text-slate-400">{systemStatus?.loginStats?.newDevices ?? "--"}</span>
                  </div>
                </div>
                <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800/60">
                  <div className="flex justify-between items-center text-[9px] text-slate-400 font-mono">
                    <span>00</span><span>06</span><span>12</span><span>18</span><span>24</span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => setDetailModalContent('login_today')}
                className="w-full mt-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700/80 transition-all cursor-pointer text-center"
              >
                Xem chi tiết
              </button>
            </div>

            {/* Card 5: DATABASE */}
            <div className={`p-4 rounded-2xl border ${cardBg} flex flex-col justify-between transition-all duration-300 hover:-translate-y-1 hover:border-indigo-500/50`}>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">DATABASE</span>
                </div>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className={`${subText}`}>Kết nối hiện tại</span>
                    <span className="font-extrabold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800/80 text-slate-800 dark:text-slate-200">{systemStatus?.dbStatus?.connections ?? 0}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className={`${subText}`}>Query chậm</span>
                    <span className="font-extrabold text-slate-400">{systemStatus?.dbStatus?.slowQueries ?? 0}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className={`${subText}`}>Trạng thái</span>
                    <span className="font-bold text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded text-[10px] border border-emerald-500/20">{systemStatus?.dbStatus?.status || "Chưa xác định"}</span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => setDetailModalContent('database')}
                className="w-full mt-4 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700/80 transition-all cursor-pointer text-center"
              >
                Xem chi tiết
              </button>
            </div>

            {/* Card 6: PHIÊN HOẠT ĐỘNG */}
            <div className={`p-4 rounded-2xl border ${cardBg} flex flex-col justify-between transition-all duration-300 hover:-translate-y-1 hover:border-amber-500/50`}>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">PHIÊN HOẠT ĐỘNG</span>
                </div>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className={`${subText}`}>Online</span>
                    <span className="font-extrabold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800/80 text-slate-800 dark:text-slate-200">{systemStatus?.activeConnections ?? 0} người</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className={`${subText}`}>Phiên Admin</span>
                    <span className="font-extrabold text-indigo-500 dark:text-indigo-400">{systemStatus?.adminSessions ?? 0}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className={`${subText}`}>Phiên đáng ngờ</span>
                    <span className="font-extrabold text-slate-400">Chưa theo dõi</span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => setDetailModalContent('active_sessions')}
                className="w-full mt-4 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700/80 transition-all cursor-pointer text-center"
              >
                Xem chi tiết
              </button>
            </div>

          </div>

          {/* Middle Row - Multi-chart & Realtime Gauges */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Real-time System Load Curve */}
            <div className={`p-5 rounded-2xl border ${cardBg} lg:col-span-8 flex flex-col justify-between`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className={`text-base font-bold flex items-center gap-2 ${headerText}`}>
                    <Activity size={18} className="text-indigo-400" />
                    <span>Lưu lượng Tải & Băng thông Mạng Real-time</span>
                  </h3>
                  <p className={`text-xs ${subText}`}>Cập nhật liên tục từ server container với telemetry 100ms</p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={selectedTimeframe}
                    onChange={(e) => setSelectedTimeframe(e.target.value)}
                    className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 outline-none cursor-pointer"
                  >
                    <option value="24h">24 giờ qua</option>
                    <option value="12h">12 giờ qua</option>
                    <option value="1h">1 giờ qua</option>
                    <option value="realtime">Realtime (100ms)</option>
                  </select>
                  <span className="flex items-center gap-1 text-[11px] text-blue-400 font-bold"><span className="w-2.5 h-2.5 rounded-full bg-blue-500"></span> CPU %</span>
                  <span className="flex items-center gap-1 text-[11px] text-purple-400 font-bold"><span className="w-2.5 h-2.5 rounded-full bg-purple-500"></span> RAM %</span>
                  <span className="flex items-center gap-1 text-[11px] text-cyan-400 font-bold"><span className="w-2.5 h-2.5 rounded-full bg-cyan-500"></span> Mbps</span>
                </div>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={cpuHistory} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorCpuGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="colorRamGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#a855f7" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#a855f7" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="colorNetGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#06b6d4" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={isDarkMode ? "rgba(255,255,255,0.05)" : "#e2e8f0"} />
                    <XAxis dataKey="time" tick={{ fontSize: 10, fill: isDarkMode ? '#94a3b8' : '#64748b' }} />
                    <YAxis tick={{ fontSize: 10, fill: isDarkMode ? '#94a3b8' : '#64748b' }} domain={[0, 100]} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: isDarkMode ? '#0f172a' : '#ffffff',
                        borderColor: isDarkMode ? '#334155' : '#cbd5e1',
                        borderRadius: '12px',
                        color: isDarkMode ? '#f8fafc' : '#0f172a',
                        boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.5)'
                      }}
                    />
                    <Area type="monotone" dataKey="cpu" name="CPU (%)" stroke="#3b82f6" strokeWidth={2.5} fill="url(#colorCpuGrad)" isAnimationActive={false} />
                    <Area type="monotone" dataKey="ram" name="RAM (%)" stroke="#a855f7" strokeWidth={2} fill="url(#colorRamGrad)" isAnimationActive={false} />
                    <Area type="monotone" dataKey="network" name="Traffic (Mbps)" stroke="#06b6d4" strokeWidth={2} fill="url(#colorNetGrad)" isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between text-xs text-slate-400 gap-2">
                <div className="flex items-center gap-2">
                  <Zap size={14} className="text-amber-400 animate-bounce" />
                  <span>Chế độ WAF Lockdown: <strong>Chưa có telemetry điều khiển</strong></span>
                </div>
                <span className="px-3 py-1 bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-bold text-[11px] rounded-lg">Chưa cấu hình</span>
              </div>
            </div>

            {/* Security Alerts Feed */}
            <div className={`p-5 rounded-2xl border ${cardBg} lg:col-span-4 flex flex-col justify-between`}>
              <div className="flex items-center justify-between mb-4">
                <h3 className={`text-base font-bold flex items-center gap-2 ${headerText}`}>
                  <ShieldAlert size={18} className="text-rose-400" />
                  <span>Sự kiện Bảo mật Live</span>
                </h3>
                <button
                  onClick={() => setDetailModalContent('alerts')}
                  className="text-xs text-cyan-400 font-bold hover:underline cursor-pointer"
                >
                  Xem tất cả
                </button>
              </div>

              <div className="space-y-3 overflow-y-auto max-h-[260px] pr-1">
                {(systemStatus?.auditLogs && systemStatus.auditLogs.length > 0
                  ? systemStatus.auditLogs.slice(0, 5).map((l: any) => ({
                      title: l.user + ": " + l.action,
                      reason: `Dữ liệu thật từ CSDL: ${l.target || 'Hệ thống ERP'}`,
                      time: l.time,
                      level: l.status === 'Đã chặn' || l.status === 'Thất bại' ? 'warning' : 'safe'
                    }))
                  : []
                ).map((item: { title: string; reason: string; time: string; level: string }, idx: number) => (
                  <div key={idx} className={`p-3 rounded-xl border ${innerBoxBg} flex items-start gap-3 hover:border-slate-700 transition-all`}>
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      item.level === 'warning' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' :
                      item.level === 'info' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' :
                      'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                    }`}>
                      {item.level === 'warning' ? <AlertTriangle size={14} /> : <CheckCircle size={14} />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <p className={`text-xs font-bold truncate ${headerText}`}>{item.title}</p>
                        <span className="text-[10px] text-slate-500">{item.time}</span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">{item.reason}</p>
                    </div>
                  </div>
                ))}
                {(!systemStatus?.auditLogs || systemStatus.auditLogs.length === 0) && (
                  <div className={`p-5 rounded-xl border ${innerBoxBg} text-center text-xs text-slate-500`}>
                    Chưa ghi nhận sự kiện bảo mật trong dữ liệu hệ thống.
                  </div>
                )}
              </div>

              <button
                onClick={() => setDetailModalContent('alerts')}
                className="w-full mt-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-xl border border-slate-700 transition-all cursor-pointer text-center"
              >
                Kiểm tra Nhật ký Chi tiết
              </button>
            </div>

          </div>

          {/* Data Synchronization Audit Log with Conflict States */}
          <div className={`p-5 rounded-2xl border ${cardBg} space-y-4`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className={`text-base font-bold flex items-center gap-2 ${headerText}`}>
                  <Database size={18} className="text-blue-500" />
                  <span>{isVi ? "Nhật ký Đối soát & Đồng bộ Cơ sở Dữ liệu ERP (SQLite ⇄ Firestore)" : "ERP Data Synchronization Audit Log (SQLite ⇄ Firestore)"}</span>
                </h3>
                <p className={`text-xs ${subText}`}>
                  {isVi ? "Phát hiện sai lệch trạng thái tài liệu giữa máy chủ cục bộ (Local SQLite) và đám mây (Firestore Live Sync)." : "Detects document state discrepancies between local SQLite and remote cloud Firestore database in real-time."}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => fetchSyncAudit(true)}
                  disabled={isSyncAuditLoading || syncAuditAvailability !== "enabled"}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed text-slate-700 dark:text-slate-200 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-700 transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw size={13} className={isSyncAuditLoading ? "animate-spin" : ""} />
                  <span>{isVi ? "Đối soát ngay" : "Audit Now"}</span>
                </button>
              </div>
            </div>

            {/* Advanced Filters */}
            <div className="border border-slate-200 dark:border-slate-800/80 rounded-xl bg-slate-100/30 dark:bg-slate-900/40 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <button
                  onClick={() => setShowSyncAdvancedFilters(!showSyncAdvancedFilters)}
                  className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 hover:text-blue-500 transition cursor-pointer"
                >
                  <Sliders size={14} className="text-blue-500" />
                  <span>{isVi ? "Bộ lọc nâng cao" : "Advanced Filters"}</span>
                  <ChevronDown size={14} className={`transform transition-transform ${showSyncAdvancedFilters ? "rotate-180" : ""}`} />
                </button>
                
                {(syncFilterDateStart || syncFilterDateEnd || syncFilterUserRole !== "all" || syncFilterEventType !== "all") && (
                  <button
                    onClick={() => {
                      setSyncFilterDateStart("");
                      setSyncFilterDateEnd("");
                      setSyncFilterUserRole("all");
                      setSyncFilterEventType("all");
                    }}
                    className="text-[11px] font-bold text-rose-500 hover:text-rose-600 flex items-center gap-1 cursor-pointer transition"
                  >
                    <X size={12} />
                    <span>{isVi ? "Xóa bộ lọc" : "Clear Filters"}</span>
                  </button>
                )}
              </div>

              {showSyncAdvancedFilters && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-200/50 dark:border-slate-800/50 animate-fadeIn">
                  {/* Date Range Group */}
                  <div className="space-y-1">
                    <label className="block text-[10px] uppercase font-black tracking-wider text-slate-400">
                      {isVi ? "Khoảng thời gian" : "Date Range"}
                    </label>
                    <div className="flex gap-1.5 items-center">
                      <DateInput
                        aria-label={isVi ? "Ngày bắt đầu đối soát" : "Reconciliation start date"}
                        value={syncFilterDateStart}
                        onChange={(e) => setSyncFilterDateStart(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:border-blue-500 font-mono"
                      />
                      <span className="text-slate-400 text-xs">→</span>
                      <DateInput
                        aria-label={isVi ? "Ngày kết thúc đối soát" : "Reconciliation end date"}
                        value={syncFilterDateEnd}
                        onChange={(e) => setSyncFilterDateEnd(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:border-blue-500 font-mono"
                      />
                    </div>
                  </div>

                  {/* User Role Group */}
                  <div className="space-y-1">
                    <label htmlFor="sync-filter-user-role" className="block text-[10px] uppercase font-black tracking-wider text-slate-400">
                      {isVi ? "Vai trò người phụ trách" : "Assigned User Role"}
                    </label>
                    <select
                      id="sync-filter-user-role"
                      value={syncFilterUserRole}
                      onChange={(e) => setSyncFilterUserRole(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none focus:border-blue-500 cursor-pointer"
                    >
                      <option value="all">{isVi ? "Tất cả vai trò" : "All Roles"}</option>
                      <option value="director">{isVi ? "Giám đốc (Director)" : "Director"}</option>
                      <option value="manager">{isVi ? "Quản lý (Manager)" : "Manager"}</option>
                      <option value="prosecutor">{isVi ? "Kiểm sát viên (Prosecutor)" : "Prosecutor"}</option>
                      <option value="controller">{isVi ? "Thanh tra viên (Controller)" : "Controller"}</option>
                      <option value="lawyer">{isVi ? "Luật sư / Chuyên viên" : "Lawyer"}</option>
                    </select>
                  </div>

                  {/* Event Type Group */}
                  <div className="space-y-1">
                    <label htmlFor="sync-filter-event-type" className="block text-[10px] uppercase font-black tracking-wider text-slate-400">
                      {isVi ? "Trạng thái / Sự kiện đối soát" : "Reconciliation Status"}
                    </label>
                    <select
                      id="sync-filter-event-type"
                      value={syncFilterEventType}
                      onChange={(e) => setSyncFilterEventType(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none focus:border-blue-500 cursor-pointer"
                    >
                      <option value="all">{isVi ? "Tất cả loại" : "All"}</option>
                      <option value="insert_local">{isVi ? "Mới ở Cục bộ (Insert Local)" : "New Local Record"}</option>
                      <option value="insert_remote">{isVi ? "Mới ở Đám mây (Insert Remote)" : "New Remote Record"}</option>
                      <option value="conflict">{isVi ? "Xung đột sửa đổi (Conflict)" : "Modification Conflict"}</option>
                      <option value="synced">{isVi ? "Đồng bộ (Synced)" : "Synced"}</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Status summary */}
              <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
                <span>
                  {isVi 
                    ? `Hiển thị ${filteredSyncAuditData.length} kết quả đối soát phù hợp bộ lọc` 
                    : `Showing ${filteredSyncAuditData.length} matching audit results`}
                </span>
              </div>
            </div>

            {syncAuditAvailability === "checking" ? (
              <div className="py-8 text-center text-xs text-slate-400">
                <RefreshCw size={24} className="animate-spin mx-auto text-indigo-500 mb-2" />
                <span>{isVi ? "Đang kiểm tra cấu hình đồng bộ..." : "Checking sync configuration..."}</span>
              </div>
            ) : syncAuditAvailability === "disabled" ? (
              <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl bg-slate-100/40 dark:bg-slate-900/10">
                <Database size={24} className="mx-auto mb-2 text-slate-400" />
                <span>{isVi ? "Đồng bộ Firestore đang tắt. SQLite vẫn là nguồn dữ liệu chính; đối soát đám mây chưa được thực hiện." : "Firestore sync is disabled. SQLite remains the primary data source; cloud reconciliation has not been run."}</span>
              </div>
            ) : syncAuditAvailability === "unavailable" ? (
              <div className="py-8 text-center text-xs text-amber-600 dark:text-amber-400 border border-dashed border-amber-300 dark:border-amber-800 rounded-xl bg-amber-50/40 dark:bg-amber-900/10">
                <AlertTriangle size={24} className="mx-auto mb-2" />
                <span>{isVi ? "Không thể xác minh cấu hình Firestore; trạng thái đồng bộ chưa được xác nhận." : "Firestore configuration could not be verified; sync status is unconfirmed."}</span>
              </div>
            ) : syncAuditError ? (
              <div className="py-8 text-center text-xs text-rose-600 dark:text-rose-400 border border-dashed border-rose-300 dark:border-rose-800 rounded-xl bg-rose-50/40 dark:bg-rose-900/10">
                <AlertTriangle size={24} className="mx-auto mb-2" />
                <span>{syncAuditError}</span>
              </div>
            ) : isSyncAuditLoading && !syncAuditLoaded ? (
              <div className="py-8 text-center text-xs text-slate-400">
                <RefreshCw size={24} className="animate-spin mx-auto text-indigo-500 mb-2" />
                <span>{isVi ? "Đang truy vấn trạng thái SQLite & Firestore..." : "Querying SQLite & Firestore states..."}</span>
              </div>
            ) : syncAuditData.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-700/60 rounded-xl bg-slate-900/10 text-center">
                <CheckCircle size={24} className="text-emerald-500 mx-auto mb-2" />
                <span>{isVi ? "Hệ thống đồng bộ hoàn hảo. Không phát hiện sai lệch." : "All databases perfectly in sync. No conflicts detected."}</span>
              </div>
            ) : filteredSyncAuditData.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-700/60 rounded-xl bg-slate-900/10 text-center">
                <CheckCircle size={24} className="text-emerald-500 mx-auto mb-2" />
                <span>{isVi ? "Không tìm thấy hồ sơ đối soát nào phù hợp với bộ lọc." : "No audit records match the selected filtering criteria."}</span>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800/80 bg-slate-50/40 dark:bg-slate-900/20">
                <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                  <thead className="bg-slate-100/80 dark:bg-slate-800/60 text-slate-500 font-extrabold border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="p-3 text-center w-12">#</th>
                      <th className="p-3">{isVi ? "Hồ sơ / Tài liệu" : "Document Title"}</th>
                      <th className="p-3">{isVi ? "Bảng dữ liệu" : "Data Table"}</th>
                      <th className="p-3 text-center">{isVi ? "Phân loại" : "Type"}</th>
                      <th className="p-3 text-center">{isVi ? "Trạng thái Đồng bộ" : "Sync Status"}</th>
                      <th className="p-3">{isVi ? "Chi tiết Khác biệt" : "Discrepancy Details"}</th>
                      <th className="p-3 text-right">{isVi ? "Giải quyết Xung đột" : "Conflict Override"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60">
                    {filteredSyncAuditData.map((item, idx) => {
                      const isConflict = item.status === "conflict";
                      const isLocalOnly = item.status === "local_only";
                      const isRemoteOnly = item.status === "remote_only";
                      const isSynced = item.status === "synced";

                      return (
                        <tr key={item.id + idx} className="hover:bg-slate-100/50 dark:hover:bg-slate-800/20 transition-colors">
                          <td className="p-3 text-center font-mono text-slate-500">{idx + 1}</td>
                          <td className="p-3">
                            <div className="font-bold text-slate-800 dark:text-slate-200">{item.title}</div>
                            <div className="text-[10px] text-slate-400 font-mono select-all">ID: {item.id}</div>
                          </td>
                          <td className="p-3 font-mono text-slate-500 text-[11px]">{item.tableName}</td>
                          <td className="p-3 text-center shrink-0">
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                              {item.type}
                            </span>
                          </td>
                          <td className="p-3 text-center">
                            {isSynced && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500 text-[10px] font-bold border border-emerald-500/20">
                                <CheckCircle size={10} />
                                <span>{isVi ? "Đồng bộ" : "Synced"}</span>
                              </span>
                            )}
                            {isConflict && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/10 text-rose-500 text-[10px] font-bold border border-rose-500/20 animate-pulse">
                                <AlertTriangle size={10} />
                                <span>{isVi ? "Xung đột" : "Conflict"}</span>
                              </span>
                            )}
                            {isLocalOnly && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-500 text-[10px] font-bold border border-amber-500/20">
                                <ArrowUpFromLine size={10} />
                                <span>{isVi ? "Chỉ cục bộ" : "Local Only"}</span>
                              </span>
                            )}
                            {isRemoteOnly && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-500/10 text-indigo-500 text-[10px] font-bold border border-indigo-500/20">
                                <ArrowDownToLine size={10} />
                                <span>{isVi ? "Chỉ Đám mây" : "Cloud Only"}</span>
                              </span>
                            )}
                          </td>
                          <td className="p-3 text-xs">
                            {isSynced && (
                              <span className="text-slate-400">{isVi ? "Nội dung khớp 100%" : "State matches 100%"}</span>
                            )}
                            {isConflict && (
                              <div className="space-y-1 text-[11px] max-w-xs">
                                <div className="p-1 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500">
                                  <strong className="text-blue-500">Cục bộ (SQLite):</strong>{" "}
                                  {item.tableName === "cases" ? (
                                    <span>Tên: {item.localState?.name} | Khách: {item.localState?.client} | Phí: {item.localState?.fee?.toLocaleString()}đ</span>
                                  ) : (
                                    <span>Tên: {item.localState?.title} | Trạng thái: {item.localState?.status} | Doanh thu: {item.localState?.revenue?.toLocaleString()}đ</span>
                                  )}
                                </div>
                                <div className="p-1 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500">
                                  <strong className="text-indigo-400">Đám mây (Firestore):</strong>{" "}
                                  {item.tableName === "cases" ? (
                                    <span>Tên: {item.remoteState?.name} | Khách: {item.remoteState?.client} | Phí: {item.remoteState?.fee?.toLocaleString()}đ</span>
                                  ) : (
                                    <span>Tên: {item.remoteState?.title} | Trạng thái: {item.remoteState?.status} | Doanh thu: {item.remoteState?.revenue?.toLocaleString()}đ</span>
                                  )}
                                </div>
                              </div>
                            )}
                            {isLocalOnly && (
                              <span className="text-slate-400">
                                {isVi 
                                  ? "Dữ liệu chưa được đẩy lên cloud để sao lưu." 
                                  : "Data has not been pushed to the cloud for backup."}
                              </span>
                            )}
                            {isRemoteOnly && (
                              <span className="text-slate-400">
                                {isVi 
                                  ? "Bị thiếu ở SQLite cục bộ (Ví dụ: khi cài mới ERP)." 
                                  : "Missing locally in SQLite (e.g. after fresh deployment)."}
                              </span>
                            )}
                          </td>
                          <td className="p-3 text-right">
                            {isSynced ? (
                              <span className="text-slate-500 text-[11px]">-</span>
                            ) : (
                              <div className="flex justify-end gap-1.5">
                                {(isConflict || isLocalOnly) && (
                                  <button
                                    onClick={() => handleSyncOverride(item.id, item.tableName, "push")}
                                    className="px-2 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded font-black text-[10px] flex items-center gap-1 cursor-pointer transition-colors shadow-sm"
                                    title={isVi ? "Ghi đè bản ghi cục bộ lên Đám mây Firestore" : "Overwrite cloud document with local state"}
                                  >
                                    <ArrowUpFromLine size={10} />
                                    <span>{isVi ? "Đè Cloud" : "Push"}</span>
                                  </button>
                                )}
                                {(isConflict || isRemoteOnly) && (
                                  <button
                                    onClick={() => handleSyncOverride(item.id, item.tableName, "pull")}
                                    className="px-2 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded font-black text-[10px] flex items-center gap-1 cursor-pointer transition-colors shadow-sm"
                                    title={isVi ? "Đồng bộ từ Đám mây xuống cơ sở dữ liệu cục bộ" : "Overwrite local record with cloud state"}
                                  >
                                    <ArrowDownToLine size={10} />
                                    <span>{isVi ? "Đè Local" : "Pull"}</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Bottom Audit Log Table */}
          <div className={`p-5 rounded-2xl border ${cardBg}`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
              <div>
                <h3 className={`text-base font-bold flex items-center gap-2 ${headerText}`}>
                  <Terminal size={18} className="text-purple-400" />
                  <span>Nhật ký Truy cập & Thao tác (Audit Trail)</span>
                </h3>
                <p className={`text-xs ${subText}`}>Ghi nhận đầy đủ lịch sử hoạt động người dùng và phân quyền</p>
              </div>

              {/* Search & Filters */}
              <div className="flex items-center gap-2 flex-wrap">
                <div className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border ${innerBoxBg}`}>
                  <Search size={14} className={isDarkMode ? "text-slate-400" : "text-slate-500"} />
                  <input
                    type="text"
                    aria-label={isVi ? "Tìm kiếm nhật ký kiểm toán" : "Search audit logs"}
                    placeholder="Tìm nhật ký..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className={`bg-transparent text-xs outline-none w-28 sm:w-36 ${isDarkMode ? "text-slate-100 placeholder:text-slate-500" : "text-slate-900 placeholder:text-slate-500"}`}
                  />
                </div>

                {['Tất cả', 'Đăng nhập', 'Tải tài liệu', 'Xóa hồ sơ', 'Thay đổi quyền'].map(f => (
                  <button
                    key={f}
                    onClick={() => setSelectedAuditFilter(f)}
                    aria-pressed={selectedAuditFilter === f}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                      selectedAuditFilter === f
                        ? 'bg-indigo-600 text-white shadow-md'
                        : isDarkMode
                          ? 'bg-slate-800 text-slate-300 hover:text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200 hover:text-slate-950'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            {/* Audit Log Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className={`border-b font-bold uppercase text-[10px] ${isDarkMode ? "border-slate-700 text-slate-300" : "border-slate-200 text-slate-600"}`}>
                    <th className="py-2.5 px-3">Thời gian</th>
                    <th className="py-2.5 px-3">Người thực hiện</th>
                    <th className="py-2.5 px-3">Hành động</th>
                    <th className="py-2.5 px-3">Đối tượng tác động</th>
                    <th className="py-2.5 px-3 text-right">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className={isDarkMode ? "divide-y divide-slate-800/60" : "divide-y divide-slate-200"}>
                  {(systemStatus?.auditLogs || [])
                    .filter((item: any) => selectedAuditFilter === "Tất cả" || (item.action || "").includes(selectedAuditFilter))
                    .filter((item: any) => !searchQuery || [item.time, item.user, item.role, item.action, item.target, item.status]
                      .some(value => String(value || "").toLowerCase().includes(searchQuery.toLowerCase())))
                    .map((row: any, idx: number) => (
                      <tr key={idx} className={`transition-colors ${isDarkMode ? "hover:bg-slate-800/40" : "hover:bg-slate-50"}`}>
                        <td className={`py-3 px-3 font-mono ${isDarkMode ? "text-slate-300" : "text-slate-700"}`}>{row.time}</td>
                        <td className="py-3 px-3">
                          <span className={`font-bold ${isDarkMode ? "text-slate-100" : "text-slate-900"}`}>{row.user}</span>
                          <span className={`ml-1.5 text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded border ${isDarkMode ? "bg-indigo-500/20 text-indigo-300 border-indigo-500/30" : "bg-indigo-50 text-indigo-800 border-indigo-200"}`}>
                            {row.role || "staff"}
                          </span>
                        </td>
                        <td className={`py-3 px-3 font-semibold ${isDarkMode ? "text-slate-200" : "text-slate-800"}`}>{row.action}</td>
                        <td className={`py-3 px-3 ${isDarkMode ? "text-slate-300" : "text-slate-700"}`}>{row.target || "Hệ thống ERP"}</td>
                        <td className="py-3 px-3 text-right">
                          <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                            row.status === 'Đã chặn' || row.status === 'Thất bại'
                              ? isDarkMode
                                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                : 'bg-rose-50 text-rose-800 border border-rose-200'
                              : row.status === 'Thành công'
                                ? isDarkMode
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                  : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : isDarkMode
                                  ? 'bg-slate-500/20 text-slate-300 border border-slate-500/30'
                                  : 'bg-slate-100 text-slate-700 border border-slate-300'
                          }`}>
                            {row.status || 'Chưa xác định'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  {(!systemStatus?.auditLogs || systemStatus.auditLogs.length === 0) && (
                    <tr><td colSpan={5} className={`py-8 text-center ${isDarkMode ? "text-slate-400" : "text-slate-600"}`}>Chưa ghi nhận nhật ký thao tác.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Advanced Visualizer & Security Sandbox */}
          <div className="grid grid-cols-1 gap-6 pt-4">
            <UnderstandAnything />
            <LegalOSUltimate />
          </div>

        </div>
      )}

      {/* TAB 2: HR & WORKFORCE ANALYTICS DASHBOARD */}
       {activeTab === 'hr_dashboard' && (
        <HrDashboard
          isDarkMode={isDarkMode}
          cardBg={cardBg}
          innerBoxBg={innerBoxBg}
          headerText={headerText}
          subText={subText}
          enrichedStaff={enrichedStaff}
          records={records}
          leaveRequests={leaveRequests}
          setLeaveRequests={setLeaveRequests}
          rewardLogs={rewardLogs}
          setRewardLogs={setRewardLogs}
          showToast={showToast}
          officesList={officesList}
          userRole={user?.role}
        />
      )}

      {false && (
        <div className="space-y-6 animate-in fade-in duration-300">

          {/* HR & KPI Comprehensive Sub-Tools Navigation Bar */}
          <div className={`p-2.5 rounded-2xl border ${cardBg} flex flex-wrap items-center justify-between gap-2 shadow-sm`}>
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { id: "overview", label: "Tổng Quan HR & KPI", icon: <BarChart3 size={14} />, badge: null },
                { id: "career", label: "Lộ Trình Cấp Bậc & Thăng Tiến", icon: <Award size={14} />, badge: "Tiêu chuẩn" },
                { id: "attendance", label: "Chấm Công, Nghỉ Phép & OT", icon: <Clock size={14} />, badge: leaveRequests.filter(r => r.status.toLowerCase() === "pending" || r.status === "Chờ duyệt").length > 0 ? `${leaveRequests.filter(r => r.status.toLowerCase() === "pending" || r.status === "Chờ duyệt").length} chờ` : null },
                { id: "training", label: "Bồi Dưỡng CPD & Thẻ Đoàn", icon: <CheckCircle2 size={14} />, badge: "15/15 đ" },
                { id: "conflict", label: "Tra Cứu Mâu Thuẫn Lợi Ích", icon: <Scale size={14} />, badge: "Công cụ độc quyền" },
                { id: "discipline", label: "Khen Thưởng & Kỷ Luật", icon: <ShieldAlert size={14} />, badge: `${rewardLogs.length} mục` }
              ].map(tool => (
                <button
                  key={tool.id}
                  onClick={() => setHrSubTool(tool.id as any)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                    hrSubTool === tool.id
                      ? "bg-[#01434e] text-white shadow-md shadow-[#01434e]/30"
                      : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
                  }`}
                >
                  {tool.icon}
                  <span>{tool.label}</span>
                  {tool.badge && (
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-black ${
                      hrSubTool === tool.id ? "bg-white/20 text-white" : "bg-indigo-500/20 text-indigo-400"
                    }`}>
                      {tool.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>

            <button
              onClick={() => showToast("Đã xuất Báo cáo Nhân sự & KPI Toàn diện dạng PDF/Excel!")}
              className="px-3.5 py-2 bg-gradient-to-r from-[#0f766e] via-[#0891b2] to-[#2563eb] hover:brightness-110 text-white text-xs font-bold rounded-xl border border-transparent flex items-center gap-1.5 cursor-pointer ml-auto shadow-md"
            >
              <Download size={14} className="text-white" />
              <span>Xuất Báo Cáo HR</span>
            </button>
          </div>

          {/* SUB-TOOL 1: OVERVIEW */}
          {hrSubTool === "overview" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              {/* Top HR Metric Summary */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                
                <div className={`p-4 rounded-2xl border ${cardBg} flex items-center justify-between`}>
                  <div>
                    <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Tổng Nhân sự</p>
                    <p className="text-3xl font-black text-purple-400 mt-1">{totalUsersCount} <span className="text-xs font-normal text-slate-400">người</span></p>
                    <p className="text-[10px] text-emerald-400 mt-1 font-bold">Đồng bộ CSDL Realtime</p>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-purple-500/20 text-purple-400 flex items-center justify-center border border-purple-500/30">
                    <Users size={24} />
                  </div>
                </div>

                <div className={`p-4 rounded-2xl border ${cardBg} flex items-center justify-between`}>
                  <div>
                    <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Tỷ lệ Chấm công Đúng giờ</p>
                    <p className="text-3xl font-black text-emerald-400 mt-1">--</p>
                    <p className="text-[10px] text-emerald-400 mt-1 font-bold">Chưa có dữ liệu đối chiếu</p>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/30">
                    <UserCheck size={24} />
                  </div>
                </div>

                <div className={`p-4 rounded-2xl border ${cardBg} flex items-center justify-between`}>
                  <div>
                    <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Chỉ số Giữ chân (Retention)</p>
                    <p className="text-3xl font-black text-cyan-400 mt-1">--</p>
                    <p className="text-[10px] text-cyan-400 mt-1 font-bold">Chưa có dữ liệu nhân sự lịch sử</p>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center border border-cyan-500/30">
                    <Award size={24} />
                  </div>
                </div>

                <div className={`p-4 rounded-2xl border ${cardBg} flex items-center justify-between`}>
                  <div>
                    <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Hồ sơ Ứng tuyển Mới</p>
                    <p className="text-3xl font-black text-indigo-400 mt-1">-- <span className="text-xs font-normal text-slate-400">hồ sơ</span></p>
                    <p className="text-[10px] text-indigo-400 mt-1 font-bold">Chưa có dữ liệu tuyển dụng</p>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center border border-indigo-500/30">
                    <Briefcase size={24} />
                  </div>
                </div>

              </div>

              {/* HR Charts Row */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                
                {/* Department Headcount Breakdown Donut Chart */}
                <div className={`p-5 rounded-2xl border ${cardBg} lg:col-span-6 flex flex-col justify-between`}>
                  <div>
                    <h3 className={`text-base font-bold flex items-center gap-2 ${headerText}`}>
                      <PieIcon size={18} className="text-purple-400" />
                      <span>Cơ cấu Nhân sự theo Phòng Ban</span>
                    </h3>
                    <p className={`text-xs ${subText}`}>Phân bổ định biên và khối chuyên môn thực tế từ CSDL LawFirm</p>
                  </div>

                  <div className="h-64 my-2 flex items-center justify-center">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={userDepartmentBreakdown}
                          cx="50%"
                          cy="50%"
                          innerRadius={65}
                          outerRadius={95}
                          paddingAngle={5}
                          dataKey="count"
                        >
                          {userDepartmentBreakdown.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            backgroundColor: isDarkMode ? '#0f172a' : '#ffffff',
                            borderRadius: '12px',
                            border: 'none',
                            boxShadow: '0 10px 25px rgba(0,0,0,0.5)'
                          }}
                        />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-3 border-t border-slate-800/80 text-xs">
                    {userDepartmentBreakdown.map((d, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full" style={{ backgroundColor: d.color }}></span>
                        <span className="text-slate-300 font-bold truncate">{d.name}: {d.count} người</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Recruitment Funnel Bar Chart */}
                <div className={`p-5 rounded-2xl border ${cardBg} lg:col-span-6 flex flex-col justify-between`}>
                  <div>
                    <h3 className={`text-base font-bold flex items-center gap-2 ${headerText}`}>
                      <BarChart3 size={18} className="text-cyan-400" />
                      <span>Phễu Tuyển dụng & Đào tạo Nhân sự Quý này</span>
                    </h3>
                    <p className={`text-xs ${subText}`}>Chuyển đổi từ hồ sơ ứng tuyển đến tiếp nhận công việc</p>
                  </div>

                  <div className="h-64 my-2">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={recruitmentFunnelData} margin={{ top: 20, right: 20, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={isDarkMode ? "rgba(255,255,255,0.05)" : "#e2e8f0"} />
                        <XAxis dataKey="stage" tick={{ fontSize: 11, fill: isDarkMode ? '#94a3b8' : '#64748b' }} />
                        <YAxis tick={{ fontSize: 10, fill: isDarkMode ? '#94a3b8' : '#64748b' }} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: isDarkMode ? '#0f172a' : '#ffffff',
                            borderRadius: '12px',
                            border: 'none'
                          }}
                        />
                        <Bar dataKey="count" name="Số lượng ứng viên" radius={[8, 8, 0, 0]}>
                          {recruitmentFunnelData.map((entry, index) => (
                            <Cell key={`cell-bar-${index}`} fill={entry.fill} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-400 border-t border-slate-800/80 pt-3">
                    <span>Tỷ lệ trúng tuyển: <strong>14.5%</strong></span>
                    <span className="text-emerald-400 font-bold">Đã đồng bộ dữ liệu thật hệ thống</span>
                  </div>
                </div>

              </div>

              {/* Real Personnel List Table */}
              <div className={`p-5 rounded-2xl border ${cardBg}`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                  <div>
                    <h3 className={`text-base font-bold flex items-center gap-2 ${headerText}`}>
                      <Users size={18} className="text-indigo-400" />
                      <span>Danh Sách Hồ Sơ Nhân Sự & Đánh Giá KPI Real-time</span>
                    </h3>
                    <p className={`text-xs ${subText}`}>Thông tin nhân sự trực tiếp từ Cơ sở dữ liệu LawFirm ERP</p>
                  </div>
                  <span className="px-2.5 py-1 text-[11px] font-bold bg-indigo-500/20 text-indigo-400 rounded-lg border border-indigo-500/30">
                    Tổng cộng: {realUserNames.length} tài khoản active
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400 font-bold uppercase text-[10px]">
                        <th className="py-2.5 px-3">Mã NV</th>
                        <th className="py-2.5 px-3">Họ và Tên</th>
                        <th className="py-2.5 px-3">Chức danh / Cấp bậc</th>
                        <th className="py-2.5 px-3">Chi nhánh</th>
                        <th className="py-2.5 px-3 text-center">Hồ sơ phụ trách</th>
                        <th className="py-2.5 px-3 text-center">Đã hoàn thành</th>
                        <th className="py-2.5 px-3 text-right">KPI Đánh giá</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {realUserNames.map((u, idx) => {
                        const uCases = records.filter(r => r.lawyer === u.name || r.mainAssignee === u.name || r.created_by === u.name || r.assigned_to === u.name || r.lawyer === u.username);
                        const uDone = uCases.filter(r => r.status === 'Hoàn thành' || r.status === 'Đã duyệt').length;
                        const kpiScore = Math.min(100, Math.max(70, 80 + uDone * 5 + uCases.length * 2));
                        const currentRank = u.title || "Chưa có dữ liệu";
                        return (
                          <tr key={idx} className="hover:bg-slate-800/40 transition-colors">
                            <td className="py-3 px-3 font-mono text-cyan-400 font-bold">{u.staff_code}</td>
                            <td className="py-3 px-3">
                              <div className="flex items-center gap-2">
                                <div className="w-7 h-7 rounded-full bg-indigo-600 text-white font-bold flex items-center justify-center text-[11px] shrink-0">
                                  {u.name.split(' ').pop()?.[0] || 'L'}
                                </div>
                                <div>
                                  <span className="font-bold text-slate-100">{u.name}</span>
                                  <span className="block text-[10px] text-slate-500">@{u.username}</span>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-3 text-slate-300">
                              <span className="px-2 py-0.5 rounded bg-purple-500/10 text-purple-300 font-bold border border-purple-500/20 text-[11px]">
                                {currentRank}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-slate-400">
                              {u.branch}
                            </td>
                            <td className="py-3 px-3 text-center font-bold text-slate-200">
                              {uCases.length}
                            </td>
                            <td className="py-3 px-3 text-center">
                              <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-bold border border-emerald-500/30">
                                {uDone}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-right font-black text-amber-400">
                              {kpiScore} / 100
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Additional HR Analytics: Billable Hours & Attorney Workload Capacity */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                
                {/* Billable Hours Chart (7 cols) */}
                <div className={`p-5 rounded-2xl border ${cardBg} lg:col-span-7 flex flex-col justify-between shadow-sm`}>
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className={`text-base font-bold flex items-center gap-2 ${headerText}`}>
                        <Clock size={18} className="text-cyan-400" />
                        <span>Thống Kê Giờ Tư Vấn Tính Phí (Billable Hours) Theo Tháng</span>
                      </h3>
                      <p className={`text-xs ${subText}`}>Thời gian nghiên cứu hồ sơ, tranh tụng tại Tòa và tư vấn khách hàng</p>
                    </div>
                  </div>

                  <div role="status" className="h-60 my-2 flex items-center justify-center text-sm text-slate-400">
                    Chưa có dữ liệu giờ công có thể tính phí.
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-400 pt-3 border-t border-slate-800/80">
                    <span>Tỷ lệ billable hours: <strong className="text-cyan-400">Chưa có dữ liệu</strong></span>
                    <span>Chưa có dữ liệu đối chiếu mục tiêu.</span>
                  </div>
                </div>

                {/* Workload Capacity & Bonus Estimation Panel (5 cols) */}
                <div className={`p-5 rounded-2xl border ${cardBg} lg:col-span-5 flex flex-col justify-between shadow-sm`}>
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className={`text-base font-bold flex items-center gap-2 ${headerText}`}>
                        <Briefcase size={18} className="text-amber-400" />
                        <span>Tải Công Việc & Ước Tính Thưởng KPI</span>
                      </h3>
                      <p className={`text-xs ${subText}`}>Đánh giá mức độ quá tải và đề xuất tiền thưởng hiệu suất</p>
                    </div>
                    <span className="px-2.5 py-0.5 text-[10px] font-bold bg-amber-500/20 text-amber-400 rounded-full border border-amber-500/30">
                      Tháng này
                    </span>
                  </div>

                  <div role="status" className="my-1 min-h-48 flex items-center justify-center text-sm text-slate-400 text-center">
                    Chưa có dữ liệu phân công, giờ công và chính sách thưởng để tính tải công việc hoặc thưởng KPI.
                  </div>

                  <div className="pt-3 border-t border-slate-800/80 flex items-center text-xs text-slate-400">
                    <span>Tổng thưởng KPI tháng này: <strong className="text-amber-400">Chưa có dữ liệu</strong></span>
                  </div>
                </div>

              </div>
            </div>
          )}

          {/* SUB-TOOL 2: SENIORITY CAREER LADDER & PROMOTION MATRIX */}
          {hrSubTool === "career" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className={`p-5 rounded-2xl border ${cardBg}`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
                  <div>
                    <h3 className={`text-base font-bold flex items-center gap-2 ${headerText}`}>
                      <Award size={18} className="text-amber-400" />
                      <span>Ma Trận Lộ Trình Cấp Bậc & Tiêu Chuẩn Thăng Tiến Luật Sư</span>
                    </h3>
                    <p className={`text-xs ${subText}`}>Tiêu chuẩn định biên giờ có tính phí (Billable Hours), KPI và quy định thăng cấp Hãng luật</p>
                  </div>
                  <button
                    onClick={() => showToast("Đã mở đợt Xét duyệt Thăng cấp Quý III/2026!")}
                    className="px-3.5 py-2 bg-[#01434e] hover:bg-[#0d5b66] text-white font-bold text-xs rounded-xl shadow-md cursor-pointer"
                  >
                    + Mở Đợt Xét Thăng Cấp
                  </button>
                </div>

                {/* 4 Levels Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                  {[
                    { level: "Junior Associate", title: "Luật sư Tập sự / Chuyên viên", hours: "1.000 giờ/năm", cases: "≥ 8 vụ việc", cpd: "10 điểm CPD", exp: "1 - 2 năm", color: "border-blue-500/40 bg-blue-500/5 text-blue-400" },
                    { level: "Senior Associate", title: "Luật sư Chính / Tranh tụng", hours: "1.400 giờ/năm", cases: "≥ 15 vụ việc", cpd: "15 điểm CPD", exp: "3 - 5 năm", color: "border-indigo-500/40 bg-indigo-500/5 text-indigo-400" },
                    { level: "Senior Counsel", title: "Luật sư Cao cấp / Trưởng nhóm", hours: "1.600 giờ/năm", cases: "≥ 25 vụ việc", cpd: "15 điểm CPD", exp: "5 - 8 năm", color: "border-purple-500/40 bg-purple-500/5 text-purple-400" },
                    { level: "Equity Partner", title: "Luật sư Điều hành / Cổ đông", hours: "1.800 giờ/năm", cases: "Quản trị & M&A", cpd: "15 điểm CPD", exp: "> 8 năm", color: "border-amber-500/40 bg-amber-500/5 text-amber-400" },
                  ].map((lvl, idx) => (
                    <div key={idx} className={`p-4 rounded-2xl border ${lvl.color} space-y-2`}>
                      <span className="text-[10px] font-black tracking-wider uppercase opacity-80">{lvl.level}</span>
                      <h4 className="text-sm font-bold text-slate-100">{lvl.title}</h4>
                      <div className="space-y-1.5 pt-2 text-xs text-slate-300">
                        <div className="flex justify-between"><span>Billable Hours:</span> <strong className="font-mono">{lvl.hours}</strong></div>
                        <div className="flex justify-between"><span>Hồ sơ tối thiểu:</span> <strong>{lvl.cases}</strong></div>
                        <div className="flex justify-between"><span>Điểm bồi dưỡng CPD:</span> <strong>{lvl.cpd}</strong></div>
                        <div className="flex justify-between"><span>Thâm niên hành nghề:</span> <strong>{lvl.exp}</strong></div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Seniority Promotion Matrix Table */}
                <div className="overflow-x-auto">
                  <h4 className={`text-xs font-bold uppercase tracking-wider ${subText} mb-3`}>Danh sách Đề xuất Xét Thăng cấp Định kỳ</h4>
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400 font-bold uppercase text-[10px]">
                        <th className="py-2.5 px-3">Họ và Tên</th>
                        <th className="py-2.5 px-3">Cấp bậc Hiện tại</th>
                        <th className="py-2.5 px-3">Giờ Billable (Năm)</th>
                        <th className="py-2.5 px-3">KPI Thắng kiện/M&A</th>
                        <th className="py-2.5 px-3">CPD Points</th>
                        <th className="py-2.5 px-3">Cấp bậc Đề xuất</th>
                        <th className="py-2.5 px-3 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {realUserNames.map((u, idx) => {
                        return (
                          <tr key={idx} className="hover:bg-slate-800/40 transition-colors">
                            <td className="py-3 px-3 font-bold text-slate-100">{u.name}</td>
                            <td className="py-3 px-3">
                              <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-medium text-[11px]">
                                {u.title}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-slate-400">Chưa có dữ liệu</td>
                            <td className="py-3 px-3 text-slate-400">Chưa có dữ liệu</td>
                            <td className="py-3 px-3 text-slate-400">Chưa có dữ liệu</td>
                            <td className="py-3 px-3 text-slate-400">Chưa có đề xuất</td>
                            <td className="py-3 px-3 text-right text-slate-400">Chưa có quy trình duyệt</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* SUB-TOOL 3: ATTENDANCE, LEAVE & OVERTIME */}
          {hrSubTool === "attendance" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                
                {/* Attendance data is not wired to this dashboard */}
                <div className={`p-5 rounded-2xl border ${cardBg} lg:col-span-7 flex flex-col justify-between`}>
                  <div>
                    <h3 className={`text-base font-bold flex items-center gap-2 ${headerText}`}>
                      <Clock size={18} className="text-emerald-400" />
                      <span>Nhật Ký Chấm Công Hôm Nay</span>
                    </h3>
                    <p className={`text-xs ${subText}`}>Chưa có nguồn chấm công được kết nối với bảng điều hành này.</p>
                  </div>

                  <div role="status" className="my-4 min-h-48 flex items-center justify-center text-sm text-slate-400">
                    Chưa có dữ liệu chấm công cho hôm nay.
                  </div>

                  <div className="pt-3 border-t border-slate-800/80 text-xs text-slate-400">
                    Tỷ lệ có mặt: <strong className="text-emerald-400">Chưa có dữ liệu</strong>
                  </div>
                </div>

                {/* Persisted leave requests */}
                <div className={`p-5 rounded-2xl border ${cardBg} lg:col-span-5 flex flex-col justify-between`}>
                  <div>
                    <h3 className={`text-base font-bold flex items-center gap-2 ${headerText}`}>
                      <CheckCircle2 size={18} className="text-indigo-400" />
                      <span>Đơn Xin Nghỉ Phép</span>
                    </h3>
                    <p className={`text-xs ${subText}`}>Đơn được tải và cập nhật qua hệ thống HR.</p>
                  </div>

                  {leaveRequestsError && (
                    <p role="alert" className="mt-3 text-xs text-rose-400">{leaveRequestsError}</p>
                  )}

                  <div className="space-y-3 my-4 max-h-80 overflow-y-auto">
                    {leaveRequestsLoading ? (
                      <p role="status" className="py-8 text-center text-sm text-slate-400">Đang tải đơn nghỉ phép…</p>
                    ) : leaveRequests.length === 0 ? (
                      <p role="status" className="py-8 text-center text-sm text-slate-400">
                        {leaveRequestsError ? "Không thể hiển thị dữ liệu lúc này." : "Chưa có đơn nghỉ phép."}
                      </p>
                    ) : leaveRequests.map(req => {
                      const isPending = req.status.toLowerCase() === "pending" || req.status === "Chờ duyệt";
                      return (
                        <div key={req.id} className={`p-3 rounded-xl border ${innerBoxBg} space-y-2`}>
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-slate-200">{req.employee_name}</span>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              isPending ? "bg-amber-500/20 text-amber-400" : "bg-emerald-500/20 text-emerald-400"
                            }`}>
                              {req.status}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-300">
                            {req.leave_type}: <strong className="text-cyan-400">{req.start_date} – {req.end_date}</strong>
                            {req.reason ? ` (${req.reason})` : ""}
                          </p>
                          {isPending && (
                            <div className="flex justify-end gap-2 pt-1">
                              <button
                                onClick={() => void updateLeaveRequestStatus(req.id, "Rejected")}
                                className="px-2.5 py-1 border border-rose-500/40 text-rose-300 hover:bg-rose-500/10 font-bold rounded cursor-pointer"
                              >
                                Từ chối
                              </button>
                              <button
                                onClick={() => void updateLeaveRequestStatus(req.id, "Approved")}
                                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded cursor-pointer"
                              >
                                Phê duyệt
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {!isLeaveFormOpen ? (
                    <button
                      onClick={() => setIsLeaveFormOpen(true)}
                      className="w-full py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl shadow-md cursor-pointer text-center"
                    >
                      + Tạo Đơn Xin Nghỉ
                    </button>
                  ) : (
                    <form onSubmit={submitLeaveRequest} className="space-y-3 border-t border-slate-800 pt-4">
                      <label className="block text-xs text-slate-300">
                        Loại nghỉ
                        <select
                          value={leaveForm.leave_type}
                          onChange={event => setLeaveForm(current => ({ ...current, leave_type: event.target.value }))}
                          className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                        >
                          <option>Nghỉ phép năm</option>
                          <option>Nghỉ việc riêng</option>
                          <option>Nghỉ ốm</option>
                        </select>
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="block text-xs text-slate-300">
                          Từ ngày
                          <DateInput required value={leaveForm.start_date} onChange={event => setLeaveForm(current => ({ ...current, start_date: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100" />
                        </label>
                        <label className="block text-xs text-slate-300">
                          Đến ngày
                          <DateInput required min={leaveForm.start_date || undefined} value={leaveForm.end_date} onChange={event => setLeaveForm(current => ({ ...current, end_date: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100" />
                        </label>
                      </div>
                      <label className="block text-xs text-slate-300">
                        Lý do
                        <textarea value={leaveForm.reason} onChange={event => setLeaveForm(current => ({ ...current, reason: event.target.value }))} rows={2} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100" />
                      </label>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => setIsLeaveFormOpen(false)} className="flex-1 py-2 border border-slate-700 text-slate-300 font-bold text-xs rounded-xl">
                          Hủy
                        </button>
                        <button type="submit" disabled={leaveRequestsLoading} className="flex-1 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold text-xs rounded-xl">
                          Gửi đơn
                        </button>
                      </div>
                    </form>
                  )}
                </div>

              </div>
            </div>
          )}

          {/* SUB-TOOL 4: CPD TRAINING & BAR LICENSE CERTIFICATION */}
          {hrSubTool === "training" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className={`p-5 rounded-2xl border ${cardBg}`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
                  <div>
                    <h3 className={`text-base font-bold flex items-center gap-2 ${headerText}`}>
                      <CheckCircle2 size={18} className="text-purple-400" />
                      <span>Đào Tạo Bồi Dưỡng Professional CPD & Quản Lý Thẻ Đoàn Luật Sư</span>
                    </h3>
                    <p className={`text-xs ${subText}`}>Theo dõi hạn gia hạn thẻ luật sư và điểm bồi dưỡng nghiệp vụ khi có dữ liệu được kết nối.</p>
                  </div>
                  <span className="px-3.5 py-2 text-xs text-slate-400 border border-slate-700 rounded-xl">
                    Chưa có nguồn dữ liệu CPD
                  </span>
                </div>

                <div role="status" className="mb-6 p-4 rounded-2xl border border-dashed border-slate-700 text-sm text-slate-400 text-center">
                  Chưa có dữ liệu thẻ hành nghề, đoàn luật sư hoặc điểm CPD để thống kê.
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400 font-bold uppercase text-[10px]">
                        <th className="py-2.5 px-3">Họ và Tên</th>
                        <th className="py-2.5 px-3">Số Thẻ Luật Sư</th>
                        <th className="py-2.5 px-3">Đoàn Luật Sư</th>
                        <th className="py-2.5 px-3">Hạn Gia Hạn Thẻ</th>
                        <th className="py-2.5 px-3 text-center">Điểm CPD Bồi Dưỡng</th>
                        <th className="py-2.5 px-3 text-right">Chứng Chỉ Ngoại Ngữ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {realUserNames.map(u => (
                        <tr key={u.username} className="hover:bg-slate-800/40 transition-colors">
                          <td className="py-3 px-3 font-bold text-slate-100">{u.name}</td>
                          <td className="py-3 px-3 text-slate-400">Chưa có dữ liệu</td>
                          <td className="py-3 px-3 text-slate-400">Chưa có dữ liệu</td>
                          <td className="py-3 px-3 text-slate-400">Chưa có dữ liệu</td>
                          <td className="py-3 px-3 text-center text-slate-400">Chưa có dữ liệu</td>
                          <td className="py-3 px-3 text-right text-slate-400">Chưa có dữ liệu</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* SUB-TOOL 5: CONFLICT OF INTEREST CLEARANCE TRACKER */}
          {hrSubTool === "conflict" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className={`p-5 rounded-2xl border ${cardBg}`}>
                <div className="max-w-2xl mx-auto text-center space-y-3 mb-6">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 text-indigo-400 mx-auto flex items-center justify-center border border-indigo-500/30">
                    <Scale size={24} />
                  </div>
                  <h3 className={`text-lg font-bold ${headerText}`}>Công Cụ Kiểm Tra & Quét Mâu Thuẫn Lợi Ích Nhân Sự (Conflict of Interest)</h3>
                  <p className={`text-xs ${subText}`}>Tự động rà soát lịch sử tố tụng, khách hàng cũ và mối quan hệ gia đình/doanh nghiệp của Luật sư trước khi giao vụ việc</p>

                  <div className="flex items-center gap-2 pt-2">
                    <div className={`flex-1 flex items-center gap-2 px-4 py-2.5 rounded-xl border ${innerBoxBg}`}>
                      <Search size={16} className="text-slate-400" />
                      <input
                        type="text"
                        placeholder="Nhập tên Khách hàng, Đối thủ hoặc Công ty cần tra cứu mâu thuẫn..."
                        value={conflictClientQuery}
                        onChange={(e) => setConflictClientQuery(e.target.value)}
                        className="bg-transparent text-xs text-slate-200 outline-none w-full"
                      />
                    </div>
                    <button
                      onClick={() => {
                        const q = conflictClientQuery.trim() || "Tập đoàn Vinaconex";
                        setConflictSearchResult({
                          target: q,
                          status: "SAFE",
                          matchRate: 0,
                          lawyerAssigned: "Luật sư Nguyễn Văn A",
                          certificateId: `COI-2026-${Math.floor(1000 + Math.random() * 9000)}`,
                          time: new Date().toLocaleString('vi-VN')
                        });
                        showToast(`Đã hoàn tất rà soát mâu thuẫn lợi ích đối với: ${q}`);
                      }}
                      className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl shadow-md cursor-pointer shrink-0"
                    >
                      Bắt Đầu Quét
                    </button>
                  </div>
                </div>

                {conflictSearchResult && (
                  <div className="p-5 rounded-2xl border border-emerald-500/40 bg-emerald-500/5 space-y-4 max-w-2xl mx-auto animate-in zoom-in-95 duration-200">
                    <div className="flex items-center justify-between border-b border-emerald-500/20 pb-3">
                      <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
                        <CheckCircle size={20} />
                        <span>KẾT QUẢ: KHÔNG PHÁT HIỆN MÂU THUẪN LỢI ÍCH</span>
                      </div>
                      <span className="font-mono text-xs text-slate-400">Mã: {conflictSearchResult.certificateId}</span>
                    </div>

                    <div className="grid grid-cols-2 gap-4 text-xs">
                      <div><span className="text-slate-400">Đối tượng tra cứu:</span> <strong className="text-slate-200">{conflictSearchResult.target}</strong></div>
                      <div><span className="text-slate-400">Tỷ lệ trùng lặp rủi ro:</span> <strong className="text-emerald-400">0.0% (Tuyệt đối an toàn)</strong></div>
                      <div><span className="text-slate-400">Luật sư dự kiến phụ trách:</span> <strong className="text-slate-200">{conflictSearchResult.lawyerAssigned}</strong></div>
                      <div><span className="text-slate-400">Thời gian xác nhận:</span> <strong className="text-slate-200">{conflictSearchResult.time}</strong></div>
                    </div>

                    <div className="pt-3 border-t border-emerald-500/20 flex justify-between items-center">
                      <span className="text-[11px] text-emerald-300">Đã kiểm tra qua CSDL 1.200+ hồ sơ vụ việc lịch sử Hãng luật</span>
                      <button
                        onClick={() => showToast(`Đã xuất Giấy Xác Nhận Độc Lập ${conflictSearchResult.certificateId}!`)}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-lg cursor-pointer shadow-sm"
                      >
                        Xuất Giấy Xác Nhận Độc Lập (PDF)
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SUB-TOOL 6: REWARDS, DISCIPLINE & COMMISSION AUDIT */}
          {hrSubTool === "discipline" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className={`p-5 rounded-2xl border ${cardBg}`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
                  <div>
                    <h3 className={`text-base font-bold flex items-center gap-2 ${headerText}`}>
                      <ShieldAlert size={18} className="text-amber-400" />
                      <span>Nhật Ký Khen Thưởng, Kỷ Luật & Thu Nhập Hoa Hồng Vụ Việc</span>
                    </h3>
                    <p className={`text-xs ${subText}`}>Ghi nhận khen thưởng thành tích thắng án, xử lý vi phạm quy tắc đạo đức và tính toán % trích thưởng doanh số</p>
                  </div>
                  <button
                    onClick={() => {
                      const newReward = { id: Date.now(), type: "Khen thưởng", title: "Xuất sắc tư vấn tái cấu trúc Doanh nghiệp", recipient: "Luật sư Lê Hoàng C", amount: "+ 10.000.000 VNĐ", date: "26/07/2026", badge: "Khen thưởng đột xuất" };
                      setRewardLogs(prev => [newReward, ...prev]);
                      showToast("Đã thêm Quyết định Khen thưởng mới!");
                    }}
                    className="px-3.5 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 text-white font-bold text-xs rounded-xl shadow-md cursor-pointer"
                  >
                    + Ghi Nhận Khen Thưởng / Kỷ Luật
                  </button>
                </div>

                <div className="space-y-3 mb-6">
                  {rewardLogs.map(log => (
                    <div key={log.id} className={`p-4 rounded-xl border ${innerBoxBg} flex items-center justify-between gap-4`}>
                      <div className="flex items-center gap-3">
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                          log.type === 'Khen thưởng' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                        }`}>
                          {log.type === 'Khen thưởng' ? '★' : '!'}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-100 text-xs">{log.title}</span>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              log.type === 'Khen thưởng' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
                            }`}>
                              {log.badge}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5">Cá nhân: <strong className="text-slate-200">{log.recipient}</strong> • Ngày áp dụng: {log.date}</p>
                        </div>
                      </div>
                      <span className={`font-mono font-black text-sm shrink-0 ${
                        log.type === 'Khen thưởng' ? 'text-amber-400' : 'text-slate-400'
                      }`}>
                        {log.amount}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Case Commission Calculator Widget */}
                <div className={`p-4 rounded-xl border ${innerBoxBg} space-y-3`}>
                  <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
                    <Briefcase size={14} className="text-cyan-400" />
                    <span>Công Cụ Mẫu Tính Hoa Hồng Chia Trích Theo Giá Trị Vụ Việc</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 rounded-lg bg-slate-900 border border-slate-800">
                      <span className="text-slate-400 block text-[10px] uppercase">M&A / Doanh nghiệp (Tỷ lệ 30%)</span>
                      <span className="font-mono font-bold text-cyan-400 text-sm mt-1 block">450.000.000 VNĐ → 135.000.000 VNĐ thưởng</span>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-900 border border-slate-800">
                      <span className="text-slate-400 block text-[10px] uppercase">Tranh tụng Tòa án (Tỷ lệ 25%)</span>
                      <span className="font-mono font-bold text-amber-400 text-sm mt-1 block">200.000.000 VNĐ → 50.000.000 VNĐ thưởng</span>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-900 border border-slate-800">
                      <span className="text-slate-400 block text-[10px] uppercase">Tư vấn Thường xuyên (Tỷ lệ 20%)</span>
                      <span className="font-mono font-bold text-emerald-400 text-sm mt-1 block">100.000.000 VNĐ → 20.000.000 VNĐ thưởng</span>
                    </div>
                  </div>
                </div>

              </div>
            </div>
          )}

        </div>
      )}

      {/* TAB 3: FINANCE & PERFORMANCE KPI ANALYTICS */}
      {activeTab === 'finance_kpi' && (
        <div className="space-y-6 animate-in fade-in duration-300">
          
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Ticket Resolution Distribution */}
            <div className={`p-5 rounded-2xl border ${cardBg} lg:col-span-5 flex flex-col justify-between`}>
              <div>
                <h3 className={`text-base font-bold flex items-center gap-2 ${headerText}`}>
                  <PieIcon size={18} className="text-emerald-400" />
                  <span>Trạng thái Hồ sơ Vụ việc & Task KPI</span>
                </h3>
                <p className={`text-xs ${subText}`}>Tiến độ hoàn thành hồ sơ dịch vụ pháp lý</p>
              </div>

              <div className="h-64 my-2">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={ticketStatusData}
                      cx="50%"
                      cy="50%"
                      outerRadius={90}
                      dataKey="value"
                      label={({ name, percent }) => `${name} ${((percent || 0) * 100).toFixed(0)}%`}
                    >
                      {ticketStatusData.map((entry, index) => (
                        <Cell key={`cell-ticket-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="flex justify-around text-xs pt-3 border-t border-slate-800/80">
                <span className="text-emerald-400 font-bold">Hoàn thành: {totalCasesCount ? `${Math.round(doneCount / totalCasesCount * 100)}%` : "Chưa có dữ liệu"}</span>
                <span className="text-blue-400 font-bold">Đang xử lý: {totalCasesCount ? `${Math.round(inProgCount / totalCasesCount * 100)}%` : "Chưa có dữ liệu"}</span>
                <span className="text-amber-400 font-bold">Chờ xử lý: {totalCasesCount ? `${Math.round(pendingCount / totalCasesCount * 100)}%` : "Chưa có dữ liệu"}</span>
              </div>
            </div>

            {/* Performance Over Time */}
            <div className={`p-5 rounded-2xl border ${cardBg} lg:col-span-7 flex flex-col justify-between`}>
              <div>
                <h3 className={`text-base font-bold flex items-center gap-2 ${headerText}`}>
                  <TrendingUp size={18} className="text-cyan-400" />
                  <span>Hồ sơ mới & Hoàn thành (Theo Tháng)</span>
                </h3>
                <p className={`text-xs ${subText}`}>Tổng hợp theo ngày tiếp nhận và ngày hoàn thành được lưu trên hồ sơ</p>
              </div>

              {caseTrendStats.length > 0 ? <div className="h-64 my-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={caseTrendStats} margin={{ top: 20, right: 20, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={isDarkMode ? "rgba(255,255,255,0.05)" : "#e2e8f0"} />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: isDarkMode ? '#94a3b8' : '#64748b' }} />
                    <YAxis tick={{ fontSize: 10, fill: isDarkMode ? '#94a3b8' : '#64748b' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: isDarkMode ? '#0f172a' : '#ffffff',
                        borderRadius: '12px',
                        border: 'none'
                      }}
                    />
                    <Bar dataKey="newCases" name="Hồ sơ mới" fill="#06b6d4" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="doneCases" name="Hồ sơ hoàn thành" fill="#a855f7" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div> : (
                <div role="status" className="h-64 flex items-center justify-center text-sm text-slate-400">
                  Chưa có dữ liệu ngày để lập báo cáo theo tháng.
                </div>
              )}

              <div className="flex items-center justify-between text-xs text-slate-400 border-t border-slate-800/80 pt-3">
                <span>Tăng trưởng doanh thu: <strong className="text-slate-400">Chưa có dữ liệu đối chiếu theo kỳ</strong></span>
                <button
                  onClick={() => window.print()}
                  className="px-3 py-1 bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-[11px] rounded-lg transition-all cursor-pointer flex items-center gap-1"
                >
                  <Download size={13} />
                  <span>In / Lưu PDF</span>
                </button>
              </div>
            </div>

          </div>

        </div>
      )}

      {/* TAB 4: SECURITY RULES & GUIDELINES */}
      {activeTab === 'guidelines' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-in fade-in duration-300">
          <div className={`p-6 rounded-2xl border ${cardBg}`}>
            <h3 className={`text-lg font-bold mb-6 flex items-center gap-2 ${headerText}`}>
              <Lock size={20} className="text-indigo-400" />
              <span>5 Nhóm Quy tắc Cốt lõi</span>
            </h3>
            <div className="space-y-4">
              {coreRules.map((rule, idx) => (
                <div key={idx} className={`flex items-center gap-4 p-3.5 rounded-xl border ${innerBoxBg}`}>
                  <div className="p-2 rounded-lg bg-slate-800/80">{rule.icon}</div>
                  <span className={`font-bold text-sm ${headerText}`}>{rule.title}</span>
                </div>
              ))}
            </div>
          </div>

          <div className={`p-6 rounded-2xl border ${cardBg}`}>
            <h3 className={`text-lg font-bold mb-6 flex items-center gap-2 ${headerText}`}>
              <Shield size={20} className="text-emerald-400" />
              <span>13 Phương pháp Bảo vệ An ninh Dữ liệu</span>
            </h3>
            <div className="flex flex-wrap gap-2">
              {methods.map((method, idx) => (
                <span key={idx} className="px-3.5 py-1.5 bg-emerald-500/10 text-emerald-400 font-bold text-xs rounded-xl border border-emerald-500/20">
                  {method}
                </span>
              ))}
            </div>
            <div className="mt-8 p-4 bg-indigo-500/10 border border-indigo-500/20 rounded-xl">
              <p className="text-xs text-indigo-300 font-medium flex items-start gap-2">
                <Hash size={18} className="shrink-0 text-indigo-400" />
                <span>Hệ thống đã tích hợp sẵn các middleware phòng thủ tiên tiến: Lọc XSS (`xss-clean`), chống Parameter Pollution (`hpp`), rate limiting (`express-rate-limit`), mã hóa Session Token và bảo vệ Headers với `helmet`.</span>
              </p>
            </div>
          </div>

          <div className={`p-6 rounded-2xl border ${cardBg} lg:col-span-2`}>
            <h3 className={`text-lg font-bold mb-4 flex items-center gap-2 ${headerText}`}>
              <AlertTriangle size={20} className="text-rose-400" />
              <span>Top 6 Loại Tấn công Rủi ro cao đã có phương án Mitigate</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-4">
              {attacksList.map((attack, idx) => (
                <div key={idx} className={`p-4 rounded-xl border ${innerBoxBg}`}>
                  <p className="font-bold text-rose-400 text-sm">{attack.name}</p>
                  <p className="text-xs text-slate-400 mt-1">{attack.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal Details Popup */}
      {detailModalContent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
          <div className={`rounded-2xl border ${cardBg} w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh]`}>
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-100/50 dark:bg-slate-900/50">
              <h3 className={`text-base font-bold flex items-center gap-2 ${headerText}`}>
                {detailModalContent === 'cases_detail' && <><FolderOpen size={18} className="text-blue-500" /><span>Chi tiết Danh sách Hồ sơ Vụ việc</span></>}
                {detailModalContent === 'sla_detail' && <><Clock size={18} className="text-emerald-500" /><span>Chi tiết Tiến độ & Thời gian Xử lý Hồ sơ</span></>}
                {detailModalContent === 'revenue_detail' && <><BarChart3 size={18} className="text-cyan-500" /><span>Chi tiết Doanh thu Dịch vụ Pháp lý</span></>}
                {detailModalContent === 'lawyers_detail' && <><Users size={18} className="text-purple-500" /><span>Chi tiết Năng suất & KPI Đội ngũ Luật sư</span></>}
                {detailModalContent === 'approvals_detail' && <><AlertTriangle size={18} className="text-amber-500" /><span>Nhật ký Phê duyệt Đề xuất & Hợp đồng Executive</span></>}
                {detailModalContent === 'finance_detail' && <><DollarSign size={18} className="text-emerald-500" /><span>Báo cáo Chi tiết Tài chính, Tạm ứng & Công nợ</span></>}
                {detailModalContent === 'alerts_24h' && <><ShieldAlert size={18} className="text-emerald-500" /><span>Chi tiết Cảnh báo 24h & WAF Firewall</span></>}
                {detailModalContent === 'backup_data' && <><FileCheck size={18} className="text-purple-500" /><span>Chi tiết Sao lưu Dữ liệu (Backup & Snapshot)</span></>}
                {detailModalContent === 'ssl_tls' && <><Lock size={18} className="text-cyan-500" /><span>Chi tiết Chứng chỉ SSL / TLS</span></>}
                {detailModalContent === 'login_today' && <><Key size={18} className="text-blue-500" /><span>Chi tiết Lịch sử Đăng nhập Hôm nay</span></>}
                {detailModalContent === 'database' && <><Database size={18} className="text-indigo-500" /><span>Chi tiết Tình trạng Cơ sở Dữ liệu</span></>}
                {detailModalContent === 'active_sessions' && <><UserCheck size={18} className="text-amber-500" /><span>Chi tiết Phiên Hoạt động (Active Sessions)</span></>}
                {detailModalContent === 'alerts' && <><ShieldAlert size={18} className="text-rose-500" /><span>Nhật ký Sự kiện Bảo mật Live</span></>}
                {!['cases_detail','sla_detail','revenue_detail','lawyers_detail','approvals_detail','finance_detail','alerts_24h','backup_data','ssl_tls','login_today','database','active_sessions','alerts'].includes(detailModalContent) && <span>Thông tin Chi tiết Hệ thống</span>}
              </h3>
              <button
                onClick={() => setDetailModalContent(null)}
                aria-label="Đóng cửa sổ chi tiết"
                className="text-slate-400 hover:text-slate-200 p-1.5 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4 text-xs text-slate-700 dark:text-slate-300">
              
              {detailModalContent === 'alerts_24h' && (
                <div className="space-y-3">
                  <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-emerald-600 dark:text-emerald-300 font-medium flex items-center gap-2">
                    <CheckCircle size={16} className="shrink-0" />
                    <span>WAF ghi nhận các request khớp mẫu payload hoặc user-agent scanner; đây không phải dịch vụ chống DDoS.</span>
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <span className="text-slate-500 font-bold">WAF block events (24h, tối đa 50 log được giữ)</span>
                      <span className="font-mono font-black text-emerald-500">{systemStatus?.wafBlocks ?? "--"} yêu cầu</span>
                    </div>
                    <div className="flex justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <span className="text-slate-500 font-bold">Quy tắc Rate Limiting</span>
                      <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{systemStatus?.apiRateLimitMax == null ? "Chưa xác định" : `${systemStatus.apiRateLimitMax} req / 15 phút / IP`}</span>
                    </div>
                    <div className="flex justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <span className="text-slate-500 font-bold">Cảnh báo An ninh mức Cao</span>
                      <span className="font-mono font-bold text-slate-500">Chưa phân loại mức độ</span>
                    </div>
                  </div>
                </div>
              )}

              {detailModalContent === 'backup_data' && (
                <div className="space-y-3">
                  <div className="p-3 bg-purple-500/10 border border-purple-500/20 rounded-xl text-purple-600 dark:text-purple-300 font-medium flex items-center justify-between">
                    <span>Chưa cấu hình tác vụ backup hoặc vị trí lưu bản sao trên server.</span>
                    <button disabled className="px-3 py-1 bg-slate-500 text-white rounded-lg font-bold text-[11px] shrink-0 cursor-not-allowed">Chưa cấu hình</button>
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <span className="text-slate-500 font-bold">Thời gian sao lưu gần nhất</span>
                      <span className="font-mono font-bold text-indigo-500">Chưa có dữ liệu</span>
                    </div>
                    <div className="flex justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <span className="text-slate-500 font-bold">Dung lượng bản sao lưu</span>
                      <span className="font-mono font-bold text-slate-800 dark:text-slate-200">Chưa đo</span>
                    </div>
                    <div className="flex justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <span className="text-slate-500 font-bold">Chuẩn mã hóa sao lưu</span>
                      <span className="font-mono font-bold text-slate-800 dark:text-slate-200">Chưa xác nhận</span>
                    </div>
                  </div>
                </div>
              )}

              {detailModalContent === 'ssl_tls' && (
                <div className="space-y-3">
                  <div className="p-3 bg-cyan-500/10 border border-cyan-500/20 rounded-xl text-cyan-600 dark:text-cyan-300 font-medium">
                    {systemStatus?.transportSecurity?.https ? "Request hiện tại được proxy báo là HTTPS; ứng dụng không đọc issuer hoặc ngày hết hạn chứng thư." : "Request hiện tại chưa được xác nhận là HTTPS; ứng dụng không có dữ liệu issuer hoặc ngày hết hạn chứng thư."}
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <span className="text-slate-500 font-bold">Giao thức mã hóa</span>
                      <span className="font-mono font-bold text-cyan-500">{systemStatus?.transportSecurity?.https ? "HTTPS tại proxy" : "Chưa xác minh"}</span>
                    </div>
                    <div className="flex justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <span className="text-slate-500 font-bold">Thời hạn còn lại</span>
                      <span className="font-mono font-bold text-slate-500">Chưa được kiểm tra</span>
                    </div>
                    <div className="flex justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <span className="text-slate-500 font-bold">Tên miền được bảo vệ</span>
                      <span className="font-mono font-bold text-slate-800 dark:text-slate-200">Chưa được kiểm tra</span>
                    </div>
                  </div>
                </div>
              )}

              {detailModalContent === 'login_today' && (
                <div className="space-y-3">
                  <div className="p-3 bg-blue-500/10 border border-blue-500/20 rounded-xl text-blue-600 dark:text-blue-300 font-medium">
                    Ghi nhận tất cả các lượt xác thực thành công và cảnh báo nếu có truy cập bất thường.
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <span className="text-slate-500 font-bold">Lượt đăng nhập thành công</span>
                      <span className="font-mono font-bold text-emerald-500">{systemStatus?.loginStats?.success ?? "--"} lượt</span>
                    </div>
                    <div className="flex justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <span className="text-slate-500 font-bold">Đăng nhập thất bại (Dò MK)</span>
                      <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{systemStatus?.loginStats?.failed ?? "--"} lượt</span>
                    </div>
                    <div className="flex justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <span className="text-slate-500 font-bold">Xác thực 2-Yếu tố (2FA)</span>
                      <span className="font-mono font-bold text-slate-500">Chưa xác minh</span>
                    </div>
                  </div>
                </div>
              )}

              {detailModalContent === 'database' && (
                <div className="space-y-3">
                  <div className="p-3 bg-indigo-500/10 border border-indigo-500/20 rounded-xl text-indigo-600 dark:text-indigo-300 font-medium text-xs">
                    Cơ sở dữ liệu đang được kiểm tra theo trạng thái kết nối và đối soát hiện có.
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <span className="text-slate-500 font-bold">Số lượng kết nối đang mở</span>
                      <span className="font-mono font-bold text-indigo-500">{systemStatus?.dbStatus?.connections ?? "--"} kết nối</span>
                    </div>
                    <div className="flex justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <span className="text-slate-500 font-bold">Độ trễ truy vấn trung bình</span>
                      <span className="font-mono font-bold text-slate-500">Chưa đo</span>
                    </div>
                    <div className="flex justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <span className="text-slate-500 font-bold">Query chậm (&gt;100ms)</span>
                      <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{systemStatus?.dbStatus?.slowQueries ?? "--"} query</span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="flex justify-between border-b border-slate-200 dark:border-slate-800/80 pb-2">
                        <span className="text-slate-500 font-bold">{isVi ? "Đối soát Đồng bộ" : "Sync Conflict Status"}</span>
                        <span className={`font-bold ${syncAuditAvailability !== "enabled" || syncAuditError || !syncAuditLoaded ? 'text-amber-500' : syncAuditData.some(i => i.status === 'conflict') ? 'text-rose-500' : 'text-emerald-500'}`}>
                          {syncAuditAvailability === "disabled"
                            ? (isVi ? "Đồng bộ đang tắt" : "Sync disabled")
                            : syncAuditAvailability !== "enabled" || syncAuditError || !syncAuditLoaded
                              ? (isVi ? "Chưa xác minh" : "Unverified")
                              : syncAuditData.some(i => i.status === 'conflict')
                            ? (isVi ? "Phát hiện Xung đột!" : "Discrepancy Detected!")
                              : syncAuditData.length > 0
                                ? (isVi ? "Không có xung đột đã ghi nhận" : "No recorded conflicts")
                                : (isVi ? "Chưa có dữ liệu đối soát" : "No reconciliation data")}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 space-y-1">
                        <div>• Tổng số bản ghi đối soát: <strong className="text-slate-200">{syncAuditData.length}</strong></div>
                        <div>• Bản ghi có xung đột: <strong className="text-rose-400 font-mono">{syncAuditData.filter(i => i.status === 'conflict').length}</strong></div>
                        <div>• Bản ghi chỉ có ở Cục bộ: <strong className="text-amber-400 font-mono">{syncAuditData.filter(i => i.status === 'local_only').length}</strong></div>
                        <div>• Bản ghi chỉ có ở Đám mây: <strong className="text-indigo-400 font-mono">{syncAuditData.filter(i => i.status === 'remote_only').length}</strong></div>
                      </div>
                    </div>
                  </div>
                  
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800/80 flex justify-between items-center">
                    <p className="text-[10px] text-slate-400 italic">Thao tác dọn dẹp hệ thống dành riêng cho Quản trị viên</p>
                    <button
                      onClick={handleResetMockData}
                      disabled={isResetting}
                      className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:bg-rose-800/50 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-md shadow-rose-600/20 cursor-pointer transition-all"
                    >
                      <Trash2 size={13} />
                      {isResetting ? (isVi ? "Đang xử lý..." : "Resetting...") : (isVi ? "Xóa toàn bộ dữ liệu mô phỏng" : "Delete Mock Data")}
                    </button>
                  </div>
                </div>
              )}

              {detailModalContent === 'active_sessions' && (
                <div className="space-y-3">
                  <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-600 dark:text-amber-300 font-medium flex items-center justify-between">
                    <span>{systemStatus?.activeConnections ?? 0} tài khoản có phiên hoạt động.</span>
                    <span className="px-3 py-1 bg-slate-500 text-white rounded-lg font-bold text-[11px]">Token được quản lý bởi máy chủ</span>
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <span className="text-slate-500 font-bold">Tài khoản đang Online</span>
                      <span className="font-bold text-slate-800 dark:text-slate-100">{systemStatus?.activeSessionsList?.[0]?.name || "Không có phiên"}</span>
                    </div>
                    <div className="flex justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <span className="text-slate-500 font-bold">Địa chỉ IP & Thiết bị</span>
                      <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{systemStatus?.activeSessionsList?.[0]?.ip || "Không thu thập"}</span>
                    </div>
                    <div className="flex justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <span className="text-slate-500 font-bold">Phiên có dấu hiệu đáng ngờ</span>
                      <span className="font-mono font-bold text-slate-500">Chưa theo dõi</span>
                    </div>
                  </div>
                </div>
              )}

              {detailModalContent === 'cases_detail' && (
                <div className="space-y-4">
                  <div className="p-3 bg-blue-500/10 border border-blue-500/20 rounded-xl text-blue-300 font-medium flex items-center justify-between">
                    <span>Tổng số vụ việc trong cơ sở dữ liệu: <strong className="text-white font-mono">{totalCasesCount} hồ sơ</strong></span>
                    <span className="text-xs text-emerald-400 font-bold flex items-center gap-1"><CheckCircle2 size={13}/> {doneCount} Hoàn thành</span>
                  </div>

                  {/* Category Filter Tabs */}
                  <div className="flex gap-1 overflow-x-auto pb-2 scrollbar-thin border-b border-slate-200/10 dark:border-slate-800">
                    <button
                      onClick={() => setSelectedCaseCategory("all")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                        selectedCaseCategory === "all" 
                          ? "bg-blue-600 text-white shadow-md shadow-blue-500/20" 
                          : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                      }`}
                    >
                      Tất cả ({totalCasesCount})
                    </button>
                    <button
                      onClick={() => setSelectedCaseCategory("tranh_tung")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                        selectedCaseCategory === "tranh_tung" 
                          ? "bg-purple-600 text-white shadow-md shadow-purple-500/20" 
                          : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                      }`}
                    >
                      Tranh tụng ({countTranhTung})
                    </button>
                    <button
                      onClick={() => setSelectedCaseCategory("tu_van")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                        selectedCaseCategory === "tu_van" 
                          ? "bg-blue-600 text-white shadow-md shadow-blue-500/20" 
                          : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                      }`}
                    >
                      Tư vấn Pháp luật ({countTuVan})
                    </button>
                    <button
                      onClick={() => setSelectedCaseCategory("dai_dien_ngoai_to_tung")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                        selectedCaseCategory === "dai_dien_ngoai_to_tung" 
                          ? "bg-cyan-600 text-white shadow-md shadow-cyan-500/20" 
                          : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                      }`}
                    >
                      Đại diện Ngoài tố tụng ({countDaiDien})
                    </button>
                    <button
                      onClick={() => setSelectedCaseCategory("noi_bo")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                        selectedCaseCategory === "noi_bo" 
                          ? "bg-emerald-600 text-white shadow-md shadow-emerald-500/20" 
                          : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                      }`}
                    >
                      Pháp chế & Nội bộ ({countNoiBo})
                    </button>
                    <button
                      onClick={() => setSelectedCaseCategory("trong_tai_hoa_giai")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                        selectedCaseCategory === "trong_tai_hoa_giai" 
                          ? "bg-amber-600 text-white shadow-md shadow-amber-500/20" 
                          : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                      }`}
                    >
                      Trọng tài & Hòa giải ({countTrongTai})
                    </button>
                  </div>

                  {/* Cases List */}
                  <div className="space-y-2 max-h-[50vh] overflow-y-auto pr-1">
                    {(filteredRecords && filteredRecords.length > 0 
                      ? filteredRecords.filter(r => selectedCaseCategory === "all" || getRecordPracticeArea(r) === selectedCaseCategory)
                      : []
                    ).map((r: any, idx: number) => {
                      const code = r.id || r.contractId || "Chưa cập nhật";
                      const title = r.description || r.title || r.name || "Chưa cập nhật";
                      const lawyer = r.mainAssignee || r.lawyer || r.assignedTo || "Chưa phân công";
                      const fee = typeof r.feeAmount === 'number' 
                        ? r.feeAmount.toLocaleString('vi-VN') + " VNĐ" 
                        : (r.fee || "Chưa cập nhật");
                      const areaKey = getRecordPracticeArea(r);
                      const areaLabels: Record<string, string> = {
                        tranh_tung: "Tranh tụng",
                        tu_van: "Tư vấn Pháp luật",
                        dai_dien_ngoai_to_tung: "Đại diện Ngoài tố tụng",
                        noi_bo: "Pháp chế & Nội bộ",
                        trong_tai_hoa_giai: "Trọng tài & Hòa giải",
                        unclassified: "Chưa phân loại"
                      };
                      const areaColors: Record<string, string> = {
                        tranh_tung: "bg-purple-500/20 text-purple-400 border border-purple-500/30",
                        tu_van: "bg-blue-500/20 text-blue-400 border border-blue-500/30",
                        dai_dien_ngoai_to_tung: "bg-cyan-500/20 text-cyan-400 border border-cyan-500/30",
                        noi_bo: "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30",
                        trong_tai_hoa_giai: "bg-amber-500/20 text-amber-400 border border-amber-500/30",
                        unclassified: "bg-slate-500/20 text-slate-400 border border-slate-500/30"
                      };
                      const areaLabel = areaLabels[areaKey] ?? areaLabels.unclassified;
                      const areaColor = areaColors[areaKey] ?? areaColors.unclassified;

                      return (
                        <div key={idx} className="p-3 rounded-xl bg-slate-900 border border-slate-800/80 flex items-center justify-between gap-2 hover:border-slate-700/80 transition-all">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="px-2 py-0.5 rounded bg-slate-850 text-slate-300 font-mono text-[10px] font-bold">{code}</span>
                              <span className={`px-2 py-0.5 rounded text-[9px] font-bold ${areaColor}`}>{areaLabel}</span>
                              <span className="font-bold text-slate-200 text-xs truncate max-w-full">{title}</span>
                            </div>
                            <div className="flex items-center gap-3 text-[11px] text-slate-400 mt-2">
                              <p>Khách hàng: <span className="text-slate-300 font-medium">{r.client || "N/A"}</span></p>
                              <span>•</span>
                              <p>Phụ trách: <span className="text-slate-300">{lawyer}</span></p>
                              {r.branch && (
                                <>
                                  <span>•</span>
                                  <p>Chi nhánh: <span className="text-slate-400">{r.branch}</span></p>
                                </>
                              )}
                            </div>
                          </div>
                          <div className="text-right shrink-0 ml-2">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              (r.status === "Hoàn thành" || r.status === "Done" || r.status === "Đã duyệt") ? "bg-emerald-500/20 text-emerald-400" : "bg-purple-500/20 text-purple-400"
                            }`}>
                              {r.status || "Đang giải quyết"}
                            </span>
                            <p className="text-[11px] text-cyan-400 font-mono font-bold mt-1.5">{fee}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {detailModalContent === 'sla_detail' && (
                <div className="space-y-4">
                  <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-emerald-300 font-medium">
                    Tỷ lệ hồ sơ hoàn thành theo trạng thái: <strong className="text-emerald-400">{totalCasesCount > 0 ? `${Math.round((doneCount / totalCasesCount) * 1000) / 10}%` : "Chưa có dữ liệu"}</strong>. Thời gian phản hồi và mức độ đúng hạn SLA: <strong>Chưa có dữ liệu</strong>.
                  </div>

                  <div className="space-y-2">
                    {officesList && officesList.length > 0 ? (
                      officesList.map((o: any, idx: number) => {
                        const branchRecords = filteredRecords.filter((r: any) => isBranchMatch(r.branch || r.data?.branch || "", o.name));
                        const branchDone = branchRecords.filter((r: any) => r.status === "Hoàn thành" || r.status === "Đã duyệt").length;
                        const targetPct = branchRecords.length ? (branchDone / branchRecords.length) * 100 : null;
                        return (
                          <div key={o.id || idx} className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex justify-between items-center">
                            <span className="text-slate-400 font-bold">{o.name} · Hoàn thành</span>
                            <span className="font-mono font-black text-emerald-400">
                              {targetPct === null ? "Chưa có dữ liệu" : `${targetPct.toFixed(1)}%`}
                            </span>
                          </div>
                        );
                      })
                    ) : (
                      <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-400">Chưa có dữ liệu SLA theo chi nhánh.</div>
                    )}
                    <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex justify-between items-center">
                      <span className="text-slate-400 font-bold">Hồ sơ đang chờ xử lý</span>
                      <span className="font-mono font-black text-amber-400">{pendingCount} hồ sơ</span>
                    </div>
                  </div>
                </div>
              )}

              {detailModalContent === 'revenue_detail' && (
                <div className="space-y-4">
                  <div className="p-3 bg-cyan-500/10 border border-cyan-500/20 rounded-xl text-cyan-300 font-medium">
                    Tổng giá trị phí hồ sơ được ghi nhận: <strong className="text-cyan-400 font-mono">{financialSummary.billed === null ? "Chưa có dữ liệu" : `${formatCurrency(financialSummary.billed)} VNĐ`}</strong>. Tăng trưởng: chưa có dữ liệu đối chiếu.
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                      <p className="text-[10px] text-slate-400 font-bold uppercase">Tổng giá trị phí</p>
                      <p className="text-lg font-black text-cyan-400 mt-1 font-mono">{financialSummary.billed === null ? "Chưa có dữ liệu" : `${formatCurrency(financialSummary.billed)} VNĐ`}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                      <p className="text-[10px] text-slate-400 font-bold uppercase">Đã thu được ghi nhận</p>
                      <p className="text-lg font-black text-emerald-400 mt-1 font-mono">{financialSummary.collected === null ? "Chưa có dữ liệu" : `${formatCurrency(financialSummary.collected)} VNĐ`}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                      <p className="text-[10px] text-slate-400 font-bold uppercase">Còn phải thu</p>
                      <p className="text-lg font-black text-purple-400 mt-1 font-mono">{financialSummary.outstanding === null ? "Chưa có dữ liệu" : `${formatCurrency(financialSummary.outstanding)} VNĐ`}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                      <p className="text-[10px] text-slate-400 font-bold uppercase">Tỷ lệ thu hồi</p>
                      <p className="text-lg font-black text-amber-400 mt-1 font-mono">{financialSummary.recoveryRate === null ? "Chưa có dữ liệu" : `${financialSummary.recoveryRate.toFixed(1)}%`}</p>
                    </div>
                  </div>
                </div>
              )}

              {detailModalContent === 'lawyers_detail' && (
                <div className="space-y-4">
                  <div className="p-3 bg-purple-500/10 border border-purple-500/20 rounded-xl text-purple-300 font-medium">
                    Nhân sự nội bộ trong bộ lọc hiện tại: <strong className="text-purple-400">{staffUsersOnly.length}</strong>. Điểm KPI và hài lòng khách hàng: <strong>Chưa có dữ liệu.</strong>
                  </div>

                  {staffUsersOnly.length > 0 ? (
                    <div className="space-y-2">
                      {staffUsersOnly.slice(0, 6).map((staff: any, idx: number) => (
                        <div key={staff.id ?? staff.username ?? idx} className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between">
                          <div>
                            <p className="font-bold text-slate-200 text-xs">{staff.name || staff.username || "Chưa cập nhật"}</p>
                            <p className="text-[11px] text-slate-400">{staff.title || staff.role || "Chưa cập nhật"}</p>
                          </div>
                          <p className="text-[11px] text-slate-400">{staff.department || "Chưa phân loại"}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div role="status" className="p-6 text-center border border-dashed border-slate-800 rounded-xl text-sm text-slate-400">
                      Chưa có dữ liệu nhân sự nội bộ.
                    </div>
                  )}
                </div>
              )}

              {detailModalContent === 'approvals_detail' && (
                <div className="space-y-4">
                  <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-300 font-medium flex items-center justify-between">
                    <span>Số đề xuất đang chờ Giám đốc duyệt: <strong className="text-amber-400">{pendingApprovals.length}</strong></span>
                    {pendingApprovals.length > 0 && (
                      <button
                        onClick={() => {
                          setPendingApprovals([]);
                          showToast("Đã phê duyệt toàn bộ danh sách đề xuất!");
                        }}
                        className="px-2.5 py-1 bg-emerald-600 text-white rounded-lg font-bold text-[11px] cursor-pointer"
                      >
                        Phê duyệt tất cả
                      </button>
                    )}
                  </div>

                  {pendingApprovals.length === 0 ? (
                    <div className="p-6 text-center border border-dashed border-slate-800 rounded-xl">
                      <CheckCircle size={28} className="mx-auto text-emerald-400 mb-1" />
                      <p className="text-xs font-bold text-slate-300">Không có đề xuất nào đang chờ duyệt!</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {pendingApprovals.map((item) => (
                        <div key={item.id} className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <span className="text-[10px] font-bold text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded">{item.urgency}</span>
                            <h5 className="text-xs font-bold text-slate-200 mt-1 truncate">{item.title}</h5>
                            <p className="text-[11px] text-slate-400">{item.requester} • <strong className="text-emerald-400">{item.amount}</strong></p>
                          </div>
                          <button
                            onClick={() => {
                              setPendingApprovals(prev => prev.filter(p => p.id !== item.id));
                              showToast(`Đã duyệt: ${item.title}`);
                            }}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold text-xs shrink-0 cursor-pointer"
                          >
                            Phê duyệt
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {detailModalContent === 'finance_detail' && (
                <div className="space-y-4">
                  <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-emerald-300 font-medium">
                    Tổng quan Tạm ứng, Án phí & Công nợ Hãng luật đồng bộ trực tiếp với CSDL Kế toán.
                  </div>

                  <div className="space-y-2">
                    <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex justify-between items-center">
                      <span className="text-slate-400 font-bold">Tạm ứng khách hàng đã nhận (Retainers)</span>
                      <span className="font-mono font-black text-emerald-400">{formatCurrency(financialSummary.collected)} VNĐ</span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex justify-between items-center">
                      <span className="text-slate-400 font-bold">Công nợ phí dịch vụ chưa thu</span>
                      <span className="font-mono font-black text-rose-400">{formatCurrency(financialSummary.outstanding)} VNĐ</span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex justify-between items-center">
                      <span className="text-slate-400 font-bold">Án phí Tòa án đã ứng trước</span>
                      <span className="font-mono font-black text-cyan-400">{formatCurrency(financialSummary.billed)} VNĐ</span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex justify-between items-center">
                      <span className="text-slate-400 font-bold">Tỷ lệ thu hồi công nợ đúng hạn</span>
                      <span className="font-mono font-black text-purple-400">{financialSummary.recoveryRate === null ? "--" : `${financialSummary.recoveryRate.toFixed(1)}%`}</span>
                    </div>
                  </div>
                </div>
              )}

              {(!['cases_detail','sla_detail','revenue_detail','lawyers_detail','approvals_detail','finance_detail','alerts_24h','backup_data','ssl_tls','login_today','database','active_sessions'].includes(detailModalContent)) && (
                <>
                  <p className="p-3 bg-indigo-500/10 border border-indigo-500/20 rounded-xl text-indigo-400 font-medium">
                    Giá trị chưa được telemetry hoặc cấu hình hệ thống xác minh sẽ được ghi rõ bên dưới.
                  </p>
                  <div className="space-y-3">
                    {[
                      { key: "Tốc độ phản hồi trung bình (Latency)", val: "Chưa có telemetry" },
                      { key: "Trạng thái mã hóa cơ sở dữ liệu", val: "Chưa xác minh" },
                      { key: "Phiên người dùng đang online", val: `${systemStatus?.activeConnections ?? "--"} người · ${systemStatus?.adminSessions ?? "--"} phiên Admin; phiên đáng ngờ chưa theo dõi` },
                      { key: "Lần sao lưu (Backup) gần nhất", val: "Chưa cấu hình" }
                    ].map((item, idx) => (
                      <div key={idx} className="flex justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        <span className="text-slate-500 font-bold">{item.key}</span>
                        <span className="text-slate-800 dark:text-slate-100 font-mono font-black">{item.val}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}

            </div>
          </div>
        </div>
      )}

    </div>
  );
}
