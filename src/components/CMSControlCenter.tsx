import React, { useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  Bell,
  BookOpen,
  CheckCircle2,
  Clock3,
  Cloud,
  Eye,
  FileText,
  LayoutDashboard,
  ListChecks,
  Mail,
  MessageSquare,
  Newspaper,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  Users,
  Briefcase,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  CartesianGrid,
  Legend,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fetchApi } from "../utils/api";
import { getCmsPublicationStatus } from "../utils/cmsPublicationStatus";
import type { DashboardRecordSummary } from "../modules/system/dashboardStats";
import DashboardWidget from "./DashboardWidget";

interface CMSControlCenterProps {
  user: any;
  language?: string;
}

type SourceState<T> = { data: T; loading: boolean; error: string | null };

interface SystemDashboardCounts {
  records: number;
  clients: number;
  personnel: number;
  recordStats: DashboardRecordSummary;
}

interface StaffKpiRow {
  id: string;
  employee_name: string;
  title?: string;
  role?: string;
  practice_areas?: string;
  total_score: number;
  rank?: string;
  billable_hours?: number;
  client_meetings?: number;
}

const emptyStats = {
  chartData: [],
  summary: { totalMessages: 0, unreadMessages: 0, totalVisitorsThisMonth: 0, totalPageViewsThisMonth: 0, totalChatsThisMonth: 0 },
  legalServicesPerformance: [],
};

const contentLabels: Record<string, string> = {
  news: "Tin tức",
  services: "Lĩnh vực hoạt động",
  legalServices: "Dịch vụ pháp lý",
  team: "Đội ngũ",
  recruitment: "Tuyển dụng",
};
const publicListingContentTypes = new Set(["legalServices", "team", "recruitment"]);

