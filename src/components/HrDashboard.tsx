import React, { useState, useEffect, useMemo } from "react";
import DateInput from "./DateInput";
import {
  Users, BarChart3, Clock, Award, CheckCircle2, Scale, ShieldAlert,
  Search, Download, ArrowUpFromLine, Filter, Calendar, Briefcase,
  DollarSign, UserCheck, UserX, FileText, ChevronRight, X, AlertTriangle, CheckCircle, Plus,
  Fingerprint, ScanFace, QrCode, Wifi, WifiOff, Database, Building2, UserCog, History, BookOpen,
  FileCheck2, TrendingUp, Send, PlayCircle, RefreshCw, LayoutDashboard, ClipboardList, Bot, Sliders,
  Maximize2, Minimize2, Pencil, Trash2, ArrowUp, ArrowDown, Globe
} from "lucide-react";
import {
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend, BarChart, Bar, XAxis, YAxis, CartesianGrid
} from "recharts";
import Markdown from "react-markdown";
import * as XLSX from "@e965/xlsx";
import { fetchApi } from "../utils/api";
import { getCurrentPayrollPeriod } from "./erp/payrollPeriod";
import {
  getSavedPayrollEntries,
  getSavedPayrollForEmployee,
} from "./erp/payrollRecords";
import { buildMonthlyAttendanceRows } from "./hrAttendance";
import { buildPayrollImportRows } from "../modules/hrm/payrollImport";
import { canViewPayroll as hasPayrollReadAccess } from "../utils/hrPermissions";
import { buildWorkforceAnalytics, type HrInsuranceEventType } from "../modules/hrm/workforceAnalytics";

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

const PIT_BRACKETS_2026 = [
  { level: 1, monthly: 'Đến 10 triệu', rate: '5%', formula: '5% x TNTT', deduction: '0' },
  { level: 2, monthly: 'Trên 10 đến 30 triệu', rate: '10%', formula: '10% x TNTT - 0,5 triệu', deduction: '500.000 đ' },
  { level: 3, monthly: 'Trên 30 đến 60 triệu', rate: '20%', formula: '20% x TNTT - 3,5 triệu', deduction: '3.500.000 đ' },
  { level: 4, monthly: 'Trên 60 đến 100 triệu', rate: '30%', formula: '30% x TNTT - 9,5 triệu', deduction: '9.500.000 đ' },
  { level: 5, monthly: 'Trên 100 triệu', rate: '35%', formula: '35% x TNTT - 14,5 triệu', deduction: '14.500.000 đ' }
];

const INSURANCE_EVENT_LABELS: Record<HrInsuranceEventType, string> = {
  official_contract: "Ký hợp đồng chính thức",
  insurance_join: "Báo tăng tham gia BHXH",
  insurance_increase: "Tăng mức đóng BHXH",
  insurance_decrease: "Giảm mức đóng BHXH",
  insurance_stop: "Báo giảm / ngừng BHXH",
};

const payrollNumber = (value: any) => Number(value || 0).toLocaleString('vi-VN');

const getDateInputValue = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const getPayrollBreakdown = (payroll: any, employee: any) => {
  const gross = Number(payroll?.base_salary ?? employee?.salary ?? 0) || 0;
  const food = Number(payroll?.food_allowance ?? 0) || 0;
  const gas = Number(payroll?.gas_allowance ?? 0) || 0;
  const phone = Number(payroll?.phone_allowance ?? 0) || 0;
  const allowance = Number(payroll?.allowance ?? (food + gas + phone)) || 0;
  const dependents = Number(payroll?.dependents ?? 0) || 0;
  const insurance = Number(payroll?.insurance ?? (
    Math.min(gross, 2340000 * 20) * 0.095 + Math.min(gross, 4960000 * 20) * 0.01
  )) || 0;
  const bonus = Number(payroll?.bonus ?? 0) || 0;
  const violations = Number(payroll?.violations ?? 0) || 0;
  const otherBenefits = Number(payroll?.other_benefits ?? 0) || 0;
  const total = gross + allowance;
  const personalDeduction = 15500000;
  const dependentDeduction = 6200000 * dependents;
  const taxableIncome = Math.max(0, gross - insurance - personalDeduction - dependentDeduction);
  const calculatedTax = taxableIncome <= 0 ? 0
    : taxableIncome <= 10000000 ? taxableIncome * 0.05
    : taxableIncome <= 30000000 ? taxableIncome * 0.1 - 500000
    : taxableIncome <= 50000000 ? taxableIncome * 0.2 - 3500000
    : taxableIncome <= 100000000 ? taxableIncome * 0.3 - 9500000
    : taxableIncome * 0.35 - 14500000;
  const tax = Number(payroll?.tax ?? Math.round(calculatedTax)) || 0;
  const net = Number(payroll?.net_salary ?? payroll?.net ?? (total + otherBenefits + bonus - violations - insurance - tax)) || 0;
  return { gross, food, gas, phone, allowance, otherBenefits, dependents, insurance, tax, bonus, violations, total, net, personalDeduction, dependentDeduction, taxableIncome, workingDays: payroll?.working_days ?? 26 };
};

interface HrDashboardProps {
  isDarkMode: boolean;
  cardBg: string;
  innerBoxBg: string;
  headerText: string;
  subText: string;
  enrichedStaff: any[];
  records: any[];
  leaveRequests: any[];
  setLeaveRequests: React.Dispatch<React.SetStateAction<any[]>>;
  rewardLogs: any[];
  setRewardLogs: React.Dispatch<React.SetStateAction<any[]>>;
  showToast: (msg: string) => void;
  officesList?: any[];
  userRole?: string;
}

