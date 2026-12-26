import React from "react";
import {
  LayoutDashboard,
  Menu,
  Trello,
  Briefcase,
  Download,
  FileSpreadsheet,
  FileText,
  Plus,
  Camera,
} from "lucide-react";
import { createUniqueSystemId } from "./recordHelpers";
import { fetchApi } from "../../utils/api";

export type ERPRecordHeaderProps = {
  language: "vi" | "en";
  t: any;
  viewMode: "grid" | "list" | "kanban" | "admin";
  setViewMode: (mode: "grid" | "list" | "kanban" | "admin") => void;
  canViewAll: boolean;
  fileInputRef: React.RefObject<HTMLInputElement>;
  handleImport: (event: React.ChangeEvent<HTMLInputElement>) => void;
  handleExport: () => void;
  handleExportCSV: () => void;
  records: any[];
  setEditingRecord: (record: any) => void;
  setFormData: (data: any) => void;
  setShowAddRecord: (value: boolean) => void;
  setShowCccdScanner: (value: boolean) => void;
  isLitigationModule?: boolean;
};

export default function ERPRecordHeader({
  language,
  t,
  viewMode,
  setViewMode,
  canViewAll,
  fileInputRef,
  handleImport,
  handleExport,
  handleExportCSV,
  records,
  setEditingRecord,
  setFormData,
  setShowAddRecord,
  setShowCccdScanner,
  isLitigationModule = false,
}: ERPRecordHeaderProps) {
  const handleAddRecord = async () => {
    const year = new Date().getFullYear();
    const stt = String(records.length + 1).padStart(3, "0");
    let systemId: string;
    try {
      systemId = createUniqueSystemId(records);
    } catch (error) {
      console.error("Không thể tạo mã hệ thống hồ sơ:", error);
      alert(error instanceof Error ? error.message : "Không thể tạo mã hệ thống hồ sơ.");
      return;
    }
    const recordId = systemId;
    let caseCode = `HS-${year}-${stt}`;
    if (isLitigationModule) {
      try {
        const response = await fetchApi(`/api/cases/next-code?module=tranh_tung&caseType=Hình%20sự`, { credentials: "include" });
        if (!response.ok) throw new Error("Không thể lấy mã hồ sơ từ máy chủ.");
        const payload = await response.json();
        caseCode = payload.caseCode || payload.data?.generatedCode;
        if (!caseCode) throw new Error(payload.error || "Máy chủ không trả về mã hồ sơ.");
      } catch (error) {
        console.error("Không thể khởi tạo mã hồ sơ:", error);
        alert(error instanceof Error ? error.message : "Không thể lấy mã hồ sơ từ máy chủ.");
        return;
      }
    }
    setEditingRecord(null);
    setFormData({
      id: recordId,
      systemId,
      code: caseCode,
      title: "",
      category: "Hình sự",
      partner: "",
      branch: "Chi nhánh Hà Nội",
      mainAssignee: "",
      manager: "",
      status: "Tiếp nhận",
      caseType: "",
      priority: "Bình thường",
      deadline: "",
      role: "",
      clientName: "",
      clientGender: "",
      clientIdCard: "",
      clientIdDate: "",
      clientDob: "",
      clientPhone: "",
      clientAddress: "",
      clientTempAddress: "",
      contractId: "",
      userEA: "",
      authStaff1: "",
      courtRegion: "",
      authStaff2: "",
      workStatus: "",
      authStaff3: "",
      nasLink: "",
      lastWorkDate: "",
      receiveDate: "",
      submitDate: "",
      trackingCode: "",
      generalNote: "",
      feeNoticeDate: "",
      feeSubmitDate: "",
      feeAmount: "",
      baseFeeAmount: "",
      tuapAmount: "",
      feeNote: "",
      evidenceContent: "",
      evidenceRequestDate: "",
      evidenceLastWorkDate: "",
      evidenceNote: "",
      mediate1Date: "",
      mediate1Result: "",
      mediate1Content: "",
      mediate1Note: "",
      mediate2Date: "",
      mediate2Result: "",
      mediate2Content: "",
      mediate2Note: "",
      mediate2ExtraNote: "",
      reportDomain: "",
      reportDocType: "",
      reportNote: "",
      reportFiles: [],
      reportHistory: [],
      contractDetails: {},
    });
    setShowAddRecord(true);
  };

  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-4">
      <div>
        <h2 className="text-2xl font-bold text-[var(--color-text-dark)] font-serif">
          {language === "vi" ? "Danh sách hồ sơ" : "Records List"}
        </h2>
        <p className="text-gray-600 text-sm">
          {(() => {
            const daysVi = [
              "Chủ Nhật",
              "Thứ Hai",
              "Thứ Ba",
              "Thứ Tư",
              "Thứ Năm",
              "Thứ Sáu",
              "Thứ Bảy",
            ];
            const daysEn = [
              "Sunday",
              "Monday",
              "Tuesday",
              "Wednesday",
              "Thursday",
              "Friday",
              "Saturday",
            ];
            const date = new Date();
            const dayName = language === "vi" ? daysVi[date.getDay()] : daysEn[date.getDay()];
            const dd = String(date.getDate()).padStart(2, "0");
            const mm = String(date.getMonth() + 1).padStart(2, "0");
            const yyyy = date.getFullYear();
            return `${dayName}, ${dd}/${mm}/${yyyy}`;
          })()}
        </p>
      </div>

      <div className="flex max-w-full flex-wrap items-center gap-2 sm:gap-3">
        <div className="flex bg-slate-50 border border-slate-200 rounded-lg overflow-hidden">
          <button
            type="button"
            onClick={() => setViewMode("grid")}
            aria-label={language === "vi" ? "Dạng lưới" : "Grid view"}
            title={language === "vi" ? "Dạng lưới" : "Grid view"}
            aria-pressed={viewMode === "grid"}
            className={`inline-flex h-10 w-10 items-center justify-center border-r border-slate-200 transition-all duration-300 active:scale-95 ${
              viewMode === "grid"
                ? "bg-slate-100 text-slate-800"
                : "bg-slate-50 text-slate-400 hover:text-slate-600"
            }`}
          >
            <LayoutDashboard size={18} />
          </button>
          <button
            type="button"
            onClick={() => setViewMode("list")}
            aria-label={language === "vi" ? "Dạng danh sách" : "List view"}
            title={language === "vi" ? "Dạng danh sách" : "List view"}
            aria-pressed={viewMode === "list"}
            className={`inline-flex h-10 w-10 items-center justify-center border-r border-slate-200 transition-all duration-300 active:scale-95 ${
              viewMode === "list"
                ? "bg-slate-100 text-slate-800"
                : "bg-slate-50 text-slate-400 hover:text-slate-600"
            }`}
          >
            <Menu size={18} />
          </button>
          <button
            type="button"
            onClick={() => setViewMode("kanban")}
            aria-label={language === "vi" ? "Dạng Kanban" : "Kanban view"}
            aria-pressed={viewMode === "kanban"}
            className={`inline-flex h-10 w-10 items-center justify-center transition-all duration-300 active:scale-95 ${
              viewMode === "kanban"
                ? "bg-slate-100 text-slate-800"
                : "bg-slate-50 text-slate-400 hover:text-slate-600"
            }`}
            title={language === "vi" ? "Dạng Kanban" : "Kanban view"}
          >
            <Trello size={18} />
          </button>
          {canViewAll && (
            <button
              type="button"
              onClick={() => setViewMode("admin")}
              aria-label={language === "vi" ? "Góc nhìn quản trị" : "Admin view"}
              aria-pressed={viewMode === "admin"}
              className={`inline-flex h-10 w-10 items-center justify-center border-l border-slate-200 transition-all duration-300 active:scale-95 ${
                viewMode === "admin"
                  ? "bg-slate-100 text-slate-800"
                  : "bg-slate-50 text-slate-400 hover:text-slate-600"
              }`}
              title={language === "vi" ? "Góc nhìn quản trị" : "Admin view"}
            >
              <Briefcase size={18} />
            </button>
          )}
        </div>

        <input
          type="file"
          accept=".xlsx, .xls, .csv"
          className="hidden"
          ref={fileInputRef}
          onChange={handleImport}
        />

        <button
          onClick={handleAddRecord}
          className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-[#0f766e] via-[#0891b2] to-[#2563eb] hover:brightness-110 shadow-lg shadow-cyan-500/20 tracking-wide text-white rounded-lg font-semibold transition-all duration-300 active:scale-95"
        >
          <Plus size={18} />
          {t.addRecord}
        </button>

        <button
          onClick={() => fileInputRef.current?.click()}
          className="flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-bold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 active:scale-[0.98]"
        >
          <Download size={18} className="rotate-180" />
          <span className="hidden sm:inline">{t.importExcel}</span>
        </button>

        <button
          onClick={handleExport}
          className="flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-bold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 active:scale-[0.98]"
          title={language === "vi" ? "Xuất Excel" : "Export Excel"}
        >
          <FileSpreadsheet size={16} />
          <span className="hidden sm:inline">{language === "vi" ? "Xuất Excel" : "Export Excel"}</span>
        </button>

        <button
          onClick={handleExportCSV}
          className="flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-bold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 active:scale-[0.98]"
          title={language === "vi" ? "Xuất CSV" : "Export CSV"}
        >
          <FileText size={16} />
          <span className="hidden sm:inline">{language === "vi" ? "Xuất CSV" : "Export CSV"}</span>
        </button>

        <button
          onClick={() => setShowCccdScanner(true)}
          className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-[#db2777] via-[#f97316] to-[#f59e0b] hover:brightness-110 shadow-lg shadow-pink-500/20 tracking-wide text-white rounded-lg font-semibold transition-all duration-300 active:scale-95"
        >
          <Camera size={18} />
          {language === "vi" ? "Quét CCCD Thêm Hồ Sơ" : "Scan ID Card for New Dossier"}
        </button>
      </div>
    </div>
  );
}