export default function CMSControlCenter({ language = "vi" }: CMSControlCenterProps) {
  const [refreshing, setRefreshing] = useState(false);
  const [stats, setStats] = useState<SourceState<any>>({ data: emptyStats, loading: true, error: null });
  const [operations, setOperations] = useState<SourceState<SystemDashboardCounts | null>>({ data: null, loading: true, error: null });
  const [staffKpis, setStaffKpis] = useState<SourceState<StaffKpiRow[]>>({ data: [], loading: true, error: null });
  const [content, setContent] = useState<SourceState<Record<string, any[]>>>({ data: {}, loading: true, error: null });
  const [trafficRange, setTrafficRange] = useState<7 | 14 | 30>(30);
  const isVi = language === "vi";

  const loadDashboard = async () => {
    setRefreshing(true);
    setStats((current) => ({ ...current, loading: true, error: null }));
    setOperations((current) => ({ ...current, loading: true, error: null }));
    setStaffKpis((current) => ({ ...current, loading: true, error: null }));
    setContent((current) => ({ ...current, loading: true, error: null }));

    const [statsResult, operationsResult, kpiResult, ...contentResults] = await Promise.allSettled([
      (async () => {
        const response = await fetchApi("/api/stats");
        if (!response.ok) throw new Error(`CMS stats: HTTP ${response.status}`);
        return response.json();
      })(),
      (async () => {
        const response = await fetchApi("/api/system/dashboard/overview");
        if (!response.ok) throw new Error(`System dashboard: HTTP ${response.status}`);
        const payload = await response.json();
        if (!payload?.success || !payload.counts?.recordStats) {
          throw new Error("System dashboard returned an invalid response.");
        }
        return payload.counts as SystemDashboardCounts;
      })(),
      (async () => {
        const now = new Date();
        const query = new URLSearchParams({ month: String(now.getMonth() + 1), year: String(now.getFullYear()) });
        const response = await fetchApi(`/api/hr/kpi?${query.toString()}`);
        if (!response.ok) throw new Error(`HR KPI: HTTP ${response.status}`);
        const payload = await response.json();
        if (!payload?.success || !Array.isArray(payload.data)) {
          throw new Error("HR KPI returned an invalid response.");
        }
        return payload.data as StaffKpiRow[];
      })(),
      ...[
        ["news", "/api/news"],
        ["services", "/api/services"],
        ["legalServices", "/api/legal-services"],
        ["team", "/api/team"],
        ["recruitment", "/api/recruitment"],
      ].map(async ([key, url]) => {
        const response = await fetchApi(url);
        if (!response.ok) throw new Error(`${key}: HTTP ${response.status}`);
        const payload = await response.json();
        const rows = Array.isArray(payload) ? payload : payload.data;
        return [key, Array.isArray(rows) ? rows : []] as const;
      }),
    ]);

    if (statsResult.status === "fulfilled") {
      setStats({ data: statsResult.value, loading: false, error: null });
    } else {
      setStats({ data: emptyStats, loading: false, error: "Không thể tải dữ liệu thống kê CMS." });
    }

    if (operationsResult?.status === "fulfilled") {
      setOperations({ data: operationsResult.value, loading: false, error: null });
    } else {
      setOperations({ data: null, loading: false, error: "Không thể tải thống kê hoạt động hồ sơ." });
    }

    if (kpiResult?.status === "fulfilled") {
      setStaffKpis({ data: kpiResult.value, loading: false, error: null });
    } else {
      setStaffKpis({ data: [], loading: false, error: "Không thể tải KPI nhân sự tháng hiện tại (cần quyền xem dữ liệu nhân sự)." });
    }

    const nextContent: Record<string, any[]> = {};
    let contentError = false;
    contentResults.forEach((result) => {
      if (result.status === "fulfilled") nextContent[result.value[0]] = result.value[1];
      else contentError = true;
    });
    setContent({ data: nextContent, loading: false, error: contentError ? "Một số nguồn nội dung chưa tải được." : null });
    setRefreshing(false);
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const summary = stats.data.summary || emptyStats.summary;
  const recordStats = operations.data?.recordStats;
  const chartData = Array.isArray(stats.data.chartData) ? stats.data.chartData : [];
  const now = new Date();
  const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const currentMonthTraffic = chartData.filter((row: any) => String(row.date || "").startsWith(monthKey));
  const recentContent = Object.entries(content.data)
    .flatMap(([type, rows]) => rows.map((row: any) => ({ ...row, contentType: type })))
    .sort((a: any, b: any) => String(b.updated_at || b.created_at || b.date || "").localeCompare(String(a.updated_at || a.created_at || a.date || "")))
    .slice(0, 6);

  const contentRows = Object.entries(content.data).flatMap(([type, rows]) => rows.map(row => ({
    row,
    status: getCmsPublicationStatus(row, publicListingContentTypes.has(type)),
  })));
  const publicationStatusCount = contentRows.filter(item => item.status !== "unknown").length;
  const publishedCount = contentRows.filter(item => item.status === "published").length;
  const draftCount = contentRows.filter(item => item.status === "draft").length;
  const pendingReviewCount = contentRows.filter(item => item.status === "pending").length;
  const unknownStatusCount = contentRows.filter(item => item.status === "unknown").length;
  const contentTotal = Object.values(content.data).reduce((total, rows) => total + rows.length, 0);
  const publicationRate = contentTotal ? Math.round((publishedCount / contentTotal) * 100) : 0;
  const visitorCount = currentMonthTraffic.reduce((total: number, row: any) => total + (Number(row.visitors) || 0), 0);
  const pageViewCount = currentMonthTraffic.reduce((total: number, row: any) => total + (Number(row.page_views) || 0), 0);
  const chatCount = currentMonthTraffic.reduce((total: number, row: any) => total + (Number(row.chats) || 0), 0);
  const engagementRate = visitorCount ? Math.round((chatCount / visitorCount) * 1000) / 10 : 0;
  const hasLiveMetrics = contentTotal > 0 || visitorCount > 0 || chatCount > 0 || Number(summary.unreadMessages || 0) > 0;
  const formatEmptyMetric = (value: number, emptyLabel = "Chưa có dữ liệu") => {
    if (value > 0) return value.toLocaleString("vi-VN");
    return hasLiveMetrics ? "0" : emptyLabel;
  };
  const formatWorkflowValue = (value: number) => (value > 0 ? value.toLocaleString("vi-VN") : "Chưa có");
  const getContentStatus = (row: any, publiclyVisibleByDefault = false) => {
    const status = getCmsPublicationStatus(row, publiclyVisibleByDefault);
    if (status === "published") return { label: "Đã xuất bản", className: "bg-emerald-50 text-emerald-700 border-emerald-100" };
    if (status === "draft") return { label: "Bản nháp", className: "bg-amber-50 text-amber-700 border-amber-100" };
    if (status === "pending") return { label: "Chờ phê duyệt", className: "bg-amber-50 text-amber-700 border-amber-100" };
    return { label: "Chưa có trạng thái", className: "bg-slate-50 text-slate-600 border-slate-200" };
  };
  const formatContentDate = (row: any) => {
    const rawDate = row.updated_at || row.created_at || row.date;
    if (!rawDate) return "Chưa có ngày";
    const date = new Date(rawDate);
    return Number.isNaN(date.getTime()) ? String(rawDate) : date.toLocaleDateString("vi-VN");
  };
  const contentHealth = Object.entries(contentLabels).map(([key, label]) => {
    const rows = content.data[key] || [];
    const statuses = rows.map(row => getCmsPublicationStatus(row, publicListingContentTypes.has(key)));
    const tracked = statuses.filter(status => status !== "unknown").length;
    const published = statuses.filter(status => status === "published").length;
    return { key, label, total: rows.length, tracked, published, percentage: tracked ? Math.round((published / tracked) * 100) : 0 };
  });
  const contentTypeChartData = contentHealth.filter(({ total }) => total > 0).map(({ label, total }) => ({ label, total }));
  const contentStatusChartData = [
    { name: "Đã xuất bản", value: publishedCount, color: "#10b981" },
    { name: "Bản nháp", value: draftCount, color: "#f59e0b" },
    { name: "Chờ phê duyệt", value: pendingReviewCount, color: "#3b82f6" },
    { name: "Chưa xác định", value: unknownStatusCount, color: "#94a3b8" },
  ].filter(({ value }) => value > 0);
  const workflowChecks = [
    { label: "Nội dung đã xuất bản", value: `${publishedCount}/${contentTotal} đã xuất bản`, complete: contentTotal > 0 && publicationStatusCount === contentTotal && publishedCount === contentTotal, icon: CheckCircle2 },
    { label: "Bản nháp cần hoàn thiện", value: draftCount > 0 ? draftCount : "Chưa có", complete: draftCount === 0, icon: BookOpen },
    { label: "Nội dung chờ phê duyệt", value: pendingReviewCount > 0 ? pendingReviewCount : "Chưa có", complete: pendingReviewCount === 0, icon: AlertCircle },
    { label: "Nội dung chưa rõ trạng thái", value: unknownStatusCount > 0 ? unknownStatusCount : "Chưa có", complete: unknownStatusCount === 0, icon: AlertCircle },
    { label: "Tin nhắn đang chờ xử lý", value: Number(summary.unreadMessages || 0) > 0 ? Number(summary.unreadMessages || 0) : "Chưa có", complete: Number(summary.unreadMessages || 0) === 0, icon: MessageSquare },
  ];

  const kpis = [
    { label: "Tổng nội dung", value: contentTotal, icon: FileText, tone: "text-slate-900", note: "Tin tức, lĩnh vực, dịch vụ, đội ngũ và tuyển dụng" },
    { label: "Đã xuất bản", value: publishedCount, icon: CheckCircle2, tone: "text-emerald-700", note: unknownStatusCount ? `${unknownStatusCount} nội dung chưa xác định trạng thái` : "Theo trạng thái thực tế" },
    { label: "Bản nháp", value: draftCount, icon: BookOpen, tone: "text-amber-700", note: "Cần hoàn thiện nếu có" },
    { label: "Tin nhắn chưa đọc", value: Number(summary.unreadMessages || 0), icon: Bell, tone: "text-rose-700", note: "Từ hệ thống tin nhắn" },
  ];

  const contentCards = Object.entries(contentLabels).map(([key, label]) => ({
    key,
    label,
    count: content.data[key]?.length || 0,
    icon: key === "news" ? Newspaper : key === "team" ? Users : key === "recruitment" ? Briefcase : FileText,
  }));
  const operationalMetrics = [
    { label: "Hồ sơ trong phạm vi", value: recordStats?.total, note: "Theo quyền truy cập hiện tại", color: "text-slate-900", icon: Briefcase },
    { label: "Đang xử lý", value: recordStats?.activeCases, note: "Hồ sơ đang giải quyết", color: "text-blue-700", icon: Activity },
    { label: "Chờ duyệt", value: recordStats?.pendingReview, note: "Hồ sơ chờ xử lý hoặc phê duyệt", color: "text-amber-700", icon: Clock3 },
    { label: "Khách hàng", value: operations.data?.clients, note: "Tổng hồ sơ khách hàng", color: "text-emerald-700", icon: Users },
  ];
  const recordStatusChartData = recordStats ? [
    { name: "Đang xử lý", value: recordStats.activeCases, color: "#3b82f6" },
    { name: "Hoàn thành", value: recordStats.completedCases, color: "#10b981" },
    { name: "Chờ duyệt", value: recordStats.pendingReview, color: "#f59e0b" },
    { name: "Quá hạn", value: recordStats.overdueCases, color: "#f43f5e" },
    { name: "Khác", value: Math.max(0, recordStats.total - recordStats.activeCases - recordStats.completedCases - recordStats.pendingReview - recordStats.overdueCases), color: "#94a3b8" },
  ].filter(({ value }) => value > 0) : [];
  const monthlyRecordData = recordStats?.monthlyTrend.map((item) => ({
    month: `${String(item.month).padStart(2, "0")}/${item.year}`,
    records: item.records,
  })) || [];
  const domainLabels: Record<string, string> = {
    litigation: "Tranh tụng",
    consultation: "Tư vấn",
    representation: "Đại diện",
    compliance: "Pháp chế",
    arbitration: "Trọng tài / hòa giải",
  };
  const domainWorkloadData = recordStats?.domainBreakdown
    .filter(({ total }) => total > 0)
    .map(({ key, total, active }) => ({ name: domainLabels[key] || key, total, active })) || [];
  const allEvaluatedKpis = staffKpis.data
    .map((row) => ({
      name: row.employee_name || "Nhân sự",
      score: Number(row.total_score),
      rank: row.rank || "—",
      billableHours: Number(row.billable_hours) || 0,
      clientMeetings: Number(row.client_meetings) || 0,
      practiceAreas: String(row.practice_areas || "").split(",").map((area) => area.trim()).filter(Boolean),
    }))
    .filter((row) => Number.isFinite(row.score))
    .sort((left, right) => right.score - left.score);
  const kpiByEmployee = allEvaluatedKpis.slice(0, 10);
  const kpiAverage = allEvaluatedKpis.length
    ? Math.round(allEvaluatedKpis.reduce((total, row) => total + row.score, 0) / allEvaluatedKpis.length)
    : null;
  const billableHoursTotal = allEvaluatedKpis.reduce((total, row) => total + row.billableHours, 0);
  const clientMeetingsTotal = allEvaluatedKpis.reduce((total, row) => total + row.clientMeetings, 0);
  const specialtyLabels: Record<string, string> = {
    tranh_tung: "Tranh tụng",
    tu_van: "Tư vấn",
    dai_dien_ngoai_to_tung: "Đại diện",
    noi_bo: "Pháp chế",
    trong_tai_hoa_giai: "Trọng tài / hòa giải",
  };
  const competencyScores = new Map<string, { total: number; count: number }>();
  for (const employee of allEvaluatedKpis) {
    const uniqueAreas = new Set(employee.practiceAreas.filter((area) => area in specialtyLabels));
    for (const area of uniqueAreas) {
      const current = competencyScores.get(area) || { total: 0, count: 0 };
      competencyScores.set(area, { total: current.total + employee.score, count: current.count + 1 });
    }
  }
  const competencyData = Object.entries(specialtyLabels).flatMap(([key, subject]) => {
    const aggregate = competencyScores.get(key);
    return aggregate ? [{ subject, score: Math.round(aggregate.total / aggregate.count), evaluatedStaff: aggregate.count }] : [];
  });
  const trafficByDate = new Map(chartData.map((row: any) => [String(row.date || ""), row]));
  const trafficChartData = Array.from({ length: trafficRange }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (trafficRange - index - 1));
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    const row = trafficByDate.get(key) as any;
    return {
      date: key,
      visitors: Number(row?.visitors) || 0,
      chats: Number(row?.chats) || 0,
    };
  });

  return (
    <div className="surface-page space-y-6 animate-in fade-in duration-300">
      <section className="surface-panel surface-border flex flex-col xl:flex-row xl:items-center justify-between gap-4 rounded-2xl border p-4 shadow-xs sm:p-6">
        <div className="min-w-0">
          <span className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-[#e7f2f1] px-2.5 py-1 text-[10px] font-semibold text-[#01434e] sm:text-xs">
            <LayoutDashboard size={12} className="text-[var(--color-accent)] dark:text-[#F2D27A]" /> CMS Control Center
          </span>
          <h2 className="break-words text-xl font-extrabold leading-tight text-primary-token tracking-[0] sm:text-2xl">Trung tâm điều hành nội dung</h2>
          <p className="mt-1 text-xs leading-relaxed text-secondary-token sm:text-sm">Quản lý tin tức, lĩnh vực, dịch vụ, đội ngũ, tuyển dụng và tương tác theo dữ liệu thực tế.</p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <span className="text-xs font-semibold text-slate-500">Tháng {new Date().getMonth() + 1}/{new Date().getFullYear()}</span>
          <button onClick={loadDashboard} disabled={refreshing} className="surface-raised p-2.5 text-secondary-token hover:brightness-95 disabled:opacity-50 rounded-xl border surface-border" title="Làm mới dữ liệu">
            <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
          </button>
        </div>
      </section>

      {content.error && <SourceNotice tone="warning" text={content.error} />}
      {stats.error && <SourceNotice tone="error" text={stats.error} />}
      {operations.error && <SourceNotice tone="warning" text={operations.error} />}
      {staffKpis.error && <SourceNotice tone="warning" text={staffKpis.error} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpis.map(({ label, value, icon: Icon, tone, note }) => (
          <div key={label} className="surface-panel surface-border border rounded-2xl p-5 shadow-xs">
            <div className="flex items-center justify-between"><span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{label}</span><Icon size={18} className={tone} /></div>
            <p className={`text-3xl font-black mt-3 ${tone}`}>{content.loading ? "—" : formatEmptyMetric(value)}</p>
            <p className="text-xs text-slate-500 mt-2">{note}</p>
          </div>
        ))}
      </div>

      <section className="space-y-4">
        <div>
          <h3 className="font-bold text-lg text-slate-900">Tổng quan hoạt động pháp lý</h3>
          <p className="text-xs text-slate-500 mt-1">Số liệu hồ sơ được giới hạn theo quyền truy cập của tài khoản hiện tại.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {operationalMetrics.map(({ label, value, note, color, icon: Icon }) => (
            <div key={label} className="surface-panel surface-border border rounded-2xl p-4 shadow-xs sm:p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{label}</span>
                <Icon size={18} className={color} />
              </div>
              <p className={`text-3xl font-black mt-3 ${color}`}>
                {operations.loading ? "—" : value === undefined ? "Chưa có dữ liệu" : value.toLocaleString("vi-VN")}
              </p>
              <p className="text-xs text-slate-500 mt-2">{note}</p>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className="surface-panel surface-border border rounded-2xl p-5 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-bold text-lg text-slate-900">Tiếp nhận hồ sơ 6 tháng</h3>
                <p className="text-xs text-slate-500 mt-1">Xu hướng hồ sơ được ghi nhận theo tháng.</p>
              </div>
              <TrendingUp size={18} className="text-blue-600" />
            </div>
            <div className="h-64">
              {operations.loading ? (
                <div className="h-full flex items-center justify-center text-sm text-slate-400">Đang tải dữ liệu hồ sơ…</div>
              ) : monthlyRecordData.some(({ records }) => records > 0) ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={monthlyRecordData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <defs>
                      <linearGradient id="cmsCaseTrend" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0f766e" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#0f766e" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                    <Tooltip formatter={(value) => [Number(value ?? 0).toLocaleString("vi-VN"), "Hồ sơ"]} />
                    <Area type="monotone" dataKey="records" name="Hồ sơ" stroke="#0f766e" fill="url(#cmsCaseTrend)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center rounded-xl bg-slate-50 border border-slate-100 text-sm text-slate-400">Chưa có dữ liệu tiếp nhận trong 6 tháng gần đây.</div>
              )}
            </div>
          </div>
          <div className="surface-panel surface-border border rounded-2xl p-5 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-bold text-lg text-slate-900">Khối lượng theo lĩnh vực</h3>
                <p className="text-xs text-slate-500 mt-1">Tổng hồ sơ và hồ sơ đang xử lý theo lĩnh vực pháp lý.</p>
              </div>
              <Briefcase size={18} className="text-violet-600" />
            </div>
            <div className="h-64">
              {operations.loading ? (
                <div className="h-full flex items-center justify-center text-sm text-slate-400">Đang tải dữ liệu hồ sơ…</div>
              ) : domainWorkloadData.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={domainWorkloadData} layout="vertical" margin={{ top: 4, right: 12, left: 8, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10 }} />
                    <YAxis type="category" dataKey="name" width={115} tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(value) => [Number(value ?? 0).toLocaleString("vi-VN"), "Hồ sơ"]} />
                    <Legend verticalAlign="bottom" height={32} wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="total" name="Tổng hồ sơ" fill="#8b5cf6" radius={[0, 5, 5, 0]} />
                    <Bar dataKey="active" name="Đang xử lý" fill="#06b6d4" radius={[0, 5, 5, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center rounded-xl bg-slate-50 border border-slate-100 text-sm text-slate-400">Chưa có hồ sơ phân loại theo lĩnh vực.</div>
              )}
            </div>
          </div>
          <div className="surface-panel surface-border border rounded-2xl p-5 shadow-xs xl:col-span-2">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-bold text-lg text-slate-900">Phân bổ hồ sơ theo trạng thái</h3>
                <p className="text-xs text-slate-500 mt-1">Phân loại hồ sơ trong phạm vi xem được; trạng thái không thuộc nhóm chuẩn được gom vào “Khác”.</p>
              </div>
              <CheckCircle2 size={18} className="text-emerald-600" />
            </div>
            <div className="h-64">
              {operations.loading ? (
                <div className="h-full flex items-center justify-center text-sm text-slate-400">Đang tải trạng thái hồ sơ…</div>
              ) : recordStatusChartData.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={recordStatusChartData} dataKey="value" nameKey="name" innerRadius={58} outerRadius={88} paddingAngle={3} stroke="none">
                      {recordStatusChartData.map((item) => <Cell key={item.name} fill={item.color} />)}
                    </Pie>
                    <Tooltip formatter={(value) => [Number(value ?? 0).toLocaleString("vi-VN"), "Hồ sơ"]} />
                    <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center rounded-xl bg-slate-50 border border-slate-100 text-sm text-slate-400">Chưa có dữ liệu trạng thái hồ sơ.</div>
              )}
            </div>
          </div>
        </div>
        <p className="text-xs leading-relaxed text-slate-500">
          KPI và năng lực chuyên môn chỉ tổng hợp từ đánh giá nhân sự đã lưu trong tháng hiện tại. Hệ thống chưa có nguồn điểm hài lòng khách hàng hoặc tỷ lệ chuyển đổi đã xác minh.
        </p>
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="surface-panel surface-border border rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-lg text-slate-900">Chỉ số đánh giá nhân sự & KPI nhóm</h3>
              <p className="text-xs text-slate-500 mt-1">Điểm đánh giá, giờ tư vấn billable và cuộc gặp khách hàng trong tháng {now.getMonth() + 1}/{now.getFullYear()}.</p>
            </div>
            <Target size={18} className="text-emerald-600" />
          </div>
          <div className="grid grid-cols-3 gap-3 mb-4">
            {[
              { label: "Điểm KPI TB", value: kpiAverage === null ? "—" : `${kpiAverage}%` },
              { label: "Giờ billable", value: billableHoursTotal.toLocaleString("vi-VN") },
              { label: "Gặp khách hàng", value: clientMeetingsTotal.toLocaleString("vi-VN") },
            ].map(({ label, value }) => (
              <div key={label} className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <p className="text-[10px] uppercase font-bold text-slate-500">{label}</p>
                <p className="text-xl font-black text-slate-900 mt-1">{staffKpis.loading ? "—" : value}</p>
              </div>
            ))}
          </div>
          <div className="h-64">
            {staffKpis.loading ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-400">Đang tải đánh giá nhân sự…</div>
            ) : kpiByEmployee.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={kpiByEmployee} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                  <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 10 }} />
                  <YAxis type="category" dataKey="name" width={115} tick={{ fontSize: 10 }} />
                  <Tooltip formatter={(value, name) => [name === "Điểm KPI" ? `${Number(value ?? 0)}%` : Number(value ?? 0).toLocaleString("vi-VN"), name]} />
                  <Bar dataKey="score" name="Điểm KPI" fill="#10b981" radius={[0, 5, 5, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center rounded-xl bg-slate-50 border border-slate-100 text-sm text-slate-400">
                Chưa có đánh giá KPI nhân sự cho tháng hiện tại.
              </div>
            )}
          </div>
          {allEvaluatedKpis.length > 10 && <p className="text-[11px] text-slate-500 text-right mt-2">Hiển thị 10/{allEvaluatedKpis.length} nhân sự có điểm cao nhất.</p>}
        </div>

        <div className="surface-panel surface-border border rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-lg text-slate-900">Năng lực lĩnh vực hoạt động</h3>
              <p className="text-xs text-slate-500 mt-1">Điểm KPI trung bình tháng này của nhân sự được phân công theo từng lĩnh vực chuyên môn.</p>
            </div>
            <Briefcase size={18} className="text-violet-600" />
          </div>
          <div className="h-[340px]">
            {staffKpis.loading ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-400">Đang tổng hợp năng lực nhóm…</div>
            ) : competencyData.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={competencyData} outerRadius="72%">
                  <PolarGrid />
                  <PolarAngleAxis dataKey="subject" tick={{ fontSize: 10 }} />
                  <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fontSize: 9 }} />
                  <Tooltip formatter={(value, name, item) => [
                    `${Number(value ?? 0)}% · ${item.payload.evaluatedStaff} nhân sự`,
                    "Điểm KPI trung bình",
                  ]} />
                  <Radar name="Điểm KPI trung bình" dataKey="score" stroke="#8b5cf6" fill="#8b5cf6" fillOpacity={0.28} />
                </RadarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center rounded-xl bg-slate-50 border border-slate-100 text-sm text-slate-400">
                Chưa có dữ liệu đánh giá KPI gắn với lĩnh vực chuyên môn.
              </div>
            )}
          </div>
          <p className="text-[11px] text-slate-500">Chỉ tính lĩnh vực chuyên môn cụ thể có trong hồ sơ nhân sự và đánh giá KPI; mỗi nhân sự chỉ được tính một lần trên mỗi lĩnh vực.</p>
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {[
          { label: "Tỷ lệ xuất bản", value: contentTotal ? `${publicationRate}%` : "Chưa có dữ liệu", detail: `${publishedCount}/${contentTotal} nội dung xác nhận đã xuất bản${unknownStatusCount ? ` · ${unknownStatusCount} chưa rõ trạng thái` : ""}`, icon: Target, color: "text-blue-700", bar: "bg-blue-600", progress: publicationRate },
          { label: "Mức tương tác", value: `${engagementRate}%`, detail: `${chatCount.toLocaleString("vi-VN")} chat / ${visitorCount.toLocaleString("vi-VN")} khách`, icon: TrendingUp, color: "text-emerald-700", bar: "bg-emerald-500", progress: Math.min(engagementRate, 100) },
          { label: "Lượt xem mỗi khách", value: visitorCount ? (pageViewCount / visitorCount).toFixed(1) : "0", detail: `${pageViewCount.toLocaleString("vi-VN")} lượt xem trong tháng`, icon: Eye, color: "text-violet-700", bar: "bg-violet-500", progress: Math.min(visitorCount ? (pageViewCount / visitorCount) * 10 : 0, 100) },
        ].map(({ label, value, detail, icon: Icon, color, bar, progress }) => (
          <div key={label} className="surface-panel surface-border border rounded-2xl p-4 shadow-xs">
            <div className="flex items-center justify-between"><span className="text-xs font-bold text-slate-500 uppercase tracking-wide">{label}</span><Icon size={17} className={color} /></div>
            <div className="flex items-end justify-between gap-3 mt-3"><span className={`text-2xl font-black ${color}`}>{stats.loading ? "—" : value}</span><span className="text-[11px] text-slate-500 text-right">{detail}</span></div>
            <div className="h-1.5 bg-slate-100 rounded-full mt-3 overflow-hidden"><div className={`h-full ${bar} rounded-full transition-all duration-700`} style={{ width: `${stats.loading ? 0 : Math.max(0, Math.min(progress, 100))}%` }} /></div>
          </div>
        ))}
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-[1.35fr_1fr] gap-6">
        <div className="surface-panel surface-border border rounded-2xl p-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div><h3 className="font-bold text-lg text-slate-900">Lưu lượng tư vấn & tiếp cận khách hàng</h3><p className="text-xs text-slate-500 mt-1">Khách truy cập website và chat tư vấn đã ghi nhận theo ngày.</p></div>
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
              {([7, 14, 30] as const).map((days) => (
                <button key={days} type="button" onClick={() => setTrafficRange(days)} className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold ${trafficRange === days ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`} aria-pressed={trafficRange === days}>
                  {days} ngày
                </button>
              ))}
            </div>
          </div>
          <div className="h-64">
            {trafficChartData.some((row) => row.visitors > 0 || row.chats > 0) ? <ResponsiveContainer width="100%" height="100%"><AreaChart data={trafficChartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}><defs><linearGradient id="cmsVisitors" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#2563eb" stopOpacity={0.3} /><stop offset="95%" stopColor="#2563eb" stopOpacity={0} /></linearGradient></defs><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" /><XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={(value) => String(value).slice(5)} /><YAxis allowDecimals={false} tick={{ fontSize: 10 }} /><Tooltip labelFormatter={(value) => `Ngày ${value}`} formatter={(value, name) => [Number(value ?? 0).toLocaleString("vi-VN"), name]} /><Legend verticalAlign="bottom" height={32} wrapperStyle={{ fontSize: 11 }} /><Area type="monotone" dataKey="visitors" name="Khách truy cập" stroke="#2563eb" fill="url(#cmsVisitors)" strokeWidth={2} /><Area type="monotone" dataKey="chats" name="Chat tư vấn" stroke="#f43f5e" fill="none" strokeWidth={2} /></AreaChart></ResponsiveContainer> : <div className="h-full flex items-center justify-center rounded-xl bg-slate-50 border border-slate-100 text-sm text-slate-400">Chưa có dữ liệu tracking trong {trafficRange} ngày gần đây.</div>}
          </div>
        </div>
        <div className="surface-panel surface-border border rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4"><div><h3 className="font-bold text-lg text-slate-900">Sức khỏe nội dung</h3><p className="text-xs text-slate-500 mt-1">Mức hoàn thiện theo từng nhóm CMS.</p></div><Sparkles size={18} className="text-amber-500" /></div>
          <div className="space-y-4">{contentHealth.map(({ key, label, total, tracked, published, percentage }) => <div key={key}><div className="flex items-center justify-between mb-1.5"><span className="text-sm font-semibold text-slate-700">{label}</span><span className="text-xs font-bold text-slate-500">{tracked ? `${published}/${tracked}` : "Chưa có trạng thái"}</span></div><div className="h-2 bg-slate-100 rounded-full overflow-hidden"><div className={`h-full rounded-full ${percentage >= 80 ? "bg-emerald-500" : percentage > 0 ? "bg-amber-500" : "bg-slate-300"}`} style={{ width: `${percentage}%` }} /></div>{tracked < total && <p className="mt-1 text-[11px] text-slate-400">{tracked}/{total} nội dung có trạng thái</p>}</div>)}</div>
        </div>
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="surface-panel surface-border border rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-lg text-slate-900">Nội dung theo nhóm</h3>
              <p className="text-xs text-slate-500 mt-1">Số bản ghi hiện có trong từng phân hệ CMS.</p>
            </div>
            <FileText size={18} className="text-[var(--color-primary)]" />
          </div>
          <div className="h-64" role="img" aria-label="Biểu đồ số lượng nội dung theo nhóm">
            {content.loading ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-400">Đang tải dữ liệu nội dung…</div>
            ) : contentTypeChartData.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={contentTypeChartData} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10 }} />
                  <YAxis type="category" dataKey="label" width={120} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(value) => [Number(value ?? 0).toLocaleString("vi-VN"), "Nội dung"]} />
                  <Bar dataKey="total" name="Nội dung" fill="#2563eb" radius={[0, 6, 6, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center rounded-xl bg-slate-50 border border-slate-100 text-sm text-slate-400">Chưa có nội dung để phân tích.</div>
            )}
          </div>
        </div>

        <div className="surface-panel surface-border border rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-lg text-slate-900">Trạng thái xuất bản</h3>
              <p className="text-xs text-slate-500 mt-1">Tỷ trọng dựa trên trạng thái thực tế của nội dung.</p>
            </div>
            <CheckCircle2 size={18} className="text-emerald-600" />
          </div>
          <div className="h-64" role="img" aria-label="Biểu đồ phân bổ trạng thái xuất bản">
            {content.loading ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-400">Đang tải trạng thái…</div>
            ) : contentStatusChartData.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={contentStatusChartData} dataKey="value" nameKey="name" innerRadius={58} outerRadius={88} paddingAngle={3} stroke="none">
                    {contentStatusChartData.map((item) => <Cell key={item.name} fill={item.color} />)}
                  </Pie>
                  <Tooltip formatter={(value) => [Number(value ?? 0).toLocaleString("vi-VN"), "Nội dung"]} />
                  <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center rounded-xl bg-slate-50 border border-slate-100 text-sm text-slate-400">Chưa có dữ liệu trạng thái xuất bản.</div>
            )}
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-[1fr_1.25fr] gap-6">
        <div className="surface-panel surface-border border rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4"><div><h3 className="font-bold text-lg text-slate-900">Trạng thái vận hành</h3><p className="text-xs text-slate-500 mt-1">Các việc cần kiểm tra trước khi kết thúc ngày.</p></div><ListChecks size={18} className="text-emerald-600" /></div>
          <div className="space-y-2.5">{workflowChecks.map(({ label, value, complete, icon: Icon }) => <div key={label} className={`flex items-center justify-between gap-3 p-3 rounded-xl border ${complete ? "bg-emerald-50/60 border-emerald-100" : "bg-amber-50/70 border-amber-100"}`}><div className="flex items-center gap-3"><Icon size={17} className={complete ? "text-emerald-600" : "text-amber-600"} /><span className="text-sm font-semibold text-slate-700">{label}</span></div><span className={`text-sm font-black ${complete ? "text-emerald-700" : "text-amber-700"}`}>{value}</span></div>)}</div>
          <div className="mt-4 p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-start gap-3"><ShieldCheck size={17} className="text-blue-600 mt-0.5 shrink-0" /><p className="text-xs leading-relaxed text-slate-600">Chỉ số xuất bản dựa trên trạng thái phê duyệt hoặc khả năng hiển thị công khai của tin tức, lĩnh vực, dịch vụ, đội ngũ và tuyển dụng. Văn hóa doanh nghiệp, biểu mẫu và quy chế nội bộ chưa nằm trong phạm vi thống kê này.</p></div>
        </div>
        <div className="surface-panel surface-border border rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4"><div><h3 className="font-bold text-lg text-slate-900">Dòng nội dung mới nhất</h3><p className="text-xs text-slate-500 mt-1">Theo dõi nhanh bản ghi vừa cập nhật trong CMS.</p></div><ArrowUpRight size={18} className="text-[var(--color-primary)]" /></div>
          {recentContent.length ? <div className="overflow-x-auto"><table className="w-full text-left"><thead><tr className="text-[10px] uppercase tracking-wide text-slate-400 border-b border-slate-100"><th className="pb-2 font-bold">Nội dung</th><th className="pb-2 font-bold">Nhóm</th><th className="pb-2 font-bold">Trạng thái</th><th className="pb-2 font-bold text-right">Ngày</th></tr></thead><tbody>{recentContent.map((item, index) => { const status = getContentStatus(item, publicListingContentTypes.has(item.contentType)); return <tr key={`${item.id || index}-detail`} className="border-b last:border-0 border-slate-50"><td className="py-3 pr-3"><div className="max-w-[230px] truncate text-sm font-semibold text-slate-700">{item.title || item.name || "Nội dung không có tiêu đề"}</div></td><td className="py-3 pr-3 text-xs text-slate-500">{contentLabels[item.contentType] || item.contentType}</td><td className="py-3 pr-3"><span className={`inline-flex px-2 py-1 rounded-full border text-[10px] font-bold whitespace-nowrap ${status.className}`}>{status.label}</span></td><td className="py-3 text-right text-xs text-slate-400 whitespace-nowrap">{formatContentDate(item)}</td></tr>; })}</tbody></table></div> : <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 text-sm text-slate-500">Chưa phát sinh nội dung gần đây.</div>}
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-[1.4fr_1fr] gap-6">
        <section className="surface-panel surface-border border rounded-2xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4"><div><h3 className="font-bold text-lg text-slate-900">Tổng quan nội dung</h3><p className="text-xs text-slate-500 mt-1">Các nhóm nội dung đang được quản lý trong CMS.</p></div><FileText size={18} className="text-[var(--color-primary)]" /></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {contentCards.map(({ key, label, count, icon: Icon }) => <div key={key} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100"><div className="flex items-center gap-3"><Icon size={17} className="text-[var(--color-primary)]" /><span className="text-sm font-semibold text-slate-700">{label}</span></div><span className="font-black text-slate-900">{content.loading ? "—" : count}</span></div>)}
          </div>
        </section>
        <section className="surface-panel surface-border border rounded-2xl p-5 shadow-xs"><div className="flex items-center justify-between mb-4"><div><h3 className="font-bold text-lg text-slate-900">Công việc cần xử lý</h3><p className="text-xs text-slate-500 mt-1">Tín hiệu thực tế từ CMS.</p></div><Send size={18} className="text-[var(--color-primary)]" /></div>{Number(summary.unreadMessages || 0) > 0 ? <div className="flex items-center justify-between p-3 rounded-xl bg-amber-50 border border-amber-100"><span className="text-sm font-semibold text-slate-700">Tin nhắn chưa đọc</span><span className="font-black text-amber-700">{summary.unreadMessages}</span></div> : <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 text-sm text-slate-500">Không có công việc cần xử lý.</div>}</section>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="surface-panel surface-border border rounded-2xl p-5 shadow-xs"><div className="flex items-center justify-between"><div><h3 className="font-bold text-lg text-slate-900">Website & tương tác</h3><p className="text-xs text-slate-500 mt-1">Chỉ hiển thị dữ liệu tracking đã ghi nhận.</p></div><Activity size={18} className="text-[var(--color-primary)]" /></div><div className="grid grid-cols-3 gap-3 mt-5">{[["Khách truy cập", summary.totalVisitorsThisMonth, Eye], ["Lượt xem", summary.totalPageViewsThisMonth, FileText], ["Chat tư vấn", summary.totalChatsThisMonth, MessageSquare]].map(([label, value, Icon]: any) => <div key={label} className="p-3 bg-slate-50 rounded-xl border border-slate-100"><Icon size={16} className="text-[var(--color-primary)] mb-2" /><p className="text-[10px] uppercase font-bold text-slate-500">{label}</p><p className="text-xl font-black text-slate-900 mt-1">{Number(value || 0).toLocaleString("vi-VN")}</p></div>)}</div></section>
        <section className="surface-panel surface-border border rounded-2xl p-5 shadow-xs"><div className="flex items-center justify-between mb-4"><div><h3 className="font-bold text-lg text-slate-900">Nội dung gần đây</h3><p className="text-xs text-slate-500 mt-1">Bản ghi mới nhất từ các API CMS.</p></div><Clock3 size={18} className="text-[var(--color-primary)]" /></div>{recentContent.length ? <div className="space-y-2">{recentContent.map((item, index) => <div key={`${item.id || index}-${index}`} className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-slate-50 border border-slate-100"><span className="text-sm font-semibold text-slate-700 truncate">{item.title || item.name || "Nội dung không có tiêu đề"}</span><span className="text-[10px] uppercase font-bold text-slate-400">{contentLabels[item.contentType] || item.contentType}</span></div>)}</div> : <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 text-sm text-slate-500">Chưa phát sinh nội dung gần đây.</div>}</section>
      </div>

      <section className="surface-panel surface-border border rounded-2xl p-5 shadow-xs"><div className="flex items-center justify-between mb-4"><div><h3 className="font-bold text-lg text-slate-900">Hiệu suất nội dung và dịch vụ</h3><p className="text-xs text-slate-500 mt-1">Chỉ dùng số hồ sơ thực tế; doanh thu không có dữ liệu sẽ không được suy diễn.</p></div><ShieldCheck size={18} className="text-[var(--color-primary)]" /></div><div className="h-72">{stats.data.legalServicesPerformance?.length ? <ResponsiveContainer width="100%" height="100%"><AreaChart data={stats.data.legalServicesPerformance}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" /><XAxis dataKey="name" tick={{ fontSize: 10 }} /><YAxis tick={{ fontSize: 10 }} /><Tooltip /><Area type="monotone" dataKey="casesCount" name="Hồ sơ" stroke="#2563eb" fill="#dbeafe" /></AreaChart></ResponsiveContainer> : <div className="h-full flex items-center justify-center text-sm text-slate-400">Chưa đủ dữ liệu hiệu suất.</div>}</div></section>

      <DashboardWidget />
    </div>
  );
}

function SourceNotice({ tone, text }: { tone: "warning" | "error"; text: string }) {
  return <div className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${tone === "error" ? "bg-red-50 border-red-100 text-red-700" : "bg-amber-50 border-amber-100 text-amber-700"}`}><AlertCircle size={16} />{text}</div>;
}
