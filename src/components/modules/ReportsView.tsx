import { useState } from "react";
import { motion } from "motion/react";
import {
  ArrowLeft,
  Award,
  BarChart3,
  CalendarDays,
  ChevronRight,
  Clock,
  Download,
  FileSignature,
  FileText,
  Globe,
  Phone,
  PieChart,
  Users,
} from "lucide-react";
import { fetchApi } from "../../utils/api";
import { getVietnamDate, type ReportPeriod } from "../../modules/reports/reportPeriods";

export type ReportsViewProps = {
  language: "vi" | "en";
  user?: any;
  records?: any[];
  events?: any[];
  users?: any[];
  myPermissions?: any;
  selectedReport: string | null;
  setSelectedReport: (value: string | null) => void;
  onOpenContractDetails?: (record: any, type?: "HĐDVPL" | "HĐUQ") => void;
};

export function ReportsView({
  language,
  user,
  records,
  events,
  users,
  myPermissions,
  selectedReport,
  setSelectedReport,
  onOpenContractDetails,
}: ReportsViewProps) {
  const [reportPeriod, setReportPeriod] = useState<ReportPeriod>("day");
  const [reportDate, setReportDate] = useState(() => getVietnamDate());
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const reportCards = [
    { key: "revenue", label: language === "vi" ? "Doanh thu" : "Revenue", icon: BarChart3, accent: "blue" },
    { key: "calls", label: language === "vi" ? "Cuộc gọi" : "Calls", icon: Phone, accent: "sky" },
    { key: "contracts", label: language === "vi" ? "Hợp đồng" : "Contracts", icon: FileSignature, accent: "amber" },
    { key: "customers", label: language === "vi" ? "Khách hàng" : "Customers", icon: PieChart, accent: "orange" },
    { key: "reward", label: language === "vi" ? "Khen thưởng" : "Rewards", icon: Award, accent: "rose" },
    { key: "payroll", label: language === "vi" ? "Bảng lương" : "Payroll", icon: Users, accent: "emerald" },
    { key: "events", label: language === "vi" ? "Sự kiện" : "Events", icon: CalendarDays, accent: "sky" },
    { key: "performance", label: language === "vi" ? "Hiệu suất" : "Performance", icon: Clock, accent: "red" },
    { key: "general", label: language === "vi" ? "Tổng quát" : "General", icon: Globe, accent: "indigo" },
    { key: "records", label: language === "vi" ? "Hồ sơ" : "Records", icon: FileText, accent: "purple" },
  ];

  const safeRecords = records || [];
  const safeEvents = events || [];
  const totalRecordCount = safeRecords.length;
  const totalEventCount = safeEvents.length;
  const activeCount = safeRecords.filter((record) => {
    const status = String(record?.status || "");
    return !status.toLowerCase().includes("hoàn thành") && !status.toLowerCase().includes("completed");
  }).length;
  const completionRate = totalRecordCount > 0 ? Math.round((safeRecords.filter((record) => {
    const status = String(record?.status || "");
    return status.toLowerCase().includes("hoàn thành") || status.toLowerCase().includes("completed");
  }).length / totalRecordCount) * 100) : 0;
  const exportType = selectedReport === "revenue"
    ? "payment"
    : selectedReport === "calls"
      ? "calls"
      : selectedReport === "payroll" || selectedReport === "hr"
        ? "payroll"
        : selectedReport === "performance"
          ? "kpi"
          : null;

  const exportReport = async () => {
    if (!exportType) return;
    setExporting(true);
    setExportError("");
    try {
      const query = new URLSearchParams({ period: reportPeriod, date: reportDate });
      const response = await fetchApi(`/api/reports/${exportType}/export?${query}`, {
        headers: { Accept: "text/csv" },
      });
      const body = await response.text();
      if (!response.ok) {
        let message = body;
        try {
          message = JSON.parse(body)?.error || body;
        } catch {
          // Keep the server response text for non-JSON errors.
        }
        throw new Error(message || `Không thể xuất báo cáo (HTTP ${response.status}).`);
      }
      const blob = new Blob([body], { type: "text/csv;charset=utf-8" });
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const disposition = response.headers.get("Content-Disposition") || "";
      const filename = disposition.match(/filename="([^"]+)"/i)?.[1];
      link.href = objectUrl;
      link.download = filename || `${exportType}-${reportPeriod}-${reportDate}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "Không thể xuất báo cáo.");
    } finally {
      setExporting(false);
    }
  };

  if (selectedReport) {
    const reportMeta = reportCards.find((item) => item.key === selectedReport) || reportCards[0];
    const Icon = reportMeta.icon;

    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
          <div className="flex items-center gap-4">
            <button
              onClick={() => setSelectedReport(null)}
              className="p-2 text-slate-500 hover:text-slate-800 rounded-lg transition-all duration-300 hover:bg-slate-200 active:scale-95"
            >
              <ArrowLeft size={20} />
            </button>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white shadow-xs border border-slate-150 flex items-center justify-center shrink-0 text-slate-700">
                <Icon size={20} />
              </div>
              <div>
                <h3 className="text-xl font-bold text-slate-800 font-serif">
                  {reportMeta.label}
                </h3>
                <p className="text-slate-500 text-xs mt-0.5">
                  {language === "vi" ? "Tổng quan báo cáo chi tiết" : "Detailed report overview"}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <motion.div whileHover={{ y: -4 }} transition={{ duration: 0.3 }} className="bg-white rounded-2xl border border-slate-150 p-6">
            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
              {language === "vi" ? "Tổng hồ sơ" : "Total records"}
            </h4>
            <div className="text-2xl font-black text-slate-850 font-mono">{totalRecordCount}</div>
          </motion.div>

          <motion.div whileHover={{ y: -4 }} transition={{ duration: 0.3 }} className="bg-white rounded-2xl border border-slate-150 p-6">
            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
              {language === "vi" ? "Đang xử lý" : "In progress"}
            </h4>
            <div className="text-2xl font-black text-slate-850 font-mono">{activeCount}</div>
          </motion.div>

          <motion.div whileHover={{ y: -4 }} transition={{ duration: 0.3 }} className="bg-white rounded-2xl border border-slate-150 p-6">
            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
              {language === "vi" ? "Tỷ lệ hoàn thành" : "Completion rate"}
            </h4>
            <div className="text-2xl font-black text-slate-850 font-mono">{completionRate}%</div>
          </motion.div>
        </div>

        <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="bg-white rounded-2xl border border-slate-150 p-6 min-h-[260px] shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-6">
            <h4 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <BarChart3 size={18} className="text-blue-500" />
              {language === "vi" ? "Dữ liệu báo cáo" : "Report data"}
            </h4>
          </div>
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
              <p className="text-sm text-slate-600">
                {language === "vi"
                  ? `Báo cáo ${reportMeta.label.toLowerCase()} đang được đồng bộ với dữ liệu ERP hiện tại.`
                  : `${reportMeta.label} report is synchronized with the current ERP data.`}
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 p-4">
                <div className="text-xs uppercase tracking-wider text-slate-400 mb-2">
                  {language === "vi" ? "Hồ sơ" : "Records"}
                </div>
                <div className="text-3xl font-black text-slate-800">{totalRecordCount}</div>
              </div>
              <div className="rounded-xl border border-slate-200 p-4">
                <div className="text-xs uppercase tracking-wider text-slate-400 mb-2">
                  {language === "vi" ? "Sự kiện" : "Events"}
                </div>
                <div className="text-3xl font-black text-slate-800">{totalEventCount}</div>
              </div>
            </div>
          </div>
        </motion.div>

        {exportType && (
          <section className="rounded-2xl border border-blue-200 bg-blue-50/60 p-5 space-y-4" aria-label={language === "vi" ? "Xuất báo cáo" : "Export report"}>
            <div>
              <h4 className="font-bold text-slate-800">{language === "vi" ? "Xuất báo cáo dữ liệu" : "Export report data"}</h4>
              <p className="mt-1 text-sm text-slate-600">
                {language === "vi"
                  ? "Báo cáo ngày chỉ xuất được từ 17:00 (giờ Việt Nam). Hoạt động phát sinh từ 17:00 được tính sang ngày lịch tiếp theo."
                  : "Daily reports are available after 17:00 Vietnam time. Activity from 17:00 onward is attributed to the next calendar day."}
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
                {language === "vi" ? "Chu kỳ" : "Period"}
                <select
                  value={reportPeriod}
                  onChange={(event) => setReportPeriod(event.target.value as ReportPeriod)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  <option value="day">{language === "vi" ? "Ngày" : "Day"}</option>
                  <option value="week">{language === "vi" ? "Tuần (Thứ 2–Chủ nhật)" : "Week (Mon–Sun)"}</option>
                  <option value="month">{language === "vi" ? "Tháng" : "Month"}</option>
                  <option value="year">{language === "vi" ? "Năm" : "Year"}</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
                {language === "vi" ? "Ngày tham chiếu" : "Reference date"}
                <input
                  type="date"
                  value={reportDate}
                  onChange={(event) => setReportDate(event.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2"
                />
              </label>
              <button
                type="button"
                onClick={exportReport}
                disabled={exporting || !reportDate || (exportType === "payroll" && ["day", "week"].includes(reportPeriod))}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download size={17} />
                {exporting
                  ? (language === "vi" ? "Đang xuất..." : "Exporting...")
                  : (language === "vi" ? "Tải CSV" : "Download CSV")}
              </button>
            </div>
            {exportType === "payroll" && (
              <p className="text-sm text-amber-800">
                {language === "vi"
                  ? "Lương chỉ có dữ liệu chốt theo tháng/năm. Không hỗ trợ ngày/tuần để tránh tạo số lương ước tính."
                  : "Finalized payroll is stored monthly/yearly only. Day/week exports are disabled to avoid inventing estimated salary figures."}
              </p>
            )}
            {exportError && <p role="alert" className="text-sm font-medium text-red-700">{exportError}</p>}
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-2xl font-bold text-slate-800 font-serif">
            {language === "vi" ? "Báo cáo & Thống kê" : "Reports & Statistics"}
          </h3>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-fade-in">
        {reportCards.map((report, index) => {
          const Icon = report.icon;
          const accentMap: Record<string, string> = {
            blue: "from-blue-500 to-cyan-500 text-blue-600",
            amber: "from-amber-500 to-orange-500 text-amber-600",
            orange: "from-orange-500 to-red-500 text-orange-600",
            rose: "from-rose-500 to-purple-500 text-rose-600",
            emerald: "from-emerald-500 to-teal-500 text-emerald-600",
            sky: "from-sky-500 to-indigo-500 text-sky-600",
            red: "from-red-500 to-pink-500 text-red-600",
            indigo: "from-indigo-500 to-purple-500 text-indigo-600",
            purple: "from-purple-500 to-fuchsia-500 text-purple-600",
          };

          return (
            <motion.div
              key={report.key}
              initial={{ opacity: 0, scale: 0.98, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              whileHover={{ y: -5, scale: 1.01 }}
              transition={{ duration: 0.3, delay: index * 0.02 }}
              onClick={() => setSelectedReport(report.key)}
              className="group bg-white rounded-2xl border border-slate-150 p-6 hover:shadow-md cursor-pointer flex flex-col h-full transition-all duration-300"
            >
              <div className={`w-12 h-12 rounded-xl bg-linear-to-tr ${accentMap[report.accent]} flex items-center justify-center text-white mb-4 shadow-sm group-hover:scale-105 transition-all duration-300 shrink-0`}>
                <Icon size={22} />
              </div>
              <h4 className="text-base font-bold text-slate-850 mb-2">{report.label}</h4>
              <p className="text-slate-500 text-xs mb-6 leading-relaxed flex-1">
                {language === "vi" ? "Xem báo cáo chi tiết và xu hướng dữ liệu." : "View detailed reporting and trend data."}
              </p>
              <div className={`flex items-center font-bold text-xs mt-auto group-hover:translate-x-1 transition-transform duration-300 ${accentMap[report.accent].split(" ")[1] || "text-slate-600"}`}>
                {language === "vi" ? "Xem chi tiết" : "View details"} <ChevronRight size={14} className="ml-1 shrink-0" />
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