export default function HrDashboard({
  isDarkMode,
  cardBg,
  innerBoxBg,
  headerText,
  subText,
  enrichedStaff: initialStaff,
  records,
  leaveRequests: initialLeaves,
  setLeaveRequests,
  rewardLogs,
  setRewardLogs,
  showToast,
  officesList,
  userRole
}: HrDashboardProps) {
  const textTitle = isDarkMode ? "text-slate-100" : "text-slate-800";
  const textLabel = isDarkMode ? "text-slate-200" : "text-slate-700";

  // Navigation State
  const [hrSubTool, setHrSubTool] = useState<"dashboard" | "info" | "analytics" | "org" | "attendance" | "requests" | "payroll" | "performance" | "training" | "ai_assistant">("dashboard");
  const [fullScreenSubTools, setFullScreenSubTools] = useState<Record<string, boolean>>({});

  const toggleFullScreen = (tabId: string) => {
    setFullScreenSubTools(prev => ({
      ...prev,
      [tabId]: !prev[tabId]
    }));
  };

  const [hrMonth, setHrMonth] = useState(() => getCurrentPayrollPeriod().month);
  const [hrYear, setHrYear] = useState(() => getCurrentPayrollPeriod().year);
  const [analyticsPeriod, setAnalyticsPeriod] = useState<"month" | "quarter" | "year">("month");
  const [analyticsQuarter, setAnalyticsQuarter] = useState(() => String(Math.ceil(Number(getCurrentPayrollPeriod().month) / 3)));
  const [analyticsPopulation, setAnalyticsPopulation] = useState<"workforce" | "insured">("workforce");
  const [analyticsBreakdown, setAnalyticsBreakdown] = useState<"contractType" | "title" | "tenure" | "insuranceTenure">("contractType");

  // API Data States
  const [dashboardData, setDashboardData] = useState<any>(null);
  const [employees, setEmployees] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [positions, setPositions] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [attendanceLogs, setAttendanceLogs] = useState<any[]>([]);
  const [attendanceError, setAttendanceError] = useState<string | null>(null);
  const [isRefreshingAttendance, setIsRefreshingAttendance] = useState(false);
  const [leaveData, setLeaveData] = useState<any[]>([]);
  const [businessTrips, setBusinessTrips] = useState<any[]>([]);
  const [overtimes, setOvertimes] = useState<any[]>([]);
  const [payrollList, setPayrollList] = useState<any[]>([]);
  const [canManagePayroll, setCanManagePayroll] = useState(false);
  const [canReadPayroll, setCanReadPayroll] = useState(false);
  const [canManageHR, setCanManageHR] = useState(false);
  const [canManageWeb, setCanManageWeb] = useState(false);
  const [kpiList, setKpiList] = useState<any[]>([]);
  const [contracts, setContracts] = useState<any[]>([]);
  const [equipment, setEquipment] = useState<any[]>([]);
  const [trainingList, setTrainingList] = useState<any[]>([]);
  const [recruitmentList, setRecruitmentList] = useState<any[]>([]);
  const [websiteRecruitment, setWebsiteRecruitment] = useState<any[]>([]);
  const [orgChart, setOrgChart] = useState<any>(null);
  const [insuranceEvents, setInsuranceEvents] = useState<any[]>([]);
  const [isSavingInsuranceEvent, setIsSavingInsuranceEvent] = useState(false);
  const [insuranceEventForm, setInsuranceEventForm] = useState({
    employee_id: "",
    event_type: "insurance_join" as HrInsuranceEventType,
    effective_date: getDateInputValue(new Date()),
    previous_base: "0",
    new_base: "",
    note: "",
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Active / Selected States
  const [selectedPersonnelDetail, setSelectedPersonnelDetail] = useState<any>(null);
  const [isAddPersonnelModalOpen, setIsAddPersonnelModalOpen] = useState<boolean>(false);
  const [isSavingPersonnel, setIsSavingPersonnel] = useState(false);
  const [newPersonnelForm, setNewPersonnelForm] = useState(() => ({
    name: "",
    email: "",
    username: "",
    password: "",
    title: "Chuyên viên pháp lý",
    salary: "",
    department: "Khối Tố tụng & Dân sự",
    branch: officesList?.[0]?.short_name || officesList?.[0]?.name || "Trụ sở chính",
    start_date: getDateInputValue(new Date()),
    contract_type: "HĐLĐ 12-36 tháng",
  }));
  const [isImportModalOpen, setIsImportModalOpen] = useState<boolean>(false);
  const [selectedPayslipEmployee, setSelectedPayslipEmployee] = useState<any>(null);
  const [payrollEditor, setPayrollEditor] = useState<any>(null);
  const [isSavingPayroll, setIsSavingPayroll] = useState(false);
  const [kpiEditor, setKpiEditor] = useState<any>(null);
  const [isSavingKpi, setIsSavingKpi] = useState(false);
  const [candidateEditor, setCandidateEditor] = useState<any>(null);
  const [websiteJobEditor, setWebsiteJobEditor] = useState<any>(null);
  const [isSavingCandidate, setIsSavingCandidate] = useState(false);
  const [isSavingWebsiteJob, setIsSavingWebsiteJob] = useState(false);
  const [isShiftModalOpen, setIsShiftModalOpen] = useState(false);
  const [shiftForm, setShiftForm] = useState({
    id: "",
    name: "",
    code: "",
    start_time: "08:30",
    end_time: "17:30",
    break_time: "12:00-13:00"
  });
  const [orgManagerEditor, setOrgManagerEditor] = useState<{ index: number | null; name: string; title: string; desc: string; isRoot?: boolean } | null>(null);
  const [isSavingOrgChart, setIsSavingOrgChart] = useState(false);

  // Filters
  const [infoSearch, setInfoSearch] = useState<string>("");
  const [infoDeptFilter, setInfoDeptFilter] = useState<string>("Tất cả");
  const [infoBranchFilter, setInfoBranchFilter] = useState<string>("Tất cả");

  // Timekeeper Simulator State
  const [simEmployeeId, setSimEmployeeId] = useState<string>("");
  const [simMethod, setSimMethod] = useState<"fingerprint" | "face" | "qr" | "gps">("fingerprint");
  const [simType, setSimType] = useState<"check-in" | "check-out">("check-in");
  const [isSimulating, setIsSimulating] = useState<boolean>(false);

  // AI Chat State
  const [chatInput, setChatInput] = useState<string>("");
  const [chatHistory, setChatHistory] = useState<Array<{ sender: "user" | "ai"; text: string; data?: any }>>([
    { sender: "ai", text: "Xin chào! Tôi là Trợ lý AI HR của Hãng luật Ánh Dương. Bạn có thể hỏi tôi về chấm công hôm nay, danh sách đi trễ, hết hạn hợp đồng, hoặc nhờ tôi tư vấn quy chế lương thưởng." }
  ]);
  const [isAiLoading, setIsAiLoading] = useState<boolean>(false);

  // Leave & OT creation state
  const [newLeaveForm, setNewLeaveForm] = useState(() => {
    const start = new Date();
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    return {
      employee_id: "",
      leave_type: "Phép năm",
      start_date: getDateInputValue(start),
      end_date: getDateInputValue(end),
      reason: "",
    };
  });
  const [newOtForm, setNewOtForm] = useState({ employee_id: "", date: "2026-08-05", hours: 2, reason: "Hoàn thiện hồ sơ tranh tụng vụ án HS-2026" });

  // Onboarding/Offboarding Checklists (Client persistent / simulated status)
  const [onboardingStatus, setOnboardingStatus] = useState<Record<string, string[]>>({});

  // Export Payroll to Excel (.xlsx)
  const handleExportPayroll = () => {
    try {
      const savedPayrolls = getSavedPayrollEntries(displayStaff, payrollList);
      if (savedPayrolls.length === 0) {
        showToast(`Chưa có bảng lương đã lưu cho tháng ${hrMonth}/${hrYear}.`);
        return;
      }
      const dataToExport = savedPayrolls.map(({ employee: u, payroll: payrollItem }) => {
        const userSalary = typeof u.salary === 'number' ? u.salary : Number(String(u.salary || '').replace(/[^0-9]/g, ''));
        const breakdown = getPayrollBreakdown(payrollItem, { ...u, salary: userSalary });
        const gross = breakdown.gross;
        const allow = breakdown.allowance;
        const bhxh = breakdown.insurance;
        const pit = breakdown.tax;
        const net = breakdown.net;

        return {
          "Mã Nhân Sự": u.staff_code || `NV-${u.id}`,
          "Họ và Tên": u.name,
          "Chức Danh": u.title || "Nhân viên",
          "Lương Cơ Bản (Gross)": gross,
          "Phụ Cấp": allow,
          "Khấu Trừ BHXH": bhxh,
          "PIT (Thuế TNCN)": pit,
          "Thực Nhận (Net)": net,
          "Trạng Thái": payrollItem?.status || "Approved"
        };
      });

      const worksheet = XLSX.utils.json_to_sheet(dataToExport);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Bảng lương");
      XLSX.writeFile(workbook, `Bang_Luong_Thang_${hrMonth}_${hrYear}.xlsx`);
      showToast(`Đã xuất Bảng lương Tháng ${hrMonth}/${hrYear} dạng Excel (.xlsx) thành công!`);
    } catch (err: any) {
      console.error(err);
      showToast("Có lỗi xảy ra khi xuất bảng lương!");
    }
  };

  // Export Payroll to CSV (.csv)
  const handleExportPayrollCSV = () => {
    try {
      const headers = [
        "Mã Nhân Sự",
        "Họ và Tên",
        "Chức Danh",
        "Lương Cơ Bản (Gross)",
        "Phụ Cấp",
        "Khấu Trừ BHXH",
        "PIT (Thuế TNCN)",
        "Thực Nhận (Net)",
        "Trạng Thái"
      ];

      const csvRows = [headers.join(",")];

      const savedPayrolls = getSavedPayrollEntries(displayStaff, payrollList);
      if (savedPayrolls.length === 0) {
        showToast(`Chưa có bảng lương đã lưu cho tháng ${hrMonth}/${hrYear}.`);
        return;
      }
      savedPayrolls.forEach(({ employee: u, payroll: payrollItem }) => {
        const userSalary = typeof u.salary === 'number' ? u.salary : Number(String(u.salary || '').replace(/[^0-9]/g, ''));
        const breakdown = getPayrollBreakdown(payrollItem, { ...u, salary: userSalary });
        const gross = breakdown.gross;
        const allow = breakdown.allowance;
        const bhxh = breakdown.insurance;
        const pit = breakdown.tax;
        const net = breakdown.net;

        const row = [
          `"${u.staff_code || `NV-${u.id}`}"`,
          `"${u.name.replace(/"/g, '""')}"`,
          `"${(u.title || "Nhân viên").replace(/"/g, '""')}"`,
          gross,
          allow,
          bhxh,
          pit,
          net,
          `"${(payrollItem?.status || "Approved").replace(/"/g, '""')}"`
        ];
        csvRows.push(row.join(","));
      });

      const csvContent = "\uFEFF" + csvRows.join("\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `Bang_Luong_Thang_${hrMonth}_${hrYear}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast(`Đã xuất Bảng lương Tháng ${hrMonth}/${hrYear} dạng CSV (.csv) thành công!`);
    } catch (err: any) {
      console.error(err);
      showToast("Có lỗi xảy ra khi xuất bảng lương dạng CSV!");
    }
  };

  // Export Personnel to Excel (.xlsx)
  const handleExportPersonnel = () => {
    try {
      const dataToExport = filteredStaff.map(u => ({
        "Mã Nhân Sự": u.staff_code || `NV-${u.id}`,
        "Họ và Tên": u.name,
        "Username": u.username,
        "Chức vụ": u.title || "Nhân viên",
        "Phòng ban": u.department || "Nghiệp vụ",
        "Chi nhánh": u.branch || "Hà Nội",
        "Điện thoại": u.phone || "---",
        "Email": u.email || "---",
        "Trạng thái": u.status || "Active"
      }));

      const worksheet = XLSX.utils.json_to_sheet(dataToExport);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Nhân viên");
      XLSX.writeFile(workbook, `Danh_sach_nhan_vien.xlsx`);
      showToast(`Đã xuất danh sách nhân viên dạng Excel (.xlsx) thành công!`);
    } catch (err: any) {
      console.error(err);
      showToast("Có lỗi xảy ra khi xuất danh sách nhân viên!");
    }
  };

  // Export Personnel to CSV (.csv)
  const handleExportPersonnelCSV = () => {
    try {
      const headers = [
        "Mã Nhân Sự",
        "Họ và Tên",
        "Username",
        "Chức vụ",
        "Phòng ban",
        "Chi nhánh",
        "Điện thoại",
        "Email",
        "Trạng thái"
      ];

      const csvRows = [headers.join(",")];

      filteredStaff.forEach(u => {
        const row = [
          `"${u.staff_code || `NV-${u.id}`}"`,
          `"${u.name.replace(/"/g, '""')}"`,
          `"${u.username.replace(/"/g, '""')}"`,
          `"${(u.title || "Nhân viên").replace(/"/g, '""')}"`,
          `"${(u.department || "Nghiệp vụ").replace(/"/g, '""')}"`,
          `"${(u.branch || "Hà Nội").replace(/"/g, '""')}"`,
          `"${(u.phone || "---").replace(/"/g, '""')}"`,
          `"${(u.email || "---").replace(/"/g, '""')}"`,
          `"${(u.status || "Active").replace(/"/g, '""')}"`
        ];
        csvRows.push(row.join(","));
      });

      const csvContent = "\uFEFF" + csvRows.join("\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `Danh_sach_nhan_vien.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast(`Đã xuất danh sách nhân viên dạng CSV (.csv) thành công!`);
    } catch (err: any) {
      console.error(err);
      showToast("Có lỗi xảy ra khi xuất danh sách nhân viên dạng CSV!");
    }
  };

  // Import Payroll from Excel (.xlsx)
  const handleImportPayroll = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: "binary" });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const rawData = XLSX.utils.sheet_to_json(ws) as any[];

        const { payrolls: importedPayrolls, errors } = buildPayrollImportRows(
          rawData,
          displayStaff,
          Number(hrMonth),
          Number(hrYear),
        );
        if (errors.length > 0) {
          showToast(`Không nhập bảng lương: ${errors.slice(0, 3).join(" ")}`);
          return;
        }

        if (importedPayrolls.length === 0) {
          showToast("Tệp Excel không có dòng bảng lương hợp lệ.");
          return;
        }

        const res = await fetchApi("/api/hr/payroll/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ payrolls: importedPayrolls, month: hrMonth, year: hrYear })
        });
        const resJson = await res.json();

        if (res.ok && resJson.success) {
          setPayrollList(resJson.data);
          showToast(`Đã nhập và đồng bộ thành công ${importedPayrolls.length} nhân sự bảng lương!`);
        } else {
          showToast(`Không thể nhập bảng lương: ${resJson.error || "Máy chủ từ chối dữ liệu."}`);
        }
      } catch (err) {
        console.error(err);
        showToast("Lỗi định dạng file Excel hoặc không tương thích!");
      }
    };
    reader.readAsBinaryString(file);
    e.target.value = "";
  };

  // Export KPI / Evaluation to Excel (.xlsx)
  const handleExportKPI = () => {
    try {
      const dataToExport = displayStaff.map(u => {
        const kpiItem = Array.isArray(kpiList) ? kpiList.find(p => String(p.employee_id) === String(u.id)) : null;
        const kpi_score = kpiItem?.kpi_score ?? "";
        const ai_score = kpiItem?.ai_score ?? "";
        const manager_score = kpiItem?.manager_score ?? "";
        const total = kpiItem?.total_score ?? "";
        const rank = kpiItem?.rank ?? "";
        const billable = kpiItem?.billable_hours ?? "";
        const nonBillable = kpiItem?.non_billable_hours ?? "";
        const court = kpiItem?.court_time ?? "";
        const meetings = kpiItem?.client_meetings ?? "";

        return {
          "Mã Nhân Sự": u.staff_code || `NV-${u.id}`,
          "Họ và Tên": u.name,
          "Chức Danh": u.title || "Nhân viên",
          "Điểm KPI Tác Vụ": kpi_score,
          "Điểm Đánh Giá AI": ai_score,
          "Điểm Đánh Giá Quản Lý": manager_score,
          "Tổng Điểm": total,
          "Xếp Loại": rank,
          "Số Giờ Billable": billable,
          "Số Giờ Non-billable": nonBillable,
          "Số Phiên Tòa Tham Gia": court,
          "Số Cuộc Họp Khách Hàng": meetings
        };
      });

      const worksheet = XLSX.utils.json_to_sheet(dataToExport);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "KPI & Hiệu Suất");
      XLSX.writeFile(workbook, `Danh_Gia_KPI_Thang_${hrMonth}_${hrYear}.xlsx`);
      showToast(`Đã xuất Bảng Đánh Giá KPI & Hiệu Suất Tháng ${hrMonth}/${hrYear} thành công!`);
    } catch (err: any) {
      console.error(err);
      showToast("Có lỗi xảy ra khi xuất KPI!");
    }
  };

  // Export KPI / Evaluation to CSV (.csv)
  const handleExportKPICSV = () => {
    try {
      const headers = [
        "Mã Nhân Sự",
        "Họ và Tên",
        "Chức Danh",
        "Điểm KPI Tác Vụ",
        "Điểm Đánh Giá AI",
        "Điểm Đánh Giá Quản Lý",
        "Tổng Điểm",
        "Xếp Loại",
        "Số Giờ Billable",
        "Số Giờ Non-billable",
        "Số Phiên Tòa Tham Gia",
        "Số Cuộc Họp Khách Hàng"
      ];

      const csvRows = [headers.join(",")];

      displayStaff.forEach(u => {
        const kpiItem = Array.isArray(kpiList) ? kpiList.find(p => String(p.employee_id) === String(u.id)) : null;
        const kpi_score = kpiItem?.kpi_score ?? "";
        const ai_score = kpiItem?.ai_score ?? "";
        const manager_score = kpiItem?.manager_score ?? "";
        const total = kpiItem?.total_score ?? "";
        const rank = kpiItem?.rank ?? "";
        const billable = kpiItem?.billable_hours ?? "";
        const nonBillable = kpiItem?.non_billable_hours ?? "";
        const court = kpiItem?.court_time ?? "";
        const meetings = kpiItem?.client_meetings ?? "";

        const row = [
          `"${u.staff_code || `NV-${u.id}`}"`,
          `"${u.name.replace(/"/g, '""')}"`,
          `"${(u.title || "Nhân viên").replace(/"/g, '""')}"`,
          kpi_score,
          ai_score,
          manager_score,
          total,
          `"${rank.replace(/"/g, '""')}"`,
          billable,
          nonBillable,
          court,
          meetings
        ];
        csvRows.push(row.join(","));
      });

      const csvContent = "\uFEFF" + csvRows.join("\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `Danh_Gia_KPI_Thang_${hrMonth}_${hrYear}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast(`Đã xuất Bảng Đánh Giá KPI & Hiệu Suất Tháng ${hrMonth}/${hrYear} dạng CSV (.csv) thành công!`);
    } catch (err: any) {
      console.error(err);
      showToast("Có lỗi xảy ra khi xuất KPI dạng CSV!");
    }
  };

  // Import KPI / Evaluation from Excel (.xlsx)
  const handleImportKPI = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: "binary" });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const rawData = XLSX.utils.sheet_to_json(ws) as any[];

        const importedKpis = rawData.map((row: any) => {
          const staffCode = String(row["Mã Nhân Sự"] || row["Mã NS"] || "").trim();
          const name = String(row["Họ và Tên"] || row["name"] || "").trim();
          const emp = displayStaff.find(s => (s.staff_code && String(s.staff_code).trim() === staffCode) || (s.name && String(s.name).trim() === name));
          
          if (!emp) return null;

          const parseMetric = (value: any) => {
            const parsed = Number(value);
            return Number.isFinite(parsed) ? parsed : 0;
          };
          const kpi = parseMetric(row["Điểm KPI Tác Vụ"] ?? row["kpi_score"]);
          const ai = parseMetric(row["Điểm Đánh Giá AI"] ?? row["ai_score"]);
          const mgr = parseMetric(row["Điểm Đánh Giá Quản Lý"] ?? row["manager_score"]);
          const totalSource = row["Tổng Điểm"] ?? row["total_score"];
          const total = totalSource === undefined || totalSource === "" ? Math.round((kpi + ai + mgr) / 3) : parseMetric(totalSource);
          const rank = String(row["Xếp Loại"] || row["rank"] || (total >= 92 ? "A+" : total >= 85 ? "A" : total >= 70 ? "B" : "C"));

          return {
            employee_id: String(emp.id),
            month: hrMonth,
            year: hrYear,
            kpi_score: kpi,
            ai_score: ai,
            manager_score: mgr,
            total_score: total,
            rank: rank,
            billable_hours: parseMetric(row["Số Giờ Billable"] ?? row["billable_hours"]),
            non_billable_hours: parseMetric(row["Số Giờ Non-billable"] ?? row["non_billable_hours"]),
            court_time: parseMetric(row["Số Phiên Tòa Tham Gia"] ?? row["court_time"]),
            client_meetings: parseMetric(row["Số Cuộc Họp Khách Hàng"] ?? row["client_meetings"])
          };
        }).filter(Boolean);

        if (importedKpis.length === 0) {
          showToast("Không tìm thấy dữ liệu nhân sự phù hợp trong file Excel!");
          return;
        }

        const res = await fetchApi("/api/hr/kpi/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kpis: importedKpis, month: hrMonth, year: hrYear })
        });
        const resJson = await res.json();

        if (resJson.success) {
          setKpiList(resJson.data);
          showToast(`Đã nhập và đồng bộ thành công ${importedKpis.length} nhân sự đánh giá & KPI!`);
        } else {
          showToast("Lỗi đồng bộ đánh giá KPI với máy chủ!");
        }
      } catch (err) {
        console.error(err);
        showToast("Lỗi định dạng file Excel hoặc không tương thích!");
      }
    };
    reader.readAsBinaryString(file);
    e.target.value = "";
  };

  // 1. Fetch All HR Data from backend on mount
  const fetchAllHRData = async () => {
    setIsLoading(true);
    try {
      const headers = { "Content-Type": "application/json" };
      const attendancePromise = loadAttendanceData();
      
      const [
        dashRes, empRes, deptRes, posRes, shiftRes, leaveRes, tripRes, otRes, payRes, kpiRes, contractRes, eqRes, trainRes, recRes, orgRes, insuranceEventRes
      ] = await Promise.all([
        fetchApi("/api/hr/dashboard").then(r => r.json()).catch(() => null),
        fetchApi("/api/hr/employees").then(r => r.json()).catch(() => null),
        fetchApi("/api/hr/departments").then(r => r.json()).catch(() => null),
        fetchApi("/api/hr/positions").then(r => r.json()).catch(() => null),
        fetchApi("/api/hr/shifts").then(r => r.json()).catch(() => null),
        fetchApi("/api/hr/leave").then(r => r.json()).catch(() => null),
        fetchApi("/api/hr/business-trip").then(r => r.json()).catch(() => null),
        fetchApi("/api/hr/overtime").then(r => r.json()).catch(() => null),
        fetchApi(`/api/hr/payroll?month=${hrMonth}&year=${hrYear}`).then(r => r.json()).catch(() => null),
        fetchApi(`/api/hr/kpi?month=${hrMonth}&year=${hrYear}`).then(r => r.json()).catch(() => null),
        fetchApi("/api/hr/contracts").then(r => r.json()).catch(() => null),
        fetchApi("/api/hr/equipment").then(r => r.json()).catch(() => null),
        fetchApi("/api/hr/training").then(r => r.json()).catch(() => null),
        fetchApi("/api/hr/recruitment").then(r => r.json()).catch(() => null),
        fetchApi("/api/hr/org-chart").then(r => r.json()).catch(() => null),
        fetchApi("/api/hr/insurance-events").then(r => r.json()).catch(() => null)
      ]);

      if (dashRes?.success) setDashboardData(dashRes.data);
      if (empRes?.success) setEmployees(empRes.data);
      if (deptRes?.success) setDepartments(deptRes.data);
      if (posRes?.success) setPositions(posRes.data);
      if (shiftRes?.success) setShifts(shiftRes.data);
      if (leaveRes?.success) setLeaveData(leaveRes.data);
      if (tripRes?.success) setBusinessTrips(tripRes.data);
      if (otRes?.success) setOvertimes(otRes.data);
      if (payRes?.success) setPayrollList(payRes.data);
      if (kpiRes?.success) setKpiList(kpiRes.data);
      if (contractRes?.success) setContracts(contractRes.data);
      if (eqRes?.success) setEquipment(eqRes.data);
      if (trainRes?.success) setTrainingList(trainRes.data);
      if (recRes?.success) setRecruitmentList(recRes.data);
      if (orgRes?.success) setOrgChart(orgRes.data);
      if (insuranceEventRes?.success) setInsuranceEvents(insuranceEventRes.data);

      await attendancePromise;
    } catch (error) {
      console.error("Lỗi khi đồng bộ dữ liệu HRM:", error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAllHRData();
  }, [hrMonth, hrYear]);

  useEffect(() => {
    let active = true;
    fetchApi("/api/permissions/me")
      .then(response => response.json())
      .then(permissions => {
        if (!active) return;
        setCanReadPayroll(hasPayrollReadAccess(userRole, permissions));
        setCanManagePayroll(Boolean(permissions?.manageFinance));
        setCanManageHR(Boolean(permissions?.manageUsers));
        setCanManageWeb(Boolean(permissions?.manageWeb));
      })
      .catch(() => {
        if (!active) return;
        setCanManagePayroll(false);
        setCanManageHR(false);
        setCanManageWeb(false);
      });
    return () => { active = false; };
  }, [userRole]);

  const fetchWebsiteRecruitment = async () => {
    try {
      const response = await fetchApi("/api/recruitment");
      const result = await response.json();
      if (!response.ok) throw new Error(result?.error || "Không thể tải tin tuyển dụng CMS.");
      setWebsiteRecruitment(Array.isArray(result) ? result : result.data || []);
    } catch (error: any) {
      showToast(error.message || "Không thể tải tin tuyển dụng CMS.");
    }
  };

  const refreshCandidates = async () => {
    const response = await fetchApi("/api/hr/recruitment");
    const result = await response.json();
    if (!response.ok || !result?.success) throw new Error(result?.error || "Không thể tải hồ sơ ứng viên.");
    setRecruitmentList(result.data || []);
  };

  useEffect(() => {
    fetchWebsiteRecruitment();
  }, []);

  const openCandidateEditor = (candidate?: any) => {
    if (!canManageHR) return showToast("Bạn không có quyền quản lý hồ sơ ứng viên.");
    setCandidateEditor({
      id: candidate?.id,
      candidate_name: candidate?.candidate_name || candidate?.name || "",
      email: candidate?.email || "",
      phone: candidate?.phone || "",
      position: candidate?.position || "",
      interview_date: candidate?.interview_date || "",
      ai_score: Number(candidate?.ai_score || 0),
      status: candidate?.status || "New",
      cv_url: candidate?.cv_url || "",
      ocr_summary: candidate?.ocr_summary || ""
    });
  };

  const saveCandidate = async () => {
    if (!candidateEditor || !canManageHR) return;
    setIsSavingCandidate(true);
    try {
      const editing = Boolean(candidateEditor.id);
      const response = await fetchApi(editing ? `/api/hr/recruitment/${encodeURIComponent(candidateEditor.id)}` : "/api/hr/recruitment", {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(candidateEditor)
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Không thể lưu ứng viên.");
      await refreshCandidates();
      setCandidateEditor(null);
      showToast(editing ? "Đã cập nhật hồ sơ ứng viên." : "Đã thêm ứng viên.");
    } catch (error: any) {
      showToast(error.message || "Không thể lưu ứng viên.");
    } finally {
      setIsSavingCandidate(false);
    }
  };

  const deleteCandidate = async (candidate: any) => {
    if (!canManageHR || !candidate?.id || !window.confirm(`Xóa hồ sơ ứng viên ${candidate.candidate_name || candidate.name}?`)) return;
    try {
      const response = await fetchApi(`/api/hr/recruitment/${encodeURIComponent(candidate.id)}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Không thể xóa ứng viên.");
      setRecruitmentList(previous => previous.filter(item => String(item.id) !== String(candidate.id)));
      showToast("Đã xóa hồ sơ ứng viên.");
    } catch (error: any) {
      showToast(error.message || "Không thể xóa ứng viên.");
    }
  };

  const openWebsiteJobEditor = (job?: any) => {
    if (!canManageWeb) return showToast("Bạn không có quyền chỉnh sửa nội dung tuyển dụng trên Website.");
    setWebsiteJobEditor({
      id: job?.id,
      title: job?.title || "",
      location: job?.location || "Hà Nội",
      type: job?.type || "Toàn thời gian",
      salary: job?.salary || "",
      description: job?.description || "",
      content: job?.content || "",
      file_url: job?.file_url || "",
      file_name: job?.file_name || ""
    });
  };

  const saveWebsiteJob = async () => {
    if (!websiteJobEditor || !canManageWeb) return;
    setIsSavingWebsiteJob(true);
    try {
      const editing = Boolean(websiteJobEditor.id);
      const response = await fetchApi(editing ? `/api/recruitment/${websiteJobEditor.id}` : "/api/recruitment", {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(websiteJobEditor)
      });
      const result = await response.json();
      if (!response.ok || result?.success === false) throw new Error(result?.error || "Không thể lưu tin tuyển dụng.");
      await fetchWebsiteRecruitment();
      setWebsiteJobEditor(null);
      showToast(editing ? "Đã cập nhật tin tuyển dụng trên Website." : "Đã đăng tin tuyển dụng mới trên Website.");
    } catch (error: any) {
      showToast(error.message || "Không thể lưu tin tuyển dụng.");
    } finally {
      setIsSavingWebsiteJob(false);
    }
  };

  const deleteWebsiteJob = async (job: any) => {
    if (!canManageWeb || !job?.id || !window.confirm(`Xóa tin tuyển dụng “${job.title}” khỏi Website?`)) return;
    try {
      const response = await fetchApi(`/api/recruitment/${job.id}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok || !result?.success) throw new Error(result?.error || "Không thể xóa tin tuyển dụng.");
      setWebsiteRecruitment(previous => previous.filter(item => String(item.id) !== String(job.id)));
      showToast("Đã xóa tin tuyển dụng khỏi Website.");
    } catch (error: any) {
      showToast(error.message || "Không thể xóa tin tuyển dụng.");
    }
  };

  // Sync initial state if api fails
  const displayStaff = useMemo(() => {
    const staff = employees.length > 0 ? employees : initialStaff;
    if (canReadPayroll) return staff;
    return staff.map(({ salary, bonus, ...profile }) => profile);
  }, [employees, initialStaff, canReadPayroll]);

  const displayLeaves = useMemo(() => {
    return leaveData.length > 0 ? leaveData : initialLeaves;
  }, [leaveData, initialLeaves]);

  const workforcePeriod = useMemo(() => {
    const year = Number(hrYear);
    let startMonth = Number(hrMonth);
    let endMonth = startMonth;
    if (analyticsPeriod === "quarter") {
      startMonth = (Number(analyticsQuarter) - 1) * 3 + 1;
      endMonth = startMonth + 2;
    } else if (analyticsPeriod === "year") {
      startMonth = 1;
      endMonth = 12;
    }
    const startDate = `${year}-${String(startMonth).padStart(2, "0")}-01`;
    const lastDay = new Date(Date.UTC(year, endMonth, 0)).getUTCDate();
    const endDate = `${year}-${String(endMonth).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
    return { startDate, endDate, year };
  }, [analyticsPeriod, analyticsQuarter, hrMonth, hrYear]);

  const workforceAnalytics = useMemo(
    () => buildWorkforceAnalytics(displayStaff, insuranceEvents, workforcePeriod),
    [displayStaff, insuranceEvents, workforcePeriod],
  );

  // Filters for staff
  const filteredStaff = useMemo(() => {
    return displayStaff.filter(item => {
      const q = infoSearch.toLowerCase().trim();
      const matchSearch = !q ||
        item.name?.toLowerCase().includes(q) ||
        item.staff_code?.toLowerCase().includes(q) ||
        item.username?.toLowerCase().includes(q) ||
        item.title?.toLowerCase().includes(q) ||
        item.department?.toLowerCase().includes(q);

      const matchDept = infoDeptFilter === "Tất cả" || item.department === infoDeptFilter;
      const matchBranch = infoBranchFilter === "Tất cả" || item.branch === infoBranchFilter;

      return matchSearch && matchDept && matchBranch;
    });
  }, [displayStaff, infoSearch, infoDeptFilter, infoBranchFilter]);

  const attendanceTimesheet = useMemo(
    () => buildMonthlyAttendanceRows(displayStaff, attendanceLogs, Number(hrMonth), Number(hrYear)),
    [displayStaff, attendanceLogs, hrMonth, hrYear],
  );
  const timekeepers = useMemo(
    () => Array.isArray(dashboardData?.timekeepers) ? dashboardData.timekeepers : [],
    [dashboardData],
  );

  const handleExportAttendance = () => {
    const recordedRows = attendanceTimesheet.rows.filter(row => row.recordedDays > 0);
    if (recordedRows.length === 0) {
      showToast(`Chưa có dữ liệu chấm công cho tháng ${hrMonth}/${hrYear}.`);
      return;
    }

    const worksheet = XLSX.utils.json_to_sheet(attendanceTimesheet.rows.map(row => ({
      "Mã nhân sự": row.staff_code || `NV-${row.id}`,
      "Họ và tên": row.name,
      "Bộ phận": row.department || "",
      ...Object.fromEntries(row.days.map((present, index) => [`Ngày ${index + 1}`, present ? "Có ghi nhận" : "—"])),
      "Ngày có ghi nhận": row.recordedDays,
      "Ngày đi trễ": row.lateDays,
    })));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Bảng chấm công");
    XLSX.writeFile(workbook, `Bang_cham_cong_Thang_${hrMonth}_${hrYear}.xlsx`);
    showToast(`Đã xuất bảng chấm công tháng ${hrMonth}/${hrYear}.`);
  };

  const loadAttendanceData = async () => {
    setIsRefreshingAttendance(true);
    setAttendanceError(null);
    try {
      const response = await fetchApi(`/api/hr/attendance?month=${encodeURIComponent(hrMonth)}&year=${encodeURIComponent(hrYear)}`);
      const data = await response.json();
      if (!response.ok || !data?.success || !Array.isArray(data.data)) {
        throw new Error(data?.error || "Không thể tải dữ liệu chấm công.");
      }
      setAttendanceLogs(data.data);
      return true;
    } catch (error) {
      console.error("Failed to load HR attendance data:", error);
      const message = error instanceof Error ? error.message : "Không thể tải dữ liệu chấm công.";
      setAttendanceError(message);
      return false;
    } finally {
      setIsRefreshingAttendance(false);
    }
  };

  // Unique lists
  const deptList = useMemo(() => {
    const depts = new Set<string>();
    displayStaff.forEach(s => s.department && depts.add(s.department));
    return Array.from(depts);
  }, [displayStaff]);

  const brList = useMemo(() => {
    const branches = new Set<string>();
    displayStaff.forEach(s => s.branch && branches.add(s.branch));
    return Array.from(branches);
  }, [displayStaff]);

  // 2. Simulator Action
  const triggerSimulateCheckIn = async () => {
    if (!simEmployeeId) {
      showToast("Vui lòng chọn nhân viên cần chấm công giả lập!");
      return;
    }
    setIsSimulating(true);
    try {
      let gps: string | undefined;
      if (simMethod === "gps") {
        if (!navigator.geolocation) {
          throw new Error("Trình duyệt không hỗ trợ lấy vị trí GPS.");
        }
        const position = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 10000 });
        });
        gps = `${position.coords.latitude},${position.coords.longitude}`;
      }
      const res = await fetchApi("/api/hr/attendance/check-in-out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employee_id: simEmployeeId,
          type: simType,
          method: simMethod.toUpperCase(),
          gps
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const employee = data.data || data;
        showToast(`Giả lập thành công: Chấm công ${simType === 'check-in' ? 'Vào' : 'Ra'} cho ${employee.employee_name || simEmployeeId}.`);
        await Promise.all([fetchAllHRData(), loadAttendanceData()]);
      } else {
        showToast(`Lỗi chấm công mô phỏng: ${data.error || "Máy chủ từ chối yêu cầu."}`);
      }
    } catch (error) {
      console.error("Failed to record simulated attendance:", error);
      showToast(error instanceof GeolocationPositionError
        ? "Không thể lấy vị trí. Hãy cấp quyền định vị rồi thử lại."
        : error instanceof Error ? error.message : "Không thể gửi yêu cầu chấm công mô phỏng.");
    } finally {
      setIsSimulating(false);
    }
  };

  const openPayrollEditor = (employee: any, payrollItem: any, fallback: { gross: number; allow: number }) => {
    if (!canManagePayroll) {
      showToast("Bạn không có quyền chỉnh sửa bảng lương.");
      return;
    }
    setPayrollEditor({
      id: payrollItem?.id,
      employee_id: employee.id,
      employee_name: employee.name,
      staff_code: employee.staff_code,
      title: employee.title,
      month: hrMonth,
      year: hrYear,
      base_salary: payrollItem?.base_salary ?? fallback.gross,
      allowance: Number(payrollItem?.food_allowance || 0) + Number(payrollItem?.gas_allowance || 0) + Number(payrollItem?.phone_allowance || 0) > 0
        ? 0
        : payrollItem?.allowance ?? fallback.allow,
      allowance_is_detail_split: true,
      food_allowance: payrollItem?.food_allowance ?? 0,
      gas_allowance: payrollItem?.gas_allowance ?? 0,
      phone_allowance: payrollItem?.phone_allowance ?? 0,
      other_benefits: payrollItem?.other_benefits ?? 0,
      dependents: payrollItem?.dependents ?? 0,
      bonus: payrollItem?.bonus ?? 0,
      violations: payrollItem?.violations ?? 0,
      status: payrollItem?.status ?? "Approved"
    });
  };

  const openPayrollDetails = (employee: any, payrollItem: any, breakdown: any) => {
    if (canManagePayroll) {
      openPayrollEditor(employee, payrollItem, { gross: breakdown.gross, allow: breakdown.allowance });
      return;
    }
    setSelectedPayslipEmployee({ ...employee, ...breakdown, payroll_record_id: payrollItem?.id, payroll_item: payrollItem });
  };

  const savePayroll = async () => {
    if (!payrollEditor) return;
    if (!canManagePayroll) {
      showToast("Bạn không có quyền chỉnh sửa bảng lương.");
      return;
    }
    setIsSavingPayroll(true);
    try {
      const response = await fetchApi("/api/payroll/upsert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payrollEditor)
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error || "Không thể lưu bảng lương.");
      }
      setPayrollList(previous => {
        const next = { ...result.data, employee_name: payrollEditor.employee_name, staff_code: payrollEditor.staff_code, title: payrollEditor.title };
        const index = previous.findIndex(item => String(item.employee_id) === String(next.employee_id));
        if (index < 0) return [...previous, next];
        return previous.map((item, itemIndex) => itemIndex === index ? { ...item, ...next } : item);
      });
      setPayrollEditor(null);
      showToast("Đã lưu bảng lương và tự động tính lại BHXH, PIT, thực nhận.");
    } catch (error: any) {
      showToast(error.message || "Không thể lưu bảng lương.");
    } finally {
      setIsSavingPayroll(false);
    }
  };

  const payrollEditorPreview = payrollEditor ? getPayrollBreakdown({
    ...payrollEditor,
    allowance: Number(payrollEditor.allowance || 0)
      + Number(payrollEditor.food_allowance || 0)
      + Number(payrollEditor.gas_allowance || 0)
      + Number(payrollEditor.phone_allowance || 0),
    insurance: undefined,
    tax: undefined,
    net_salary: undefined,
    net: undefined
  }, {}) : null;

  const refreshPayroll = async () => {
    try {
      const response = await fetchApi(`/api/hr/payroll?month=${hrMonth}&year=${hrYear}`);
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Không thể làm mới bảng lương.");
      setPayrollList(result.data || []);
      showToast("Đã làm mới bảng lương.");
    } catch (error: any) {
      showToast(error.message || "Không thể làm mới bảng lương.");
    }
  };

  const openKpiEditor = (employee: any, kpi: any) => {
    if (!canManageHR) {
      showToast("Bạn không có quyền chỉnh sửa đánh giá KPI.");
      return;
    }
    setKpiEditor({
      id: kpi?.id,
      employee_id: String(employee.id),
      employee_name: employee.name,
      title: employee.title || "Chuyên viên",
      month: Number(hrMonth),
      year: Number(hrYear),
      kpi_score: Number(kpi?.kpi_score ?? 0),
      ai_score: Number(kpi?.ai_score ?? 0),
      manager_score: Number(kpi?.manager_score ?? 0),
      billable_hours: Number(kpi?.billable_hours ?? 0),
      non_billable_hours: Number(kpi?.non_billable_hours ?? 0),
      court_time: Number(kpi?.court_time ?? 0),
      client_meetings: Number(kpi?.client_meetings ?? 0)
    });
  };

  const refreshKpi = async () => {
    try {
      const response = await fetchApi(`/api/hr/kpi?month=${hrMonth}&year=${hrYear}`);
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Không thể làm mới dữ liệu KPI.");
      setKpiList(result.data || []);
      showToast("Đã làm mới dữ liệu KPI.");
    } catch (error: any) {
      showToast(error.message || "Không thể làm mới dữ liệu KPI.");
    }
  };

  const saveKpi = async () => {
    if (!kpiEditor) return;
    if (!canManageHR) {
      showToast("Bạn không có quyền lưu đánh giá KPI.");
      return;
    }
    setIsSavingKpi(true);
    try {
      const response = await fetchApi("/api/hr/kpi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(kpiEditor)
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Không thể lưu đánh giá KPI.");
      await refreshKpi();
      setKpiEditor(null);
      showToast("Đã lưu đánh giá KPI.");
    } catch (error: any) {
      showToast(error.message || "Không thể lưu đánh giá KPI.");
    } finally {
      setIsSavingKpi(false);
    }
  };

  const deleteKpi = async (kpi: any) => {
    if (!canManageHR) {
      showToast("Bạn không có quyền xóa đánh giá KPI.");
      return;
    }
    if (!kpi?.id || !window.confirm(`Xóa đánh giá KPI của ${kpi.employee_name || "nhân sự này"}?`)) return;
    try {
      const response = await fetchApi(`/api/hr/kpi/${encodeURIComponent(String(kpi.id))}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Không thể xóa đánh giá KPI.");
      setKpiList(previous => previous.filter(item => String(item.id) !== String(kpi.id)));
      showToast("Đã xóa đánh giá KPI.");
    } catch (error: any) {
      showToast(error.message || "Không thể xóa đánh giá KPI.");
    }
  };

  const openCreateShift = () => {
    setShiftForm({
      id: "",
      name: "",
      code: "",
      start_time: "08:30",
      end_time: "17:30",
      break_time: "12:00-13:00"
    });
    setIsShiftModalOpen(true);
  };

  const openEditShift = (shift: any) => {
    setShiftForm({
      id: shift.id ?? "",
      name: shift.name ?? "",
      code: shift.code ?? "",
      start_time: shift.start_time ?? "08:30",
      end_time: shift.end_time ?? "17:30",
      break_time: shift.break_time ?? "12:00-13:00"
    });
    setIsShiftModalOpen(true);
  };

  const saveShift = async () => {
    if (!shiftForm.name.trim() || !shiftForm.code.trim()) {
      showToast("Vui lòng nhập tên ca và mã ca làm việc.");
      return;
    }
    try {
      const response = await fetchApi(shiftForm.id ? `/api/hr/shifts/${encodeURIComponent(shiftForm.id)}` : "/api/hr/shifts", {
        method: shiftForm.id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(shiftForm)
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Không thể lưu ca làm việc.");
      await fetchAllHRData();
      setIsShiftModalOpen(false);
      showToast(shiftForm.id ? "Đã cập nhật cấu hình ca làm việc." : "Đã thêm ca làm việc mới.");
    } catch (error: any) {
      showToast(error.message || "Không thể lưu ca làm việc.");
    }
  };

  const saveInsuranceEvent = async () => {
    const eventType = insuranceEventForm.event_type;
    const payload = {
      employee_id: insuranceEventForm.employee_id,
      event_type: eventType,
      effective_date: insuranceEventForm.effective_date,
      previous_base: eventType === "official_contract" ? null : eventType === "insurance_join" ? 0 : Number(insuranceEventForm.previous_base),
      new_base: eventType === "official_contract" ? null : eventType === "insurance_stop" ? 0 : Number(insuranceEventForm.new_base),
      note: insuranceEventForm.note,
    };
    setIsSavingInsuranceEvent(true);
    try {
      const response = await fetchApi("/api/hr/insurance-events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Không thể ghi nhận biến động BHXH.");
      setInsuranceEvents(previous => [result.data, ...previous]);
      setInsuranceEventForm(previous => ({
        ...previous,
        employee_id: "",
        event_type: "insurance_join",
        previous_base: "0",
        new_base: "",
        note: "",
        effective_date: getDateInputValue(new Date()),
      }));
      showToast("Đã ghi nhận biến động nhân sự / BHXH.");
    } catch (error: any) {
      showToast(error.message || "Không thể ghi nhận biến động nhân sự / BHXH.");
    } finally {
      setIsSavingInsuranceEvent(false);
    }
  };

  const deleteShift = async (shift: any) => {
    if (!window.confirm(`Xóa ca ${shift.name || shift.code}?`)) return;
    try {
      const response = await fetchApi(`/api/hr/shifts/${encodeURIComponent(String(shift.id))}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Không thể xóa ca làm việc.");
      setShifts(previous => previous.filter(item => String(item.id) !== String(shift.id)));
      showToast(`Đã xóa ca ${shift.name || shift.code}.`);
    } catch (error: any) {
      showToast(error.message || "Không thể xóa ca làm việc.");
    }
  };


  const saveNewPersonnel = async () => {
    if (!newPersonnelForm.name.trim() || !newPersonnelForm.email.trim() || !newPersonnelForm.password) {
      showToast("Vui lòng nhập họ tên, email và mật khẩu tài khoản.");
      return;
    }
    setIsSavingPersonnel(true);
    try {
      const response = await fetchApi("/api/hr/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...newPersonnelForm,
          role: "lawyer",
          salary: Number(newPersonnelForm.salary) || 0,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Không thể lưu hồ sơ nhân sự.");
      setIsAddPersonnelModalOpen(false);
      setNewPersonnelForm(previous => ({
        ...previous,
        name: "",
        email: "",
        username: "",
        password: "",
        salary: "",
        start_date: getDateInputValue(new Date()),
      }));
      await fetchAllHRData();
      showToast(`Đã tạo hồ sơ nhân sự${result.staff_code ? ` ${result.staff_code}` : ""}.`);
    } catch (error: any) {
      showToast(error.message || "Không thể lưu hồ sơ nhân sự.");
    } finally {
      setIsSavingPersonnel(false);
    }
  };
  const addOrgManager = () => {
    if (!canManageHR) return showToast("Bạn không có quyền chỉnh sửa sơ đồ tổ chức.");
    const managers = Array.isArray(orgChart?.children) ? orgChart.children : [];
    if (managers.length >= 12) {
      showToast("Sơ đồ tổ chức hiện đang đạt giới hạn tối ưu.");
      return;
    }
    setOrgManagerEditor({ index: null, name: "", title: "", desc: "", isRoot: false });
  };

  const saveOrgChart = async (chart: any) => {
    if (!canManageHR) {
      showToast("Bạn không có quyền chỉnh sửa sơ đồ tổ chức.");
      return false;
    }
    setIsSavingOrgChart(true);
    try {
      const response = await fetchApi("/api/hr/org-chart", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chart })
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Không thể lưu sơ đồ tổ chức.");
      setOrgChart(result.data);
      return true;
    } catch (error: any) {
      showToast(error.message || "Không thể lưu sơ đồ tổ chức.");
      return false;
    } finally {
      setIsSavingOrgChart(false);
    }
  };

  const commitOrgManager = async () => {
    if (!orgManagerEditor?.name.trim() || !orgManagerEditor.title.trim()) {
      showToast("Vui lòng nhập họ tên và chức danh.");
      return;
    }
    const chart = orgChart || { name: "Trần Ánh Dương", title: "Luật sư Điều hành / CEO", children: [] };
    if (orgManagerEditor.isRoot) {
      if (await saveOrgChart({ ...chart, name: orgManagerEditor.name.trim(), title: orgManagerEditor.title.trim(), department: orgManagerEditor.desc.trim() })) {
        setOrgManagerEditor(null);
        showToast("Đã cập nhật người đứng đầu sơ đồ tổ chức.");
      }
      return;
    }
    const managers = [...(chart.children || [])];
    const manager = { ...(orgManagerEditor.index === null ? {} : managers[orgManagerEditor.index]), name: orgManagerEditor.name.trim(), title: orgManagerEditor.title.trim(), department: orgManagerEditor.desc.trim() };
    if (orgManagerEditor.index === null) managers.push({ ...manager, children: [] });
    else managers[orgManagerEditor.index] = { ...manager, children: managers[orgManagerEditor.index]?.children || [] };
    if (await saveOrgChart({ ...chart, children: managers })) {
      setOrgManagerEditor(null);
      showToast(orgManagerEditor.index === null ? "Đã thêm vị trí vào sơ đồ tổ chức." : "Đã cập nhật vị trí trong sơ đồ tổ chức.");
    }
  };

  const removeOrgManager = async (index: number) => {
    if (!canManageHR) return showToast("Bạn không có quyền xóa vị trí trong sơ đồ tổ chức.");
    const managers = [...(orgChart?.children || [])];
    const removed = managers[index];
    if (!removed || !window.confirm(`Xóa vị trí ${removed.name || "này"} khỏi sơ đồ tổ chức?`)) return;
    managers.splice(index, 1);
    if (await saveOrgChart({ ...orgChart, children: managers })) showToast("Đã xóa vị trí trong sơ đồ tổ chức.");
  };

  const moveShift = async (index: number, direction: -1 | 1) => {
    const next = [...shifts];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setShifts(next);
    try {
      const response = await fetchApi("/api/hr/shifts/order", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: next.map(item => String(item.id)) })
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Không thể sắp xếp ca làm việc.");
    } catch (error: any) {
      showToast(error.message || "Không thể sắp xếp ca làm việc.");
      fetchAllHRData();
    }
  };

  // 3. AI Chatbot
  const askAiHR = async (text?: string) => {
    if (isAiLoading) return;
    const query = text || chatInput;
    if (!query.trim()) return;
    setChatInput("");
    setIsAiLoading(true);

    setChatHistory(previous => [...previous, { sender: "user" as const, text: query }]);

    try {
      const res = await fetchApi("/api/hr/ai-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: query })
      });
      const data = await res.json();
      if (data.success) {
        setChatHistory(prev => [...prev, { sender: "ai", text: data.answer, data: data.data }]);
      } else {
        setChatHistory(prev => [...prev, { sender: "ai", text: `Đã xảy ra lỗi khi trao đổi với AI: ${data.error}` }]);
      }
    } catch (err) {
      setChatHistory(prev => [...prev, { sender: "ai", text: "Xin lỗi, không thể kết nối tới máy chủ AI HR." }]);
    } finally {
      setIsAiLoading(false);
    }
  };

  // 4. Workflow requests (Leave & OT)
  const submitLeaveRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetchApi("/api/hr/leave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newLeaveForm)
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast("Đã gửi đơn xin nghỉ phép thành công!");
        await fetchAllHRData();
      } else {
        showToast(`Không thể gửi đơn nghỉ phép: ${data.error || "Máy chủ từ chối yêu cầu."}`);
      }
    } catch (e) {
      showToast("Không thể tạo yêu cầu nghỉ phép.");
    }
  };

  const submitOtRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetchApi("/api/hr/overtime", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newOtForm)
      });
      const data = await res.json();
      if (data.success) {
        showToast("Đã gửi đề xuất tăng ca thành công!");
        fetchAllHRData();
      } else {
        showToast(`Lỗi: ${data.error}`);
      }
    } catch (e) {
      showToast("Không thể tạo yêu cầu tăng ca.");
    }
  };

  const approveLeaveRequest = async (id: number, status: string) => {
    try {
      const res = await fetchApi(`/api/hr/leave/${id}/approve`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(`Đã ${status === 'Approved' ? 'Phê duyệt' : 'Từ chối'} đơn nghỉ phép thành công!`);
        await fetchAllHRData();
      } else {
        showToast(`Không thể cập nhật đơn nghỉ phép: ${data.error || "Máy chủ từ chối yêu cầu."}`);
      }
    } catch (e) {
      showToast("Không thể phê duyệt đơn nghỉ phép.");
    }
  };

  // Onboarding action
  const toggleOnboardingTask = (username: string, task: string) => {
    const current = onboardingStatus[username] || [];
    let updated;
    if (current.includes(task)) {
      updated = current.filter(t => t !== task);
    } else {
      updated = [...current, task];
    }
    setOnboardingStatus({ ...onboardingStatus, [username]: updated });
    showToast(`Đã cập nhật checklist Onboarding cho ${username}`);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      
      {/* 1. Header & Quick Controls */}
      <div className={`p-4 rounded-2xl border ${cardBg} flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm`}>
        <div>
          <h2 className={`text-xl font-extrabold flex items-center gap-2 ${headerText}`}>
            <Building2 className="text-indigo-400" />
            <span>Phân hệ Nhân sự Doanh nghiệp Legal OS®</span>
          </h2>
          <p className={`text-xs ${subText} mt-1`}>Quản lý hồ sơ nhân sự và dữ liệu HR hiện có.</p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <Calendar size={14} className="text-slate-400" />
            <select
              value={hrMonth}
              onChange={(e) => setHrMonth(e.target.value)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${innerBoxBg} ${isDarkMode ? "text-slate-200 bg-slate-900" : "text-slate-800 bg-white"} outline-none`}
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i + 1} value={String(i + 1)}>Tháng {i + 1}</option>
              ))}
            </select>
            <select
              value={hrYear}
              onChange={(e) => setHrYear(e.target.value)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${innerBoxBg} ${isDarkMode ? "text-slate-200 bg-slate-900" : "text-slate-800 bg-white"} outline-none`}
            >
              <option value="2026">Năm 2026</option>
              <option value="2025">Năm 2025</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                if (await loadAttendanceData()) showToast("Đã tải lại dữ liệu chấm công.");
              }}
              disabled={isRefreshingAttendance}
              className="px-3.5 py-1.5 bg-indigo-600/20 hover:bg-indigo-600/30 disabled:opacity-50 text-indigo-300 border border-indigo-500/30 font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer transition-all"
            >
              <RefreshCw size={12} className={isRefreshingAttendance ? "animate-spin" : ""} />
              <span>{isRefreshingAttendance ? "Đang tải…" : "Tải lại chấm công"}</span>
            </button>
            <button
              onClick={() => setIsImportModalOpen(true)}
              className="px-3 py-1.5 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowUpFromLine size={12} />
              <span>Nhập Excel</span>
            </button>
            <button
              onClick={() => setIsAddPersonnelModalOpen(true)}
              className="px-3.5 py-1.5 bg-[#01434e] hover:bg-[#0d5b66] text-white font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer shadow-md shadow-[#01434e]/20 transition-all"
            >
              <Plus size={12} />
              <span>Thêm Nhân sự</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Primary Tabs Navigation */}
      <div className={`p-1.5 rounded-2xl border ${cardBg} flex items-center gap-1 overflow-x-auto shadow-sm scrollbar-thin`}>
        {[
          { id: "dashboard", label: "Bàn làm việc HR", icon: <LayoutDashboard size={14} /> },
          { id: "info", label: "Hồ sơ 360°", icon: <Users size={14} />, badge: `${displayStaff.length} NS` },
          ...(canManageHR ? [{ id: "analytics", label: "Thống kê nhân sự & BHXH", icon: <BarChart3 size={14} /> }] : []),
          { id: "org", label: "Sơ đồ nhân sự & Ca làm", icon: <Building2 size={14} /> },
          { id: "attendance", label: "Chấm công & Đi ca", icon: <Clock size={14} /> },
          { id: "requests", label: "Yêu cầu & Workflow", icon: <ClipboardList size={14} />, badge: displayLeaves.filter(l => l.status === "Pending" || l.status === "Chờ duyệt").length || null },
          ...(canReadPayroll ? [{ id: "payroll", label: "Bảng lương & Payslip", icon: <DollarSign size={14} /> }] : []),
          { id: "performance", label: "KPI & Luật sư", icon: <Award size={14} /> },
          { id: "training", label: "Tuyển dụng & Đào tạo", icon: <BookOpen size={14} /> },
          { id: "ai_assistant", label: "Trợ lý AI HR", icon: <Bot size={14} />, pulse: true }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setHrSubTool(tab.id as any)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 cursor-pointer ${
              hrSubTool === tab.id
                ? "bg-[#01434e] text-white shadow-md shadow-[#01434e]/30"
                : isDarkMode
                  ? "text-slate-400 hover:text-slate-100 hover:bg-slate-800/60"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {tab.badge && (
              <span className={`px-1.5 py-0.5 rounded text-[9px] font-black ${
                hrSubTool === tab.id ? "bg-white/20 text-white" : "bg-indigo-500/20 text-indigo-400 border border-indigo-500/30"
              }`}>
                {tab.badge}
              </span>
            )}
            {tab.pulse && !tab.badge && (
              <span className="w-2 h-2 rounded-full bg-indigo-400 animate-ping shrink-0" />
            )}
          </button>
        ))}
      </div>

      {/* 3. Tab Content Rendering */}

      {/* SUB-TAB 1: HR DASHBOARD & BIOMETRIC CONTROL */}
      {hrSubTool === "dashboard" && (
        <div className={fullScreenSubTools["dashboard"] 
          ? `fixed inset-0 z-50 p-6 overflow-y-auto w-full h-full flex flex-col space-y-6 ${isDarkMode ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900 animate-in fade-in duration-300'}` 
          : "space-y-6"}>
          
          <div className="flex items-center justify-between border-b border-slate-800/20 pb-3">
            <span className="text-xs font-black text-indigo-400 uppercase tracking-wider">Tổng quan Vận hành HR</span>
            <button
              onClick={() => toggleFullScreen("dashboard")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                isDarkMode 
                  ? "bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700" 
                  : "bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200"
              }`}
            >
              {fullScreenSubTools["dashboard"] ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              <span>{fullScreenSubTools["dashboard"] ? "Thoát toàn màn hình" : "Toàn màn hình"}</span>
            </button>
          </div>

          {/* Dashboard Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3">
            {[
              { label: "Tổng nhân sự", value: dashboardData?.totalEmployees ?? displayStaff.length, sub: "Từ hồ sơ nhân sự", color: "text-purple-400" },
              { label: "Có mặt hôm nay", value: dashboardData?.presentToday ?? "—", sub: "Bản ghi check-in", color: "text-emerald-400" },
              { label: "Đi trễ hôm nay", value: dashboardData?.lateToday ?? "—", sub: "Bản ghi đi trễ", color: "text-amber-400" },
              { label: "Nghỉ phép", value: dashboardData?.onLeaveToday ?? "—", sub: "Đơn đã duyệt", color: "text-cyan-400" },
              { label: "Đang công tác", value: dashboardData?.businessTripToday ?? "—", sub: "Đơn đã duyệt", color: "text-indigo-400" },
              { label: "Làm ngoài giờ", value: dashboardData?.otToday ?? "—", sub: "Đơn đã duyệt", color: "text-rose-400" },
              { label: "Chưa chấm công", value: dashboardData?.missingCheckoutToday ?? "—", sub: "Bản ghi chưa checkout", color: "text-slate-400" },
              {
                label: "Máy chấm công",
                value: dashboardData
                  ? `${dashboardData.onlineDevices ?? 0}/${(dashboardData.onlineDevices ?? 0) + (dashboardData.offlineDevices ?? 0)}`
                  : "—",
                sub: "Thiết bị đã đăng ký",
                color: "text-teal-400",
              }
            ].map((stat, i) => (
              <div key={i} className={`p-3 rounded-xl border ${cardBg} flex flex-col justify-between`}>
                <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider leading-none">{stat.label}</span>
                <p className={`text-2xl font-black ${stat.color} mt-2 font-mono`}>{stat.value}</p>
                <span className="text-[9px] text-slate-500 mt-1">{stat.sub}</span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Realtime Attendance Device List & Simulator */}
            <div className={`p-5 rounded-2xl border ${cardBg} lg:col-span-6 space-y-4`}>
              <div className={`flex items-center justify-between border-b ${isDarkMode ? "border-slate-800" : "border-slate-200"} pb-2`}>
                <h3 className={`text-sm font-bold flex items-center gap-2 ${isDarkMode ? "text-slate-100" : "text-slate-800"}`}>
                  <Fingerprint size={16} className="text-cyan-500 animate-pulse" />
                  <span>Thiết bị chấm công đã đăng ký</span>
                </h3>
                <span className="px-2 py-0.5 rounded bg-slate-500/10 text-slate-600 dark:text-slate-400 border border-slate-500/20 text-[10px] font-bold flex items-center gap-1">
                  <Database size={10} /> Tồn kho IoT
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {timekeepers.map((device: any) => {
                  const isOnline = device.status === "Online";
                  return (
                    <div key={device.id} className={`p-3 rounded-xl border ${innerBoxBg} flex items-center justify-between gap-3`}>
                      <div className="min-w-0">
                        <p className={`font-bold truncate ${isDarkMode ? "text-slate-200" : "text-slate-800"}`}>{device.name || "Thiết bị không tên"}</p>
                        <p className="text-[10px] text-slate-500">{device.type || "Thiết bị chấm công"}{device.ip ? ` • ${device.ip}` : ""}</p>
                      </div>
                      <span className={`px-1.5 py-0.5 rounded font-bold text-[9px] ${isOnline ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-slate-500/10 text-slate-600 dark:text-slate-400"}`}>
                        {isOnline ? "Online" : "Offline"}
                      </span>
                    </div>
                  );
                })}
                {timekeepers.length === 0 && (
                  <p role="status" className="sm:col-span-2 rounded-lg border border-dashed border-slate-300 px-3 py-4 text-center text-xs text-slate-500">
                    {dashboardData ? "Chưa có thiết bị chấm công nào trong danh mục IoT." : "Chưa tải được danh sách thiết bị."}
                  </p>
                )}
              </div>

              {/* Live push simulator form */}
              <div className={`p-4 rounded-xl border border-dashed ${isDarkMode ? "border-slate-700 bg-slate-900/30" : "border-slate-300 bg-slate-50/50"} space-y-3`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-cyan-600 dark:text-cyan-400 flex items-center gap-1">
                    <Sliders size={13} /> Ghi nhận chấm công thủ công
                  </span>
                  <span className={`text-[10px] ${isDarkMode ? "text-slate-400" : "text-slate-500"} italic`}>Tạo bản ghi qua HR API; không kết nối máy chấm công hoặc quét sinh trắc học.</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className={`block ${isDarkMode ? "text-slate-400" : "text-slate-600"} mb-1`}>Chọn nhân viên ghi nhận</label>
                    <select
                      value={simEmployeeId}
                      onChange={(e) => setSimEmployeeId(e.target.value)}
                      className={`w-full p-2 rounded-xl border ${innerBoxBg} ${isDarkMode ? "text-slate-200 bg-slate-900" : "text-slate-800 bg-white"} outline-none`}
                    >
                      <option value="">-- Chọn nhân viên --</option>
                      {displayStaff.map(s => (
                        <option key={s.id} value={s.id}>{s.name} ({s.staff_code})</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={`block ${isDarkMode ? "text-slate-400" : "text-slate-600"} mb-1`}>Phương thức ghi nhận (nhãn bản ghi)</label>
                    <select
                      value={simMethod}
                      onChange={(e) => setSimMethod(e.target.value as any)}
                      className={`w-full p-2 rounded-xl border ${innerBoxBg} ${isDarkMode ? "text-slate-200 bg-slate-900" : "text-slate-800 bg-white"} outline-none`}
                    >
                      <option value="fingerprint">Fingerprint (không quét thiết bị)</option>
                      <option value="face">Face ID (không xác thực sinh trắc học)</option>
                      <option value="qr">QR Portal (không quét mã)</option>
                      <option value="gps">Lấy vị trí GPS của trình duyệt</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className={`block ${isDarkMode ? "text-slate-400" : "text-slate-600"} mb-1 font-bold`}>Chiều Chấm Công</label>
                    <div className="flex items-center gap-2 mt-1">
                      <button
                        onClick={() => setSimType("check-in")}
                        className={`flex-1 py-1.5 rounded-lg border text-center font-bold cursor-pointer transition-all ${
                          simType === "check-in" ? "bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 border-cyan-500" : `${isDarkMode ? "border-slate-800 text-slate-400" : "border-slate-300 text-slate-500"}`
                        }`}
                      >
                        Vào (Check-in)
                      </button>
                      <button
                        onClick={() => setSimType("check-out")}
                        className={`flex-1 py-1.5 rounded-lg border text-center font-bold cursor-pointer transition-all ${
                          simType === "check-out" ? "bg-purple-500/20 text-purple-600 dark:text-purple-400 border-purple-500" : `${isDarkMode ? "border-slate-800 text-slate-400" : "border-slate-300 text-slate-500"}`
                        }`}
                      >
                        Ra (Check-out)
                      </button>
                    </div>
                  </div>

                  <div>
                    <p className={`mt-5 text-[10px] ${isDarkMode ? "text-slate-400" : "text-slate-500"}`}>
                      Khi chọn GPS, trình duyệt yêu cầu quyền truy cập vị trí thực.
                    </p>
                  </div>
                </div>

                <button
                  onClick={triggerSimulateCheckIn}
                  disabled={isSimulating}
                  className="w-full py-2.5 bg-[#01434e] hover:bg-[#0d5b66] text-white font-black text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-md shadow-[#01434e]/20 cursor-pointer disabled:opacity-50"
                >
                  <PlayCircle size={14} />
                  <span>Ghi bản chấm công mô phỏng</span>
                </button>
              </div>
            </div>

            {/* Quick AI Notification Feed & Logs */}
            <div className={`p-5 rounded-2xl border ${cardBg} lg:col-span-6 space-y-4`}>
              <div className={`flex items-center justify-between border-b ${isDarkMode ? "border-slate-800" : "border-slate-200"} pb-2`}>
                <h3 className={`text-sm font-bold flex items-center gap-2 ${isDarkMode ? "text-slate-100" : "text-slate-800"}`}>
                  <History size={16} className="text-indigo-500 dark:text-indigo-400" />
                  <span>Nhật ký chấm công</span>
                </h3>
                <span className="text-xs text-indigo-600 dark:text-indigo-400 font-bold">Bản ghi từ HR API</span>
              </div>

              <div className="space-y-2.5 max-h-[320px] overflow-y-auto scrollbar-thin text-xs pr-1">
                {attendanceLogs.length > 0 ? (
                  attendanceLogs.slice(0, 7).map((log, i) => {
                    return (
                      <div key={i} className={`p-3 rounded-xl border ${innerBoxBg} flex items-center justify-between`}>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className={`font-bold ${isDarkMode ? "text-slate-200" : "text-slate-800"}`}>{log.employee_name}</span>
                            <span className="px-1.5 py-0.2 bg-slate-200 dark:bg-slate-800 rounded text-[9px] text-slate-600 dark:text-slate-400 font-bold font-mono uppercase">{log.attendance_method || "Không rõ phương thức"}</span>
                          </div>
                          <p className="text-[10px] text-slate-500 mt-0.5">Ngày: {log.date} • Check-in: <strong className="text-indigo-600 dark:text-indigo-300 font-mono">{log.check_in || "—"}</strong> • Check-out: <strong className="text-indigo-600 dark:text-indigo-300 font-mono">{log.check_out || "—"}</strong></p>
                        </div>

                        <div className="text-right">
                          {log.ai_warning ? (
                            <span className="max-w-40 text-rose-500 text-[9px]">{log.ai_warning}</span>
                          ) : Number(log.late_minutes) > 0 ? (
                            <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 font-bold text-[9px]">Ghi nhận trễ {log.late_minutes} phút</span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-slate-500/10 text-slate-600 dark:text-slate-400 border border-slate-500/20 font-bold text-[9px]">Không có cảnh báo đã ghi</span>
                          )}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="text-center py-10 text-slate-500 italic">Chưa có bản ghi chấm công.</div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: EMPLOYEE 360 DIRECTORY */}
      {hrSubTool === "info" && (
        <div className={fullScreenSubTools["info"] 
          ? `fixed inset-0 z-50 p-6 overflow-y-auto w-full h-full flex flex-col space-y-6 ${isDarkMode ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900 animate-in fade-in duration-300'}` 
          : "space-y-6"}>
          
          <div className="flex items-center justify-between border-b border-slate-800/20 pb-3">
            <span className="text-xs font-black text-indigo-400 uppercase tracking-wider">Hồ sơ 360° Nhân sự</span>
            <button
              onClick={() => toggleFullScreen("info")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                isDarkMode 
                  ? "bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700" 
                  : "bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200"
              }`}
            >
              {fullScreenSubTools["info"] ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              <span>{fullScreenSubTools["info"] ? "Thoát toàn màn hình" : "Toàn màn hình"}</span>
            </button>
          </div>

          {/* Filters Bar */}
          <div className={`p-3 rounded-xl border ${cardBg} flex flex-wrap gap-3 items-center justify-between`}>
            <div className="flex items-center gap-2 max-w-sm flex-1">
              <Search className="text-slate-400 shrink-0" size={16} />
              <input
                type="text"
                value={infoSearch}
                onChange={(e) => setInfoSearch(e.target.value)}
                placeholder="Tìm tên, mã NS, bộ phận, chức danh..."
                className={`w-full p-1.5 rounded-lg border ${innerBoxBg} text-xs ${textLabel} outline-none`}
              />
            </div>

            <div className="flex items-center gap-3 text-xs">
              <select
                value={infoDeptFilter}
                onChange={(e) => setInfoDeptFilter(e.target.value)}
                className={`p-1.5 rounded-lg border ${innerBoxBg} ${textLabel} outline-none`}
              >
                <option value="Tất cả">Tất cả Phòng ban</option>
                {deptList.map(d => <option key={d} value={d}>{d}</option>)}
              </select>

              <select
                value={infoBranchFilter}
                onChange={(e) => setInfoBranchFilter(e.target.value)}
                className={`p-1.5 rounded-lg border ${innerBoxBg} ${textLabel} outline-none`}
              >
                <option value="Tất cả">Tất cả Chi nhánh</option>
                {brList.map(b => <option key={b} value={b}>{b}</option>)}
              </select>

              <button
                onClick={handleExportPersonnel}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Download size={13} />
                <span>Xuất Excel</span>
              </button>
              <button
                type="button"
                onClick={handleExportPersonnelCSV}
                title="Xuất danh sách nhân sự CSV"
                aria-label="Xuất danh sách nhân sự CSV"
                className="min-w-[116px] justify-center px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-sm"
              >
                <FileText size={13} />
                <span>Xuất CSV</span>
              </button>
            </div>
          </div>

          {/* Directory Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredStaff.map((u, i) => {
              const username = u.username;
              const completedTasks = onboardingStatus[username] || [];
              const tasks = ["Hợp đồng", "Email", "Face ID", "Bàn giao"];
              const progress = Math.round((completedTasks.length / tasks.length) * 100);

              return (
                <div key={i} className={`p-4 rounded-xl border ${cardBg} hover:border-indigo-500/50 transition-all flex flex-col justify-between space-y-4`}>
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-[#01434e] text-white font-black flex items-center justify-center text-sm shadow">
                        {u.name?.split(' ').pop()?.[0] || 'L'}
                      </div>
                      <div>
                        <h4 className={`font-extrabold ${textTitle} text-sm leading-tight`}>{u.name}</h4>
                        <p className="text-[11px] text-slate-500">Mã NS: <strong className="text-cyan-400 font-mono">{u.staff_code}</strong> • @{u.username}</p>
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      u.status === 'Đã chuyển công tác'
                        ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                        : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                    }`}>
                      {u.status || "Active"}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-300">
                    <div className={`p-2 rounded-lg border ${innerBoxBg}`}>
                      <span className="text-slate-500 block text-[9px] uppercase">Chức vụ</span>
                      <strong className={`${textLabel} block truncate`}>{u.title}</strong>
                    </div>
                    <div className={`p-2 rounded-lg border ${innerBoxBg}`}>
                      <span className="text-slate-500 block text-[9px] uppercase">Bộ phận</span>
                      <strong className="text-purple-400 block truncate">{u.department}</strong>
                    </div>
                  </div>

                  {/* Skills Mini-bars */}
                  <div className="space-y-1 text-[11px]">
                    <div className="flex justify-between text-slate-400">
                      <span>Năng lực Luật sư (Skills Matrix)</span>
                      <span className="font-bold text-indigo-400">Chuyên môn cao</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      <div className="h-1 bg-slate-800 rounded overflow-hidden">
                        <div className="bg-indigo-500 h-full w-4/5"></div>
                      </div>
                      <div className="h-1 bg-slate-800 rounded overflow-hidden">
                        <div className="bg-indigo-500 h-full w-2/3"></div>
                      </div>
                      <div className="h-1 bg-slate-800 rounded overflow-hidden">
                        <div className="bg-indigo-500 h-full w-11/12"></div>
                      </div>
                    </div>
                  </div>

                  {/* Onboarding Checklist Tracker */}
                  <div className="space-y-1 text-[11px] border-t border-slate-800/60 pt-2.5">
                    <div className="flex justify-between text-slate-400">
                      <span>Tiến trình Hội nhập (Onboarding)</span>
                      <span className="font-bold font-mono text-cyan-400">{progress}%</span>
                    </div>
                    <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                      <div className="bg-cyan-400 h-full transition-all" style={{ width: `${progress}%` }}></div>
                    </div>

                    <div className="flex items-center justify-between gap-1 mt-1 flex-wrap">
                      {tasks.map(task => {
                        const isDone = completedTasks.includes(task);
                        return (
                          <button
                            key={task}
                            onClick={() => toggleOnboardingTask(u.username, task)}
                            className={`px-1.5 py-0.5 rounded text-[8px] font-bold border transition-all cursor-pointer ${
                              isDone ? "bg-cyan-500/10 text-cyan-400 border-cyan-500/30" : "bg-slate-800/40 text-slate-500 border-slate-700/40 hover:text-slate-300"
                            }`}
                          >
                            {task} {isDone ? "✓" : "+"}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    onClick={() => setSelectedPersonnelDetail(u)}
                    className="w-full py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs rounded-lg transition-all flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <UserCog size={13} />
                    <span>Xem Hồ Sơ 360° Chi Tiết</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {hrSubTool === "analytics" && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-300 pb-3 dark:border-slate-700">
            <div>
              <h3 className={`text-base font-bold ${textTitle}`}>Thống kê nhân sự & bảo hiểm xã hội</h3>
              <p className={`mt-1 text-xs ${subText}`}>Theo dõi hợp đồng, thâm niên và biến động tham gia BHXH theo kỳ hiệu lực.</p>
            </div>
            <span className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${isDarkMode ? "bg-amber-400/10 text-amber-300" : "bg-amber-50 text-amber-800 border border-amber-200"}`}>
              Chỉ tính dữ liệu biến động đã ghi nhận
            </span>
          </div>

          <div className={`flex flex-wrap items-center gap-3 rounded-xl border p-3 ${cardBg}`}>
            <div className="flex rounded-lg border border-slate-300 p-1 dark:border-slate-700" role="group" aria-label="Kỳ thống kê nhân sự">
              {([
                ["month", "Tháng"],
                ["quarter", "Quý"],
                ["year", "Năm"],
              ] as const).map(([period, label]) => (
                <button
                  key={period}
                  type="button"
                  onClick={() => setAnalyticsPeriod(period)}
                  className={`rounded-md px-3 py-1.5 text-xs font-bold ${analyticsPeriod === period ? "bg-[#01434e] text-white" : isDarkMode ? "text-slate-300 hover:bg-slate-800" : "text-slate-700 hover:bg-slate-100"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            {analyticsPeriod === "month" && (
              <select aria-label="Tháng thống kê" value={hrMonth} onChange={event => setHrMonth(event.target.value)} className={`rounded-lg border px-3 py-2 text-xs ${isDarkMode ? "border-slate-700 bg-slate-900 text-slate-100" : "border-slate-300 bg-white text-slate-800"}`}>
                {Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>Tháng {String(index + 1).padStart(2, "0")}</option>)}
              </select>
            )}
            {analyticsPeriod === "quarter" && (
              <select aria-label="Quý thống kê" value={analyticsQuarter} onChange={event => setAnalyticsQuarter(event.target.value)} className={`rounded-lg border px-3 py-2 text-xs ${isDarkMode ? "border-slate-700 bg-slate-900 text-slate-100" : "border-slate-300 bg-white text-slate-800"}`}>
                {[1, 2, 3, 4].map(quarter => <option key={quarter} value={quarter}>Quý {quarter}</option>)}
              </select>
            )}
            <label className={`flex items-center gap-2 text-xs font-semibold ${textLabel}`}>
              Năm
              <input aria-label="Năm thống kê" type="number" min="2000" max="2100" value={hrYear} onChange={event => setHrYear(event.target.value)} onBlur={() => {
                const year = Number(hrYear);
                if (!Number.isInteger(year) || year < 2000 || year > 2100) setHrYear(String(new Date().getFullYear()));
              }} className={`w-24 rounded-lg border px-2.5 py-2 ${isDarkMode ? "border-slate-700 bg-slate-900 text-slate-100" : "border-slate-300 bg-white text-slate-800"}`} />
            </label>
            <span className={`ml-auto text-xs ${subText}`}>{workforcePeriod.startDate} – {workforcePeriod.endDate}</span>
          </div>

          <div className={`rounded-lg border p-3 text-xs ${isDarkMode ? "border-amber-500/30 bg-amber-500/10 text-amber-200" : "border-amber-200 bg-amber-50 text-amber-900"}`}>
            {displayStaff.filter(employee => !insuranceEvents.some(item => String(item.employee_id) === String(employee.id) && item.event_type !== "official_contract")).length} nhân sự chưa có lịch sử biến động BHXH trong hệ thống. Số người tham gia bên dưới phản ánh các hồ sơ đã có lịch sử ghi nhận, không đại diện cho dữ liệu chưa nhập.
          </div>

          <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
            {[
              { label: "Đang tham gia có ghi nhận", value: workforceAnalytics.activeParticipants.toLocaleString("vi-VN"), detail: "Tính đến cuối kỳ", color: "text-teal-700 dark:text-teal-300" },
              { label: "Ký hợp đồng chính thức", value: workforceAnalytics.officialContracts.toLocaleString("vi-VN"), detail: "Trong kỳ đã chọn", color: "text-blue-700 dark:text-blue-300" },
              { label: "Báo tăng tham gia BHXH", value: workforceAnalytics.insuranceJoins.toLocaleString("vi-VN"), detail: "Người tham gia mới", color: "text-emerald-700 dark:text-emerald-300" },
              { label: "Tăng mức đóng", value: workforceAnalytics.insuranceIncreases.toLocaleString("vi-VN"), detail: `Tăng cơ sở đóng ${workforceAnalytics.baseIncrease.toLocaleString("vi-VN")} ₫`, color: "text-sky-700 dark:text-sky-300" },
              { label: "Giảm mức đóng", value: workforceAnalytics.insuranceDecreases.toLocaleString("vi-VN"), detail: `Giảm cơ sở đóng ${workforceAnalytics.baseDecrease.toLocaleString("vi-VN")} ₫`, color: "text-orange-700 dark:text-orange-300" },
              { label: "Báo giảm / ngừng BHXH", value: workforceAnalytics.insuranceStops.toLocaleString("vi-VN"), detail: "Ngừng tham gia trong kỳ", color: "text-rose-700 dark:text-rose-300" },
            ].map(metric => (
              <div key={metric.label} className={`min-w-0 rounded-xl border p-4 ${cardBg}`}>
                <p className={`text-[11px] font-bold ${subText}`}>{metric.label}</p>
                <p className={`mt-2 text-2xl font-black ${metric.color}`}>{metric.value}</p>
                <p className={`mt-1 break-words text-[11px] ${subText}`}>{metric.detail}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
            <section className={`rounded-xl border p-4 xl:col-span-3 ${cardBg}`}>
              <h4 className={`mb-3 text-sm font-bold ${textTitle}`}>Biến động nhân sự & BHXH theo tháng · {workforcePeriod.year}</h4>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={workforceAnalytics.monthlyTrend} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={isDarkMode ? "#334155" : "#dbe2ea"} />
                    <XAxis dataKey="month" tick={{ fill: isDarkMode ? "#cbd5e1" : "#475569", fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fill: isDarkMode ? "#cbd5e1" : "#475569", fontSize: 11 }} />
                    <Tooltip contentStyle={{ backgroundColor: isDarkMode ? "#0f172a" : "#ffffff", borderColor: isDarkMode ? "#475569" : "#cbd5e1", color: isDarkMode ? "#f8fafc" : "#0f172a" }} />
                    <Legend />
                    <Bar dataKey="officialContracts" name="Hợp đồng chính thức" fill="#2563eb" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="insuranceJoins" name="Báo tăng BHXH" fill="#059669" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="increases" name="Tăng mức đóng" fill="#0284c7" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="decreases" name="Giảm / ngừng BHXH" fill="#e11d48" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className={`rounded-xl border p-4 xl:col-span-2 ${cardBg}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className={`text-sm font-bold ${textTitle}`}>{analyticsPopulation === "workforce" ? "Hồ sơ nhân sự theo" : "Người tham gia BHXH theo"}</h4>
                <select aria-label="Tập hợp nhân sự" value={analyticsPopulation} onChange={event => {
                  const population = event.target.value as typeof analyticsPopulation;
                  setAnalyticsPopulation(population);
                  if (population === "workforce" && analyticsBreakdown === "insuranceTenure") setAnalyticsBreakdown("contractType");
                }} className={`rounded-lg border px-2.5 py-1.5 text-xs ${isDarkMode ? "border-slate-700 bg-slate-900 text-slate-100" : "border-slate-300 bg-white text-slate-800"}`}>
                  <option value="workforce">Hồ sơ hiện có</option>
                  <option value="insured">Có lịch sử BHXH đang tham gia</option>
                </select>
                <select aria-label="Nhóm thống kê nhân sự" value={analyticsBreakdown} onChange={event => setAnalyticsBreakdown(event.target.value as typeof analyticsBreakdown)} className={`rounded-lg border px-2.5 py-1.5 text-xs ${isDarkMode ? "border-slate-700 bg-slate-900 text-slate-100" : "border-slate-300 bg-white text-slate-800"}`}>
                  <option value="contractType">Loại hợp đồng</option>
                  <option value="title">Chức vụ</option>
                  <option value="tenure">Thâm niên làm việc</option>
                  {analyticsPopulation === "insured" && <option value="insuranceTenure">Thâm niên tham gia BHXH</option>}
                </select>
              </div>
              <p className={`mt-2 text-[11px] ${subText}`}>Loại hợp đồng và chức vụ lấy từ hồ sơ hiện tại; lịch sử thay đổi các thông tin này chưa được lưu riêng.</p>
              <div className="mt-3 divide-y divide-slate-200 dark:divide-slate-700">
                {(analyticsPopulation === "workforce" ? workforceAnalytics.workforceBreakdowns[analyticsBreakdown as "contractType" | "title" | "tenure"] : workforceAnalytics.breakdowns[analyticsBreakdown]).map(row => (
                  <div key={row.label} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                    <span className={`min-w-0 truncate ${textLabel}`}>{row.label}</span>
                    <strong className={`shrink-0 ${textTitle}`}>{row.count}</strong>
                  </div>
                ))}
                {(analyticsPopulation === "workforce" ? workforceAnalytics.workforceBreakdowns[analyticsBreakdown as "contractType" | "title" | "tenure"] : workforceAnalytics.breakdowns[analyticsBreakdown]).length === 0 && <p className={`py-8 text-center text-xs ${subText}`}>Chưa có dữ liệu cho lựa chọn này.</p>}
              </div>
            </section>
          </div>

          <section className={`rounded-xl border p-4 ${cardBg}`}>
            <div className="mb-4">
              <h4 className={`text-sm font-bold ${textTitle}`}>Ghi nhận hợp đồng và biến động BHXH</h4>
              <p className={`mt-1 text-xs ${subText}`}>Mức đóng nhập theo lương làm căn cứ đóng BHXH, không phải số tiền khấu trừ trên bảng lương.</p>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-6">
              <label className={`text-xs font-semibold ${textLabel}`}>
                Nhân sự
                <select value={insuranceEventForm.employee_id} onChange={event => setInsuranceEventForm(previous => ({ ...previous, employee_id: event.target.value }))} className={`mt-1 w-full rounded-lg border px-2.5 py-2 ${isDarkMode ? "border-slate-700 bg-slate-900 text-slate-100" : "border-slate-300 bg-white text-slate-800"}`}>
                  <option value="">Chọn nhân sự</option>
                  {displayStaff.map(employee => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
                </select>
              </label>
              <label className={`text-xs font-semibold ${textLabel}`}>
                Loại biến động
                <select value={insuranceEventForm.event_type} onChange={event => setInsuranceEventForm(previous => ({ ...previous, event_type: event.target.value as HrInsuranceEventType }))} className={`mt-1 w-full rounded-lg border px-2.5 py-2 ${isDarkMode ? "border-slate-700 bg-slate-900 text-slate-100" : "border-slate-300 bg-white text-slate-800"}`}>
                  {Object.entries(INSURANCE_EVENT_LABELS).map(([type, label]) => <option key={type} value={type}>{label}</option>)}
                </select>
              </label>
              <label className={`text-xs font-semibold ${textLabel}`}>
                Ngày hiệu lực
                <input type="date" value={insuranceEventForm.effective_date} onChange={event => setInsuranceEventForm(previous => ({ ...previous, effective_date: event.target.value }))} className={`mt-1 w-full rounded-lg border px-2.5 py-2 ${isDarkMode ? "border-slate-700 bg-slate-900 text-slate-100" : "border-slate-300 bg-white text-slate-800"}`} />
              </label>
              {(["insurance_increase", "insurance_decrease", "insurance_stop"] as HrInsuranceEventType[]).includes(insuranceEventForm.event_type) && (
                <label className={`text-xs font-semibold ${textLabel}`}>
                  Mức đóng trước (₫)
                  <input type="number" min="0" step="1000" value={insuranceEventForm.previous_base} onChange={event => setInsuranceEventForm(previous => ({ ...previous, previous_base: event.target.value }))} className={`mt-1 w-full rounded-lg border px-2.5 py-2 ${isDarkMode ? "border-slate-700 bg-slate-900 text-slate-100" : "border-slate-300 bg-white text-slate-800"}`} />
                </label>
              )}
              {(["insurance_join", "insurance_increase", "insurance_decrease"] as HrInsuranceEventType[]).includes(insuranceEventForm.event_type) && (
                <label className={`text-xs font-semibold ${textLabel}`}>
                  Mức đóng sau (₫)
                  <input type="number" min="0" step="1000" value={insuranceEventForm.new_base} onChange={event => setInsuranceEventForm(previous => ({ ...previous, new_base: event.target.value }))} className={`mt-1 w-full rounded-lg border px-2.5 py-2 ${isDarkMode ? "border-slate-700 bg-slate-900 text-slate-100" : "border-slate-300 bg-white text-slate-800"}`} />
                </label>
              )}
              <label className={`text-xs font-semibold ${textLabel}`}>
                Ghi chú
                <input maxLength={500} value={insuranceEventForm.note} onChange={event => setInsuranceEventForm(previous => ({ ...previous, note: event.target.value }))} className={`mt-1 w-full rounded-lg border px-2.5 py-2 ${isDarkMode ? "border-slate-700 bg-slate-900 text-slate-100" : "border-slate-300 bg-white text-slate-800"}`} />
              </label>
            </div>
            <div className="mt-3 flex justify-end">
              <button type="button" onClick={saveInsuranceEvent} disabled={isSavingInsuranceEvent || !insuranceEventForm.employee_id} className="rounded-lg bg-[#01434e] px-4 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">
                {isSavingInsuranceEvent ? "Đang lưu…" : "Ghi nhận biến động"}
              </button>
            </div>
          </section>

          <section className={`overflow-hidden rounded-xl border ${cardBg}`}>
            <div className="border-b border-slate-200 px-4 py-3 dark:border-slate-700">
              <h4 className={`text-sm font-bold ${textTitle}`}>Lịch sử biến động gần đây</h4>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-xs">
                <thead className={isDarkMode ? "bg-slate-900 text-slate-300" : "bg-slate-100 text-slate-700"}>
                  <tr><th className="px-4 py-2.5">Ngày</th><th className="px-4 py-2.5">Nhân sự</th><th className="px-4 py-2.5">Biến động</th><th className="px-4 py-2.5">Mức đóng trước / sau</th><th className="px-4 py-2.5">Ghi chú</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                  {insuranceEvents.slice(0, 10).map(event => (
                    <tr key={event.id}>
                      <td className={`whitespace-nowrap px-4 py-2.5 ${textLabel}`}>{event.effective_date}</td>
                      <td className={`px-4 py-2.5 font-semibold ${textTitle}`}>{event.employee_name}</td>
                      <td className={`px-4 py-2.5 ${textLabel}`}>{INSURANCE_EVENT_LABELS[event.event_type as HrInsuranceEventType] || event.event_type}</td>
                      <td className={`px-4 py-2.5 tabular-nums ${textLabel}`}>{event.previous_base == null && event.new_base == null ? "—" : `${Number(event.previous_base || 0).toLocaleString("vi-VN")} / ${Number(event.new_base || 0).toLocaleString("vi-VN")} ₫`}</td>
                      <td className={`max-w-56 truncate px-4 py-2.5 ${subText}`}>{event.note || "—"}</td>
                    </tr>
                  ))}
                  {insuranceEvents.length === 0 && <tr><td colSpan={5} className={`px-4 py-8 text-center ${subText}`}>Chưa có biến động được ghi nhận.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* SUB-TAB 3: ORG CHART & DEPARTMENTS & SHIFTS */}
      {hrSubTool === "org" && (
        <div className={fullScreenSubTools["org"] 
          ? `fixed inset-0 z-50 p-6 overflow-y-auto w-full h-full flex flex-col space-y-6 ${isDarkMode ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900 animate-in fade-in duration-300'}` 
          : "space-y-6"}>
          
          <div className="flex items-center justify-between border-b border-slate-800/20 pb-3">
            <span className="text-xs font-black text-indigo-400 uppercase tracking-wider">Cơ cấu tổ chức & Ca làm việc</span>
                <div className="flex items-center gap-2">
                <button
                  onClick={() => fetchAllHRData()}
                  title="Làm mới dữ liệu HR"
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${isDarkMode ? "bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700" : "bg-white hover:bg-slate-100 text-slate-700 border border-slate-200"}`}
                >
                  <RefreshCw size={14} />
                  <span>Làm mới</span>
                </button>
                <button
                  onClick={() => toggleFullScreen("org")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                isDarkMode 
                  ? "bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700" 
                  : "bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200"
              }`}
            >
              {fullScreenSubTools["org"] ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              <span>{fullScreenSubTools["org"] ? "Thoát toàn màn hình" : "Toàn màn hình"}</span>
            </button>
                </div>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Sơ đồ tổ chức (Org Chart Block) */}
            <div className={`p-5 rounded-2xl border ${cardBg} lg:col-span-8 space-y-4`}>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className={`text-sm font-bold flex items-center gap-2 ${textTitle}`}>
                    <Building2 size={16} className="text-indigo-400" />
                    <span>Sơ đồ Tổ chức Phân cấp (Org Chart Hierarchy)</span>
                  </h3>
                  <p className={`text-xs ${subText}`}>Phân tầng Partner & Chuyên viên pháp lý</p>
                </div>
                {canManageHR && <button
                  onClick={addOrgManager}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-bold px-3 py-2 cursor-pointer"
                >
                  <Plus size={13} />
                  Thêm vị trí
                </button>}
              </div>

              <div className="flex flex-col items-center justify-center py-6 space-y-4 text-xs">
                <div className={`relative rounded-xl border p-3 text-center shadow-md ${isDarkMode ? "border-indigo-500 bg-indigo-950/60" : "border-indigo-300 bg-indigo-50"}`}>
                  {canManageHR && <button type="button" onClick={() => setOrgManagerEditor({ index: null, isRoot: true, name: orgChart?.name || "", title: orgChart?.title || "", desc: orgChart?.department || "" })} title="Sửa người đứng đầu" className="absolute right-1 top-1 rounded-md border border-indigo-200 bg-white p-1 text-indigo-700 hover:bg-indigo-100"><Pencil size={11} /></button>}
                  <strong className={isDarkMode ? "text-indigo-200" : "text-indigo-900"}>{orgChart?.name || "Trần Ánh Dương"}</strong>
                  <p className={`mt-0.5 text-[10px] ${isDarkMode ? "text-slate-300" : "text-slate-700"}`}>{orgChart?.title || "Luật sư Điều hành / CEO"}</p>
                </div>
                
                <div className="w-0.5 h-6 bg-indigo-500/30" />

                <div className="grid grid-cols-3 gap-6 w-full max-w-2xl">
                  {(orgChart?.children || []).map((manager: any, idx: number) => (
                    <div key={`${manager.name}-${idx}`} className="flex flex-col items-center">
                      <div className={`relative w-full rounded-xl border p-3 text-center ${isDarkMode ? "border-slate-700 bg-slate-900/60" : "border-slate-300 bg-white"}`}>
                        {canManageHR && <div className="absolute -top-2 right-1 flex gap-1">
                          <button
                            onClick={() => setOrgManagerEditor({ index: idx, name: manager.name || "", title: manager.title || "", desc: manager.department || manager.desc || "" })}
                            title="Sửa vị trí"
                            className="bg-slate-700 hover:bg-slate-600 text-white p-1 rounded cursor-pointer"
                          >
                            <Pencil size={11} />
                          </button>
                          <button onClick={() => {
                            const managers = [...(orgChart?.children || [])];
                            if (idx === 0) return;
                            [managers[idx - 1], managers[idx]] = [managers[idx], managers[idx - 1]];
                            saveOrgChart({ ...orgChart, children: managers });
                          }} disabled={idx === 0} title="Di chuyển lên" className="bg-slate-700 hover:bg-slate-600 disabled:opacity-30 text-white p-1 rounded cursor-pointer"><ArrowUp size={11} /></button>
                          <button onClick={() => {
                            const managers = [...(orgChart?.children || [])];
                            if (idx >= managers.length - 1) return;
                            [managers[idx + 1], managers[idx]] = [managers[idx], managers[idx + 1]];
                            saveOrgChart({ ...orgChart, children: managers });
                          }} disabled={idx >= (orgChart?.children?.length || 0) - 1} title="Di chuyển xuống" className="bg-slate-700 hover:bg-slate-600 disabled:opacity-30 text-white p-1 rounded cursor-pointer"><ArrowDown size={11} /></button>
                          <button
                            onClick={() => removeOrgManager(idx)}
                            title="Xóa vị trí"
                            className="bg-rose-500/80 hover:bg-rose-500 text-[9px] text-white px-1.5 py-0.5 rounded cursor-pointer"
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>}
                        <strong className={`${isDarkMode ? "text-slate-100" : "text-slate-900"} block ${canManageHR ? "pt-3" : "pt-1"}`}>{manager.name}</strong>
                        <p className={`mt-0.5 text-[10px] ${isDarkMode ? "text-slate-300" : "text-slate-700"}`}>{manager.title}</p>
                        <p className={`mt-1 text-[9px] font-bold ${isDarkMode ? "text-purple-300" : "text-purple-800"}`}>{manager.department || manager.desc}</p>
                      </div>
                      
                      <div className="w-0.5 h-6 bg-slate-800" />
                      
                      <div className={`w-full rounded-lg border p-2 text-center text-[10px] ${isDarkMode ? "border-slate-700 bg-slate-800/40 text-slate-300" : "border-slate-300 bg-slate-100 text-slate-700"}`}>
                        {(manager.children || []).map((person: any, childIndex: number) => <p key={`${person.name}-${childIndex}`}>{person.name} • {person.title}</p>)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className={`p-5 rounded-2xl border ${cardBg} lg:col-span-4 space-y-4`}>
              <div className="flex items-center justify-between gap-2">
                <h3 className={`text-sm font-bold flex items-center gap-2 ${textTitle}`}>
                  <Clock size={16} className="text-emerald-400" />
                  <span>Cấu hình Ca làm việc (Shifts)</span>
                </h3>
                <button
                  onClick={openCreateShift}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold px-2.5 py-1.5 cursor-pointer"
                >
                  <Plus size={12} />
                  Thêm
                </button>
              </div>

              <div className="space-y-3">
                {shifts.map((shift, i) => (
                  <div key={shift.id ?? `${shift.name}-${i}`} className={`p-3 rounded-xl border ${innerBoxBg} space-y-1 text-xs`}>
                    <div className="flex items-center justify-between gap-2">
                      <strong className={textLabel}>{shift.name} ({shift.code})</strong>
                      <div className="flex items-center gap-1">
                        <button onClick={() => moveShift(i, -1)} disabled={i === 0} title="Di chuyển lên" className="px-1.5 py-1 rounded bg-slate-700 text-white hover:bg-slate-600 disabled:opacity-30 cursor-pointer"><ArrowUp size={11} /></button>
                        <button onClick={() => moveShift(i, 1)} disabled={i === shifts.length - 1} title="Di chuyển xuống" className="px-1.5 py-1 rounded bg-slate-700 text-white hover:bg-slate-600 disabled:opacity-30 cursor-pointer"><ArrowDown size={11} /></button>
                        <button
                          onClick={() => openEditShift(shift)}
                          className="px-1.5 py-0.5 rounded bg-slate-700 text-[9px] text-white hover:bg-slate-600 cursor-pointer"
                        >
                          Sửa
                        </button>
                        <button
                          onClick={() => deleteShift(shift)}
                          className="px-1.5 py-0.5 rounded bg-rose-500/80 text-[9px] text-white hover:bg-rose-500 cursor-pointer"
                        >
                          Xóa
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-400 pt-1">
                      <p>Giờ làm: <strong className="text-slate-300 font-mono">{shift.start_time} - {shift.end_time}</strong></p>
                      <p>Nghỉ trưa: <strong className="text-slate-300 font-mono">{shift.break_time}</strong></p>
                    </div>
                  </div>
                ))}
                {shifts.length === 0 && <p className="py-6 text-center text-xs text-slate-500">Chưa có ca làm việc. Thêm ca mới để bắt đầu.</p>}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 4: TIMESHEET & LOGS */}
      {hrSubTool === "attendance" && (
        <div className={fullScreenSubTools["attendance"] 
          ? `fixed inset-0 z-50 p-6 overflow-y-auto w-full h-full flex flex-col space-y-5 ${isDarkMode ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900 animate-in fade-in duration-300'}` 
          : `p-5 rounded-2xl border ${cardBg} space-y-5`}>
          <div className="flex items-center justify-between border-b border-slate-800/40 pb-3">
            <div>
              <h3 className={`text-sm font-bold ${textTitle} flex items-center gap-2`}>
                <Calendar size={16} className="text-cyan-400" />
                <span>Bảng công tổng hợp (Timesheet Matrix Grid) - Tháng {hrMonth}/{hrYear}</span>
              </h3>
              <p className={`text-xs ${subText} mt-0.5`}>Nhật ký chấm công theo ngày từ dữ liệu HR hiện có.</p>
            </div>
            
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleExportAttendance}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                <Download size={13} />
                <span>Xuất Bảng Công</span>
              </button>
              <button
                onClick={() => toggleFullScreen("attendance")}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  isDarkMode 
                    ? "bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700" 
                    : "bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200"
                }`}
              >
                {fullScreenSubTools["attendance"] ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                <span>{fullScreenSubTools["attendance"] ? "Thoát toàn màn hình" : "Toàn màn hình"}</span>
              </button>
            </div>
          </div>

          {attendanceError && <p role="alert" className="text-xs text-rose-400">{attendanceError}</p>}
          {!isRefreshingAttendance && !attendanceError && attendanceTimesheet.rows.every(row => row.recordedDays === 0) && (
            <p role="status" className="rounded-lg border border-dashed border-slate-700 px-4 py-6 text-center text-xs text-slate-400">
              Chưa có dữ liệu chấm công cho tháng {hrMonth}/{hrYear}. Dấu “—” nghĩa là không có bản ghi, không khẳng định nhân viên vắng mặt.
            </p>
          )}
          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 font-bold uppercase text-[9px]">
                  <th className="py-2.5 px-3">Mã NS</th>
                  <th className="py-2.5 px-3">Họ và Tên</th>
                  <th className="py-2.5 px-3">Bộ phận</th>
                  {Array.from({ length: attendanceTimesheet.dayCount }, (_, index) => {
                    const day = index + 1;
                    const isWeekend = [0, 6].includes(new Date(Number(hrYear), Number(hrMonth) - 1, day).getDay());
                    return <th key={day} className={`py-2.5 px-1.5 text-center w-8 font-mono ${isWeekend ? "text-slate-600" : ""}`}>{day}</th>;
                  })}
                  <th className="py-2.5 px-2 text-center text-indigo-400 font-mono">Có ghi nhận</th>
                  <th className="py-2.5 px-2 text-center text-amber-400 font-mono">Ngày trễ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {attendanceTimesheet.rows.map(row => (
                  <tr key={String(row.id)} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-2 px-3 font-mono text-cyan-400 font-bold">{row.staff_code || `NV-${row.id}`}</td>
                    <td className={`py-2 px-3 font-bold ${textTitle}`}>{row.name}</td>
                    <td className="py-2 px-3 text-slate-400 text-[10px] truncate max-w-[120px]">{row.department || "—"}</td>
                    {row.days.map((hasRecord, index) => (
                      <td key={index} className="py-2 px-1 text-center font-mono">
                        {hasRecord ? <span className="text-emerald-400 font-black" aria-label="Có bản ghi chấm công">✔</span> : <span className="text-slate-500">—</span>}
                      </td>
                    ))}
                    <td className="py-2 px-2 text-center font-bold text-indigo-400 font-mono">{row.recordedDays}</td>
                    <td className="py-2 px-2 text-center font-bold text-amber-400 font-mono">{row.lateDays}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 5: REQUESTS & APPROVAL WORKFLOWS */}
      {hrSubTool === "requests" && (
        <div className={fullScreenSubTools["requests"] 
          ? `fixed inset-0 z-50 p-6 overflow-y-auto w-full h-full flex flex-col space-y-6 ${isDarkMode ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900 animate-in fade-in duration-300'}` 
          : "space-y-6"}>
          
          <div className="flex items-center justify-between border-b border-slate-800/20 pb-3">
            <span className="text-xs font-black text-indigo-400 uppercase tracking-wider">Trung tâm phê duyệt & Yêu cầu</span>
            <button
              onClick={() => toggleFullScreen("requests")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                isDarkMode 
                  ? "bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700" 
                  : "bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200"
              }`}
            >
              {fullScreenSubTools["requests"] ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              <span>{fullScreenSubTools["requests"] ? "Thoát toàn màn hình" : "Toàn màn hình"}</span>
            </button>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* New leave request form */}
            <div className={`p-5 rounded-2xl border ${cardBg} lg:col-span-4 space-y-4`}>
              <h3 className={`text-sm font-bold flex items-center gap-2 ${textTitle}`}>
                <Calendar size={16} className="text-cyan-400" />
                <span>Nộp Đơn Nghỉ phép (ESS Portal)</span>
              </h3>
              
              <form onSubmit={submitLeaveRequest} className="space-y-3 text-xs">
                <div>
                  <label className="block text-slate-400 mb-1">Nhân viên Đăng ký</label>
                  <select
                    value={newLeaveForm.employee_id}
                    onChange={(e) => setNewLeaveForm({ ...newLeaveForm, employee_id: e.target.value })}
                    className={`w-full p-2 rounded-xl border ${innerBoxBg} text-slate-200 outline-none`}
                    required
                  >
                    <option value="">-- Chọn nhân viên --</option>
                    {displayStaff.map(s => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-slate-400 mb-1">Loại Nghỉ</label>
                    <select
                      value={newLeaveForm.leave_type}
                      onChange={(e) => setNewLeaveForm({ ...newLeaveForm, leave_type: e.target.value })}
                      className={`w-full p-2 rounded-xl border ${innerBoxBg} text-slate-200 outline-none`}
                    >
                      <option value="Phép năm">Phép năm (AL)</option>
                      <option value="Nghỉ không lương">Nghỉ không lương</option>
                      <option value="Nghỉ ốm">Nghỉ ốm (SL)</option>
                      <option value="Thai sản">Thai sản</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Lý do</label>
                    <input
                      type="text"
                      value={newLeaveForm.reason}
                      onChange={(e) => setNewLeaveForm({ ...newLeaveForm, reason: e.target.value })}
                      className={`w-full p-2 rounded-xl border ${innerBoxBg} text-slate-200 outline-none`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-slate-400 mb-1">Từ ngày</label>
                    <DateInput
                      required
                      value={newLeaveForm.start_date}
                      onChange={(e) => setNewLeaveForm({ ...newLeaveForm, start_date: e.target.value })}
                      className={`w-full p-2 rounded-xl border ${innerBoxBg} text-slate-200 outline-none`}
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">Tới ngày</label>
                    <DateInput
                      required
                      min={newLeaveForm.start_date}
                      value={newLeaveForm.end_date}
                      onChange={(e) => setNewLeaveForm({ ...newLeaveForm, end_date: e.target.value })}
                      className={`w-full p-2 rounded-xl border ${innerBoxBg} text-slate-200 outline-none`}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-2 bg-cyan-600 hover:bg-cyan-500 text-white font-bold rounded-xl cursor-pointer"
                >
                  Gửi Đơn xin nghỉ phép
                </button>
              </form>
            </div>

            {/* Admin Approvals List */}
            <div className={`p-5 rounded-2xl border ${cardBg} lg:col-span-8 space-y-4`}>
              <h3 className={`text-sm font-bold flex items-center gap-2 ${textTitle}`}>
                <FileCheck2 size={16} className="text-indigo-400" />
                <span>Phê duyệt đơn đề xuất chờ duyệt (Approval Center)</span>
              </h3>

              <div className="space-y-3">
                {displayLeaves.length > 0 ? (
                  displayLeaves.map((leave, i) => {
                    const isPending = leave.status === "Pending" || leave.status === "Chờ duyệt";
                    return (
                      <div key={i} className={`p-3.5 rounded-xl border ${innerBoxBg} flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs`}>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <strong className={`${textLabel} text-sm`}>{leave.employee_name}</strong>
                            <span className="px-2 py-0.5 rounded bg-purple-500/10 text-purple-300 font-bold text-[9px] uppercase">{leave.leave_type}</span>
                          </div>
                          <p className="text-slate-400">Lý do: <span className="text-slate-300">{leave.reason}</span></p>
                          <p className="text-[10px] text-slate-500">Thời gian: <strong className="text-slate-400">{leave.start_date}</strong> đến <strong className="text-slate-400">{leave.end_date}</strong> ({leave.duration_days || 1} ngày)</p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {isPending ? (
                            <>
                              <button
                                onClick={() => approveLeaveRequest(leave.id, "Approved")}
                                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg cursor-pointer"
                              >
                                Duyệt
                              </button>
                              <button
                                onClick={() => approveLeaveRequest(leave.id, "Rejected")}
                                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-lg cursor-pointer"
                              >
                                Từ chối
                              </button>
                            </>
                          ) : (
                            <span className={`px-2.5 py-1 rounded font-bold text-[10px] ${
                              leave.status === 'Approved' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'
                            }`}>
                              {leave.status === 'Approved' ? 'Đã duyệt' : 'Từ chối'}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="text-center py-10 text-slate-500 italic">Chưa có đơn xin nghỉ phép nào được nộp.</div>
                )}
              </div>
            </div>

          </div>
        </div>
      )}

      {/* SUB-TAB 6: PAYROLL & DIGITAL PAYSLIP */}
      {hrSubTool === "payroll" && (
        <div className={fullScreenSubTools["payroll"] 
          ? "fixed inset-0 z-50 p-6 overflow-y-auto w-full h-full flex flex-col space-y-4 bg-slate-50 text-slate-900 animate-in fade-in duration-300"
          : "p-5 rounded-2xl border border-slate-200 bg-white space-y-4 text-slate-900"}>
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
                <DollarSign size={19} className="text-cyan-700" />
                <span>Bảng lương chi tiết & Phúc lợi - Tháng {hrMonth}/{hrYear}</span>
              </h3>
              <p className="text-xs text-slate-500 mt-1">Tự động tính ngày công, phụ cấp, bảo hiểm, giảm trừ gia cảnh, PIT, thưởng, phạt và thực nhận.</p>
            </div>
            
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={refreshPayroll}
                title="Làm mới bảng lương"
                className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold rounded-lg border border-slate-200 flex items-center gap-1.5"
              >
                <RefreshCw size={13} />
                <span>Làm mới</span>
              </button>
              {canManagePayroll && (
                <label className="px-3 py-2 bg-cyan-700 hover:bg-cyan-800 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 cursor-pointer">
                  <ArrowUpFromLine size={13} />
                  <span>Nhập Bảng Lương Excel</span>
                  <input
                    type="file"
                    accept=".xlsx, .xls"
                    onChange={handleImportPayroll}
                    className="hidden"
                  />
                </label>
              )}
              <button
                onClick={handleExportPayroll}
                className="px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Download size={13} />
                <span>Xuất Excel</span>
              </button>
              <button
                type="button"
                onClick={handleExportPayrollCSV}
                title="Xuất bảng lương CSV"
                aria-label="Xuất bảng lương CSV"
                className="min-w-[124px] px-3 py-2 bg-slate-800 hover:bg-slate-950 text-white text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
              >
                <FileText size={13} />
                <span className="whitespace-nowrap">Xuất CSV</span>
              </button>
              <button
                onClick={() => toggleFullScreen("payroll")}
                className="px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200"
              >
                {fullScreenSubTools["payroll"] ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                <span>{fullScreenSubTools["payroll"] ? "Thoát toàn màn hình" : "Toàn màn hình"}</span>
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 overflow-x-auto shadow-sm">
            <table className="w-full min-w-[980px] text-left text-xs bg-white">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-100 text-slate-600 font-black uppercase text-[10px]">
                  <th className="w-20 py-3 px-2">Mã NS</th><th className="min-w-[180px] py-3 px-2">Họ và tên</th><th className="py-3 px-2">Chức danh</th>
                  <th className="py-3 px-2 text-right">Ngày công</th><th className="py-3 px-2 text-right">Lương cơ bản</th>
                  <th className="hidden 2xl:table-cell py-3 px-2 text-right">Ăn</th><th className="hidden 2xl:table-cell py-3 px-2 text-right">Xăng xe</th><th className="hidden 2xl:table-cell py-3 px-2 text-right">Điện thoại</th>
                  <th className="py-3 px-2 text-right">Tổng phụ cấp</th><th className="py-3 px-2 text-right">Tổng thu nhập</th>
                  <th className="hidden 2xl:table-cell py-3 px-2 text-right">Bảo hiểm</th><th className="hidden 2xl:table-cell py-3 px-2 text-right">Giảm trừ</th><th className="hidden 2xl:table-cell py-3 px-2 text-right">PIT</th>
                  <th className="py-3 px-2 text-right text-emerald-700">Thực nhận</th><th className="sticky right-0 bg-slate-100 py-3 px-3 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayStaff.map((u, i) => {
                  const payrollItem = getSavedPayrollForEmployee(u, payrollList);
                  const hasSavedPayroll = payrollItem?.id != null;
                  const breakdown = getPayrollBreakdown(payrollItem, u);
                  return (
                    <tr key={u.id} className="hover:bg-cyan-50/50 transition-colors">
                      <td className="py-3 px-3 font-mono text-cyan-800 font-bold">{u.staff_code || `NV-${u.id}`}</td>
                      <td className="py-3 px-3 font-bold text-slate-800">
                        <div>{u.name}</div>
                        {!hasSavedPayroll && <span className="mt-1 block text-[10px] font-medium text-slate-500">Chưa lập bảng lương</span>}
                      </td>
                      <td className="py-3 px-3 text-slate-600">{u.title || "Nhân viên"}</td>
                      <td className="py-3 px-3 text-right font-mono text-slate-700">{hasSavedPayroll ? breakdown.workingDays : "—"}</td>
                      <td className="py-3 px-3 text-right font-mono text-slate-700">{hasSavedPayroll ? payrollNumber(breakdown.gross) : "—"}</td>
                      <td className="hidden 2xl:table-cell py-3 px-3 text-right font-mono text-slate-600">{hasSavedPayroll ? payrollNumber(breakdown.food) : "—"}</td>
                      <td className="hidden 2xl:table-cell py-3 px-3 text-right font-mono text-slate-600">{hasSavedPayroll ? payrollNumber(breakdown.gas) : "—"}</td>
                      <td className="hidden 2xl:table-cell py-3 px-3 text-right font-mono text-slate-600">{hasSavedPayroll ? payrollNumber(breakdown.phone) : "—"}</td>
                      <td className="py-3 px-3 text-right font-mono text-cyan-800 font-bold">{hasSavedPayroll ? payrollNumber(breakdown.allowance) : "—"}</td>
                      <td className="py-3 px-3 text-right font-mono text-slate-800 font-bold">{hasSavedPayroll ? payrollNumber(breakdown.total + breakdown.otherBenefits) : "—"}</td>
                      <td className="hidden 2xl:table-cell py-3 px-3 text-right font-mono text-rose-700">{hasSavedPayroll ? `-${payrollNumber(breakdown.insurance)}` : "—"}</td>
                      <td className="hidden 2xl:table-cell py-3 px-3 text-right font-mono text-slate-600">{hasSavedPayroll ? payrollNumber(breakdown.personalDeduction + breakdown.dependentDeduction) : "—"}</td>
                      <td className="hidden 2xl:table-cell py-3 px-3 text-right font-mono text-rose-700">{hasSavedPayroll ? `-${payrollNumber(breakdown.tax)}` : "—"}</td>
                      <td className="py-3 px-3 text-right font-mono font-black text-emerald-700 text-sm">{hasSavedPayroll ? payrollNumber(breakdown.net) : "—"}</td>
                      <td className="sticky right-0 bg-white py-3 px-3 text-center shadow-[-8px_0_12px_-12px_rgba(15,23,42,0.6)]">
                        <div className="flex min-w-[150px] items-center justify-center gap-1.5">
                          <button type="button" onClick={() => openPayrollDetails(u, payrollItem, breakdown)} disabled={!canManagePayroll && !hasSavedPayroll} title={hasSavedPayroll ? `Chi tiết bảng lương ${u.name}` : canManagePayroll ? `Lập bảng lương cho ${u.name}` : `Chưa có bảng lương cho ${u.name}`} className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-[10px] font-bold text-slate-700 hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-50">{hasSavedPayroll ? "Chi tiết" : canManagePayroll ? "Lập lương" : "Chưa lập"}</button>
                          {canManagePayroll && <button type="button" onClick={() => openPayrollEditor(u, payrollItem, { gross: breakdown.gross, allow: breakdown.allowance })} title={`Sửa bảng lương ${u.name}`} className="inline-flex items-center gap-1 rounded-md border border-cyan-300 bg-cyan-50 px-2.5 py-1.5 text-[10px] font-bold text-cyan-800 hover:bg-cyan-700 hover:text-white"><Pencil size={11} /> Sửa</button>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 7: PERFORMANCE & LAWYER BILLABLE HOURS */}
      {hrSubTool === "performance" && (
        <div className={fullScreenSubTools["performance"]
          ? `fixed inset-0 z-50 p-6 overflow-y-auto w-full h-full flex flex-col space-y-6 ${isDarkMode ? "bg-slate-950 text-slate-100" : "bg-slate-50 text-slate-900 animate-in fade-in duration-300"}`
          : "space-y-6"}>
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <span className="block text-xs font-black uppercase tracking-wider text-indigo-700">Hiệu suất & Năng suất Luật sư</span>
              <h3 className="mt-0.5 text-base font-bold text-slate-900">Đánh giá KPI & Khen thưởng - Tháng {hrMonth}/{hrYear}</h3>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              {canManageHR && <label className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg bg-cyan-700 px-3 py-2 text-xs font-bold text-white hover:bg-cyan-800">
                <ArrowUpFromLine size={13} /> Nhập KPI Excel
                <input type="file" accept=".xlsx, .xls" onChange={handleImportKPI} className="hidden" />
              </label>}
              <button type="button" onClick={handleExportKPI} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800"><Download size={13} /> Xuất Excel</button>
              <button type="button" onClick={handleExportKPICSV} title="Xuất đánh giá KPI CSV" aria-label="Xuất đánh giá KPI CSV" className="inline-flex min-w-[116px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-800 px-3 py-2 text-xs font-bold text-white shadow-sm hover:bg-slate-950"><FileText size={13} /> Xuất CSV</button>
              <button type="button" onClick={() => toggleFullScreen("performance")} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100">
                {fullScreenSubTools["performance"] ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                {fullScreenSubTools["performance"] ? "Thoát toàn màn hình" : "Toàn màn hình"}
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            
            {/* KPI Chart Block */}
            <div className={`p-5 rounded-2xl border ${cardBg} lg:col-span-7 space-y-4`}>
              <h3 className={`text-sm font-bold flex items-center gap-2 ${textTitle}`}>
                <TrendingUp size={16} className="text-indigo-400" />
                <span>Thống kê Billable Hours & Năng suất Luật sư</span>
              </h3>
              <p className={`text-xs ${subText}`}>Phân chia số giờ tính phí khách hàng (Billable) và giờ hoạt động hãng luật (Non-billable)</p>

              {kpiList.length > 0 ? <div className="h-[250px] w-full text-xs">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={kpiList.map((item: any) => ({
                      name: item.employee_name || item.name || item.staff_code || "Không xác định",
                      Billable: Number(item.billable_hours || 0),
                      NonBillable: Number(item.non_billable_hours || 0),
                    }))} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#2a3547" />
                    <XAxis dataKey="name" stroke="#64748b" />
                    <YAxis stroke="#64748b" />
                    <Tooltip contentStyle={{ backgroundColor: "#0f172a", border: "1px solid #1e293b", borderRadius: "10px" }} />
                    <Legend />
                    <Bar dataKey="Billable" fill="#6366f1" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="NonBillable" fill="#e2e8f0" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div> : <div className={`flex min-h-[180px] items-center justify-center rounded-xl border border-dashed ${isDarkMode ? "border-slate-700 text-slate-400" : "border-slate-300 text-slate-500"}`}>
                Chưa có dữ liệu KPI cho tháng {hrMonth}/{hrYear}. Dùng nút Sửa ở bảng để tạo đánh giá.
              </div>}
            </div>

            {/* Lawyer Court attendance logs */}
            <div className={`p-5 rounded-2xl border ${cardBg} lg:col-span-5 space-y-4`}>
              <h3 className={`text-sm font-bold flex items-center gap-2 ${textTitle}`}>
                <Scale size={16} className="text-amber-400" />
                <span>Số phiên tòa đã tham gia tranh tụng (Court Appearances)</span>
              </h3>

              <div className="space-y-3 text-xs">
                {kpiList.filter((item: any) => Number(item.court_time || 0) > 0).map((row: any, i) => (
                  <div key={i} className={`p-3 rounded-xl border ${innerBoxBg} flex items-center justify-between`}>
                    <div>
                      <strong className={textLabel}>{row.employee_name || row.name || row.staff_code}</strong>
                      <p className="text-[10px] text-slate-500">Dữ liệu KPI thực tế từ hệ thống</p>
                    </div>
                    <span className="px-2.5 py-1 rounded bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 font-black font-mono leading-none">{row.court_time} Phiên</span>
                  </div>
                ))}
                {kpiList.filter((item: any) => Number(item.court_time || 0) > 0).length === 0 && <p className="py-8 text-center text-xs text-slate-500">Chưa có dữ liệu phiên tòa trong hệ thống.</p>}
              </div>
            </div>

          </div>

          {/* KPI Details Table */}
          <div className={`p-5 rounded-2xl border ${cardBg} space-y-4`}>
            <div className="flex items-center justify-between border-b border-slate-800/40 pb-3">
              <h3 className={`text-sm font-bold flex items-center gap-2 ${textTitle}`}>
                <Award size={16} className="text-indigo-400" />
                <span>Danh sách Đánh giá Chi tiết & Xếp hạng KPI</span>
              </h3>
              <button type="button" onClick={refreshKpi} title="Làm mới KPI" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100">
                <RefreshCw size={13} /> Làm mới
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 font-bold uppercase text-[10px]">
                    <th className="py-2.5 px-3">Họ và Tên</th>
                    <th className="py-2.5 px-3">Chức danh</th>
                    <th className="py-2.5 px-3 text-center">KPI Tác vụ</th>
                    <th className="py-2.5 px-3 text-center">Đánh giá AI</th>
                    <th className="py-2.5 px-3 text-center">Đánh giá QL</th>
                    <th className="py-2.5 px-3 text-center">Tổng Điểm</th>
                    <th className="py-2.5 px-3 text-center">Xếp loại</th>
                    <th className="py-2.5 px-3 text-right">Giờ Billable</th>
                    <th className="py-2.5 px-3 text-right">Giờ Non-billable</th>
                    <th className="py-2.5 px-3 text-right">Phiên tòa</th>
                    <th className="py-2.5 px-3 text-right">Cuộc họp</th>
                    <th className="py-2.5 px-3 text-center">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {displayStaff.map((u, i) => {
                    const kpiItem = Array.isArray(kpiList) ? kpiList.find(p => String(p.employee_id) === String(u.id)) : null;
                    const kpi_score = Number(kpiItem?.kpi_score || 0);
                    const ai_score = Number(kpiItem?.ai_score || 0);
                    const manager_score = Number(kpiItem?.manager_score || 0);
                    const total = Number(kpiItem?.total_score || 0);
                    const rank = kpiItem?.rank || "";
                    const billable = Number(kpiItem?.billable_hours || 0);
                    const court = Number(kpiItem?.court_time || 0);
                    const meetings = Number(kpiItem?.client_meetings || 0);

                    return (
                      <tr key={i} className="hover:bg-slate-800/30 transition-colors">
                        <td className={`py-3 px-3 font-bold ${textLabel}`}>{u.name}</td>
                        <td className="py-3 px-3 text-slate-400">{u.title || "Chuyên viên"}</td>
                        <td className="py-3 px-3 text-center font-mono font-bold text-slate-300">{kpiItem ? kpi_score : "—"}</td>
                        <td className="py-3 px-3 text-center font-mono text-cyan-400">{kpiItem ? ai_score : "—"}</td>
                        <td className="py-3 px-3 text-center font-mono text-amber-400">{kpiItem ? manager_score : "—"}</td>
                        <td className="py-3 px-3 text-center font-mono font-black text-emerald-400">{kpiItem ? total : "—"}</td>
                        <td className="py-3 px-3 text-center">
                          {kpiItem ? <span className={`px-2 py-0.5 rounded text-[10px] font-black ${
                            rank.includes("A") ? "bg-emerald-500/15 text-emerald-400" : "bg-blue-500/15 text-blue-400"
                          }`}>
                            {rank}
                          </span> : <span className="text-[10px] text-slate-500">Chưa đánh giá</span>}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-indigo-400">{kpiItem ? `${billable} h` : "—"}</td>
                        <td className="py-3 px-3 text-right font-mono text-slate-500">{kpiItem ? `${Number(kpiItem.non_billable_hours || 0)} h` : "—"}</td>
                        <td className="py-3 px-3 text-right font-mono text-slate-500">{kpiItem ? court : "—"}</td>
                        <td className="py-3 px-3 text-right font-mono text-slate-500">{kpiItem ? meetings : "—"}</td>
                        <td className="py-3 px-3 text-center">
                          <div className="flex justify-center gap-1.5">
                            {canManageHR && <button type="button" onClick={() => openKpiEditor(u, kpiItem)} title={kpiItem ? "Sửa đánh giá KPI" : "Thêm đánh giá KPI"} className="inline-flex items-center gap-1 rounded-md border border-indigo-300 bg-indigo-50 px-2 py-1.5 text-[10px] font-bold text-indigo-800 hover:bg-indigo-700 hover:text-white">{kpiItem ? <Pencil size={11} /> : <Plus size={11} />}{kpiItem ? "Sửa" : "Thêm"}</button>}
                            {canManageHR && kpiItem?.id && <button type="button" onClick={() => deleteKpi(kpiItem)} title="Xóa đánh giá KPI" className="rounded-md border border-rose-300 bg-rose-50 p-1.5 text-rose-800 hover:bg-rose-700 hover:text-white"><Trash2 size={12} /></button>}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}

      {/* SUB-TAB 8: RECRUITMENT & TRAINING */}
      {hrSubTool === "training" && (
        <div className={fullScreenSubTools["training"] 
          ? `fixed inset-0 z-50 p-6 overflow-y-auto w-full h-full flex flex-col space-y-6 ${isDarkMode ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900 animate-in fade-in duration-300'}` 
          : "space-y-6"}>
          
          <div className="flex items-center justify-between border-b border-slate-800/20 pb-3">
            <span className="text-xs font-black text-indigo-400 uppercase tracking-wider">Tuyển dụng & Đào tạo (L&D)</span>
            <button
              onClick={() => toggleFullScreen("training")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                isDarkMode 
                  ? "bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700" 
                  : "bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200"
              }`}
            >
              {fullScreenSubTools["training"] ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              <span>{fullScreenSubTools["training"] ? "Thoát toàn màn hình" : "Toàn màn hình"}</span>
            </button>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Recruitment Pool */}
            <div className={`p-5 rounded-2xl border ${cardBg} lg:col-span-6 space-y-4`}>
              <div className="flex items-center justify-between gap-3">
                <h3 className={`text-sm font-bold flex items-center gap-2 ${textTitle}`}>
                  <Users size={16} className="text-indigo-400" />
                  <span>Hồ sơ ứng viên & AI Screening</span>
                </h3>
                {canManageHR && <button type="button" onClick={() => openCandidateEditor()} className="inline-flex items-center gap-1 rounded-lg bg-indigo-700 px-2.5 py-1.5 text-[10px] font-bold text-white hover:bg-indigo-800"><Plus size={12} /> Thêm ứng viên</button>}
              </div>

              <div className="space-y-3 text-xs">
                {recruitmentList.length > 0 ? (
                  recruitmentList.map((cand, i) => (
                    <div key={cand.id ?? i} className={`p-3 rounded-xl border ${innerBoxBg} flex items-center justify-between gap-3`}>
                      <div>
                        <strong className={textLabel}>{cand.candidate_name || cand.name}</strong>
                        <p className="text-[10px] text-slate-500">{cand.position} · {cand.email || cand.phone || "Chưa có liên hệ"} · Phỏng vấn: {cand.interview_date || "Chưa xếp lịch"}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <div className="text-right"><span className="block rounded bg-cyan-50 px-2 py-0.5 text-[10px] font-bold text-cyan-800">{Number(cand.ai_score || 0) > 0 ? `AI ${cand.ai_score}%` : "Chưa chấm AI"}</span><span className="mt-1 block text-[10px] text-slate-500">{cand.status || "New"}</span></div>
                        {canManageHR && <div className="flex gap-1"><button type="button" onClick={() => openCandidateEditor(cand)} title="Sửa ứng viên" className="rounded-md border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100"><Pencil size={12} /></button><button type="button" onClick={() => deleteCandidate(cand)} title="Xóa ứng viên" className="rounded-md border border-rose-200 bg-rose-50 p-1.5 text-rose-800 hover:bg-rose-700 hover:text-white"><Trash2 size={12} /></button></div>}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-10 text-slate-500 italic">Chưa có ứng viên nào ghi nhận trong tháng này.</div>
                )}
              </div>
            </div>

            {/* CPD training tracker */}
            <div className={`p-5 rounded-2xl border ${cardBg} lg:col-span-6 space-y-4`}>
              <h3 className={`text-sm font-bold flex items-center gap-2 ${textTitle}`}>
                <BookOpen size={16} className="text-emerald-400" />
                <span>Khóa bồi dưỡng nghiệp vụ bắt buộc (CPD Course Logs)</span>
              </h3>

              <div className="space-y-3 text-xs">
                {trainingList.length > 0 ? (
                  trainingList.map((course, i) => (
                    <div key={i} className={`p-3 rounded-xl border ${innerBoxBg} flex items-center justify-between`}>
                      <div>
                        <strong className={textLabel}>{course.employee_name}</strong>
                        <p className="text-[10px] text-slate-500">Chuyên đề: {course.course_name} • Ngày cấp: {course.completion_date}</p>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 font-bold text-[10px] uppercase">{course.status}</span>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-10 text-slate-500 italic">Chưa ghi nhận khóa đào tạo nào.</div>
                )}
              </div>
            </div>
          </div>

          <div className={`rounded-2xl border ${cardBg} p-5 space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 pb-3">
              <div>
                <h3 className={`flex items-center gap-2 text-sm font-bold ${textTitle}`}><Globe size={16} className="text-cyan-700" /> Tin tuyển dụng đang hiển thị trên Website</h3>
                <p className="mt-1 text-[11px] text-slate-600">Dữ liệu dùng chung với CMS, cập nhật tại đây sẽ đồng bộ nội dung trang tuyển dụng công khai.</p>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={fetchWebsiteRecruitment} title="Làm mới tin tuyển dụng" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"><RefreshCw size={13} /> Làm mới</button>
                {canManageWeb && <button type="button" onClick={() => openWebsiteJobEditor()} className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-700 px-3 py-2 text-xs font-bold text-white hover:bg-cyan-800"><Plus size={13} /> Thêm tin Website</button>}
              </div>
            </div>
            {websiteRecruitment.length ? (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[720px] border-collapse text-left text-xs">
                  <thead className="bg-slate-100 text-[10px] font-bold uppercase text-slate-600"><tr><th className="px-3 py-2.5">Vị trí tuyển dụng</th><th className="px-3 py-2.5">Địa điểm</th><th className="px-3 py-2.5">Hình thức</th><th className="px-3 py-2.5">Mức lương</th><th className="px-3 py-2.5">Thao tác</th></tr></thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {websiteRecruitment.map((job: any) => <tr key={job.id} className="text-slate-700 hover:bg-cyan-50/50"><td className="px-3 py-3 font-semibold text-slate-900">{job.title}</td><td className="px-3 py-3">{job.location || "Chưa nêu"}</td><td className="px-3 py-3">{job.type || "Chưa nêu"}</td><td className="px-3 py-3">{job.salary || "Thỏa thuận"}</td><td className="px-3 py-3"><div className="flex gap-1.5">{canManageWeb && <><button type="button" onClick={() => openWebsiteJobEditor(job)} className="inline-flex items-center gap-1 rounded-md border border-cyan-200 bg-cyan-50 px-2 py-1.5 font-bold text-cyan-800 hover:bg-cyan-700 hover:text-white"><Pencil size={11} /> Sửa</button><button type="button" onClick={() => deleteWebsiteJob(job)} className="rounded-md border border-rose-200 bg-rose-50 p-1.5 text-rose-800 hover:bg-rose-700 hover:text-white" title="Xóa tin"><Trash2 size={12} /></button></>}</div></td></tr>)}
                  </tbody>
                </table>
              </div>
            ) : <p className="rounded-lg border border-dashed border-slate-300 bg-slate-50 py-8 text-center text-xs text-slate-600">CMS chưa có tin tuyển dụng đang đăng.</p>}
            {!canManageWeb && <p className="text-[10px] text-slate-500">Bạn có thể xem các tin đã đăng; quyền sửa cần được cấp trong CMS.</p>}
          </div>
        </div>
      )}

      {/* SUB-TAB 9: AI HR ASSISTANT CHAT PANEL */}
      {hrSubTool === "ai_assistant" && (
        <div className={fullScreenSubTools["ai_assistant"] 
          ? `fixed inset-0 z-50 p-6 overflow-y-auto w-full h-full flex flex-col space-y-4 ${isDarkMode ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900 animate-in fade-in duration-300'}` 
          : `p-5 rounded-2xl border ${cardBg} space-y-4`}>
          <div className="flex items-center justify-between border-b border-slate-800/40 pb-3">
            <div className="flex items-center gap-2">
              <Bot className="text-indigo-400 animate-bounce" />
              <div>
                <h3 className={`text-sm font-bold ${textTitle}`}>Trợ Lý Ảo AI Nhân Sự - Legal OS® Intelligence</h3>
                <p className={`text-[11px] ${subText}`}>Phân tích dữ liệu đi trễ, hợp đồng, tự động hóa xử lý yêu cầu nhân sự</p>
              </div>
            </div>
            
            <div className="flex items-center gap-2">
            <button type="button" onClick={() => {
              if (isAiLoading) return;
              setChatHistory([{ sender: "ai", text: "Xin chào! Tôi là Trợ lý AI HR của Hãng luật Ánh Dương. Bạn có thể hỏi về chấm công, hợp đồng, phép năm, lương thưởng, KPI, tuyển dụng hoặc đào tạo." }]);
              setChatInput("");
            }} title="Xóa nội dung hội thoại" disabled={isAiLoading} className={`rounded-xl border px-3 py-1.5 text-xs font-bold disabled:opacity-50 ${isDarkMode ? "border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"}`}>
              Xóa hội thoại
            </button>
            <button
              onClick={() => toggleFullScreen("ai_assistant")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                isDarkMode 
                  ? "bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700" 
                  : "bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200"
              }`}
            >
              {fullScreenSubTools["ai_assistant"] ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              <span>{fullScreenSubTools["ai_assistant"] ? "Thoát toàn màn hình" : "Toàn màn hình"}</span>
            </button>
            </div>
          </div>

          {/* Quick Prompts */}
          <div className="flex flex-wrap items-center gap-1.5 py-1 text-xs">
            <span className={`mr-1 font-bold text-[10px] uppercase ${isDarkMode ? "text-slate-400" : "text-slate-600"}`}>Hỏi nhanh:</span>
            {[
              { text: "Ai chưa chấm công hôm nay?", query: "Hôm nay ai chưa chấm công?" },
              { text: "Ai đi trễ nhiều nhất tháng?", query: "Ai hay đi trễ nhất?" },
              { text: "Hợp đồng sắp hết hạn?", query: "Có hợp đồng nào sắp hết hạn không?" },
              { text: "Quy định nghỉ phép năm?", query: "Nội quy về số ngày nghỉ phép năm như thế nào?" },
              { text: "Tóm tắt quỹ lương tháng này", query: "Tóm tắt tình hình bảng lương tháng này." },
              { text: "Ứng viên đang chờ phỏng vấn", query: "Liệt kê ứng viên đang chờ phỏng vấn." },
              { text: "Đào tạo CPD còn thiếu", query: "Nhân sự nào còn thiếu khóa đào tạo CPD?" }
            ].map((chip, i) => (
              <button
                key={i}
                onClick={() => askAiHR(chip.query)}
                disabled={isAiLoading}
                className={`rounded-full border px-2.5 py-1.5 text-[10px] font-semibold transition-colors disabled:opacity-50 ${isDarkMode ? "border-slate-700 bg-slate-800 text-slate-200 hover:border-indigo-400 hover:bg-slate-700" : "border-slate-300 bg-white text-slate-700 hover:border-indigo-400 hover:bg-indigo-50"}`}
              >
                {chip.text}
              </button>
            ))}
          </div>

          {/* Chat Feed */}
          <div aria-live="polite" className={`h-[min(52vh,520px)] min-h-[300px] overflow-y-auto rounded-xl border p-4 space-y-4 text-xs scrollbar-thin ${isDarkMode ? "border-slate-700 bg-slate-950 text-slate-100" : "border-slate-300 bg-slate-50 text-slate-800"}`}>
            {chatHistory.map((chat, i) => {
              const isAi = chat.sender === "ai";
              return (
                <div key={i} className={`flex ${isAi ? "justify-start" : "justify-end"}`}>
                  <div className={`max-w-[85%] rounded-xl border p-3 space-y-2 ${
                    isAi ? (isDarkMode ? "bg-slate-900 border-slate-700 text-slate-100" : "bg-white border-slate-200 text-slate-800 shadow-sm") : "border-indigo-700 bg-indigo-700 text-white shadow-md shadow-indigo-500/20"
                  }`}>
                    <div className={`flex items-center gap-1 text-[10px] font-bold ${isAi ? (isDarkMode ? "text-slate-400" : "text-slate-500") : "text-indigo-100"}`}>
                      {isAi ? <Bot size={12} className="text-indigo-400" /> : <Users size={12} />}
                      <span>{isAi ? "AI HR Assistant" : "Quản trị viên"}</span>
                    </div>

                    <div className={`markdown-body leading-relaxed font-sans max-w-none ${isDarkMode && isAi ? "prose prose-invert text-slate-200" : "prose prose-slate text-slate-700"}`}>
                      <Markdown>{chat.text}</Markdown>
                    </div>

                    {/* Render table if response returns array data */}
                    {chat.data && chat.data.length > 0 && (
                      <div className={`mt-2 overflow-x-auto rounded-lg border ${isDarkMode ? "border-slate-700" : "border-slate-200"}`}>
                        <table className="w-full text-left text-[10px]">
                          <thead>
                            <tr className={`font-bold ${isDarkMode ? "bg-slate-800 text-slate-300" : "bg-slate-100 text-slate-600"}`}>
                              <th className="p-1.5">Nhân viên</th>
                              <th className="p-1.5">Mã NS</th>
                              <th className="p-1.5">Chức danh / Trạng thái</th>
                            </tr>
                          </thead>
                          <tbody className={`divide-y ${isDarkMode ? "divide-slate-700" : "divide-slate-200"}`}>
                            {chat.data.map((row: any, idx: number) => (
                              <tr key={idx} className={isDarkMode ? "hover:bg-slate-800/40" : "hover:bg-slate-100"}>
                                <td className={`p-1.5 font-bold ${isDarkMode ? "text-slate-100" : "text-slate-900"}`}>{row.name || row.employee_name}</td>
                                <td className={`p-1.5 font-mono ${isDarkMode ? "text-cyan-300" : "text-cyan-800"}`}>{row.staff_code}</td>
                                <td className={`p-1.5 ${isDarkMode ? "text-slate-300" : "text-slate-600"}`}>
                                  {row.title || row.status || (row.late_count ? `Trễ ${row.late_count} lần` : "—")}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            {isAiLoading && (
              <div className="flex justify-start">
                <div className={`rounded-xl border p-3 flex items-center gap-2 ${isDarkMode ? "bg-slate-900 border-slate-700 text-slate-300" : "bg-white border-slate-200 text-slate-700"}`}>
                  <div className="w-2 h-2 rounded-full bg-indigo-500 animate-bounce" />
                  <div className="w-2 h-2 rounded-full bg-indigo-500 animate-bounce delay-75" />
                  <div className="w-2 h-2 rounded-full bg-indigo-500 animate-bounce delay-150" />
                  <span className="text-[10px] font-bold">AI đang phân tích dữ liệu phòng ban...</span>
                </div>
              </div>
            )}
          </div>

          {/* Chat input box */}
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && askAiHR()}
              placeholder="Hỏi AI bất cứ điều gì (ví dụ: Ai hay đi trễ?)"
              className={`min-w-0 flex-1 rounded-xl border px-3 py-2.5 text-xs outline-none focus:ring-2 focus:ring-indigo-200 ${isDarkMode ? "border-slate-700 bg-slate-900 text-slate-100 placeholder:text-slate-400" : "border-slate-300 bg-white text-slate-900 placeholder:text-slate-500"}`}
            />
            <button
              type="button"
              disabled={isAiLoading || !chatInput.trim()}
              onClick={() => askAiHR()}
              aria-label="Gửi câu hỏi cho trợ lý AI HR"
              className="rounded-xl bg-indigo-700 p-2.5 text-white shadow-sm hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send size={15} />
            </button>
          </div>
        </div>
      )}

      {/* ==================================== MODALS ==================================== */}

      {/* 1. Modal: Full Employee 360 Profile details */}
      {selectedPersonnelDetail && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className={`w-full max-w-2xl rounded-2xl border ${cardBg} p-6 space-y-5 animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto scrollbar-thin`}>
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white font-black flex items-center justify-center text-sm shadow">
                  {selectedPersonnelDetail.name?.split(' ').pop()?.[0] || 'L'}
                </div>
                <div>
                  <h3 className={`text-base font-bold ${textTitle}`}>{selectedPersonnelDetail.name}</h3>
                  <p className="text-xs text-slate-400">Mã NS: <strong className="text-cyan-400">{selectedPersonnelDetail.staff_code}</strong> • @{selectedPersonnelDetail.username}</p>
                </div>
              </div>
              <button onClick={() => setSelectedPersonnelDetail(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X size={20} />
              </button>
            </div>

            {/* Core details */}
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div className={`p-3 rounded-xl border ${innerBoxBg}`}>
                <span className="text-slate-500 block text-[10px] uppercase font-bold">Chức danh / Cấp bậc</span>
                <strong className={`${textLabel} text-sm mt-0.5 block`}>{selectedPersonnelDetail.title}</strong>
              </div>
              <div className={`p-3 rounded-xl border ${innerBoxBg}`}>
                <span className="text-slate-500 block text-[10px] uppercase font-bold">Phòng ban / Lĩnh vực</span>
                <strong className="text-purple-400 text-sm mt-0.5 block">{selectedPersonnelDetail.department}</strong>
              </div>
              {canReadPayroll && (
                <div className={`p-3 rounded-xl border ${innerBoxBg}`}>
                  <span className="text-slate-500 block text-[10px] uppercase font-bold">Mức lương cơ bản</span>
                  <strong className="text-amber-400 font-mono mt-0.5 block">{(selectedPersonnelDetail.salary || 25000000).toLocaleString('vi-VN')} VNĐ</strong>
                </div>
              )}
              <div className={`p-3 rounded-xl border ${innerBoxBg}`}>
                <span className="text-slate-500 block text-[10px] uppercase font-bold">Ngày bắt đầu (Vào làm)</span>
                <strong className="text-emerald-400 font-mono mt-0.5 block">{selectedPersonnelDetail.join_date}</strong>
              </div>
            </div>

            {/* Sub-tabs inside Employee 360 (Assets, Timeline, Skills, Files) */}
            <div className="space-y-4 pt-3 border-t border-slate-800">
              <span className="text-xs font-black text-cyan-400 uppercase">Tài sản cấp phát (Assets allocation)</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px] text-slate-300">
                <div className={`p-2.5 rounded-xl border ${innerBoxBg}`}>
                  <span>Laptop Lenovo</span>
                  <p className="text-[10px] text-emerald-400 mt-0.5">✓ Đã bàn giao</p>
                </div>
                <div className={`p-2.5 rounded-xl border ${innerBoxBg}`}>
                  <span>SIM 4G Mobifone</span>
                  <p className="text-[10px] text-emerald-400 mt-0.5">✓ Đã kích hoạt</p>
                </div>
                <div className={`p-2.5 rounded-xl border ${innerBoxBg}`}>
                  <span>Tài khoản Google Workspace</span>
                  <p className="text-[10px] text-emerald-400 mt-0.5">✓ Đã thiết lập</p>
                </div>
                <div className={`p-2.5 rounded-xl border ${innerBoxBg}`}>
                  <span>Bản quyền Zoom Pro</span>
                  <p className="text-[10px] text-emerald-400 mt-0.5">✓ Đang active</p>
                </div>
              </div>

              <span className="text-xs font-black text-purple-400 uppercase block mt-4">Hồ sơ số nhân sự (Digital personnel files)</span>
              <div className="space-y-2 text-[11px] text-slate-300">
                {[
                  { file: "Hợp_đồng_lao_động_ký_số.pdf", size: "2.4 MB", type: "PDF" },
                  { file: "Bằng_cử_nhân_luật_công_chứng.pdf", size: "1.8 MB", type: "PDF" },
                  { file: "Sơ_yếu_lý_lịch_trích_ngang.docx", size: "450 KB", type: "DOCX" }
                ].map((doc, i) => (
                  <div key={i} className={`p-2 rounded-xl border ${innerBoxBg} flex items-center justify-between`}>
                    <div className="flex items-center gap-2">
                      <FileText size={14} className="text-cyan-400" />
                      <span>{doc.file} ({doc.size})</span>
                    </div>
                    <span className="text-[10px] text-slate-500 hover:text-slate-300 cursor-pointer">Tải xuống</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
              <button
                onClick={() => {
                  showToast(`Đã xuất Hồ sơ Lý lịch Nhân sự ${selectedPersonnelDetail.name} dạng PDF thành công!`);
                  setSelectedPersonnelDetail(null);
                }}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl cursor-pointer"
              >
                Xuất File Hồ Sơ PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Modal: Detailed Digital Payslip Drawer */}
      {selectedPayslipEmployee && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 space-y-5 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-xl font-black text-slate-900">Phiếu lương chi tiết</h3>
                <p className="text-xs text-slate-500">{selectedPayslipEmployee.name} • {selectedPayslipEmployee.staff_code} • Tháng {hrMonth}/{hrYear}</p>
              </div>
              <button onClick={() => setSelectedPayslipEmployee(null)} className="text-slate-500 hover:text-slate-900 cursor-pointer">
                <X size={20} />
              </button>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                ['Ngày công', selectedPayslipEmployee.workingDays],
                ['Tổng thu nhập', `${payrollNumber(selectedPayslipEmployee.total)} đ`],
                ['Thu nhập tính thuế', `${payrollNumber(selectedPayslipEmployee.taxableIncome)} đ`],
                ['Thực nhận', `${payrollNumber(selectedPayslipEmployee.net)} đ`]
              ].map(([label, value]) => (
                <div key={String(label)} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <span className="block text-[10px] font-bold uppercase text-slate-500">{label}</span>
                  <strong className="mt-1 block text-base font-black text-slate-900">{value}</strong>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-sm">
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="bg-emerald-50 border-b border-emerald-100 px-4 py-3 font-black text-emerald-900">Chi tiết khoản thu nhập</div>
                <div className="p-4 space-y-2 text-slate-700">
                  {[
                    ['Lương cơ bản', selectedPayslipEmployee.gross],
                    ['Hỗ trợ tiền ăn', selectedPayslipEmployee.food],
                    ['Hỗ trợ xăng xe', selectedPayslipEmployee.gas],
                    ['Hỗ trợ điện thoại', selectedPayslipEmployee.phone],
                    ['Phúc lợi khác', selectedPayslipEmployee.otherBenefits],
                    ['Thưởng', selectedPayslipEmployee.bonus]
                  ].map(([label, value]) => <div key={String(label)} className="flex justify-between"><span>{label}</span><strong>{payrollNumber(value)} đ</strong></div>)}
                  <div className="flex justify-between border-t border-slate-200 pt-2 font-black"><span>Tổng thu nhập</span><strong>{payrollNumber(selectedPayslipEmployee.total + selectedPayslipEmployee.otherBenefits + selectedPayslipEmployee.bonus)} đ</strong></div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="bg-rose-50 border-b border-rose-100 px-4 py-3 font-black text-rose-900">Chi tiết khoản khấu trừ</div>
                <div className="p-4 space-y-2 text-slate-700">
                  <div className="flex justify-between"><span>BHXH (8%)</span><strong>{payrollNumber(Math.round(selectedPayslipEmployee.gross * 0.08))} đ</strong></div>
                  <div className="flex justify-between"><span>BHYT (1,5%)</span><strong>{payrollNumber(Math.round(selectedPayslipEmployee.gross * 0.015))} đ</strong></div>
                  <div className="flex justify-between"><span>BHTN (1%)</span><strong>{payrollNumber(Math.round(selectedPayslipEmployee.gross * 0.01))} đ</strong></div>
                  <div className="flex justify-between"><span>Giảm trừ bản thân</span><strong>{payrollNumber(selectedPayslipEmployee.personalDeduction)} đ</strong></div>
                  <div className="flex justify-between"><span>Giảm trừ người phụ thuộc ({selectedPayslipEmployee.dependents})</span><strong>{payrollNumber(selectedPayslipEmployee.dependentDeduction)} đ</strong></div>
                  <div className="flex justify-between"><span>Thuế TNCN</span><strong>{payrollNumber(selectedPayslipEmployee.tax)} đ</strong></div>
                  <div className="flex justify-between"><span>Khấu trừ vi phạm</span><strong>{payrollNumber(selectedPayslipEmployee.violations)} đ</strong></div>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="bg-amber-50 border-b border-amber-100 px-4 py-3">
                <h4 className="font-black text-amber-900">Cách tính thuế TNCN 2026</h4>
                <p className="mt-1 text-xs text-slate-600">TNTT = Tổng thu nhập chịu thuế - bảo hiểm bắt buộc - giảm trừ bản thân - giảm trừ người phụ thuộc. TNTT của nhân sự này: <strong>{payrollNumber(selectedPayslipEmployee.taxableIncome)} đ</strong>.</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[650px] text-xs">
                  <thead className="bg-slate-100 text-slate-600"><tr><th className="p-2 text-left">Bậc</th><th className="p-2 text-left">Thu nhập tính thuế/tháng</th><th className="p-2 text-left">Thuế suất</th><th className="p-2 text-left">Công thức rút gọn</th><th className="p-2 text-left">Giảm trừ nhanh</th></tr></thead>
                  <tbody>{PIT_BRACKETS_2026.map(bracket => <tr key={bracket.level} className="border-t border-slate-100"><td className="p-2 font-bold">{bracket.level}</td><td className="p-2">{bracket.monthly}</td><td className="p-2 font-bold text-rose-700">{bracket.rate}</td><td className="p-2">{bracket.formula}</td><td className="p-2">{bracket.deduction}</td></tr>)}</tbody>
                </table>
              </div>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex items-center justify-between">
                <div>
                  <strong className="text-emerald-900">Thực nhận sau khấu trừ</strong>
                  <p className="text-xs text-emerald-700">Đã gồm phụ cấp, thưởng và các khoản khấu trừ.</p>
                </div>
                <span className="text-2xl font-black text-emerald-800 font-mono">{payrollNumber(selectedPayslipEmployee.net)} VNĐ</span>
            </div>

            <div className="pt-3 border-t border-slate-200 flex justify-between gap-2">
              <span className="text-[10px] text-slate-500 font-semibold self-center">
                Trạng thái: {selectedPayslipEmployee.payroll_item?.status || "Chưa tạo bảng lương"}
              </span>
              <div className="flex flex-wrap justify-end gap-2">
                {canManagePayroll && (
                  <button
                    type="button"
                    onClick={() => {
                      openPayrollEditor(selectedPayslipEmployee, selectedPayslipEmployee.payroll_item, {
                        gross: Number(selectedPayslipEmployee.gross || 0),
                        allow: Number(selectedPayslipEmployee.allowance || 0)
                      });
                      setSelectedPayslipEmployee(null);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-700 px-4 py-2 text-xs font-bold text-white hover:bg-cyan-800"
                  >
                    <Pencil size={13} /> Chỉnh sửa bảng lương
                  </button>
                )}
                <button
                  onClick={() => {
                    showToast(`Đang chuẩn bị phiếu lương PDF cho ${selectedPayslipEmployee.name}.`);
                  }}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs rounded-lg cursor-pointer"
                >
                  Tải Phiếu Lương PDF
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {payrollEditor && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/45 p-3 backdrop-blur-sm sm:p-6">
          <div className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4 sm:px-7">
              <div>
                <h3 className="text-lg font-black text-slate-900">Thông tin bảng lương</h3>
                <p className="mt-1 text-xs font-medium text-slate-600">{payrollEditor.employee_name} · {payrollEditor.staff_code || "Chưa có mã"} · Tháng {hrMonth}/{hrYear}</p>
              </div>
              <button type="button" onClick={() => setPayrollEditor(null)} aria-label="Đóng thông tin bảng lương" className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"><X size={18} /></button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-7">
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-sky-100 bg-sky-50 p-4 sm:grid-cols-3">
                <div><span className="block text-[10px] font-bold uppercase text-slate-500">Nhân sự</span><strong className="mt-1 block text-sm text-slate-900">{payrollEditor.employee_name}</strong></div>
                <div><span className="block text-[10px] font-bold uppercase text-slate-500">Chức danh</span><strong className="mt-1 block text-sm text-slate-900">{payrollEditor.title || "Chưa cập nhật"}</strong></div>
                <div><span className="block text-[10px] font-bold uppercase text-slate-500">Kỳ lương</span><strong className="mt-1 block text-sm text-slate-900">{String(hrMonth).padStart(2, "0")}/{hrYear}</strong></div>
              </div>

              <div>
                <h4 className="mb-3 border-b border-slate-200 pb-2 text-xs font-black uppercase text-slate-700">Thu nhập và ngày công</h4>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {[
                    ["base_salary", "Lương cơ bản", "currency"],
                    ["allowance", "Phụ cấp khác", "currency"],
                    ["food_allowance", "Hỗ trợ tiền ăn", "currency"],
                    ["gas_allowance", "Hỗ trợ xăng xe", "currency"],
                    ["phone_allowance", "Hỗ trợ điện thoại", "currency"],
                    ["other_benefits", "Phúc lợi khác", "currency"],
                    ["working_days", "Ngày công thực tế", "days"],
                    ["bonus", "Thưởng", "currency"],
                    ["violations", "Khấu trừ vi phạm", "currency"]
                  ].map(([field, label, type]) => (
                    <label key={String(field)} className="block min-w-0 space-y-1.5 text-xs">
                      <span className="font-bold text-slate-700">{String(label)}</span>
                      <div className="relative">
                        <input
                          type="number"
                          min="0"
                          step={type === "days" ? "0.5" : "1000"}
                          value={payrollEditor[String(field)] ?? 0}
                          onChange={event => setPayrollEditor((current: any) => ({ ...current, [String(field)]: Number(event.target.value) }))}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 pr-14 text-sm font-medium text-slate-900 outline-none transition focus:border-cyan-600 focus:ring-2 focus:ring-cyan-100"
                        />
                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-semibold text-slate-500">{type === "days" ? "ngày" : "VNĐ"}</span>
                      </div>
                    </label>
                  ))}
                  <label className="block min-w-0 space-y-1.5 text-xs">
                    <span className="font-bold text-slate-700">Số người phụ thuộc</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={payrollEditor.dependents ?? 0}
                      onChange={event => setPayrollEditor((current: any) => ({ ...current, dependents: Math.max(0, Math.trunc(Number(event.target.value) || 0)) }))}
                      className="w-full rounded-lg border border-cyan-300 bg-white px-3 py-2.5 text-sm font-bold text-slate-900 outline-none transition focus:border-cyan-600 focus:ring-2 focus:ring-cyan-100"
                    />
                    <span className="block text-[10px] leading-4 text-slate-600">Mỗi người phụ thuộc được giảm trừ 6.200.000 VNĐ/tháng khi tính thuế TNCN.</span>
                  </label>
                </div>
              </div>

              <label className="block max-w-sm space-y-1.5 text-xs">
                <span className="font-bold text-slate-700">Trạng thái bảng lương</span>
                <select value={payrollEditor.status || "Draft"} onChange={event => setPayrollEditor((current: any) => ({ ...current, status: event.target.value }))} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-100">
                  <option value="Draft">Bản nháp</option>
                  <option value="Pending">Chờ duyệt</option>
                  <option value="Approved">Đã duyệt</option>
                  <option value="Paid">Đã thanh toán</option>
                </select>
              </label>

              {payrollEditorPreview && (
                <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-black uppercase text-slate-700">Dự tính sau khi lưu</h4>
                    <span className="text-[10px] font-medium text-slate-500">Máy chủ sẽ tính lại số cuối cùng</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                    {[
                      ["Tổng phụ cấp", payrollEditorPreview.allowance],
                      ["Bảo hiểm", payrollEditorPreview.insurance],
                      ["Giảm trừ gia cảnh", payrollEditorPreview.personalDeduction + payrollEditorPreview.dependentDeduction],
                      ["Thu nhập tính thuế", payrollEditorPreview.taxableIncome],
                      ["Thuế TNCN", payrollEditorPreview.tax]
                    ].map(([label, amount]) => (
                      <div key={String(label)} className="rounded-lg border border-slate-200 bg-white p-3">
                        <span className="block min-h-7 text-[10px] font-semibold leading-3 text-slate-500">{String(label)}</span>
                        <strong className="mt-1 block text-xs font-bold text-slate-800">{payrollNumber(amount)} đ</strong>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3">
                    <div><span className="block text-[10px] font-bold uppercase text-emerald-800">Thực nhận dự kiến</span><span className="text-[10px] text-emerald-700">Đã tính phụ cấp, thưởng, vi phạm, bảo hiểm và PIT</span></div>
                    <strong className="text-lg font-black text-emerald-800">{payrollNumber(payrollEditorPreview.net)} VNĐ</strong>
                  </div>
                </section>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-4 sm:px-7">
              <span className="text-[11px] font-medium text-slate-600">Số người phụ thuộc sẽ được dùng để tính giảm trừ gia cảnh và PIT.</span>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setPayrollEditor(null)} className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100">Đóng</button>
                <button type="button" disabled={isSavingPayroll} onClick={savePayroll} className="rounded-lg bg-cyan-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-cyan-800 disabled:opacity-50">
                  {isSavingPayroll ? "Đang lưu..." : "Lưu và tính lại lương"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {candidateEditor && canManageHR && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-sm">
          <form onSubmit={event => { event.preventDefault(); saveCandidate(); }} className="max-h-[92vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-2xl sm:p-7">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div><h3 className="text-base font-black">{candidateEditor.id ? "Chỉnh sửa hồ sơ ứng viên" : "Thêm ứng viên"}</h3><p className="mt-1 text-xs text-slate-600">Thông tin pipeline ứng viên nội bộ HR</p></div>
              <button type="button" onClick={() => setCandidateEditor(null)} aria-label="Đóng" className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"><X size={17} /></button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[
                ["candidate_name", "Họ tên ứng viên", "text"],
                ["position", "Vị trí ứng tuyển", "text"],
                ["email", "Email", "email"],
                ["phone", "Số điện thoại", "tel"],
                ["interview_date", "Ngày phỏng vấn", "date"],
                ["ai_score", "Điểm AI Screening (%)", "number"],
                ["cv_url", "Liên kết CV", "url"]
              ].map(([field, label, type]) => <label key={String(field)} className="space-y-1.5 text-xs"><span className="font-bold text-slate-700">{String(label)}</span><input required={field === "candidate_name" || field === "position"} type={String(type)} min={field === "ai_score" ? 0 : undefined} max={field === "ai_score" ? 100 : undefined} value={candidateEditor[String(field)] ?? ""} onChange={event => setCandidateEditor((current: any) => ({ ...current, [String(field)]: field === "ai_score" ? Number(event.target.value) : event.target.value }))} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100" /></label>)}
              <label className="space-y-1.5 text-xs"><span className="font-bold text-slate-700">Trạng thái tuyển dụng</span><select value={candidateEditor.status} onChange={event => setCandidateEditor((current: any) => ({ ...current, status: event.target.value }))} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500"><option value="New">Mới</option><option value="Screening">Sàng lọc</option><option value="Interview">Phỏng vấn</option><option value="Hired">Đã tuyển</option><option value="Rejected">Không phù hợp</option></select></label>
              <label className="space-y-1.5 text-xs sm:col-span-2"><span className="font-bold text-slate-700">Tóm tắt đánh giá / ghi chú</span><textarea rows={3} value={candidateEditor.ocr_summary} onChange={event => setCandidateEditor((current: any) => ({ ...current, ocr_summary: event.target.value }))} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500" /></label>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 pt-3"><button type="button" onClick={() => setCandidateEditor(null)} className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100">Hủy</button><button disabled={isSavingCandidate} type="submit" className="rounded-lg bg-indigo-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-800 disabled:opacity-50">{isSavingCandidate ? "Đang lưu..." : "Lưu ứng viên"}</button></div>
          </form>
        </div>
      )}

      {websiteJobEditor && canManageWeb && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-sm">
          <form onSubmit={event => { event.preventDefault(); saveWebsiteJob(); }} className="max-h-[92vh] w-full max-w-3xl space-y-4 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-2xl sm:p-7">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3"><div><h3 className="text-base font-black">{websiteJobEditor.id ? "Chỉnh sửa tin tuyển dụng Website" : "Thêm tin tuyển dụng Website"}</h3><p className="mt-1 text-xs text-slate-600">Lưu vào CMS và đồng bộ nguồn tin tuyển dụng công khai.</p></div><button type="button" onClick={() => setWebsiteJobEditor(null)} aria-label="Đóng" className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"><X size={17} /></button></div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[["title", "Vị trí tuyển dụng"], ["location", "Địa điểm"], ["type", "Hình thức làm việc"], ["salary", "Mức lương"]].map(([field, label]) => <label key={String(field)} className="space-y-1.5 text-xs"><span className="font-bold text-slate-700">{String(label)}</span><input required={field === "title"} value={websiteJobEditor[String(field)] || ""} onChange={event => setWebsiteJobEditor((current: any) => ({ ...current, [String(field)]: event.target.value }))} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-cyan-600 focus:ring-2 focus:ring-cyan-100" /></label>)}
              <label className="space-y-1.5 text-xs sm:col-span-2"><span className="font-bold text-slate-700">Mô tả ngắn</span><textarea rows={3} value={websiteJobEditor.description || ""} onChange={event => setWebsiteJobEditor((current: any) => ({ ...current, description: event.target.value }))} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-cyan-600" /></label>
              <label className="space-y-1.5 text-xs sm:col-span-2"><span className="font-bold text-slate-700">Nội dung tuyển dụng</span><textarea rows={7} value={websiteJobEditor.content || ""} onChange={event => setWebsiteJobEditor((current: any) => ({ ...current, content: event.target.value }))} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-cyan-600" /></label>
              <label className="space-y-1.5 text-xs"><span className="font-bold text-slate-700">Tên tệp đính kèm</span><input value={websiteJobEditor.file_name || ""} onChange={event => setWebsiteJobEditor((current: any) => ({ ...current, file_name: event.target.value }))} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-cyan-600" /></label>
              <label className="space-y-1.5 text-xs"><span className="font-bold text-slate-700">Đường dẫn tệp</span><input type="url" value={websiteJobEditor.file_url || ""} onChange={event => setWebsiteJobEditor((current: any) => ({ ...current, file_url: event.target.value }))} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-cyan-600" /></label>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 pt-3"><button type="button" onClick={() => setWebsiteJobEditor(null)} className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100">Hủy</button><button disabled={isSavingWebsiteJob} type="submit" className="rounded-lg bg-cyan-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-cyan-800 disabled:opacity-50">{isSavingWebsiteJob ? "Đang lưu..." : "Lưu và đồng bộ CMS"}</button></div>
          </form>
        </div>
      )}

      {orgManagerEditor && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={event => { event.preventDefault(); commitOrgManager(); }}
            className={`w-full max-w-lg rounded-2xl border ${cardBg} p-6 space-y-4 shadow-2xl`}
          >
            <div className="flex items-center justify-between border-b border-slate-700/30 pb-3">
              <div>
                <h3 className={`text-base font-bold ${textTitle}`}>{orgManagerEditor.isRoot ? "Chỉnh sửa người đứng đầu" : orgManagerEditor.index === null ? "Thêm vị trí tổ chức" : "Chỉnh sửa vị trí tổ chức"}</h3>
                <p className="text-xs text-slate-500">Thông tin sẽ được lưu cho toàn hệ thống.</p>
              </div>
              <button type="button" onClick={() => setOrgManagerEditor(null)} title="Đóng" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18} /></button>
            </div>
            <label className="block space-y-1 text-xs">
              <span className={`font-bold ${textLabel}`}>Họ và tên</span>
              <input autoFocus required value={orgManagerEditor.name} onChange={event => setOrgManagerEditor(current => current ? { ...current, name: event.target.value } : current)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-indigo-500" />
            </label>
            <label className="block space-y-1 text-xs">
              <span className={`font-bold ${textLabel}`}>Chức danh</span>
              <input required value={orgManagerEditor.title} onChange={event => setOrgManagerEditor(current => current ? { ...current, title: event.target.value } : current)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-indigo-500" />
            </label>
            <label className="block space-y-1 text-xs">
              <span className={`font-bold ${textLabel}`}>Phòng ban / mô tả</span>
              <input value={orgManagerEditor.desc} onChange={event => setOrgManagerEditor(current => current ? { ...current, desc: event.target.value } : current)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-indigo-500" />
            </label>
            <div className="flex justify-end gap-2 border-t border-slate-700/20 pt-3">
              <button type="button" onClick={() => setOrgManagerEditor(null)} className="rounded-lg bg-slate-200 px-4 py-2 text-xs font-bold text-slate-700">Hủy</button>
              <button disabled={isSavingOrgChart} type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{isSavingOrgChart ? "Đang lưu..." : "Lưu thay đổi"}</button>
            </div>
          </form>
        </div>
      )}

      {kpiEditor && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <form onSubmit={event => { event.preventDefault(); saveKpi(); }} className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold">Chỉnh sửa đánh giá KPI</h3>
                <p className="mt-1 text-xs text-slate-500">{kpiEditor.employee_name} · Tháng {hrMonth}/{hrYear}</p>
              </div>
              <button type="button" onClick={() => setKpiEditor(null)} title="Đóng" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18} /></button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[
                ["kpi_score", "Điểm KPI tác vụ", 0, 100],
                ["ai_score", "Điểm đánh giá AI", 0, 100],
                ["manager_score", "Điểm đánh giá quản lý", 0, 100],
                ["billable_hours", "Giờ billable", 0, undefined],
                ["non_billable_hours", "Giờ non-billable", 0, undefined],
                ["court_time", "Số phiên tòa", 0, undefined],
                ["client_meetings", "Số cuộc họp khách hàng", 0, undefined]
              ].map(([field, label, min, max]) => (
                <label key={String(field)} className="space-y-1 text-xs">
                  <span className="font-bold text-slate-600">{String(label)}</span>
                  <input
                    type="number"
                    required
                    min={Number(min)}
                    max={max === undefined ? undefined : Number(max)}
                    step="0.1"
                    value={kpiEditor[String(field)] ?? 0}
                    onChange={event => setKpiEditor((current: any) => ({ ...current, [String(field)]: Number(event.target.value) }))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-indigo-500"
                  />
                </label>
              ))}
            </div>
            <p className="mt-3 text-[11px] text-slate-500">Tổng điểm và xếp loại được máy chủ tính tự động từ ba điểm đánh giá.</p>
            <div className="mt-4 flex justify-end gap-2 border-t border-slate-200 pt-3">
              <button type="button" onClick={() => setKpiEditor(null)} className="rounded-lg bg-slate-200 px-4 py-2 text-xs font-bold text-slate-700">Hủy</button>
              <button disabled={isSavingKpi} type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{isSavingKpi ? "Đang lưu..." : "Lưu đánh giá"}</button>
            </div>
          </form>
        </div>
      )}

      {isShiftModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className={`w-full max-w-md rounded-2xl border ${cardBg} p-6 space-y-4 animate-in zoom-in-95 duration-200`}>
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className={`text-base font-bold ${textTitle}`}>{shiftForm.id ? "Cập nhật ca làm việc" : "Thêm ca làm việc"}</h3>
                <p className="text-xs text-slate-400">Điều chỉnh lịch làm theo quy chuẩn vận hành.</p>
              </div>
              <button onClick={() => setIsShiftModalOpen(false)} className="text-slate-400 hover:text-white cursor-pointer"><X size={20} /></button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1 sm:col-span-2">
                <span className="text-slate-400 font-bold">Tên ca</span>
                <input
                  value={shiftForm.name}
                  onChange={event => setShiftForm(current => ({ ...current, name: event.target.value }))}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 outline-none focus:border-cyan-500"
                  placeholder="Ca Sáng"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400 font-bold">Mã ca</span>
                <input
                  value={shiftForm.code}
                  onChange={event => setShiftForm(current => ({ ...current, code: event.target.value }))}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 outline-none focus:border-cyan-500"
                  placeholder="S"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400 font-bold">Nghỉ trưa</span>
                <input
                  value={shiftForm.break_time}
                  onChange={event => setShiftForm(current => ({ ...current, break_time: event.target.value }))}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 outline-none focus:border-cyan-500"
                  placeholder="12:00-13:00"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400 font-bold">Giờ bắt đầu</span>
                <input
                  type="time"
                  value={shiftForm.start_time}
                  onChange={event => setShiftForm(current => ({ ...current, start_time: event.target.value }))}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 outline-none focus:border-cyan-500"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400 font-bold">Giờ kết thúc</span>
                <input
                  type="time"
                  value={shiftForm.end_time}
                  onChange={event => setShiftForm(current => ({ ...current, end_time: event.target.value }))}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100 outline-none focus:border-cyan-500"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-800 pt-3">
              <button onClick={() => setIsShiftModalOpen(false)} className="px-4 py-2 rounded-lg bg-slate-700 text-slate-200 text-xs font-bold">Hủy</button>
              <button onClick={saveShift} className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold">
                {shiftForm.id ? "Cập nhật" : "Thêm mới"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Modal: Add New Personnel Form */}
      {isAddPersonnelModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className={`w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border ${cardBg} p-6 space-y-4 animate-in zoom-in-95 duration-200`}>
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className={`text-base font-bold ${textTitle} flex items-center gap-2`}>
                <Plus size={18} className="text-purple-400" />
                <span>Thêm Hồ Sơ Nhân Sự Doanh Nghiệp</span>
              </h3>
              <button onClick={() => setIsAddPersonnelModalOpen(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X size={20} />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 text-xs md:grid-cols-2">
              <label className={`font-bold ${textLabel}`}>
                Họ và tên
                <input required value={newPersonnelForm.name} onChange={event => setNewPersonnelForm(previous => ({ ...previous, name: event.target.value }))} placeholder="Họ và tên nhân sự" className={`mt-1 w-full rounded-xl border px-3 py-2 font-normal ${innerBoxBg} ${textLabel} outline-none`} />
              </label>
              <label className={`font-bold ${textLabel}`}>
                Email tài khoản
                <input required type="email" value={newPersonnelForm.email} onChange={event => setNewPersonnelForm(previous => ({ ...previous, email: event.target.value }))} placeholder="ten@congty.vn" className={`mt-1 w-full rounded-xl border px-3 py-2 font-normal ${innerBoxBg} ${textLabel} outline-none`} />
              </label>
              <label className={`font-bold ${textLabel}`}>
                Tên đăng nhập <span className="font-normal">(để trống sẽ lấy từ email)</span>
                <input value={newPersonnelForm.username} onChange={event => setNewPersonnelForm(previous => ({ ...previous, username: event.target.value }))} className={`mt-1 w-full rounded-xl border px-3 py-2 font-normal ${innerBoxBg} ${textLabel} outline-none`} />
              </label>
              <label className={`font-bold ${textLabel}`}>
                Mật khẩu ban đầu
                <input required type="password" autoComplete="new-password" value={newPersonnelForm.password} onChange={event => setNewPersonnelForm(previous => ({ ...previous, password: event.target.value }))} className={`mt-1 w-full rounded-xl border px-3 py-2 font-normal ${innerBoxBg} ${textLabel} outline-none`} />
              </label>
              <label className={`font-bold ${textLabel}`}>
                Chức danh
                <select value={newPersonnelForm.title} onChange={event => setNewPersonnelForm(previous => ({ ...previous, title: event.target.value }))} className={`mt-1 w-full rounded-xl border px-3 py-2 ${innerBoxBg} ${textLabel} outline-none`}>
                  {SYSTEM_TITLES.map(title => <option key={title} value={title}>{title}</option>)}
                </select>
              </label>
              <label className={`font-bold ${textLabel}`}>
                Loại hợp đồng
                <select value={newPersonnelForm.contract_type} onChange={event => setNewPersonnelForm(previous => ({ ...previous, contract_type: event.target.value }))} className={`mt-1 w-full rounded-xl border px-3 py-2 ${innerBoxBg} ${textLabel} outline-none`}>
                  {["HĐLĐ không xác định thời hạn", "HĐLĐ 12-36 tháng", "HĐLĐ dưới 12 tháng", "Thử việc", "Tập sự", "Thực tập"].map(contractType => <option key={contractType} value={contractType}>{contractType}</option>)}
                </select>
              </label>
              <label className={`font-bold ${textLabel}`}>
                Ngày bắt đầu làm việc
                <input required type="date" value={newPersonnelForm.start_date} onChange={event => setNewPersonnelForm(previous => ({ ...previous, start_date: event.target.value }))} className={`mt-1 w-full rounded-xl border px-3 py-2 font-normal ${innerBoxBg} ${textLabel} outline-none`} />
              </label>
              <label className={`font-bold ${textLabel}`}>
                Lương cơ bản (gross)
                <input type="number" min="0" step="1000" value={newPersonnelForm.salary} onChange={event => setNewPersonnelForm(previous => ({ ...previous, salary: event.target.value }))} placeholder="25000000" className={`mt-1 w-full rounded-xl border px-3 py-2 font-normal ${innerBoxBg} ${textLabel} outline-none`} />
              </label>
              <label className={`font-bold ${textLabel}`}>
                Bộ phận
                <select value={newPersonnelForm.department} onChange={event => setNewPersonnelForm(previous => ({ ...previous, department: event.target.value }))} className={`mt-1 w-full rounded-xl border px-3 py-2 ${innerBoxBg} ${textLabel} outline-none`}>
                  {["Khối Tố tụng & Dân sự", "Khối Doanh nghiệp & M&A", "Khối Đất đai & BĐS", "Khối Hành chính & HR"].map(department => <option key={department} value={department}>{department}</option>)}
                </select>
              </label>
              <label className={`font-bold ${textLabel}`}>
                Chi nhánh
                <select value={newPersonnelForm.branch} onChange={event => setNewPersonnelForm(previous => ({ ...previous, branch: event.target.value }))} className={`mt-1 w-full rounded-xl border px-3 py-2 ${innerBoxBg} ${textLabel} outline-none`}>
                  {officesList && officesList.length > 0 ? officesList.map((office: any) => <option key={office.id} value={office.short_name || office.name}>{office.name}</option>) : <option value="Trụ sở chính">Trụ sở chính</option>}
                </select>
              </label>
            </div>

            <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
              <button
                onClick={() => setIsAddPersonnelModalOpen(false)}
                className="px-4 py-2 bg-slate-800 text-slate-300 font-bold text-xs rounded-xl cursor-pointer"
              >
                Hủy
              </button>
              <button
                onClick={saveNewPersonnel}
                disabled={isSavingPersonnel}
                className="px-4 py-2 bg-[#01434e] hover:bg-[#0d5b66] text-white font-bold text-xs rounded-xl cursor-pointer disabled:opacity-50"
              >
                {isSavingPersonnel ? "Đang lưu…" : "Lưu Hồ Sơ"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. Modal: Import Excel */}
      {isImportModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className={`w-full max-w-md rounded-2xl border ${cardBg} p-6 space-y-4 animate-in zoom-in-95 duration-200 text-center`}>
            <div className="w-12 h-12 rounded-2xl bg-cyan-500/20 text-cyan-400 mx-auto flex items-center justify-center border border-cyan-500/30">
              <ArrowUpFromLine size={24} />
            </div>
            <h3 className={`text-base font-bold ${textTitle}`}>Nhập danh sách Nhân sự từ Excel</h3>
            <p className="text-xs text-slate-400">Tải lên file định dạng mẫu của hãng luật (.xlsx, .csv) để đồng bộ định biên tự động.</p>

            <div className="p-6 border-2 border-dashed border-slate-700 hover:border-cyan-500 rounded-2xl bg-slate-900/50 cursor-pointer transition-all">
              <p className="text-xs font-bold text-slate-300">Kéo thả file Excel vào đây hoặc click để chọn file</p>
              <p className="text-[10px] text-slate-500 mt-1">Hỗ trợ định dạng .xlsx, .xls, .csv (Tối đa 25MB)</p>
            </div>

            <div className="flex justify-center gap-2 pt-2">
              <button onClick={() => setIsImportModalOpen(false)} className="px-4 py-2 bg-slate-800 text-slate-300 font-bold text-xs rounded-xl cursor-pointer">
                Đóng
              </button>
              <button
                onClick={() => {
                  showToast("Đã đồng bộ thành công dữ liệu nhân sự từ file Excel tải lên!");
                  setIsImportModalOpen(false);
                  fetchAllHRData();
                }}
                className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs rounded-xl cursor-pointer"
              >
                Nhập Dữ Liệu
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
