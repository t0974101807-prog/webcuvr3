import React, { useEffect, useState } from "react";
import { Activity, AlertTriangle, BarChart3, Briefcase, CalendarDays, CheckCircle2, Clock3, Cloud, Cpu, Database, DollarSign, FileText, FileWarning, Layers, MessageSquare, ShieldCheck, Users } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from "recharts";
import { fetchApi } from "../../utils/api";
import { formatLocalDateISO, toLocalDateKey } from "../../utils/dateFormat";
import { getRecordBusinessDomain } from "./recordHelpers";
import { deduplicateDashboardStatsRecords, filterDashboardStatsRecords, summarizeDashboardRecordStatuses, type DashboardFinanceSummary, type DashboardRecordSummary } from "../../modules/system/dashboardStats";
import {
  getAiRuntimePresentation,
  getFirestoreSyncRuntimeStatus,
  getSystemHealthPresentation,
  type FirestoreSyncRuntimeStatus,
} from "./aiRuntimePresentation";

interface SystemOverviewDashboardProps {
  language: string;
  records: any[];
  dashboardCounts: { records: number; clients: number; personnel: number; auditLogs: number; recordStats?: DashboardRecordSummary; financialStats?: DashboardFinanceSummary } | null;
  users: any[];
  events: any[];
  notifications: any[];
  onNavigate?: (target: string) => void;
  onRefresh?: () => void;
}

const statusIs = (record: any, values: string[]) => {
  const status = String(record.status || "").trim().toLowerCase();
  return values.some(value => status === value.trim().toLowerCase());
};

const parseDate = (value: unknown) => {
  if (!value) return null;
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date;
};

const formatDashboardCurrency = (value: number | null | undefined, language: string) => {
  if (value === null || value === undefined || !Number.isFinite(value)) return "--";
  const locale = language === "vi" ? "vi-VN" : "en-US";
  const currency = language === "vi" ? "VNĐ" : "VND";
  if (value === 0) return `0 ${currency}`;
  if (Math.abs(value) < 1_000_000) return `${value.toLocaleString(locale)} ${currency}`;
  const millions = (value / 1_000_000).toLocaleString(locale, { maximumFractionDigits: 1 });
  return language === "vi" ? `${millions} triệu VNĐ` : `${millions} million VND`;
};

const payloadRows = (payload: any) => {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.items)) return payload.items;
  return [];
};

type InventoryItem = {
  count: number | null;
  status: "online" | "empty" | "unconfirmed" | "configured" | "degraded";
  detail?: string;
};

