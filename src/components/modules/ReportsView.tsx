import { motion } from "motion/react";
import {
  ArrowLeft,
  Award,
  BarChart3,
  CalendarDays,
  ChevronRight,
  Clock,
  FileSignature,
  FileText,
  Globe,
  PieChart,
  Users,
} from "lucide-react";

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
  const reportCards = [
    { key: "revenue", label: language === "vi" ? "Doanh thu" : "Revenue", icon: BarChart3, accent: "blue" },
    { key: "contracts", label: language === "vi" ? "Hợp đồng" : "Contracts", icon: FileSignature, accent: "amber" },
    { key: "customers", label: language === "vi" ? "Khách hàng" : "Customers", icon: PieChart, accent: "orange" },
    { key: "reward", label: language === "vi" ? "Khen thưởng" : "Rewards", icon: Award, accent: "rose" },
    { key: "hr", label: language === "vi" ? "Nhân sự" : "HR", icon: Users, accent: "emerald" },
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