export default function SystemOverviewDashboard({ language, records = [], dashboardCounts, users = [], events = [], notifications = [], onNavigate, onRefresh }: SystemOverviewDashboardProps) {
  const [runtime, setRuntime] = useState<{
    database: string;
    api: string;
    iot: string;
    firestore: FirestoreSyncRuntimeStatus | "checking";
  }>({ database: "checking", api: "checking", iot: "checking", firestore: "checking" });
  const [systemInventory, setSystemInventory] = useState<Record<string, InventoryItem>>({});
  const [commandView, setCommandView] = useState<"overview" | "hr" | "kpi" | "security" | "qc" | "api">("overview");

  useEffect(() => {
    let cancelled = false;
    const checkRuntime = async () => {
      const health = await fetchApi("/health/ready").catch(() => null);
      const devices = await fetchApi("/api/iot/devices").catch(() => null);
      if (cancelled) return;
      const healthPayload = health ? await health.json().catch(() => null) : null;
      const devicePayload = devices ? await devices.json().catch(() => null) : null;
      const registeredDevices = Array.isArray(devicePayload?.devices) ? devicePayload.devices : [];
      const onlineDevices = registeredDevices.filter((device: any) => String(device.status).toLowerCase() === "online").length;
      setRuntime({
        database: healthPayload?.database === "connected" ? "online" : "unknown",
        api: healthPayload?.status === "ready" || healthPayload?.status === "ok" ? "online" : "unknown",
        iot: registeredDevices.length === 0 ? "unknown" : onlineDevices > 0 ? "online" : "offline",
        firestore: getFirestoreSyncRuntimeStatus(healthPayload?.firestore)
      });
    };
    checkRuntime();
    const timer = window.setInterval(checkRuntime, 30000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const endpoints = [
      { key: "clients", path: "/api/clients", countable: true },
      { key: "finance", path: "/api/finance/transactions?summary=true", countable: true },
      { key: "payroll", path: `/api/hr/payroll?month=${new Date().getMonth() + 1}&year=${new Date().getFullYear()}`, countable: true },
      { key: "documents", path: "/api/legal_documents", countable: true },
      { key: "audit", path: "/api/audit-logs", countable: true },
      { key: "messages", path: "/api/messages", countable: true },
      { key: "metrics", path: "/api/system/metrics", countable: true },
      { key: "ai", path: "/api/ai/status", countable: false },
      { key: "calls", path: "/api/calls/stats", countable: false },
      { key: "litigationCode", path: "/api/cases/next-code?module=tranh_tung&caseType=Hình%20sự", countable: false },
      { key: "hr", path: "/api/hr/dashboard", countable: false },
      { key: "iotAlerts", path: "/api/iot/alerts", countable: true },
      { key: "appointments", path: "/api/appointments", countable: true }
    ];

    const loadInventory = async () => {
      const results = await Promise.allSettled(endpoints.map(async ({ key, path, countable }) => {
        try {
          const response = await fetchApi(path);
          if (!response.ok) return [key, { count: null, status: "unconfirmed" as const }] as const;
          const payload = await response.json().catch(() => null);
          const rows = payloadRows(payload);
          const financeTotal = key === "finance" ? Number(payload?.summary?.totalAmount || 0) : 0;
          const hrData = key === "hr" ? payload?.data || {} : {};
          const count = key === "calls" ? Number(payload?.totalCalls || 0) : key === "hr" ? Number(hrData.totalEmployees || 0) : key === "finance" ? Number(payload?.summary?.count || 0) : key === "metrics" ? Number(payload?.totalCount ?? rows.length) : countable ? rows.length : null;
          const detail = key === "finance" && Number(payload?.summary?.count || 0) > 0 ? `${formatDashboardCurrency(financeTotal, language)} ${language === "vi" ? "đã thu" : "recorded"}` :
            key === "calls" ? `${Number(payload?.successRate || 0).toLocaleString("vi-VN")}% ${language === "vi" ? "kết nối" : "connected"} · ${Number(payload?.missedCalls || 0)} ${language === "vi" ? "nhỡ" : "missed"}` :
            key === "litigationCode" ? `${payload?.caseCode || payload?.data?.generatedCode || "Chưa xác định"} · ${language === "vi" ? "STT dùng chung module Tranh tụng" : "Shared litigation sequence"}` :
            key === "hr" ? `${Number(hrData.presentToday || 0)}/${Number(hrData.totalEmployees || 0)} ${language === "vi" ? "có mặt" : "present"} · ${Number(hrData.lateToday || 0)} ${language === "vi" ? "đi muộn" : "late"}` :
            key === "ai" ? `${getAiRuntimePresentation(payload, language).label} · Ollama ${payload?.ollama?.state === "online" ? "đang phản hồi" : "ngoại tuyến"}` : undefined;
            return [key, {
              count,
              detail,
              status: key === "ai"
                ? getAiRuntimePresentation(payload, language).status
                : countable && count === 0 ? "empty" as const : "online" as const
            }] as const;
        } catch {
          return [key, { count: null, status: "unconfirmed" as const }] as const;
        }
      }));
      const inventoryEntries = results.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
      if (!cancelled) setSystemInventory(Object.fromEntries(inventoryEntries));
    };

    loadInventory();
    const timer = window.setInterval(loadInventory, 30000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [language]);

  const activeRecords = deduplicateDashboardStatsRecords(filterDashboardStatsRecords(records).filter((record) => {
    const status = String(record?.status || "").trim().toLowerCase();
    return record?.deleted !== true && record?.is_deleted !== true && status !== "trashed" && status !== "đã xóa";
  }));
  const recordStats = dashboardCounts?.recordStats;
  const totalRecords = recordStats?.total ?? activeRecords.length;

  const normalizeRecordModule = (record: any) => {
    const raw = record?.module || record?.practice_area || record?.category || record?.type || record?.caseType || record?.domain || "Khác";
    const text = String(raw || "Khác").trim();
    if (!text) return "Khác";
    const lower = text.toLowerCase();
    if (lower.includes("hình sự") || lower.includes("hinh su") || lower.includes("criminal") || lower.includes("litigation")) return language === "vi" ? "Hình sự" : "Criminal";
    if (lower.includes("dân sự") || lower.includes("dan su") || lower.includes("civil") || lower.includes("representation")) return language === "vi" ? "Dân sự" : "Civil";
    if (lower.includes("hôn nhân") || lower.includes("hon nhan") || lower.includes("family") || lower.includes("family law")) return language === "vi" ? "Hôn nhân" : "Family";
    if (lower.includes("doanh nghiệp") || lower.includes("doanh nghiep") || lower.includes("corporate") || lower.includes("compliance")) return language === "vi" ? "Doanh nghiệp" : "Corporate";
    if (lower.includes("thuế") || lower.includes("tax") || lower.includes("finance")) return language === "vi" ? "Thuế & Tài chính" : "Tax & Finance";
    if (lower.includes("nhân sự") || lower.includes("nhan su") || lower.includes("hr") || lower.includes("employment")) return language === "vi" ? "Nhân sự" : "HR";
    if (lower.includes("đất đai") || lower.includes("dat dai") || lower.includes("land")) return language === "vi" ? "Đất đai" : "Land";
    if (lower.includes("hòa giải") || lower.includes("hoa giai") || lower.includes("mediation") || lower.includes("arbitration")) return language === "vi" ? "Hòa giải" : "Mediation";
    return text;
  };

  const moduleMap = new Map<string, number>();
  activeRecords.forEach((record) => {
    const key = normalizeRecordModule(record);
    moduleMap.set(key, (moduleMap.get(key) || 0) + 1);
  });

  const visibleModuleBreakdown = Array.from(moduleMap.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => ({ name, count, share: activeRecords.length ? Math.round((count / activeRecords.length) * 100) : 0 }));
  const moduleLabels: Record<string, { vi: string; en: string }> = {
    criminal: { vi: "Hình sự", en: "Criminal" },
    civil: { vi: "Dân sự", en: "Civil" },
    family: { vi: "Hôn nhân", en: "Family" },
    corporate: { vi: "Doanh nghiệp", en: "Corporate" },
    tax: { vi: "Thuế & Tài chính", en: "Tax & Finance" },
    hr: { vi: "Nhân sự", en: "HR" },
    land: { vi: "Đất đai", en: "Land" },
    mediation: { vi: "Hòa giải", en: "Mediation" },
  };
  const moduleBreakdown = recordStats
    ? recordStats.moduleBreakdown.map((item) => ({ ...item, name: moduleLabels[item.name]?.[language === "vi" ? "vi" : "en"] ?? item.name }))
    : visibleModuleBreakdown;

  const visibleLegalDomains = [
    { key: "litigation", label: language === "vi" ? "Tranh tụng" : "Litigation" },
    { key: "consultation", label: language === "vi" ? "Tư vấn pháp luật" : "Consultation" },
    { key: "representation", label: language === "vi" ? "Đại diện ngoài tố tụng" : "Representation" },
    { key: "compliance", label: language === "vi" ? "Pháp chế & nội bộ" : "Compliance" },
    { key: "arbitration", label: language === "vi" ? "Trọng tài & hòa giải" : "Arbitration" }
  ].map((domain) => {
    const domainRecords = activeRecords.filter((record) => getRecordBusinessDomain(record) === domain.key);
    return {
      ...domain,
      total: domainRecords.length,
      active: domainRecords.filter((record) => statusIs(record, ["đang giải quyết", "processing", "in progress", "tiếp nhận", "đang xử lý"])).length,
      overdue: domainRecords.filter((record) => statusIs(record, ["quá hạn", "overdue", "late", "chậm", "delay"])).length
    };
  });
  const legalDomains = recordStats
    ? visibleLegalDomains.map((domain) => ({ ...domain, ...(recordStats.domainBreakdown.find((summary) => summary.key === domain.key) ?? {}) }))
    : visibleLegalDomains;

  const activeCases = recordStats?.activeCases ?? activeRecords.filter(record => statusIs(record, ["đang giải quyết", "processing", "in progress", "tiếp nhận", "đang xử lý"])).length;
  const completedCases = recordStats?.completedCases ?? activeRecords.filter(record => statusIs(record, ["hoàn thành", "completed", "đã hoàn thành"])).length;
  const pendingReview = recordStats?.pendingReview ?? activeRecords.filter(record => statusIs(record, ["chờ duyệt", "pending", "draft", "nháp", "waiting"])).length;
  const overdueCases = recordStats?.overdueCases ?? activeRecords.filter(record => statusIs(record, ["quá hạn", "overdue", "late", "chậm", "delay"])).length;
  const staffCount = dashboardCounts?.personnel ?? users.filter(user => !["client", "khách hàng", "customer"].includes(String(user.role || "").toLowerCase())).length;
  const unreadNotifications = notifications.filter(item => !item.read).length;
  const auditLogCount = dashboardCounts?.auditLogs;
  const criticalAlerts = notifications.filter(item => ["high", "critical", "urgent", "cao", "khẩn cấp"].includes(String(item.priority || item.level || "").toLowerCase())).length;
  const recentRecords = [...activeRecords]
    .sort((a, b) => String(b.updated_at || b.created_at || b.date || "").localeCompare(String(a.updated_at || a.created_at || a.date || "")))
    .slice(0, 5);
  const recentEvents = [...events].slice(-5).reverse();
  const completionRate = totalRecords ? Math.round((completedCases / totalRecords) * 100) : 0;
  const totalIncome = dashboardCounts?.financialStats?.totalIncome;
  const assignedRecords = recordStats?.assignedRecords ?? activeRecords.filter(record => String(record.mainAssignee || record.assignee || "").trim()).length;
  const unassignedRecords = recordStats?.unassignedRecords ?? activeRecords.length - assignedRecords;
  const todayKey = formatLocalDateISO();
  const visibleTodayRecords = activeRecords.filter(record => {
    const date = record.date || record.created_at || record.createdAt;
    return typeof date === "string" && toLocalDateKey(date) === todayKey;
  }).length;
  const todayRecords = recordStats?.todayRecords ?? visibleTodayRecords;
  const todayEvents = events.filter(event => {
    const date = event.date || event.startDate || event.created_at;
    return typeof date === "string" && toLocalDateKey(date) === todayKey;
  }).length;
  const visibleMonthlyTrend = Array.from({ length: 6 }, (_, index) => {
    const monthDate = new Date();
    monthDate.setDate(1);
    monthDate.setMonth(monthDate.getMonth() - (5 - index));
    const year = monthDate.getFullYear();
    const month = monthDate.getMonth();
    const monthRecords = activeRecords.filter(record => {
      const date = parseDate(record.date || record.created_at || record.createdAt);
      return date?.getFullYear() === year && date.getMonth() === month;
    });
    return {
      label: monthDate.toLocaleDateString(language === "vi" ? "vi-VN" : "en-US", { month: "short" }),
      records: monthRecords.length,
    };
  });
  const monthlyTrend = recordStats
    ? recordStats.monthlyTrend.map((item) => ({
      ...item,
      label: new Date(item.year, item.month - 1, 1).toLocaleDateString(language === "vi" ? "vi-VN" : "en-US", { month: "short" }),
    }))
    : visibleMonthlyTrend;
  const monthlyHasData = monthlyTrend.some(({ records }) => records > 0);
  const dailyTrend = Array.from({ length: 14 }, (_, index) => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - (13 - index));
    const dateKey = formatLocalDateISO(date);
    const records = activeRecords.filter((record) => {
      const value = record.date || record.created_at || record.createdAt;
      return typeof value === "string" && toLocalDateKey(value) === dateKey;
    }).length;
    return {
      label: date.toLocaleDateString(language === "vi" ? "vi-VN" : "en-US", { day: "2-digit", month: "short" }),
      records,
    };
  });
  const dailyHasData = dailyTrend.some(({ records }) => records > 0);
  const financialTrend = (dashboardCounts?.financialStats?.monthlyCashFlow ?? []).map((item) => ({
    ...item,
    label: new Date(item.year, item.month - 1, 1).toLocaleDateString(language === "vi" ? "vi-VN" : "en-US", { month: "short" }),
    income: item.income / 1_000_000,
    expenses: item.expenses / 1_000_000,
  }));
  const financeHasData = financialTrend.some(({ income, expenses }) => income > 0 || expenses > 0);
  const statusLabels = {
    active: language === "vi" ? "Đang xử lý" : "In progress",
    completed: language === "vi" ? "Hoàn thành" : "Completed",
    pending: language === "vi" ? "Chờ xử lý" : "Pending",
    overdue: language === "vi" ? "Quá hạn" : "Overdue",
    other: language === "vi" ? "Khác / chưa phân loại" : "Other / unclassified",
  };
  const statusColors = ["#0d6870", "#176b45", "#c2a040", "#a12622", "#64748b"];
  const statusChartData = summarizeDashboardRecordStatuses(activeRecords).map(({ key, count }) => ({
    name: statusLabels[key],
    count,
  }));
  const moduleChartData = legalDomains.map((domain) => ({ name: domain.label, count: domain.total }));
  const assigneeBreakdown = Array.from(activeRecords.reduce<Map<string, number>>((map, record) => {
    const name = String(record.mainAssignee || record.assignee || (language === "vi" ? "Chưa phân công" : "Unassigned")).trim();
    map.set(name, (map.get(name) || 0) + 1);
    return map;
  }, new Map()).entries()).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const managementSignals = [
    { label: language === "vi" ? "Hồ sơ chưa phân công" : "Unassigned records", value: unassignedRecords, tone: unassignedRecords ? "text-rose-700" : "text-emerald-700", icon: Users },
    { label: language === "vi" ? "Hồ sơ quá hạn" : "Overdue records", value: overdueCases, tone: overdueCases ? "text-rose-700" : "text-emerald-700", icon: FileWarning },
    { label: language === "vi" ? "Cần duyệt / tiếp nhận" : "Pending intake/review", value: pendingReview, tone: pendingReview ? "text-amber-700" : "text-emerald-700", icon: Clock3 },
    { label: language === "vi" ? "Sự kiện hôm nay" : "Today's events", value: todayEvents, tone: "text-blue-700", icon: CalendarDays }
  ];
  const inventoryCards = [
    { key: "records", label: language === "vi" ? "Hồ sơ nghiệp vụ" : "Legal records", icon: Layers, color: "text-cyan-700", bg: "bg-cyan-50", target: undefined },
    { key: "clients", label: language === "vi" ? "Khách hàng" : "Clients", icon: Users, color: "text-blue-700", bg: "bg-blue-50", target: undefined },
    { key: "finance", label: language === "vi" ? "Giao dịch tài chính" : "Finance transactions", icon: DollarSign, color: "text-emerald-700", bg: "bg-emerald-50", target: "finance_kpi" as const },
    { key: "payroll", label: language === "vi" ? "Bảng lương" : "Payroll", icon: Briefcase, color: "text-amber-700", bg: "bg-amber-50", target: "hr_profiles" as const },
    { key: "documents", label: language === "vi" ? "Văn bản pháp luật" : "Legal documents", icon: FileText, color: "text-indigo-700", bg: "bg-indigo-50", target: undefined },
    { key: "audit", label: language === "vi" ? "Nhật ký audit" : "Audit log", icon: ShieldCheck, color: "text-rose-700", bg: "bg-rose-50", target: "security" as const },
    { key: "metrics", label: language === "vi" ? "Chỉ số hệ thống" : "System metrics", icon: Cpu, color: "text-slate-700", bg: "bg-slate-100", target: "api" as const },
    { key: "ai", label: language === "vi" ? "Nền tảng AI" : "AI platform", icon: Layers, color: "text-[#01434e]", bg: "bg-[#eef5f4]", target: "api" as const },
    { key: "calls", label: language === "vi" ? "Call center" : "Call center", icon: MessageSquare, color: "text-[#01434e]", bg: "bg-[#eef5f4]", target: undefined },
    { key: "hr", label: language === "vi" ? "Nhân sự HRM" : "HRM", icon: Users, color: "text-teal-700", bg: "bg-teal-50", target: "hr_profiles" as const },
    { key: "iotAlerts", label: language === "vi" ? "Cảnh báo IoT" : "IoT alerts", icon: Cpu, color: "text-red-700", bg: "bg-red-50", target: "api" as const },
    { key: "appointments", label: language === "vi" ? "Lịch hẹn" : "Appointments", icon: CalendarDays, color: "text-pink-700", bg: "bg-pink-50", target: undefined }
  ];
  const aiInventory = systemInventory.ai;
  const aiProviderStatus = aiInventory?.status;
  const moduleAccessCards = [
    { label: "Hồ sơ nghiệp vụ", value: totalRecords.toLocaleString("vi-VN"), detail: `${activeCases} đang xử lý · ${completedCases} hoàn thành`, icon: Briefcase, tone: "bg-cyan-50 text-cyan-800", target: "records" },
    { label: "Tài chính & dòng tiền", value: systemInventory.finance?.count ?? "--", detail: totalIncome === undefined ? "Chưa có số liệu thu đã hạch toán" : `${formatDashboardCurrency(totalIncome, language)} ${language === "vi" ? "đã thu" : "recorded"}`, icon: DollarSign, tone: "bg-emerald-50 text-emerald-800", target: "finance" },
    { label: "Nhân sự & bảng lương", value: staffCount.toLocaleString("vi-VN"), detail: `${systemInventory.payroll?.count ?? "--"} bản ghi lương kỳ hiện tại`, icon: Users, tone: "bg-amber-50 text-amber-800", target: "hr_profiles" },
    { label: "AI Law Copilot", value: aiProviderStatus === "configured" ? "SETUP" : aiProviderStatus === "degraded" ? "DEGRADED" : "--", detail: aiInventory?.detail || "Chưa xác minh trạng thái AI", icon: Cpu, tone: aiProviderStatus === "degraded" ? "bg-amber-50 text-amber-800" : "bg-[#eef5f4] text-[#01434e]", target: "ai" },
    { label: "Lịch & hạn tố tụng", value: todayEvents.toLocaleString("vi-VN"), detail: `${systemInventory.appointments?.count ?? "--"} lịch hẹn trong hệ thống`, icon: CalendarDays, tone: "bg-pink-50 text-pink-800", target: "calendar" },
    { label: "Báo cáo điều hành", value: `${completionRate}%`, detail: `${overdueCases} hồ sơ quá hạn · ${pendingReview} chờ duyệt`, icon: BarChart3, tone: "bg-blue-50 text-blue-800", target: "reports" },
    { label: "Bảo mật & audit", value: auditLogCount ?? "--", detail: `${unreadNotifications} cảnh báo chưa đọc`, icon: ShieldCheck, tone: "bg-rose-50 text-rose-800", target: "security" },
    {
      label: "Đồng bộ & hệ thống",
      value: runtime.database !== "online"
        ? "--"
        : runtime.firestore === "unavailable"
          ? "SQLITE-ONLY"
          : runtime.firestore === "degraded"
            ? "DEGRADED"
          : runtime.firestore === "sync-disabled"
            ? "SQLITE-ONLY"
            : runtime.firestore === "configured"
              ? "CONFIGURED"
            : "UNCONFIRMED",
      detail: `API ${runtime.api === "online" ? "hoạt động" : "đang kiểm tra"} · Firestore ${runtime.firestore === "checking" ? "đang kiểm tra" : getSystemHealthPresentation(runtime.firestore, language).label}`,
      icon: Database,
      tone: "bg-slate-100 text-slate-800",
      target: "sync_management"
    },
  ];
  const cards = [
    { label: language === "vi" ? "Tổng số hồ sơ" : "Total records", value: totalRecords, detail: `${legalDomains.length} ${language === "vi" ? "phân hệ nghiệp vụ" : "business modules"}`, icon: Briefcase, tone: "blue" },
    { label: language === "vi" ? "Đã hoàn thành" : "Completed", value: completedCases, detail: `${completionRate}% ${language === "vi" ? "tổng hồ sơ" : "of total"}`, icon: CheckCircle2, tone: "emerald" },
    { label: language === "vi" ? "Nhân sự nội bộ" : "Internal staff", value: staffCount, detail: language === "vi" ? "Đang quản lý" : "Assigned capacity", icon: Users, tone: "amber" },
    { label: language === "vi" ? "Tổng thu đã hạch toán" : "Recorded income", value: totalIncome ?? null, detail: language === "vi" ? `${todayRecords} hồ sơ phát sinh hôm nay` : `${todayRecords} records today`, icon: DollarSign, tone: "indigo" },
    { label: language === "vi" ? "Cảnh báo chưa đọc" : "Unread alerts", value: unreadNotifications, detail: unreadNotifications ? `${criticalAlerts} ${language === "vi" ? "ưu tiên cao" : "high priority"}` : language === "vi" ? "Hệ thống ổn định" : "System stable", icon: AlertTriangle, tone: unreadNotifications ? "rose" : "slate" }
  ];

  const toneClasses: Record<string, string> = {
    blue: "bg-blue-50 text-blue-700 border-blue-100",
    emerald: "bg-emerald-50 text-emerald-700 border-emerald-100",
    amber: "bg-amber-50 text-amber-700 border-amber-100",
    rose: "bg-rose-50 text-rose-700 border-rose-100",
    indigo: "bg-indigo-50 text-indigo-700 border-indigo-100",
    slate: "bg-slate-50 text-slate-700 border-slate-200"
  };

  const systemStatuses = [
    { name: language === "vi" ? "Cơ sở dữ liệu" : "Database", status: runtime.database },
    { name: "API Gateway", status: runtime.api },
    { name: "Firestore Sync", status: runtime.firestore },
    { name: language === "vi" ? "Thiết bị IoT" : "IoT devices", status: runtime.iot },
    { name: language === "vi" ? "Phiên bảo mật" : "Security session", status: "unknown" },
    { name: "MQTT broker", status: "unknown" },
    { name: language === "vi" ? "Kết nối provider AI" : "AI provider connection", status: aiInventory?.status || "unknown" }
  ];

  const operationalBreakdown = [
    { label: language === "vi" ? "Đang xử lý" : "In progress", value: activeCases, color: "bg-cyan-500" },
    { label: language === "vi" ? "Chờ duyệt" : "Pending review", value: pendingReview, color: "bg-amber-500" },
    { label: language === "vi" ? "Quá hạn" : "Overdue", value: overdueCases, color: "bg-rose-500" },
    { label: language === "vi" ? "Hoàn thành" : "Completed", value: completedCases, color: "bg-emerald-500" }
  ];

  const commandTabs = [
    { id: "overview" as const, label: "Tổng quan Nhân sự & KPI" },
    { id: "hr" as const, label: "Hồ sơ & Định biên HR" },
    { id: "kpi" as const, label: "Hiệu năng KPI & Billable Hours" },
    { id: "security" as const, label: "Bảo mật & WAF (Audit Logs)" },
    { id: "qc" as const, label: "Cảm nhận QC" },
    { id: "api" as const, label: "Cổng API" },
  ];

  const commandViewContent = commandView === "overview" ? (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
      <div className="rounded-xl border border-cyan-100 bg-cyan-50 p-4">
        <p className="text-xs font-black uppercase tracking-wider text-cyan-700">Nhân sự & KPI</p>
        <div className="mt-3 grid grid-cols-2 gap-2"><div><strong className="block text-2xl text-cyan-900">{staffCount}</strong><span className="text-[11px] text-cyan-700">Nhân sự</span></div><div><strong className="block text-2xl text-cyan-900">{assignedRecords}</strong><span className="text-[11px] text-cyan-700">Hồ sơ phụ trách</span></div></div>
        <p className="mt-3 text-xs text-cyan-800">{completionRate}% hồ sơ hoàn thành · {activeCases} đang xử lý</p>
      </div>
      <div className="rounded-xl border border-amber-100 bg-amber-50 p-4">
        <p className="text-xs font-black uppercase tracking-wider text-amber-700">Hồ sơ & Định biên HR</p>
        <div className="mt-3 grid grid-cols-2 gap-2"><div><strong className="block text-2xl text-amber-900">{systemInventory.payroll?.count ?? "--"}</strong><span className="text-[11px] text-amber-700">Bản ghi lương</span></div><div><strong className="block text-2xl text-amber-900">{unassignedRecords}</strong><span className="text-[11px] text-amber-700">Chưa phân công</span></div></div>
        <p className="mt-3 text-xs text-amber-800">Dữ liệu kỳ hiện tại từ HR Payroll API</p>
      </div>
      <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
        <p className="text-xs font-black uppercase tracking-wider text-blue-700">KPI & Billable Hours</p>
        <div className="mt-3 grid grid-cols-2 gap-2"><div><strong className="block text-2xl text-blue-900">{totalIncome === undefined ? "--" : `${(totalIncome / 1_000_000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}M`}</strong><span className="text-[11px] text-blue-700">Thu đã hạch toán</span></div><div><strong className="block text-2xl text-blue-900">{completedCases}</strong><span className="text-[11px] text-blue-700">Hoàn thành</span></div></div>
        <p className="mt-3 text-xs text-blue-800">{overdueCases} quá hạn · {pendingReview} chờ duyệt</p>
      </div>
      <div className="rounded-xl border border-rose-100 bg-rose-50 p-4">
        <p className="text-xs font-black uppercase tracking-wider text-rose-700">Bảo mật & WAF</p>
        <div className="mt-3 grid grid-cols-2 gap-2"><div><strong className="block text-2xl text-rose-900">{auditLogCount ?? "--"}</strong><span className="text-[11px] text-rose-700">Audit logs</span></div><div><strong className="block text-2xl text-rose-900">{unreadNotifications}</strong><span className="text-[11px] text-rose-700">Cảnh báo</span></div></div>
        <p className="mt-3 text-xs text-rose-800">Database: {runtime.database === "online" ? "hoạt động" : "đang kiểm tra"} · API: {runtime.api === "online" ? "hoạt động" : "đang kiểm tra"}</p>
      </div>
      <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-4">
        <p className="text-xs font-black uppercase tracking-wider text-emerald-700">Cảm nhận QC & SLA</p>
        <div className="mt-3 grid grid-cols-2 gap-2"><div><strong className="block text-2xl text-emerald-900">{completionRate}%</strong><span className="text-[11px] text-emerald-700">Hoàn thành</span></div><div><strong className="block text-2xl text-emerald-900">{overdueCases}</strong><span className="text-[11px] text-emerald-700">Quá hạn</span></div></div>
        <p className="mt-3 text-xs text-emerald-800">{activeCases} hồ sơ đang xử lý trong SLA</p>
      </div>
      <div className="rounded-xl border border-[#d8e7e4] bg-[#eef5f4] p-4">
        <p className="text-xs font-black uppercase tracking-wider text-[#01434e]">Cổng API & nền tảng</p>
        <div className="mt-3 grid grid-cols-2 gap-2"><div><strong className={`block text-2xl ${aiProviderStatus === "degraded" ? "text-amber-800" : "text-[#01434e]"}`}>{aiProviderStatus === "configured" ? "SETUP" : aiProviderStatus === "degraded" ? "DEGRADED" : "--"}</strong><span className="text-[11px] text-[#4d6c70]">AI provider</span></div><div><strong className="block text-2xl text-[#01434e]">{systemInventory.metrics?.count ?? "--"}</strong><span className="text-[11px] text-[#4d6c70]">System metrics</span></div></div>
        <p className="mt-3 truncate text-xs text-[#4d6c70]">{aiInventory?.detail || "Chưa xác nhận provider AI"}</p>
      </div>
    </div>
  ) : commandView === "hr" ? (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
      <div className="rounded-xl bg-cyan-50 p-4"><p className="text-xs font-bold text-cyan-700">Nhân sự nội bộ</p><strong className="mt-2 block text-3xl text-cyan-900">{staffCount}</strong><p className="mt-1 text-xs text-cyan-700">Đang quản lý trong ERP</p></div>
      <div className="rounded-xl bg-amber-50 p-4"><p className="text-xs font-bold text-amber-700">Bảng lương kỳ hiện tại</p><strong className="mt-2 block text-3xl text-amber-900">{systemInventory.payroll?.count ?? "--"}</strong><p className="mt-1 text-xs text-amber-700">Bản ghi từ HR Payroll API</p></div>
      <div className="rounded-xl bg-emerald-50 p-4"><p className="text-xs font-bold text-emerald-700">Hồ sơ có người phụ trách</p><strong className="mt-2 block text-3xl text-emerald-900">{assignedRecords}</strong><p className="mt-1 text-xs text-emerald-700">{unassignedRecords} hồ sơ chưa phân công</p></div>
      <div className="md:col-span-3 rounded-xl border border-slate-200 bg-slate-50 p-4"><p className="text-xs font-black uppercase tracking-wider text-slate-500">Tải công việc theo nhân sự</p><div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">{assigneeBreakdown.map(([name, count]) => <div key={name} className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-sm"><span className="font-semibold text-slate-700">{name}</span><strong className="text-cyan-700">{count} hồ sơ</strong></div>)}</div></div>
    </div>
  ) : commandView === "kpi" ? (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
      {[
        ["Tỷ lệ hoàn thành", `${completionRate}%`, `${completedCases}/${totalRecords} hồ sơ`],
        ["Đang xử lý", activeCases, "hồ sơ"],
        ["Quá hạn", overdueCases, "hồ sơ"],
        ["Thu đã hạch toán", totalIncome === undefined ? "--" : `${(totalIncome / 1000000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}M`, "VNĐ quy đổi triệu"],
      ].map(([label, value, detail]) => <div key={String(label)} className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-bold text-slate-500">{label}</p><strong className="mt-2 block text-2xl text-slate-900">{value}</strong><p className="mt-1 text-xs text-slate-500">{detail}</p></div>)}
    </div>
  ) : commandView === "security" ? (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
      {systemStatuses.map(({ name, status }) => {
        const presentation = getSystemHealthPresentation(status, language);
        const statusColor = presentation.tone === "online" ? "text-emerald-700" :
          presentation.tone === "offline" || presentation.tone === "degraded" ? "text-rose-700" :
          presentation.tone === "unavailable" ? "text-slate-700" :
          presentation.tone === "configured" ? "text-sky-700" : "text-amber-700";
        const statusLabel = presentation.tone === "unavailable" && name === "Firestore Sync"
          ? "SQLite-only · chưa kết nối"
          : presentation.label;
        return <div key={name} className="rounded-xl border border-slate-200 bg-slate-50 p-4"><p className="text-xs font-bold text-slate-500">{name}</p><strong className={`mt-2 block text-lg ${statusColor}`}>{statusLabel}</strong></div>;
      })}
      <div className="rounded-xl border border-rose-100 bg-rose-50 p-4 md:col-span-2"><p className="text-xs font-bold text-rose-700">Nhật ký audit</p><strong className="mt-2 block text-2xl text-rose-900">{auditLogCount ?? "--"}</strong><p className="mt-1 text-xs text-rose-700">Bản ghi đang có trong hệ thống</p></div>
      <div className="rounded-xl border border-amber-100 bg-amber-50 p-4 md:col-span-2"><p className="text-xs font-bold text-amber-700">Cảnh báo chưa đọc</p><strong className="mt-2 block text-2xl text-amber-900">{unreadNotifications}</strong><p className="mt-1 text-xs text-amber-700">{criticalAlerts} cảnh báo ưu tiên cao</p></div>
    </div>
  ) : commandView === "qc" ? (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-4">{operationalBreakdown.map((item) => <div key={item.label} className="rounded-xl border border-slate-200 bg-slate-50 p-4"><p className="text-xs font-bold text-slate-500">{item.label}</p><strong className="mt-2 block text-2xl text-slate-900">{item.value}</strong><div className="mt-3 h-2 rounded-full bg-slate-200"><div className={`h-2 rounded-full ${item.color}`} style={{ width: `${Math.min(100, totalRecords ? (item.value / totalRecords) * 100 : 0)}%` }} /></div></div>)}</div>
  ) : commandView === "api" ? (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">{["clients", "finance", "payroll", "audit", "ai", "calls"].map((key) => { const item = systemInventory[key]; const count = key === "audit" ? auditLogCount : item?.count; return <div key={key} className="rounded-xl border border-slate-200 bg-slate-50 p-4"><div className="flex items-center justify-between"><p className="text-xs font-bold uppercase text-slate-500">{key}</p><span className={`h-2.5 w-2.5 rounded-full ${item?.status === "online" ? "bg-emerald-500" : item?.status === "empty" ? "bg-amber-500" : "bg-slate-400"}`} /></div><strong className="mt-2 block text-2xl text-slate-900">{count ?? "--"}</strong><p className="mt-1 truncate text-xs text-slate-500">{item?.detail || "Chưa có phản hồi chi tiết"}</p></div>; })}</div>
  ) : null;

  const latestNotifications = [...notifications].slice(0, 4);

  return (
    <div className="w-full min-w-0 space-y-5">
      <div className="rounded-2xl border border-[#e7dfd3] bg-[linear-gradient(135deg,#fffdfb_0%,#f6f0e7_100%)] p-4 shadow-[0_18px_40px_-28px_rgba(15,47,61,0.18)] sm:p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div className="min-w-0">
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[var(--color-primary)]/80 sm:text-[11px] sm:tracking-[0.22em]">LawFirm ERP / Overview</p>
            <h1 className="mt-2 break-words text-2xl font-black leading-tight tracking-[0] text-slate-900 font-serif sm:text-3xl">{language === "vi" ? "Tổng quan hệ thống" : "System overview"}</h1>
            <p className="mt-2 max-w-2xl text-xs leading-relaxed text-slate-500 sm:text-sm">{language === "vi" ? "Tổng hợp hoạt động nghiệp vụ, sức khỏe hệ thống và các chỉ số cần theo dõi trong thời gian thực." : "Operational summary of the legal workflow, system health, and key metrics requiring attention."}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="rounded-xl border border-[#e7dfd3] bg-[#f5f1ea] px-3 py-2 text-right shadow-inner shadow-[rgba(15,47,61,0.02)]">
              <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">{language === "vi" ? "Cập nhật" : "Refresh"}</div>
              <div className="mt-1 text-xs font-semibold text-slate-700">{new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}</div>
            </div>
            <div className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold ${runtime.api === "online" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
              <span className={`h-2.5 w-2.5 rounded-full ${runtime.api === "online" ? "bg-emerald-500" : "bg-amber-500"}`} />
              {runtime.api === "online" ? (language === "vi" ? "API đang hoạt động" : "API online") : (language === "vi" ? "Đang kiểm tra API" : "Checking API")}
            </div>
          </div>
        </div>
      </div>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {cards.map((card) => {
          const Icon = card.icon;
          const target = card.tone === "indigo" ? "finance" : card.label.includes("hồ sơ") ? "records" : card.label.includes("Cảnh báo") ? "security" : card.label.includes("Nhân sự") ? "hr_profiles" : "reports";
          return (
            <button
              key={card.label}
              onClick={() => onNavigate?.(target)}
              className="group min-h-[132px] rounded-xl border border-[#e7dfd3] bg-[#fffdfb] p-3.5 text-left shadow-[0_16px_36px_-26px_rgba(15,47,61,0.2)] transition hover:-translate-y-0.5 hover:border-[var(--color-primary)]/20 hover:shadow-[0_20px_40px_-24px_rgba(15,47,61,0.22)] sm:min-h-[142px] sm:p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${toneClasses[card.tone]}`}><Icon size={17} /></span>
                <span className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">Chi tiết</span>
              </div>
              <strong className="mt-4 block text-3xl font-black tracking-tight text-slate-950">
                {card.value === null ? "--" : card.tone === "indigo" ? formatDashboardCurrency(Number(card.value), language) : Number(card.value).toLocaleString("vi-VN")}
              </strong>
              <div className="mt-1 flex items-end justify-between gap-2">
                <span className="text-xs font-bold text-slate-700">{card.label}</span>
                <span className={`text-[11px] font-semibold ${card.tone === "rose" ? "text-rose-600" : "text-slate-500"}`}>{card.detail}</span>
              </div>
            </button>
          );
        })}
      </section>

      <section className="rounded-2xl border border-[#e7dfd3] bg-[#fffdfb] p-4 shadow-[0_16px_34px_-28px_rgba(15,47,61,0.18)] md:p-5">
        <div className="flex flex-col gap-1 border-b border-[#efe6dc] pb-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-cyan-700">ERP Command Center</p>
            <h2 className="mt-1 text-xl font-black text-slate-900">Truy cập nhanh toàn hệ thống</h2>
          </div>
          <p className="text-xs text-slate-500">Số liệu được đọc trực tiếp từ backend; nhấn biểu tượng mở để xem module chi tiết.</p>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {moduleAccessCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.target}
                onClick={() => onNavigate?.(card.target)}
                className={`group rounded-xl border border-slate-100 p-3 text-left transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md ${card.tone}`}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/80"><Icon size={17} /></span>
                  <span className="text-2xl font-black tracking-tight">{card.value}</span>
                </div>
                <p className="mt-3 text-sm font-black">{card.label}</p>
                <p className="mt-1 min-h-[30px] text-[11px] leading-4 opacity-75">{card.detail}</p>
                <span className="mt-2 inline-block text-[10px] font-black uppercase tracking-wider opacity-60 transition group-hover:opacity-100">Xem chi tiết →</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="rounded-2xl border border-[#e7dfd3] bg-[#fffdfb] p-5 shadow-[0_16px_34px_-28px_rgba(15,47,61,0.18)]">
        <div className="flex flex-col gap-1 border-b border-[#efe6dc] pb-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-cyan-700">Legal domains</p>
            <h2 className="mt-1 text-xl font-black text-slate-900">Năm lĩnh vực pháp lý dùng chung một lớp dữ liệu</h2>
          </div>
          <p className="text-xs text-slate-500">Số liệu tổng hợp toàn hệ thống; danh sách hồ sơ chi tiết vẫn theo quyền truy cập.</p>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
          {legalDomains.map((domain, index) => (
            <div key={domain.key} className="relative overflow-hidden rounded-xl border border-slate-100 bg-slate-50 p-4">
              <span className={`absolute left-0 top-0 h-1 w-full ${["bg-[#01434e]", "bg-[#0d6870]", "bg-[#c2a040]", "bg-emerald-500", "bg-slate-400"][index]}`} />
              <p className="mt-1 text-sm font-black text-slate-800">{domain.label}</p>
              <strong className="mt-4 block text-3xl font-black text-slate-950">{domain.total}</strong>
              <div className="mt-3 flex justify-between text-[11px] text-slate-500"><span>{domain.active} đang xử lý</span><span className={domain.overdue ? "font-bold text-rose-600" : "text-emerald-600"}>{domain.overdue} quá hạn</span></div>
            </div>
          ))}
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-[#e4ddd1] bg-[#fffdfb] p-4 text-slate-900 shadow-[0_16px_44px_-30px_rgba(15,47,61,0.18)] md:p-6">
        <div className="flex flex-col gap-4 border-b border-[#e4ddd1] pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#e7f2f1] text-xl text-[#01434e]">
              <ShieldCheck size={22} />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#01434e]">Trung tâm Điều hành &amp; Quản trị Nhân sự</div>
              <div className="mt-1 text-sm text-slate-600">Thống kê tổng thể và chỉ số hoạt động theo thời gian thực.</div>
            </div>
          </div>
          <div className="flex items-center gap-2 self-start lg:self-auto">
            <span className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.18em] ${runtime.api === "online" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-800"}`}>
              <span className={`h-2 w-2 rounded-full ${runtime.api === "online" ? "bg-emerald-600" : "bg-amber-600"}`} />
              {runtime.api === "online" ? "API LIVE" : "API ĐANG KIỂM TRA"}
            </span>
            <button onClick={onRefresh} className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50">Làm mới</button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2 border-b border-[#e4ddd1] pb-4 text-[11px] font-semibold text-slate-600">
          {commandTabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setCommandView(tab.id)}
              className={`rounded-lg px-3 py-2 transition ${commandView === tab.id ? "bg-[#01434e] text-white shadow-sm" : "bg-[#f3efe8] text-slate-700 hover:bg-[#ece7de]"}`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="mt-4 rounded-2xl border border-[#e4ddd1] bg-[#fffdfb] p-4 text-slate-900">{commandViewContent}</div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Tổng số hồ sơ", value: totalRecords.toLocaleString("vi-VN"), eta: `${legalDomains.length} phân hệ nghiệp vụ` },
            { label: "Đang xử lý", value: activeCases.toLocaleString("vi-VN"), eta: `${Math.round((activeCases / Math.max(totalRecords, 1)) * 100)}% đang xử lý` },
            { label: "Sự kiện hôm nay", value: Math.max(0, todayEvents).toLocaleString("vi-VN"), eta: `${Math.max(0, overdueCases)} hồ sơ cần chú ý` },
            { label: "Tổng thu đã hạch toán", value: formatDashboardCurrency(totalIncome, language), eta: "Giao dịch thu đã hoàn tất" }
          ].map((card) => (
            <div key={card.label} className="rounded-2xl border border-[#e4ddd1] bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-slate-600">{card.label}</div>
                <div className="rounded-xl bg-[#e7f2f1] p-2 text-[#01434e]"><BarChart3 size={18} /></div>
              </div>
              <div className="mt-5 text-4xl font-black leading-none text-slate-900">{card.value}</div>
              <div className="mt-2 text-xs text-slate-600">{card.eta}</div>
            </div>
          ))}
        </div>

        <div className="mt-5 rounded-2xl border border-[#d9e5e3] bg-[#f3f8f7] px-4 py-3 text-sm text-slate-700">
          <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-[#e7f2f1] p-2 text-[#01434e]"><Cpu size={16} /></div>
              <div>
                <div className="font-bold text-slate-900">AI Copilot Điều hành Hãng luật</div>
                <div className="text-xs text-slate-600">
                  {aiInventory?.detail || "Chưa xác minh trạng thái AI"}
                </div>
              </div>
            </div>
            <button onClick={onRefresh} className="rounded-xl border border-[#d9e5e3] bg-white px-3 py-1.5 text-xs font-bold text-[#01434e] transition-colors hover:bg-[#e7f2f1]">Làm mới dữ liệu</button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 xl:grid-cols-4">
          {[
            { label: "Tổng số hồ sơ", value: `${totalRecords}`, note: `${pendingReview} đang chờ xử lý` },
            { label: "Tỷ lệ hoàn thành", value: `${completionRate}%`, note: `${completedCases} hồ sơ đã xong` },
            { label: "Thu đã hạch toán", value: formatDashboardCurrency(totalIncome, language), note: "Giao dịch thu đã hoàn tất" },
            { label: "Đội ngũ luật sư & KPI", value: `${staffCount}`, note: `${assignedRecords} hồ sơ đã có người phụ trách` },
          ].map((item) => (
            <div key={item.label} className="rounded-2xl border border-[#e4ddd1] bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">{item.label}</span>
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#e7f2f1] text-[#01434e]"><Activity size={15} /></span>
              </div>
              <div className="mt-4 text-3xl font-black text-slate-900">{item.value}</div>
              <div className="mt-2 text-xs text-slate-600">{item.note}</div>
            </div>
          ))}
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-2">
          <div className="min-w-0 rounded-2xl border border-[#e4ddd1] bg-white p-4 shadow-sm xl:col-span-2">
            <h3 className="text-lg font-black text-slate-900">{language === "vi" ? "Xu hướng tiếp nhận hồ sơ hằng ngày" : "Daily record intake trend"}</h3>
            <p className="mt-1 text-xs text-slate-600">{language === "vi" ? "14 ngày gần nhất · tính theo ngày tiếp nhận được ghi trên hồ sơ." : "Last 14 days · based on record intake dates."}</p>
            <div className="mt-4 h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={dailyTrend} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e4ddd1" />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#5d6878" }} axisLine={{ stroke: "#e4ddd1" }} tickLine={false} minTickGap={18} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#5d6878" }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#fffdfb", border: "1px solid #e4ddd1", borderRadius: 12, color: "#142333" }}
                    formatter={(value) => [Number(value ?? 0).toLocaleString(language === "vi" ? "vi-VN" : "en-US"), language === "vi" ? "Hồ sơ" : "Records"]}
                  />
                  <Line type="monotone" dataKey="records" name={language === "vi" ? "Hồ sơ tiếp nhận" : "Records received"} stroke="#0d6870" strokeWidth={3} dot={{ r: 3, fill: "#0d6870" }} activeDot={{ r: 6 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            {!dailyHasData && <p className="text-center text-xs text-slate-500">{language === "vi" ? "Chưa có hồ sơ tiếp nhận trong 14 ngày gần nhất." : "No records received in the last 14 days."}</p>}
          </div>

          <div className="min-w-0 rounded-2xl border border-[#e4ddd1] bg-white p-4 shadow-sm">
            <h3 className="text-lg font-black text-slate-900">{language === "vi" ? "Hồ sơ tiếp nhận theo tháng" : "Records opened by month"}</h3>
            <p className="mt-1 text-xs text-slate-600">{language === "vi" ? "Số hồ sơ phát sinh trong 6 tháng gần nhất." : "New records over the last 6 months."}</p>
            <div className="mt-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyTrend} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e4ddd1" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#5d6878" }} axisLine={{ stroke: "#e4ddd1" }} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#5d6878" }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#fffdfb", border: "1px solid #e4ddd1", borderRadius: 12, color: "#142333" }}
                    formatter={(value) => [Number(value ?? 0).toLocaleString(), language === "vi" ? "Hồ sơ" : "Records"]}
                  />
                  <Bar dataKey="records" name={language === "vi" ? "Hồ sơ" : "Records"} fill="#0d6870" radius={[6, 6, 0, 0]} maxBarSize={40} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            {!monthlyHasData && <p className="text-center text-xs text-slate-500">{language === "vi" ? "Chưa có hồ sơ phát sinh trong 6 tháng gần nhất." : "No new records in the last 6 months."}</p>}
          </div>

          <div className="min-w-0 rounded-2xl border border-[#e4ddd1] bg-white p-4 shadow-sm">
            <h3 className="text-lg font-black text-slate-900">{language === "vi" ? "Thu - chi theo tháng" : "Monthly income and expenses"}</h3>
            <p className="mt-1 text-xs text-slate-600">{language === "vi" ? "Chỉ tính giao dịch đã hoàn tất; đơn vị triệu đồng." : "Completed transactions only; amounts in millions of VND."}</p>
            <div className="mt-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={financialTrend} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e4ddd1" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#5d6878" }} axisLine={{ stroke: "#e4ddd1" }} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: "#5d6878" }} axisLine={false} tickLine={false} tickFormatter={(value) => `${Number(value).toLocaleString()}M`} />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#fffdfb", border: "1px solid #e4ddd1", borderRadius: 12, color: "#142333" }}
                    formatter={(value) => [
                      `${Number(value ?? 0).toLocaleString(language === "vi" ? "vi-VN" : "en-US", { maximumFractionDigits: 1 })}M ${language === "vi" ? "đồng" : "VND"}`,
                      language === "vi" ? "Thu/Chi" : "Income/expenses",
                    ]}
                  />
                  <Legend wrapperStyle={{ color: "#4d5b6b", fontSize: 11 }} />
                  <Bar dataKey="income" name={language === "vi" ? "Thu" : "Income"} fill="#176b45" radius={[5, 5, 0, 0]} maxBarSize={28} />
                  <Bar dataKey="expenses" name={language === "vi" ? "Chi" : "Expenses"} fill="#b84d45" radius={[5, 5, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            {!financeHasData && <p className="text-center text-xs text-slate-500">{language === "vi" ? "Không có giao dịch thu/chi đã hoàn tất trong 6 tháng gần nhất." : "No completed income or expense transactions in the last 6 months."}</p>}
          </div>

          <div className="min-w-0 rounded-2xl border border-[#e4ddd1] bg-white p-4 shadow-sm">
            <h3 className="text-lg font-black text-slate-900">{language === "vi" ? "Phân bổ hồ sơ theo trạng thái" : "Records by workflow status"}</h3>
            <p className="mt-1 text-xs text-slate-600">{language === "vi" ? "Tỷ trọng trạng thái trên các hồ sơ hiện có." : "Workflow status share across available records."}</p>
            <div className="relative mt-3 h-64">
              {statusChartData.length ? (
                <>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={statusChartData} dataKey="count" nameKey="name" innerRadius={62} outerRadius={92} paddingAngle={3} stroke="none">
                        {statusChartData.map((item, index) => <Cell key={item.name} fill={statusColors[index % statusColors.length]} />)}
                      </Pie>
                      <Tooltip
                        contentStyle={{ backgroundColor: "#fffdfb", border: "1px solid #e4ddd1", borderRadius: 12, color: "#142333" }}
                        formatter={(value, name) => [Number(value ?? 0).toLocaleString(), name]}
                      />
                      <Legend verticalAlign="bottom" height={32} wrapperStyle={{ color: "#4d5b6b", fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center pb-8">
                    <div className="text-center">
                      <strong className="block text-2xl font-black text-slate-900">{statusChartData.reduce((sum, item) => sum + item.count, 0).toLocaleString()}</strong>
                      <span className="text-[11px] text-slate-500">{language === "vi" ? "hồ sơ" : "records"}</span>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex h-full flex-col items-center justify-center">
                  <div className="flex h-40 w-40 items-center justify-center rounded-full border-[18px] border-slate-700/70">
                    <div className="text-center"><strong className="block text-2xl font-black text-slate-900">0</strong><span className="text-[11px] text-slate-500">{language === "vi" ? "hồ sơ" : "records"}</span></div>
                  </div>
                  <p className="mt-3 text-xs text-slate-500">{language === "vi" ? "Chưa có hồ sơ để phân tích trạng thái." : "No records available for status analysis."}</p>
                </div>
              )}
            </div>
          </div>

          <div className="min-w-0 rounded-2xl border border-[#e4ddd1] bg-white p-4 shadow-sm">
            <h3 className="text-lg font-black text-slate-900">{language === "vi" ? "Khối lượng hồ sơ theo lĩnh vực" : "Records by practice area"}</h3>
            <p className="mt-1 text-xs text-slate-600">{language === "vi" ? "Các lĩnh vực có số hồ sơ nhiều nhất." : "Practice areas with the most records."}</p>
            <div className="mt-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={moduleChartData} layout="vertical" margin={{ top: 4, right: 12, left: 8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e4ddd1" />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: "#5d6878" }} axisLine={{ stroke: "#e4ddd1" }} tickLine={false} />
                  <YAxis type="category" dataKey="name" width={104} interval={0} tick={{ fontSize: 10, fill: "#4d5b6b" }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#fffdfb", border: "1px solid #e4ddd1", borderRadius: 12, color: "#142333" }}
                    formatter={(value) => [Number(value ?? 0).toLocaleString(), language === "vi" ? "Hồ sơ" : "Records"]}
                  />
                  <Bar dataKey="count" name={language === "vi" ? "Hồ sơ" : "Records"} fill="#0d6870" radius={[0, 6, 6, 0]} maxBarSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            {totalRecords === 0 && <p className="text-center text-xs text-slate-500">{language === "vi" ? "Hiện chưa có hồ sơ trong các phân hệ." : "There are no records in the practice areas yet."}</p>}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-black text-slate-900">Bản đồ toàn cảnh ERP</h2>
            <p className="mt-1 text-xs text-slate-500">Quy mô dữ liệu hiện tại được đọc trực tiếp từ các API nghiệp vụ.</p>
          </div>
          <button onClick={onRefresh} className="text-xs font-bold text-cyan-700 hover:text-cyan-900">Kiểm tra mới 30 giây</button>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-cyan-100 bg-cyan-50 p-4">
            <div className="flex items-center justify-between"><Layers size={18} className="text-cyan-700" /><strong className="text-xl text-cyan-900">{totalRecords}</strong></div>
            <p className="mt-3 text-sm font-black text-cyan-900">Hồ sơ nghiệp vụ</p>
            <p className="mt-1 text-[11px] text-cyan-700">{moduleBreakdown.length} phân hệ có dữ liệu hoạt động</p>
          </div>
          {inventoryCards.filter(card => card.key !== "records").map((card) => {
            const item = systemInventory[card.key] || { count: null, status: "unconfirmed" as const };
            const Icon = card.icon;
            const statusLabel = item.status === "online" ? "Có dữ liệu" :
              item.status === "empty" ? "Không có bản ghi" :
              item.status === "configured" ? "Đã cấu hình · chưa xác minh" :
              item.status === "degraded" ? "Dịch vụ suy giảm" : "Chưa xác nhận";
            const statusColor = item.status === "online" ? "text-emerald-700" :
              item.status === "empty" ? "text-amber-700" :
              item.status === "degraded" ? "text-rose-700" :
              item.status === "configured" ? "text-sky-700" : "text-slate-500";
            return (
              <button key={card.key} onClick={() => card.target && onNavigate?.(card.target)} disabled={!card.target} className={`rounded-xl border border-slate-100 ${card.bg} p-4 text-left transition ${card.target ? "cursor-pointer hover:-translate-y-0.5 hover:shadow-md" : "cursor-default"}`}>
                <div className="flex items-center justify-between"><Icon size={18} className={card.color} /><strong className="text-xl text-slate-800">{item.count === null ? "--" : item.count.toLocaleString("vi-VN")}</strong></div>
                <p className="mt-3 text-sm font-black text-slate-700">{card.label}</p>
                <p className={`mt-1 text-[11px] font-semibold ${statusColor}`}>{statusLabel}</p>
                {item.detail && <p className="mt-1 truncate text-[10px] text-slate-500">{item.detail}</p>}
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg font-black text-slate-900">{language === "vi" ? "Giám sát sức khỏe hệ thống" : "System health monitor"}</h2>
              <p className="mt-1 text-xs text-slate-500">Kiểm tra nền tảng, API và tất cả module quan trọng.</p>
            </div>
            <Database size={18} className="text-emerald-700" />
          </div>
          <div className="mt-4 space-y-3">
            {systemStatuses.map(({ name, status }) => {
              const presentation = getSystemHealthPresentation(status, language);
              const online = presentation.tone === "online";
              const unknown = presentation.tone === "unknown";
              const statusColor = online ? "text-emerald-700" :
                presentation.tone === "offline" || presentation.tone === "degraded" ? "text-rose-700" :
                presentation.tone === "configured" ? "text-sky-700" :
                presentation.tone === "unavailable" ? "text-slate-700" : "text-amber-700";
              return (
                <div key={name} className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                    <span className={`h-2.5 w-2.5 rounded-full ${online ? "bg-emerald-500" : unknown ? "bg-amber-500" : presentation.tone === "configured" ? "bg-sky-500" : presentation.tone === "unavailable" ? "bg-slate-400" : "bg-rose-500"}`} />
                    {name}
                  </div>
                  <span className={`text-xs font-bold ${statusColor}`}>
                    {presentation.tone === "unavailable" && name === "Firestore Sync" ? "SQLite-only · chưa kết nối" : presentation.label}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg font-black text-slate-900">{language === "vi" ? "Cảnh báo & thông báo" : "Alerts & notices"}</h2>
              <p className="mt-1 text-xs text-slate-500">Nhiệm vụ cần chú ý từ các module trong hệ thống.</p>
            </div>
            <AlertTriangle size={18} className="text-amber-700" />
          </div>
          <div className="mt-4 space-y-3">
            {latestNotifications.length ? latestNotifications.map((item, index) => (
              <div key={item.id || index} className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-bold text-slate-800">{item.title || item.message || (language === "vi" ? "Thông báo mới" : "New alert")}</p>
                  {!item.read && <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />}
                </div>
                <p className="mt-2 text-xs text-slate-500">{item.message || item.detail || (language === "vi" ? "Cần xem xét" : "Needs review")}</p>
              </div>
            )) : <p className="py-6 text-center text-sm text-slate-400">{language === "vi" ? "Không có cảnh báo mới." : "No new alerts."}</p>}
          </div>
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-black text-slate-900">{language === "vi" ? "Sơ đồ hoạt động & hồ sơ gần đây" : "Active workload & recent records"}</h2>
            <p className="mt-1 text-xs text-slate-500">Danh sách cập nhật gần đây từ hệ thống ERP thực.</p>
          </div>
          <Briefcase size={18} className="text-cyan-700" />
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
          {recentRecords.length ? recentRecords.map((record, index) => (
            <div key={record.id || index} className="rounded-xl border border-slate-100 bg-slate-50 p-3">
              <p className="text-xs font-black uppercase tracking-[0.12em] text-slate-400">{record.status || "Chưa cập nhật"}</p>
              <p className="mt-2 text-sm font-bold text-slate-800">{record.title || record.name || `Hồ sơ ${record.id}`}</p>
              <p className="mt-2 text-[11px] text-slate-500">{record.client || "Chưa có khách hàng"} • {record.mainAssignee || "Chưa phân công"}</p>
            </div>
          )) : <p className="col-span-full py-8 text-center text-sm text-slate-400">{language === "vi" ? "Chưa có dữ liệu hồ sơ." : "No records available yet."}</p>}
        </div>
      </section>
    </div>
  );
}