import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  BarChart3,
  BookOpen,
  Calculator,
  DollarSign,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Mail,
  Phone,
  Search,
  Upload,
  User,
  X,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import * as XLSX from "@e965/xlsx";
import { api } from "../../components/erp/erpApi";
import { getPayrollOverview, isVirtualPayrollRow } from "./payrollOverview";
import { createPayslipPdfBlob, downloadPayslipPdf } from "./payslipPdf";
import type { PayrollPayslipRecord } from "./payslipData";
import { estimatePayroll } from "./payrollEstimator";
import { payrollResources } from "./payrollResources";
import { isAdminAccount } from "../../utils/personnelFilters";
import { numberToWords } from "../../utils/numberToWords";
import { translateRole } from "../../components/erp/erpUserFormatters";

const renderTaxDetails = (row: any, language: "vi" | "en") => {
  return (
    <div className="mt-8 border-t border-slate-200 pt-6">
      <h3 className="font-bold text-slate-800 text-lg uppercase mb-4">
        {language === "vi" ? "Số liệu khấu trừ đã lưu" : "Saved deductions"}
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
        <p className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          {language === "vi" ? "Bảo hiểm đã lưu" : "Saved insurance"}:{" "}
          <strong>{Number(row.insurance || 0).toLocaleString("vi-VN")} ₫</strong>
        </p>
        <p className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          {language === "vi" ? "Thuế TNCN đã lưu" : "Saved PIT"}:{" "}
          <strong>{Number(row.tax || 0).toLocaleString("vi-VN")} ₫</strong>
        </p>
      </div>
      <p className="mt-3 text-sm text-slate-500">
        {language === "vi"
          ? "Phiếu lương lưu số tiền khấu trừ tại thời điểm HR lập/lưu bảng lương; màn hình này không tính lại biểu thuế."
          : "The payslip keeps deductions saved when HR records payroll; this view does not recalculate tax brackets."}
      </p>
    </div>
  );
};

export default function PayrollView({
  language,
  user,
  myPermissions,
}: {
  language: "vi" | "en";
  user: any;
  myPermissions?: any;
}) {
  const [payrolls, setPayrolls] = useState<any[]>([]);
  const [evaluations, setEvaluations] = useState<any[]>([]);
  const [currentMonth, setCurrentMonth] = useState(new Date().getMonth() + 1);
  const [currentYear, setCurrentYear] = useState(new Date().getFullYear());
  const [selectedPayroll, setSelectedPayroll] = useState<any | null>(null);
  const [pendingEmailPayroll, setPendingEmailPayroll] = useState<any | null>(null);
  const [isSendingPayslip, setIsSendingPayslip] = useState(false);
  const [estimateInput, setEstimateInput] = useState({
    gross: 0,
    dependents: 0,
    allowances: 0,
    bonus: 0,
    deductions: 0,
  });

  const [selectedBranch, setSelectedBranch] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [entriesPerPage, setEntriesPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  // New state variables for evaluations/bonuses toolbar and filters
  const [evalSearchQuery, setEvalSearchQuery] = useState("");
  const [evalSelectedBranch, setEvalSelectedBranch] = useState("");
  const [evalEntriesPerPage, setEvalEntriesPerPage] = useState(10);
  const [evalCurrentPage, setEvalCurrentPage] = useState(1);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const evalFileInputRef = useRef<HTMLInputElement>(null);
  const estimate = useMemo(() => estimatePayroll(estimateInput), [estimateInput]);

  const handleExportPayslip = async (payroll: PayrollPayslipRecord) => {
    if (isVirtualPayrollRow(payroll)) return;
    try {
      const pdf = await createPayslipPdfBlob([payroll], language);
      const employeeKey = String(payroll.staff_code || payroll.user_id || "employee").replace(/[^a-zA-Z0-9_-]/g, "_");
      downloadPayslipPdf(pdf, `Payslip_${employeeKey}_${payroll.month}_${payroll.year}.pdf`);
    } catch (error) {
      console.error("Payslip PDF export failed:", error);
      alert(language === "vi" ? "Không thể xuất phiếu lương PDF. Vui lòng thử lại." : "Could not export the payslip PDF. Please try again.");
    }
  };

  const handleExportMonthlyPayslips = async () => {
    const savedPayrolls = filteredPayrolls.filter((payroll) => !isVirtualPayrollRow(payroll));
    if (!savedPayrolls.length) {
      alert(language === "vi" ? "Tháng này chưa có phiếu lương đã lưu để xuất." : "There are no saved payslips for this month to export.");
      return;
    }
    try {
      const pdf = await createPayslipPdfBlob(savedPayrolls, language);
      downloadPayslipPdf(pdf, `Payslips_${currentMonth}_${currentYear}.pdf`);
    } catch (error) {
      console.error("Batch payslip PDF export failed:", error);
      alert(language === "vi" ? "Không thể xuất các phiếu lương PDF. Vui lòng thử lại." : "Could not export the payslips PDF. Please try again.");
    }
  };

  const handleSendPayslipEmail = async () => {
    if (!pendingEmailPayroll || isVirtualPayrollRow(pendingEmailPayroll)) return;
    setIsSendingPayslip(true);
    try {
      const pdf = await createPayslipPdfBlob([pendingEmailPayroll], language);
      const bytes = new Uint8Array(await pdf.arrayBuffer());
      let binary = "";
      for (let offset = 0; offset < bytes.length; offset += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
      }
      const result = await api.req(`/api/monthly-payrolls/${pendingEmailPayroll.id}/email`, "POST", {
        pdfBase64: btoa(binary),
      });
      if (!result?.success) throw new Error(result?.error || "Email sending failed.");
      alert(language === "vi" ? "Đã gửi phiếu lương đến email đã đăng ký của nhân sự." : "Payslip sent to the employee's registered email.");
      setPendingEmailPayroll(null);
    } catch (error) {
      console.error("Payslip email failed:", error);
      alert(
        error instanceof Error
          ? error.message
          : language === "vi" ? "Không thể gửi email phiếu lương." : "Could not send the payslip email.",
      );
    } finally {
      setIsSendingPayslip(false);
    }
  };

  const handleExportExcel = () => {
    try {
      const dataToExport = filteredPayrolls.map((p) => ({
        [language === "vi" ? "Mã NV" : "Emp Code"]: p.staff_code || `NV${String(p.user_id).padStart(3, "0")}`,
        [language === "vi" ? "Tháng/Năm" : "Month/Year"]: `${p.month}/${p.year}`,
        [language === "vi" ? "Họ tên NV" : "Name"]: p.user_name || p.name,
        [language === "vi" ? "Chức vụ" : "Title"]: translateRole(p.title, language),
        [language === "vi" ? "Chi nhánh" : "Branch"]: p.branch || "",
        [language === "vi" ? "Số ngày công" : "Working days"]: p.working_days || 0,
        [language === "vi" ? "Tổng lương (Gross)" : "Gross Salary"]: p.gross || 0,
        [language === "vi" ? "Phụ cấp ăn trưa" : "Lunch Allowance"]: p.food_allowance || 0,
        [language === "vi" ? "Phụ cấp xăng xe" : "Gas Allowance"]: p.gas_allowance || 0,
        [language === "vi" ? "Phụ cấp điện thoại" : "Phone Allowance"]: p.phone_allowance || 0,
        [language === "vi" ? "Phúc lợi khác" : "Other Benefits"]: p.other_benefits || 0,
        [language === "vi" ? "Thưởng nóng" : "Bonus"]: p.bonus || 0,
        [language === "vi" ? "Vi phạm/Khấu trừ" : "Violations"]: p.violations || 0,
        [language === "vi" ? "Khấu trừ BHXH" : "Insurance"]: p.insurance || 0,
        [language === "vi" ? "Khấu trừ thuế TNCN" : "Tax"]: p.tax || 0,
        [language === "vi" ? "Tổng thu nhập" : "Total Salary"]: p.total_salary || 0,
        [language === "vi" ? "Thực nhận (Net)" : "Net Salary"]: p.net || 0,
      }));

      const worksheet = XLSX.utils.json_to_sheet(dataToExport);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, language === "vi" ? "Bảng Lương" : "Payroll");
      
      const maxLens = Object.keys(dataToExport[0] || {}).map(key => {
        let maxLen = key.length;
        dataToExport.forEach(row => {
          const val = String((row as any)[key] || "");
          if (val.length > maxLen) maxLen = val.length;
        });
        return { wch: maxLen + 3 };
      });
      worksheet["!cols"] = maxLens;

      XLSX.writeFile(workbook, `Bang_Luong_Thang_${currentMonth}_${currentYear}.xlsx`);
    } catch (error) {
      console.error("Export Excel error:", error);
      alert(language === "vi" ? "Có lỗi xảy ra khi xuất file Excel!" : "Failed to export Excel!");
    }
  };

  const handleExportCSV = () => {
    try {
      const headers = [
        language === "vi" ? "Ma NV" : "Emp Code",
        language === "vi" ? "Thang/Nam" : "Month/Year",
        language === "vi" ? "Ho ten NV" : "Name",
        language === "vi" ? "Chuc vu" : "Title",
        language === "vi" ? "Chi nhanh" : "Branch",
        language === "vi" ? "So ngay cong" : "Working days",
        language === "vi" ? "Tong luong" : "Gross Salary",
        language === "vi" ? "Thuong" : "Bonus",
        language === "vi" ? "Khau tru BHXH" : "Insurance",
        language === "vi" ? "Khau tru thue TNCN" : "Tax",
        language === "vi" ? "Thuc nhan" : "Net Salary",
      ];

      const csvRows = [headers.join(",")];

      filteredPayrolls.forEach((p) => {
        const row = [
          `"${p.staff_code || `NV${String(p.user_id).padStart(3, "0")}`}"`,
          `"${p.month}/${p.year}"`,
          `"${p.user_name || p.name}"`,
          `"${translateRole(p.title, language)}"`,
          `"${p.branch || ""}"`,
          p.working_days || 0,
          p.gross || 0,
          p.bonus || 0,
          p.insurance || 0,
          p.tax || 0,
          p.net || 0,
        ];
        csvRows.push(row.join(","));
      });

      const csvContent = "\uFEFF" + csvRows.join("\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `Bang_Luong_Thang_${currentMonth}_${currentYear}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (error) {
      console.error("Export CSV error:", error);
      alert(language === "vi" ? "Có lỗi xảy ra khi xuất file CSV!" : "Failed to export CSV!");
    }
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const allUsers: any[] = await api.req("/api/payroll/staff-directory");
      
      const reader = new FileReader();
      reader.onload = async (evt) => {
        try {
          const bstr = evt.target?.result;
          const workbook = XLSX.read(bstr, { type: "binary" });
          const firstSheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[firstSheetName];
          const rawRows = XLSX.utils.sheet_to_json(worksheet) as any[];

          if (rawRows.length === 0) {
            alert(language === "vi" ? "File không có dữ liệu!" : "File contains no data!");
            return;
          }

          let successCount = 0;
          let failCount = 0;

          for (const row of rawRows) {
            const getVal = (keys: string[]) => {
              for (const k of keys) {
                const foundKey = Object.keys(row).find(rk => rk.toLowerCase().trim() === k.toLowerCase().trim());
                if (foundKey) return row[foundKey];
              }
              return undefined;
            };

            const staffCode = String(getVal(["mã nv", "ma nv", "emp code", "mã nhân sự"]) || "").trim();
            const fullName = String(getVal(["họ tên nv", "ho ten nv", "name", "tên nv", "họ và tên"]) || "").trim();
            
            let matchedUser = allUsers.find(u => u.staff_code && u.staff_code.toLowerCase().trim() === staffCode.toLowerCase());
            if (!matchedUser && fullName) {
              matchedUser = allUsers.find(u => u.name && u.name.toLowerCase().trim() === fullName.toLowerCase());
            }

            if (!matchedUser) {
              failCount++;
              continue;
            }

            const parseNum = (keys: string[]) => {
              const val = getVal(keys);
              if (val === undefined || val === null) return 0;
              return Number(String(val).replace(/[^0-9.-]/g, "")) || 0;
            };

            const workingDays = parseNum(["số ngày công", "so ngay cong", "working days"]) || 26;
            const gross = parseNum(["tổng lương (gross)", "tong luong", "gross salary", "lương cơ bản", "luong co ban", "gross"]);
            const food = parseNum(["phụ cấp ăn trưa", "phu cap an trua", "lunch allowance", "food allowance"]);
            const gas = parseNum(["phụ cấp xăng xe", "phu cap xang xe", "gas allowance"]);
            const phone = parseNum(["phụ cấp điện thoại", "phu cap dien thoai", "phone allowance"]);
            const other = parseNum(["phúc lợi khác", "phuc loi khac", "other benefits"]);
            const violations = parseNum(["vi phạm/khấu trừ", "vi pham/khau tru", "violations", "phạt", "khấu trừ"]);
            const dependents = parseNum(["số người phụ thuộc", "so nguoi phu thuoc", "dependents"]) || 0;

            const total_salary = gross + food + gas + phone;

            await api.req("/api/monthly-payrolls", "POST", {
              user_id: matchedUser.id,
              month: currentMonth,
              year: currentYear,
              staff_code: matchedUser.staff_code || staffCode,
              title: matchedUser.title || matchedUser.role,
              branch: matchedUser.branch || "",
              working_days: workingDays,
              dependents: dependents,
              gross: gross,
              food_allowance: food,
              gas_allowance: gas,
              phone_allowance: phone,
              other_benefits: other,
              violations: violations,
              total_salary: total_salary
            });

            successCount++;
          }

          loadData();

          if (successCount > 0) {
            alert(
              language === "vi"
                ? `Nhập thành công ${successCount} nhân sự! ${failCount > 0 ? `(Thất bại ${failCount} dòng không khớp nhân sự)` : ""}`
                : `Successfully imported ${successCount} entries! ${failCount > 0 ? `(Failed ${failCount} rows due to unmatched employee)` : ""}`
            );
          } else {
            alert(
              language === "vi"
                ? "Không nhập được nhân sự nào! Vui lòng kiểm tra lại cột Họ tên hoặc Mã NV."
                : "No entries imported! Please verify Employee Name or Emp Code columns."
            );
          }
        } catch (err) {
          console.error(err);
          alert(language === "vi" ? "Lỗi xử lý nội dung file!" : "Error processing file contents!");
        }
      };

      reader.readAsBinaryString(file);
    } catch (err) {
      console.error(err);
      alert(language === "vi" ? "Lỗi đọc file!" : "Error reading file!");
    } finally {
      e.target.value = "";
    }
  };

  const handleImportEvalExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const allUsers: any[] = await api.req("/api/payroll/staff-directory");
      
      const reader = new FileReader();
      reader.onload = async (evt) => {
        try {
          const bstr = evt.target?.result;
          const workbook = XLSX.read(bstr, { type: "binary" });
          const firstSheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[firstSheetName];
          const rawRows = XLSX.utils.sheet_to_json(worksheet) as any[];

          if (rawRows.length === 0) {
            alert(language === "vi" ? "File không có dữ liệu!" : "File contains no data!");
            return;
          }

          let successCount = 0;
          let failCount = 0;

          for (const row of rawRows) {
            const getVal = (keys: string[]) => {
              for (const k of keys) {
                const foundKey = Object.keys(row).find(rk => rk.toLowerCase().trim() === k.toLowerCase().trim());
                if (foundKey) return row[foundKey];
              }
              return undefined;
            };

            const staffCode = String(getVal(["mã ns", "ma ns", "emp code", "mã nv", "ma nv", "mã nhân sự"]) || "").trim();
            const fullName = String(getVal(["tên nhân sự", "ten nhan su", "employee name", "họ tên nv", "ho ten nv", "name", "tên nv", "họ và tên"]) || "").trim();
            
            let matchedUser = allUsers.find(u => u.staff_code && u.staff_code.toLowerCase().trim() === staffCode.toLowerCase());
            if (!matchedUser && fullName) {
              matchedUser = allUsers.find(u => u.name && u.name.toLowerCase().trim() === fullName.toLowerCase());
            }

            if (!matchedUser) {
              failCount++;
              continue;
            }

            const rating = String(getVal(["xếp loại", "xep loai", "rating"]) || "A").trim();
            
            const parseNum = (keys: string[]) => {
              const val = getVal(keys);
              if (val === undefined || val === null) return 0;
              return Number(String(val).replace(/[^0-9.-]/g, "")) || 0;
            };

            const bonusAmount = parseNum(["mức thưởng", "muc thuong", "bonus amount", "bonus"]);
            const notes = String(getVal(["ghi chú/đánh giá", "ghi chu/danh gia", "notes/evaluations", "ghi chú", "notes"]) || "").trim();

            await api.req("/api/evaluations", "POST", {
              user_id: matchedUser.id,
              month: currentMonth,
              year: currentYear,
              rating: rating,
              bonus_amount: bonusAmount,
              notes: notes,
              target_type: "personnel"
            });

            successCount++;
          }

          loadData();

          if (successCount > 0) {
            alert(
              language === "vi"
                ? `Nhập thành công ${successCount} đánh giá/thưởng! ${failCount > 0 ? `(Thất bại ${failCount} dòng không khớp nhân sự)` : ""}`
                : `Successfully imported ${successCount} evaluations! ${failCount > 0 ? `(Failed ${failCount} rows due to unmatched employee)` : ""}`
            );
          } else {
            alert(
              language === "vi"
                ? "Không nhập được dòng nào! Vui lòng kiểm tra lại cột Họ tên hoặc Mã NS."
                : "No entries imported! Please verify Employee Name or Emp Code columns."
            );
          }
        } catch (err) {
          console.error(err);
          alert(language === "vi" ? "Lỗi xử lý nội dung file!" : "Error processing file contents!");
        }
      };

      reader.readAsBinaryString(file);
    } catch (err) {
      console.error(err);
      alert(language === "vi" ? "Lỗi đọc file!" : "Error reading file!");
    } finally {
      e.target.value = "";
    }
  };

  const handleExportEvalExcel = () => {
    try {
      const dataToExport = filteredEvaluations.map((row, i) => ({
        [language === "vi" ? "STT" : "No."]: i + 1,
        [language === "vi" ? "Mã NS" : "Emp Code"]: row.staff_code || `NV${String(row.user_id).padStart(3, "0")}`,
        [language === "vi" ? "Họ tên NV" : "Name"]: row.user_name || row.name || `Nhân sự ${row.user_id}`,
        [language === "vi" ? "Chức vụ" : "Title"]: translateRole(row.title, language),
        [language === "vi" ? "Chi nhánh" : "Branch"]: row.branch || "Trụ sở chính",
        [language === "vi" ? "Tháng/Năm" : "Month/Year"]: `${row.month}/${row.year}`,
        [language === "vi" ? "Xếp loại" : "Rating"]: row.rating,
        [language === "vi" ? "Mức thưởng" : "Bonus Amount"]: row.bonus_amount || 0,
        [language === "vi" ? "Ghi chú" : "Notes"]: row.notes || "",
      }));

      const worksheet = XLSX.utils.json_to_sheet(dataToExport);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, language === "vi" ? "Thưởng Đánh Giá" : "Evaluations");
      
      const maxLens = Object.keys(dataToExport[0] || {}).map(key => {
        let maxLen = key.length;
        dataToExport.forEach(row => {
          const val = String((row as any)[key] || "");
          if (val.length > maxLen) maxLen = val.length;
        });
        return { wch: maxLen + 3 };
      });
      worksheet["!cols"] = maxLens;

      XLSX.writeFile(workbook, `Thuong_Danh_Gia_Thang_${currentMonth}_${currentYear}.xlsx`);
    } catch (error) {
      console.error("Export Excel error:", error);
      alert(language === "vi" ? "Có lỗi xảy ra khi xuất file Excel!" : "Failed to export Excel!");
    }
  };

  const handleExportEvalCSV = () => {
    try {
      const headers = [
        language === "vi" ? "STT" : "No.",
        language === "vi" ? "Ma NS" : "Emp Code",
        language === "vi" ? "Ho ten NV" : "Name",
        language === "vi" ? "Chuc vu" : "Title",
        language === "vi" ? "Chi nhanh" : "Branch",
        language === "vi" ? "Thang/Nam" : "Month/Year",
        language === "vi" ? "Xep loai" : "Rating",
        language === "vi" ? "Muc thuong" : "Bonus Amount",
        language === "vi" ? "Ghi chu" : "Notes"
      ];

      const csvRows = [headers.join(",")];

      filteredEvaluations.forEach((row, i) => {
        const csvRow = [
          i + 1,
          `"${row.staff_code || `NV${String(row.user_id).padStart(3, "0")}`}"`,
          `"${row.user_name || row.name || `Nhan su ${row.user_id}`}"`,
          `"${translateRole(row.title, language)}"`,
          `"${row.branch || "Tru so chinh"}"`,
          `"${row.month}/${row.year}"`,
          `"${row.rating}"`,
          row.bonus_amount || 0,
          `"${(row.notes || "").replace(/"/g, '""')}"`
        ];
        csvRows.push(csvRow.join(","));
      });

      const csvContent = "\uFEFF" + csvRows.join("\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `Thuong_Danh_Gia_Thang_${currentMonth}_${currentYear}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (error) {
      console.error("Export CSV error:", error);
      alert(language === "vi" ? "Có lỗi xảy ra khi xuất file CSV!" : "Failed to export CSV!");
    }
  };

  // Extract unique branches dynamically from payroll data
  const uniqueBranches = useMemo(() => {
    const fromData = payrolls
      .filter((p) => !isAdminAccount({ name: p.user_name || p.name, username: p.username, role: p.role, title: p.title }))
      .map((p) => p.branch)
      .filter(Boolean);
    const standard = ["Trụ sở chính", "Hà Nội", "TP. Hồ Chí Minh", "Đà Nẵng"];
    return Array.from(new Set([...fromData, ...standard]));
  }, [payrolls]);

  // Filter payroll rows
  const filteredPayrolls = useMemo(() => {
    const filtered = payrolls.filter((p) => {
      if (isAdminAccount({
        id: p.user_id,
        name: p.user_name || p.name,
        username: p.username,
        email: p.email,
        role: p.role,
        title: p.title,
      })) return false;
      if (selectedBranch && p.branch !== selectedBranch) return false;
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        const code = (p.staff_code || "").toLowerCase();
        const name = (p.user_name || p.name || "").toLowerCase();
        const title = (p.title || "").toLowerCase();
        if (!code.includes(query) && !name.includes(query) && !title.includes(query)) {
          return false;
        }
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      const numA = Number((a.staff_code || "").match(/\d+$/)?.[0] || 999);
      const numB = Number((b.staff_code || "").match(/\d+$/)?.[0] || 999);
      return numA - numB;
    });
  }, [payrolls, selectedBranch, searchQuery]);

  // Paginated payroll rows
  const paginatedPayrolls = useMemo(() => {
    const startIndex = (currentPage - 1) * entriesPerPage;
    return filteredPayrolls.slice(startIndex, startIndex + entriesPerPage);
  }, [filteredPayrolls, currentPage, entriesPerPage]);

  const totalPages = Math.ceil(filteredPayrolls.length / entriesPerPage) || 1;

  // Reset page on filter/search change
  useEffect(() => {
    setCurrentPage(1);
  }, [selectedBranch, searchQuery, entriesPerPage]);

  const filteredEvaluations = useMemo(() => {
    return evaluations.filter((row) => {
      if (isAdminAccount({
        id: row.user_id,
        name: row.user_name || row.name,
        username: row.username,
        email: row.email,
        role: row.role,
        title: row.title,
      })) return false;
      if (evalSelectedBranch && row.branch !== evalSelectedBranch) return false;
      if (evalSearchQuery) {
        const query = evalSearchQuery.toLowerCase().trim();
        const code = (row.staff_code || "").toLowerCase();
        const name = (row.user_name || row.name || "").toLowerCase();
        const title = (row.title || "").toLowerCase();
        const rating = (row.rating || "").toLowerCase();
        const notes = (row.notes || "").toLowerCase();
        if (
          !code.includes(query) &&
          !name.includes(query) &&
          !title.includes(query) &&
          !rating.includes(query) &&
          !notes.includes(query)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [evaluations, evalSelectedBranch, evalSearchQuery]);

  const paginatedEvaluations = useMemo(() => {
    const startIndex = (evalCurrentPage - 1) * evalEntriesPerPage;
    return filteredEvaluations.slice(startIndex, startIndex + evalEntriesPerPage);
  }, [filteredEvaluations, evalCurrentPage, evalEntriesPerPage]);

  const evalTotalPages = Math.ceil(filteredEvaluations.length / evalEntriesPerPage) || 1;

  useEffect(() => {
    setEvalCurrentPage(1);
  }, [evalSelectedBranch, evalSearchQuery, evalEntriesPerPage]);

  const loadData = () => {
    api
      .req(`/api/monthly-payrolls?month=${currentMonth}&year=${currentYear}`)
      .then((data) => {
        if (!data || data.length === 0) {
          setPayrolls([]);
        } else {
          setPayrolls(data);
        }
      })
      .catch(console.error);
    api
      .req(`/api/evaluations?month=${currentMonth}&year=${currentYear}`)
      .then((data) => {
        if (!data || data.length === 0) {
          setEvaluations([]);
        } else {
          setEvaluations(data);
        }
      })
      .catch(console.error);
  };

  useEffect(() => {
    loadData();
  }, [currentMonth, currentYear, user?.id]);

  const payrollOverview = useMemo(
    () => getPayrollOverview(payrolls, evaluations),
    [payrolls, evaluations],
  );
  const chartData = myPermissions?.manageFinance
    ? payrollOverview.chartData
    : [];

  const currentSalary = myPermissions?.manageFinance
    ? payrollOverview.highestSalary
    : (payrollOverview.recordedPayrolls.find((p) => p.user_id === user?.id)?.net ??
      (user?.salary ? Number(String(user.salary).replace(/[^0-9]/g, '')) : null) ??
      (payrollOverview.recordedPayrolls.length > 0
        ? payrollOverview.recordedPayrolls[0].net
        : null));

  const currentBonus = myPermissions?.manageFinance
    ? payrollOverview.highestBonus
    : (payrollOverview.recordedEvaluations.find((e) => e.user_id === user?.id)?.bonus_amount ??
      (payrollOverview.recordedEvaluations.length > 0
        ? payrollOverview.recordedEvaluations[0].bonus_amount
        : null));

  const titleText = myPermissions?.manageFinance
    ? language === "vi"
      ? "Tổng quan Lương & Thưởng"
      : "Payroll & Bonus Overview"
    : language === "vi"
      ? "Bảng lương của tôi"
      : "My Payroll";

  const salaryLabel = myPermissions?.manageFinance
    ? language === "vi"
      ? "LƯƠNG CAO NHẤT"
      : "HIGHEST SALARY"
    : language === "vi"
      ? "LƯƠNG"
      : "SALARY";

  const bonusLabel = myPermissions?.manageFinance
    ? language === "vi"
      ? "THƯỞNG CAO NHẤT"
      : "HIGHEST BONUS"
    : language === "vi"
      ? "THƯỞNG"
      : "BONUS";

  return (
    <div className="space-y-6 relative">
      <div>
        <h2 className="text-xl font-bold text-slate-800 mb-4">
          {titleText}
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 p-6 rounded-2xl shadow-sm relative overflow-hidden text-slate-800 flex items-center justify-between hover:border-slate-300 transition-all duration-300">
            <div className="relative z-10">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-widest mb-2 flex items-center gap-2">
                <DollarSign size={16} className="text-emerald-500" />
                {salaryLabel}
              </p>
              <p className="text-3xl font-bold tracking-tight text-slate-900 font-mono">
                {currentSalary != null
                  ? `${Number(currentSalary).toLocaleString("vi-VN")} ₫`
                  : language === "vi"
                    ? "Chưa cập nhật"
                    : "Not updated"}
              </p>
            </div>
            <div className="relative z-10 w-12 h-12 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center shrink-0 border border-emerald-100 shadow-sm">
              <DollarSign size={24} />
            </div>
          </div>

          <div className="bg-white border border-slate-200 p-6 rounded-2xl shadow-sm relative overflow-hidden text-slate-800 flex items-center justify-between hover:border-slate-300 transition-all duration-300">
            <div className="relative z-10">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-widest mb-2 flex items-center gap-2">
                <Award size={16} className="text-amber-500" />
                {bonusLabel}
              </p>
              <p className="text-3xl font-bold tracking-tight text-slate-900 font-mono">
                {currentBonus != null
                  ? `${Number(currentBonus).toLocaleString("vi-VN")} ₫`
                  : language === "vi"
                    ? "Chưa cập nhật"
                    : "Not updated"}
              </p>
            </div>
            <div className="relative z-10 w-12 h-12 bg-amber-50 text-amber-600 rounded-full flex items-center justify-center shrink-0 border border-amber-100 shadow-sm">
              <Award size={24} />
            </div>
          </div>
        </div>
      </div>

      {myPermissions?.manageFinance && chartData.length > 0 && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200">
          <div className="p-6 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center">
                <BarChart3 size={18} />
              </div>
              {language === "vi"
                ? "Biểu đồ Lương & Thưởng (Top 10)"
                : "Payroll & Bonus Chart (Top 10)"}
            </h3>
          </div>
          <div className="p-6 h-[400px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 20, right: 30, left: 20, bottom: 5 }}
                barSize={40}
              >
                <defs>
                  <linearGradient id="colorSalary" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.9} />
                    <stop offset="95%" stopColor="#34d399" stopOpacity={0.4} />
                  </linearGradient>
                  <linearGradient id="colorBonus" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.9} />
                    <stop offset="95%" stopColor="#fbbf24" stopOpacity={0.4} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#e2e8f0"
                  opacity={0.5}
                />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#64748b", fontSize: 12, fontWeight: 500 }}
                  dy={10}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#64748b", fontSize: 12, fontWeight: 500 }}
                  tickFormatter={(value) => `${(value / 1000000).toFixed(0)}M`}
                  dx={-10}
                />
                <Tooltip
                  cursor={{ fill: "#f8fafc", opacity: 0.6 }}
                  contentStyle={{
                    borderRadius: "12px",
                    border: "none",
                    boxShadow:
                      "0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)",
                    backgroundColor: "rgba(255, 255, 255, 0.95)",
                    backdropFilter: "blur(4px)",
                  }}
                  itemStyle={{
                    fontWeight: 600,
                  }}
                  formatter={
                    ((value: number) => {
                      const v = value.toLocaleString("vi-VN");
                      return `${v} ₫`;
                    }) as any
                  }
                />
                <Legend
                  iconType="circle"
                  wrapperStyle={{ paddingTop: "20px" }}
                  formatter={(value) => <span className="text-slate-600 font-medium ml-1">{value}</span>}
                />
                <Bar
                  dataKey="salary"
                  name={language === "vi" ? "Lương" : "Salary"}
                  fill="url(#colorSalary)"
                  radius={[6, 6, 0, 0]}
                  animationDuration={1500}
                />
                <Bar
                  dataKey="bonus"
                  name={language === "vi" ? "Thưởng" : "Bonus"}
                  fill="url(#colorBonus)"
                  radius={[6, 6, 0, 0]}
                  animationDuration={1500}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Date Filter & Search Tools */}
      <div className="bg-white p-4 rounded-lg shadow-sm border border-slate-100 flex flex-wrap items-center gap-4 justify-between">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-slate-700">
            {language === "vi" ? "Xem" : "Show"}
          </span>
          <select 
            value={entriesPerPage}
            onChange={(e) => setEntriesPerPage(Number(e.target.value))}
            className="border border-slate-200 rounded-lg text-sm bg-white px-2 py-1 outline-none focus:border-blue-400"
          >
            <option value="10">10</option>
            <option value="20">20</option>
            <option value="50">50</option>
          </select>
          <span className="text-sm font-medium text-slate-700">
            {language === "vi" ? "mục" : "entries"}
          </span>
        </div>

        <div className="flex items-center flex-wrap gap-x-6 gap-y-2">
          {/* Action buttons (Import/Export) */}
          <div className="flex items-center gap-2 border-r border-slate-200 pr-4 mr-2">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleImportExcel}
              accept=".xlsx, .xls, .csv"
              className="hidden"
            />
            {myPermissions?.manageFinance && (
              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded-lg text-xs font-semibold transition-all duration-200 active:scale-95"
                title={language === "vi" ? "Nhập dữ liệu bảng lương từ file Excel/CSV" : "Import payroll data from Excel/CSV file"}
              >
                <Upload size={14} />
                {language === "vi" ? "Nhập Excel/CSV" : "Import Excel/CSV"}
              </button>
            )}
            <button
              onClick={handleExportExcel}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 rounded-lg text-xs font-semibold transition-all duration-200 active:scale-95"
              title={language === "vi" ? "Tải xuống bảng lương định dạng Excel (.xlsx)" : "Download payroll as Excel (.xlsx)"}
            >
              <FileSpreadsheet size={14} />
              {language === "vi" ? "Xuất Excel" : "Export Excel"}
            </button>
            <button
              onClick={handleExportCSV}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-semibold transition-all duration-200 active:scale-95"
              title={language === "vi" ? "Tải xuống bảng lương định dạng CSV (.csv)" : "Download payroll as CSV (.csv)"}
            >
              <FileText size={14} />
              {language === "vi" ? "Xuất CSV" : "Export CSV"}
            </button>
            <button
              onClick={handleExportMonthlyPayslips}
              disabled={filteredPayrolls.every((payroll) => isVirtualPayrollRow(payroll))}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 rounded-lg text-xs font-semibold transition-all duration-200 active:scale-95 disabled:opacity-50 disabled:pointer-events-none"
              title={language === "vi" ? "Xuất PDF từng phiếu lương đã lưu trong tháng, theo bộ lọc hiện tại" : "Export saved monthly payslips as a PDF, using the current filters"}
            >
              <Download size={14} />
              {language === "vi" ? "Xuất phiếu PDF" : "Export payslips PDF"}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-slate-700">
              {language === "vi" ? "Tháng" : "Month"}
            </span>
            <input
              type="month"
              value={`${currentYear}-${currentMonth.toString().padStart(2, "0")}`}
              onChange={(e) => {
                const [y, m] = e.target.value.split("-");
                if (y && m) {
                  setCurrentYear(Number(y));
                  setCurrentMonth(Number(m));
                }
              }}
              className="border border-slate-200 rounded-lg text-sm bg-white px-3 py-1 outline-none focus:border-blue-400 h-[34px]"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-slate-700">
              {language === "vi" ? "Chi nhánh" : "Branch"}
            </span>
            <select 
              value={selectedBranch}
              onChange={(e) => setSelectedBranch(e.target.value)}
              className="border border-slate-200 rounded-lg text-sm bg-white px-3 py-1 outline-none focus:border-blue-400 h-[34px] min-w-[180px]"
            >
              <option value="">
                {language === "vi" ? "Chọn chi nhánh" : "Select branch"}
              </option>
              {uniqueBranches.map((branch) => (
                <option key={branch} value={branch}>
                  {branch}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-slate-700">
              {language === "vi" ? "Tìm:" : "Search:"}
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={language === "vi" ? "Mã, tên, chức vụ..." : "Code, name, title..."}
              className="border border-slate-200 rounded-lg text-sm bg-white px-3 py-1 outline-none focus:border-blue-400 h-[34px] w-48"
            />
          </div>
        </div>
      </div>

      <div className="bg-white shadow-sm border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto custom-scrollbar touch-pan-x">
          <table className="w-full min-w-max text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[14px] font-bold text-slate-700">
                <th className="px-3 py-3 border-r border-slate-200 whitespace-nowrap text-left">
                  {language === "vi" ? "Mã NV" : "Emp Code"}
                </th>
                <th className="px-3 py-3 border-r border-slate-200 whitespace-nowrap text-left">
                  {language === "vi" ? "Tháng" : "Month"}
                </th>
                <th className="px-3 py-3 border-r border-slate-200 whitespace-nowrap text-left">
                  {language === "vi" ? "Tên NV" : "Name"}
                </th>
                <th className="px-3 py-3 border-r border-slate-200 whitespace-nowrap text-left">
                  {language === "vi" ? "Chức vụ" : "Title"}
                </th>
                <th className="px-3 py-3 border-r border-slate-200 whitespace-nowrap text-left">
                  {language === "vi" ? "Chi nhánh" : "Branch"}
                </th>
                <th className="px-3 py-3 border-r border-slate-200 whitespace-nowrap text-left">
                  {language === "vi" ? "Số ngày công" : "Working days"}
                </th>
                <th className="px-3 py-3 border-r border-slate-200 whitespace-nowrap text-left">
                  {language === "vi" ? "Tổng lương" : "Total Salary"}
                </th>
                <th className="px-3 py-3 border-r border-slate-200 whitespace-nowrap text-left">
                  {language === "vi" ? "Thưởng" : "Bonus"}
                </th>
                <th className="px-3 py-3 border-r border-slate-200 whitespace-nowrap text-left">
                  {language === "vi" ? "BHXH" : "Insurance"}
                </th>
                <th className="px-3 py-3 border-r border-slate-200 whitespace-nowrap text-left">
                  {language === "vi" ? "Thuế TNCN" : "Tax"}
                </th>
                <th className="px-3 py-3 whitespace-nowrap text-left">
                  {language === "vi" ? "Thực nhận" : "Net Salary"}
                </th>
                <th className="px-3 py-3 whitespace-nowrap text-left">
                  {language === "vi" ? "Thao tác" : "Actions"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {paginatedPayrolls.length === 0 ? (
                <tr>
                  <td colSpan={12} className="px-3 py-8 text-left text-slate-500">
                    {language === "vi" ? "Không tìm thấy dữ liệu phù hợp" : "No matching payroll records found"}
                  </td>
                </tr>
              ) : (
                paginatedPayrolls.map((payroll: any) => {
                  const isVirtual = isVirtualPayrollRow(payroll);
                  return (
                  <tr key={payroll.id} className="hover:bg-slate-50 transition-all duration-300">
                    <td className="px-3 py-3 border-r border-slate-200 text-left font-mono text-slate-600">
                      {payroll.staff_code || `NV${String(payroll.user_id).padStart(3, "0")}`}
                    </td>
                    <td className="px-3 py-3 border-r border-slate-200 text-left text-slate-800">
                      {payroll.month}/{payroll.year}
                    </td>
                    <td className="px-3 py-3 border-r border-slate-200 font-bold text-slate-800 text-left">
                      <div>{payroll.user_name || payroll.name}</div>
                      {isVirtual && (
                        <div className="mt-1 text-xs font-medium text-slate-400">
                          {language === "vi" ? "Chưa lập bảng lương" : "Not recorded"}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 border-r border-slate-200 text-slate-600 text-left">
                      {translateRole(payroll.title, language)}
                    </td>
                    <td className="px-3 py-3 border-r border-slate-200 text-slate-600 text-left">
                      {payroll.branch}
                    </td>
                    <td className="px-3 py-3 border-r border-slate-200 text-left text-slate-600">
                      {isVirtual ? "—" : payroll.working_days}
                    </td>
                    <td className="px-3 py-3 border-r border-slate-200 text-left font-mono text-[var(--color-primary)] font-medium">
                      {isVirtual ? "—" : payroll.gross?.toLocaleString()}
                    </td>
                    <td className="px-3 py-3 border-r border-slate-200 text-left font-mono text-emerald-600 font-medium">
                      {isVirtual ? "—" : payroll.bonus?.toLocaleString()}
                    </td>
                    <td className="px-3 py-3 border-r border-slate-200 text-left font-mono text-rose-500 font-medium">
                      {isVirtual ? "—" : `-${payroll.insurance?.toLocaleString()}`}
                    </td>
                    <td className="px-3 py-3 border-r border-slate-200 text-left font-mono text-rose-600 font-medium">
                      {isVirtual ? "—" : `-${payroll.tax?.toLocaleString()}`}
                    </td>
                    <td className="px-3 py-3 text-left font-mono text-indigo-700 font-bold">
                      {isVirtual ? "—" : payroll.net?.toLocaleString()}
                    </td>
                    <td className="px-3 py-3 text-left">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSelectedPayroll(payroll)}
                          className="rounded-md p-2 text-slate-600 hover:bg-slate-100"
                          aria-label={language === "vi" ? `Chi tiết phiếu lương ${payroll.user_name || ""}` : `Payslip details for ${payroll.user_name || ""}`}
                          title={language === "vi" ? "Xem chi tiết" : "View details"}
                        >
                          <FileText size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleExportPayslip(payroll)}
                          disabled={isVirtual}
                          className="rounded-md p-2 text-indigo-700 hover:bg-indigo-50 disabled:opacity-40 disabled:pointer-events-none"
                          aria-label={language === "vi" ? `Tải PDF phiếu lương ${payroll.user_name || ""}` : `Download payslip PDF for ${payroll.user_name || ""}`}
                          title={isVirtual
                            ? (language === "vi" ? "Chỉ xuất được phiếu lương đã lưu" : "Only saved payslips can be exported")
                            : (language === "vi" ? "Tải phiếu lương PDF" : "Download payslip PDF")}
                        >
                          <Download size={16} />
                        </button>
                        {myPermissions?.manageFinance && (
                          <button
                            type="button"
                            onClick={() => setPendingEmailPayroll(payroll)}
                            disabled={isVirtual || !payroll.user_email}
                            className="rounded-md p-2 text-emerald-700 hover:bg-emerald-50 disabled:opacity-40 disabled:pointer-events-none"
                            aria-label={language === "vi" ? `Gửi phiếu lương cho ${payroll.user_name || ""}` : `Email payslip to ${payroll.user_name || ""}`}
                            title={!payroll.user_email
                              ? (language === "vi" ? "Nhân sự chưa có email trong hồ sơ" : "Employee has no email on file")
                              : (language === "vi" ? "Gửi thủ công qua email" : "Manually send by email")}
                          >
                            <Mail size={16} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="p-4 flex justify-between items-center text-[13px] text-slate-600 border-t border-slate-200">
          <span>
            {language === "vi"
              ? `Đang xem ${filteredPayrolls.length > 0 ? (currentPage - 1) * entriesPerPage + 1 : 0} đến ${Math.min(currentPage * entriesPerPage, filteredPayrolls.length)} trong tổng số ${filteredPayrolls.length} mục`
              : `Showing ${filteredPayrolls.length > 0 ? (currentPage - 1) * entriesPerPage + 1 : 0} to ${Math.min(currentPage * entriesPerPage, filteredPayrolls.length)} of ${filteredPayrolls.length} entries`}
          </span>
          <div className="flex items-center border border-slate-300 rounded-lg overflow-hidden">
            <button 
              disabled={currentPage === 1}
              onClick={() => setCurrentPage(p => Math.max(p - 1, 1))}
              className="px-3 py-1.5 text-slate-600 transition-all duration-300 hover:bg-slate-100 border-r border-slate-300 active:scale-95 disabled:opacity-50 disabled:pointer-events-none"
            >
              {language === "vi" ? "Trước" : "Prev"}
            </button>
            <span className="px-3 py-1.5 bg-slate-50 text-slate-800 font-medium font-mono border-r border-slate-300">
              {currentPage} / {totalPages}
            </span>
            <button 
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage(p => Math.min(p + 1, totalPages))}
              className="px-3 py-1.5 text-slate-600 transition-all duration-300 hover:bg-slate-100 active:scale-95 disabled:opacity-50 disabled:pointer-events-none"
            >
              {language === "vi" ? "Tiếp" : "Next"}
            </button>
          </div>
        </div>
      </div>

      <section className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-2 flex items-center gap-2 text-lg font-bold text-slate-800">
            <Calculator size={19} className="text-indigo-600" />
            {language === "vi" ? "Ước tính Gross–Net / thuế TNCN" : "Gross–Net / PIT estimator"}
          </h3>
          <p className="mb-4 text-sm text-amber-800">
            {language === "vi"
              ? "Chỉ để tham khảo, sử dụng cùng các giả định hiện có của hệ thống; không lưu vào bảng lương và không thay thế tư vấn hoặc quy định thuế chính thức."
              : "For reference only, reuses the system's current assumptions, does not update payroll records, and is not official tax or legal advice."}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {([
              ["gross", language === "vi" ? "Lương Gross (₫)" : "Gross salary (₫)"],
              ["dependents", language === "vi" ? "Người phụ thuộc" : "Dependents"],
              ["allowances", language === "vi" ? "Phụ cấp (₫)" : "Allowances (₫)"],
              ["bonus", language === "vi" ? "Thưởng (₫)" : "Bonus (₫)"],
              ["deductions", language === "vi" ? "Khấu trừ khác (₫)" : "Other deductions (₫)"],
            ] as const).map(([field, label]) => (
              <label key={field} className="text-sm font-medium text-slate-700">
                {label}
                <input
                  type="number"
                  min="0"
                  step={field === "dependents" ? "1" : "1000"}
                  value={estimateInput[field]}
                  onChange={(event) => setEstimateInput((current) => ({
                    ...current,
                    [field]: Math.max(0, Number(event.target.value) || 0),
                  }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </label>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <div className="rounded-lg bg-rose-50 p-3 text-rose-800">
              {language === "vi" ? "Bảo hiểm ước tính" : "Estimated insurance"}<br />
              <strong>{estimate.insurance.toLocaleString("vi-VN")} ₫</strong>
            </div>
            <div className="rounded-lg bg-amber-50 p-3 text-amber-800">
              {language === "vi" ? "Thuế TNCN ước tính" : "Estimated PIT"}<br />
              <strong>{estimate.tax.toLocaleString("vi-VN")} ₫</strong>
            </div>
            <div className="rounded-lg bg-indigo-50 p-3 text-indigo-800">
              {language === "vi" ? "Thực nhận ước tính" : "Estimated net pay"}<br />
              <strong>{estimate.net.toLocaleString("vi-VN")} ₫</strong>
            </div>
          </div>
        </div>

        <details className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-lg font-bold text-slate-800">
            <BookOpen size={19} className="text-indigo-600" />
            {language === "vi" ? "Danh mục tham khảo HR & bảng lương" : "HR & payroll reference catalog"}
          </summary>
          <p className="my-3 text-sm text-slate-600">
            {language === "vi"
              ? "Chỉ lưu liên kết và mô tả tham khảo; không nhập mã nguồn bên ngoài vào ứng dụng. Luôn kiểm tra giấy phép, bảo mật, khả năng bảo trì và quy định địa phương trước khi triển khai."
              : "Links and notes only; no third-party source code is bundled. Review licenses, security, maintenance, and local regulations before adopting a project."}
          </p>
          <ul className="space-y-3">
            {payrollResources.map((resource) => (
              <li key={resource.url} className="rounded-lg border border-slate-100 p-3">
                <a
                  href={resource.url}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-blue-700 hover:underline"
                >
                  {resource.name}
                </a>
                <div className="text-xs font-medium text-slate-500">
                  {language === "vi" ? resource.typeVi : resource.typeEn}
                </div>
                <p className="mt-1 text-sm text-slate-600">
                  {language === "vi" ? resource.noteVi : resource.noteEn}
                </p>
              </li>
            ))}
          </ul>
        </details>
      </section>

      {/* Evaluations/Bonuses Toolbar */}
      <div className="bg-white p-4 rounded-lg shadow-sm border border-slate-100 flex flex-wrap items-center gap-4 justify-between">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-slate-700">
            {language === "vi" ? "Xem" : "Show"}
          </span>
          <select 
            value={evalEntriesPerPage}
            onChange={(e) => setEvalEntriesPerPage(Number(e.target.value))}
            className="border border-slate-200 rounded-lg text-sm bg-white px-2 py-1 outline-none focus:border-blue-400"
          >
            <option value="10">10</option>
            <option value="20">20</option>
            <option value="50">50</option>
          </select>
          <span className="text-sm font-medium text-slate-700">
            {language === "vi" ? "mục" : "entries"}
          </span>
        </div>

        <div className="flex items-center flex-wrap gap-x-6 gap-y-2">
          {/* Action buttons (Import/Export) */}
          <div className="flex items-center gap-2 border-r border-slate-200 pr-4 mr-2">
            <input
              type="file"
              ref={evalFileInputRef}
              onChange={handleImportEvalExcel}
              accept=".xlsx, .xls, .csv"
              className="hidden"
            />
            {myPermissions?.manageFinance && (
              <button
                onClick={() => evalFileInputRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded-lg text-xs font-semibold transition-all duration-200 active:scale-95"
                title={language === "vi" ? "Nhập dữ liệu thưởng từ file Excel/CSV" : "Import evaluations data from Excel/CSV file"}
              >
                <Upload size={14} />
                {language === "vi" ? "Nhập Excel/CSV" : "Import Excel/CSV"}
              </button>
            )}
            <button
              onClick={handleExportEvalExcel}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 rounded-lg text-xs font-semibold transition-all duration-200 active:scale-95"
              title={language === "vi" ? "Tải xuống thưởng định dạng Excel (.xlsx)" : "Download evaluations as Excel (.xlsx)"}
            >
              <FileSpreadsheet size={14} />
              {language === "vi" ? "Xuất Excel" : "Export Excel"}
            </button>
            <button
              onClick={handleExportEvalCSV}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-semibold transition-all duration-200 active:scale-95"
              title={language === "vi" ? "Tải xuống thưởng định dạng CSV (.csv)" : "Download evaluations as CSV (.csv)"}
            >
              <FileText size={14} />
              {language === "vi" ? "Xuất CSV" : "Export CSV"}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-slate-700">
              {language === "vi" ? "Tháng" : "Month"}
            </span>
            <input
              type="month"
              value={`${currentYear}-${currentMonth.toString().padStart(2, "0")}`}
              onChange={(e) => {
                const [y, m] = e.target.value.split("-");
                if (y && m) {
                  setCurrentYear(Number(y));
                  setCurrentMonth(Number(m));
                }
              }}
              className="border border-slate-200 rounded-lg text-sm bg-white px-3 py-1 outline-none focus:border-blue-400 h-[34px]"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-slate-700">
              {language === "vi" ? "Chi nhánh" : "Branch"}
            </span>
            <select 
              value={evalSelectedBranch}
              onChange={(e) => setEvalSelectedBranch(e.target.value)}
              className="border border-slate-200 rounded-lg text-sm bg-white px-3 py-1 outline-none focus:border-blue-400 h-[34px] min-w-[180px]"
            >
              <option value="">
                {language === "vi" ? "Chọn chi nhánh" : "Select branch"}
              </option>
              {uniqueBranches.map((branch) => (
                <option key={branch} value={branch}>
                  {branch}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-slate-700">
              {language === "vi" ? "Tìm:" : "Search:"}
            </span>
            <input
              type="text"
              value={evalSearchQuery}
              onChange={(e) => setEvalSearchQuery(e.target.value)}
              placeholder={language === "vi" ? "Mã, tên, xếp loại..." : "Code, name, rating..."}
              className="border border-slate-200 rounded-lg text-sm bg-white px-3 py-1 outline-none focus:border-blue-400 h-[34px] w-48"
            />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-6 border-b border-slate-200">
          <h3 className="font-bold text-slate-800 text-xl">
            {language === "vi" ? "Thưởng/Đánh giá tháng" : "Bonuses for Month"}{" "}
            {currentMonth}
          </h3>
        </div>
        <div className="overflow-x-auto custom-scrollbar touch-pan-x">
          <table className="w-full min-w-max text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[13px] uppercase tracking-wider text-slate-500 font-bold">
                <th className="px-4 py-4 w-12 text-left">STT</th>
                <th className="px-4 py-4 text-left">
                  {language === "vi" ? "MÃ NS" : "EMP CODE"}
                </th>
                <th className="px-4 py-4 text-left">
                  {language === "vi" ? "TÊN NHÂN SỰ" : "EMPLOYEE NAME"}
                </th>
                <th className="px-4 py-4 text-left">
                  {language === "vi" ? "CHỨC VỤ" : "TITLE"}
                </th>
                <th className="px-4 py-4 text-left">
                  {language === "vi" ? "CHI NHÁNH" : "BRANCH"}
                </th>
                <th className="px-4 py-4 text-left">
                  {language === "vi" ? "THÁNG/NĂM" : "MONTH/YEAR"}
                </th>
                <th className="px-4 py-4 text-left whitespace-nowrap">
                  {language === "vi" ? "XẾP LOẠI" : "RATING"}
                </th>
                <th className="px-4 py-4 text-left whitespace-nowrap">
                  {language === "vi" ? "MỨC THƯỞNG" : "BONUS AMOUNT"}
                </th>
                <th className="px-4 py-4 min-w-[250px] text-left">
                  {language === "vi" ? "GHI CHÚ/ĐÁNH GIÁ" : "NOTES/EVALUATIONS"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {paginatedEvaluations.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-6 py-8 text-left text-slate-500 text-[15px]"
                  >
                    {language === "vi" ? "Chưa có thông tin" : "No data"}
                  </td>
                </tr>
              ) : (
                paginatedEvaluations.map((row, i) => (
                  <tr
                    key={i}
                    className="transition-all duration-300 hover:bg-slate-50 active:scale-[0.99]"
                  >
                    <td className="px-4 py-4 text-[14px] text-slate-700 text-left">
                      {(evalCurrentPage - 1) * evalEntriesPerPage + i + 1}
                    </td>
                    <td className="px-4 py-4 text-[14px] text-slate-600 font-mono font-medium text-left">
                      {row.staff_code || `NV${String(row.user_id).padStart(3, "0")}`}
                    </td>
                    <td className="px-4 py-4 text-[14px] font-bold text-slate-800 text-left">
                      {row.user_name || row.name || `Nhân sự ${row.user_id}`}
                    </td>
                    <td className="px-4 py-4 text-[14px] text-slate-600 text-left">
                      {translateRole(row.title, language)}
                    </td>
                    <td className="px-4 py-4 text-[14px] text-slate-600 text-left">
                      {row.branch || "Trụ sở chính"}
                    </td>
                    <td className="px-4 py-4 text-[14px] text-slate-600 text-left">
                      {row.month}/{row.year}
                    </td>
                    <td className="px-4 py-4 text-[14px] text-left">
                      <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-100">
                        {row.rating}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-[14px] text-left text-emerald-600 font-bold font-mono">
                      {row.bonus_amount?.toLocaleString("vi-VN")} ₫
                    </td>
                    <td className="px-4 py-4 text-[14px] text-slate-600 leading-relaxed max-w-md break-words text-left">
                      {row.notes}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="p-4 flex justify-between items-center text-[13px] text-slate-600 border-t border-slate-200">
          <span>
            {language === "vi"
              ? `Đang xem ${filteredEvaluations.length > 0 ? (evalCurrentPage - 1) * evalEntriesPerPage + 1 : 0} đến ${Math.min(evalCurrentPage * evalEntriesPerPage, filteredEvaluations.length)} trong tổng số ${filteredEvaluations.length} mục`
              : `Showing ${filteredEvaluations.length > 0 ? (evalCurrentPage - 1) * evalEntriesPerPage + 1 : 0} to ${Math.min(evalCurrentPage * evalEntriesPerPage, filteredEvaluations.length)} of ${filteredEvaluations.length} entries`}
          </span>
          <div className="flex items-center border border-slate-300 rounded-lg overflow-hidden">
            <button 
              disabled={evalCurrentPage === 1}
              onClick={() => setEvalCurrentPage(p => Math.max(p - 1, 1))}
              className="px-3 py-1.5 text-slate-600 transition-all duration-300 hover:bg-slate-100 border-r border-slate-300 active:scale-95 disabled:opacity-50 disabled:pointer-events-none"
            >
              {language === "vi" ? "Trước" : "Prev"}
            </button>
            <span className="px-3 py-1.5 bg-slate-50 text-slate-800 font-medium font-mono border-r border-slate-300">
              {evalCurrentPage} / {evalTotalPages}
            </span>
            <button 
              disabled={evalCurrentPage === evalTotalPages}
              onClick={() => setEvalCurrentPage(p => Math.min(p + 1, evalTotalPages))}
              className="px-3 py-1.5 text-slate-600 transition-all duration-300 hover:bg-slate-100 active:scale-95 disabled:opacity-50 disabled:pointer-events-none"
            >
              {language === "vi" ? "Tiếp" : "Next"}
            </button>
          </div>
        </div>
      </div>

      {selectedPayroll != null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col my-8">
            <div className="flex justify-between items-center p-6 border-b border-slate-200 shrink-0 bg-white rounded-lg">
              <h2 className="text-xl font-bold text-slate-900">
                {language === "vi"
                  ? "Thông tin chi tiết bảng lương"
                  : "Payslip Details"}
              </h2>
              <button
                onClick={() => setSelectedPayroll(null)}
                className="text-slate-400 hover:text-slate-600 transition-all duration-300 active:scale-95"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              {/* Row 1 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-[#5c6e81] mb-2">
                    {language === "vi" ? "Tên nhân sự" : "Name"}
                  </label>
                  <div className="w-full px-4 py-2.5 border border-slate-300 rounded-lg bg-slate-50 text-slate-800 min-h-[44px] flex items-center font-medium">
                    {selectedPayroll.user_name || "-"}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#5c6e81] mb-2">
                    {language === "vi" ? "Chi nhánh" : "Branch"}
                  </label>
                  <div className="w-full px-4 py-2.5 border border-slate-300 rounded-lg bg-slate-50 text-slate-800 min-h-[44px] flex items-center">
                    {selectedPayroll.branch || "-"}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-[#5c6e81] mb-2">
                    {language === "vi" ? "Mã nhân viên" : "Employee Code"}
                  </label>
                  <div className="w-full px-4 py-2.5 border border-slate-300 rounded-lg bg-slate-50 text-slate-800 min-h-[44px] flex items-center font-mono">
                    {selectedPayroll.staff_code || `NV${String(selectedPayroll.user_id || "").padStart(3, "0")}`}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#5c6e81] mb-2">
                    {language === "vi" ? "Chức danh" : "Job Title"}
                  </label>
                  <div className="w-full px-4 py-2.5 border border-slate-300 rounded-lg bg-slate-50 text-slate-800 min-h-[44px] flex items-center">
                    {selectedPayroll.title || "-"}
                  </div>
                </div>
              </div>

              {/* Row 2 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-[#5c6e81] mb-2">
                    {language === "vi" ? "Ngân hàng" : "Bank"}
                  </label>
                  <div className="w-full px-4 py-2.5 border border-slate-300 rounded-lg bg-slate-50 text-slate-800 min-h-[44px] flex items-center">
                    {selectedPayroll.bank || "-"}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#5c6e81] mb-2">
                    {language === "vi" ? "Số tài khoản" : "Bank Account"}
                  </label>
                  <div className="w-full px-4 py-2.5 border border-slate-300 rounded-lg bg-slate-50 text-slate-800 min-h-[44px] flex items-center font-mono">
                    {selectedPayroll.bank_account || "-"}
                  </div>
                </div>
              </div>

              {/* Row Extra */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                 <div>
                   <label className="block text-sm font-medium text-[#5c6e81] mb-2">
                     {language === "vi" ? "Số người phụ thuộc" : "Dependents"}
                   </label>
                   <div className="w-full px-4 py-2.5 border border-slate-300 rounded-lg bg-slate-50 text-slate-800 min-h-[44px] flex items-center font-mono">
                     {selectedPayroll.dependents || 0}
                   </div>
                 </div>
                 <div></div>
              </div>
              
              {/* Row 3 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-[#5c6e81] mb-2">
                    {language === "vi" ? "Kỳ lương (Tháng)" : "Month"}
                  </label>
                  <div className="w-full px-4 py-2.5 border border-slate-300 rounded-lg bg-slate-50 text-slate-800 min-h-[44px] flex items-center">
                    {`${selectedPayroll.year || currentYear}-${String(selectedPayroll.month || currentMonth).padStart(2, "0")}`}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#5c6e81] mb-2">
                    {language === "vi" ? "Ngày công (Thực tế)" : "Working Days"}
                  </label>
                  <div className="w-full px-4 py-2.5 border border-slate-300 rounded-lg bg-slate-50 text-slate-800 min-h-[44px] flex items-center">
                    {selectedPayroll.working_days || 0}
                  </div>
                </div>
              </div>

              {/* Row 4 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-[#5c6e81] mb-2">
                    {language === "vi" ? "Lương Cơ Bản" : "Basic Salary"}
                  </label>
                  <div className="w-full px-4 py-2.5 border border-slate-300 rounded-lg bg-slate-50 text-slate-800 min-h-[44px] flex items-center font-mono">
                    {(selectedPayroll.gross || 0).toLocaleString("en-US")}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#5c6e81] mb-2">
                    {language === "vi" ? "Phụ cấp ăn trưa" : "Food Allowance"}
                  </label>
                  <div className="w-full px-4 py-2.5 border border-slate-300 rounded-lg bg-slate-50 text-slate-800 min-h-[44px] flex items-center font-mono">
                    {(selectedPayroll.food_allowance || 0).toLocaleString(
                      "en-US",
                    )}
                  </div>
                </div>
              </div>

              {/* Row 5 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-[#5c6e81] mb-2">
                    {language === "vi" ? "Phụ cấp xăng xe" : "Gas Allowance"}
                  </label>
                  <div className="w-full px-4 py-2.5 border border-slate-300 rounded-lg bg-slate-50 text-slate-800 min-h-[44px] flex items-center font-mono">
                    {(selectedPayroll.gas_allowance || 0).toLocaleString(
                      "en-US",
                    )}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#5c6e81] mb-2">
                    {language === "vi"
                      ? "Phụ cấp điện thoại"
                      : "Phone Allowance"}
                  </label>
                  <div className="w-full px-4 py-2.5 border border-slate-300 rounded-lg bg-slate-50 text-slate-800 min-h-[44px] flex items-center font-mono">
                    {(selectedPayroll.phone_allowance || 0).toLocaleString(
                      "en-US",
                    )}
                  </div>
                </div>
              </div>

              {/* Row 9 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-[#5c6e81] mb-2">
                    {language === "vi" ? "Phụ cấp" : "Benefits"}
                  </label>
                  <div className="w-full px-4 py-2.5 border border-slate-300 rounded-lg bg-slate-50 text-slate-800 min-h-[44px] flex items-center font-mono">
                    {(selectedPayroll.other_benefits || 0).toLocaleString(
                      "en-US",
                    )}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#5c6e81] mb-2">
                    {language === "vi" ? "Thưởng" : "Bonus"}
                  </label>
                  <div className="w-full px-4 py-2.5 border border-slate-300 rounded-lg bg-slate-50 text-slate-800 min-h-[44px] flex items-center font-mono">
                    {(selectedPayroll.bonus || 0).toLocaleString("en-US")}
                  </div>
                </div>
              </div>

              {/* Row 10 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-[#5c6e81] mb-2">
                    {language === "vi" ? "Vi phạm" : "Violations"}
                  </label>
                  <div className="w-full px-4 py-2.5 border border-slate-300 rounded-lg bg-slate-50 text-red-600 min-h-[44px] flex items-center font-mono">
                    {(selectedPayroll.violations || 0).toLocaleString("en-US")}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#5c6e81] mb-2">
                    {language === "vi" ? "Trừ BHXH" : "Insurance Deduction"}
                  </label>
                  <div className="w-full px-4 py-2.5 border border-slate-300 rounded-lg bg-slate-50 text-slate-800 min-h-[44px] flex items-center font-mono">
                    {(selectedPayroll.insurance || 0).toLocaleString("en-US")}
                  </div>
                </div>
              </div>

              {/* Row 11 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-[#5c6e81] mb-2">
                    {language === "vi" ? "Thuế TNCN" : "Personal Income Tax"}
                  </label>
                  <div className="w-full px-4 py-2.5 border border-slate-300 rounded-lg bg-slate-50 text-slate-800 min-h-[44px] flex items-center font-mono">
                    {(selectedPayroll.tax || 0).toLocaleString("en-US")}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#5c6e81] mb-2">
                    {language === "vi" ? "Tổng lương" : "Total Salary"}
                  </label>
                  <div className="w-full px-4 py-2.5 border border-slate-300 rounded-lg bg-slate-50 text-slate-800 min-h-[44px] flex items-center font-bold font-mono">
                    {(selectedPayroll.total_salary || 0).toLocaleString(
                      "en-US",
                    )}
                  </div>
                </div>
              </div>

              {/* Net Salary Full Width */}
              <div>
                <label className="block text-sm font-medium text-[#5c6e81] mb-2">
                  {language === "vi" ? "Thực nhận" : "Net Salary"}
                </label>
                <div className="w-full px-4 py-3 border border-slate-300 rounded-lg bg-slate-50 text-[var(--color-primary)] min-h-[48px] flex items-center font-bold font-mono text-lg">
                  {(selectedPayroll.net || 0).toLocaleString("en-US")}
                </div>
                <p className="text-[#5c6e81] text-sm mt-3 italic">
                  Bằng chữ: {numberToWords(selectedPayroll.net || 0)}
                </p>
              </div>

              {renderTaxDetails(selectedPayroll, language)}
            </div>

            <div className="flex justify-between gap-4 p-6 border-t border-slate-200 bg-white rounded-lg shrink-0 mt-2">
              <button
                type="button"
                onClick={() => void handleExportPayslip(selectedPayroll)}
                disabled={isVirtualPayrollRow(selectedPayroll)}
                className="flex items-center gap-2 rounded-lg border border-indigo-200 px-4 py-2.5 text-sm font-medium text-indigo-700 hover:bg-indigo-50 disabled:opacity-50 disabled:pointer-events-none"
              >
                <Download size={16} />
                {language === "vi" ? "Tải PDF" : "Download PDF"}
              </button>
              <button
                onClick={() => setSelectedPayroll(null)}
                className="px-6 py-2.5 text-slate-800 hover:bg-slate-100 rounded-lg active:scale-95 font-medium text-sm"
              >
                {language === "vi" ? "Đóng" : "Close"}
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingEmailPayroll != null && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" role="presentation">
          <div
            className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="payslip-email-title"
          >
            <h2 id="payslip-email-title" className="text-lg font-bold text-slate-900">
              {language === "vi" ? "Xác nhận gửi phiếu lương" : "Confirm payslip email"}
            </h2>
            <p className="mt-3 text-sm text-slate-600">
              {language === "vi"
                ? `Gửi phiếu lương đã lưu tháng ${pendingEmailPayroll.month}/${pendingEmailPayroll.year} cho ${pendingEmailPayroll.user_name || "nhân sự"}?`
                : `Send the saved ${pendingEmailPayroll.month}/${pendingEmailPayroll.year} payslip to ${pendingEmailPayroll.user_name || "the employee"}?`}
            </p>
            <p className="mt-2 break-all rounded-lg bg-slate-50 p-3 text-sm font-medium text-slate-800">
              {pendingEmailPayroll.user_email}
            </p>
            <p className="mt-3 text-xs text-amber-800">
              {language === "vi"
                ? "Email chỉ được gửi sau khi bạn xác nhận và chỉ chứa số liệu đã lưu."
                : "The email is sent only after confirmation and contains only values saved in payroll."}
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                disabled={isSendingPayslip}
                onClick={() => setPendingEmailPayroll(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-50"
              >
                {language === "vi" ? "Hủy" : "Cancel"}
              </button>
              <button
                type="button"
                disabled={isSendingPayslip}
                onClick={() => void handleSendPayslipEmail()}
                className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <Mail size={15} />
                {isSendingPayslip
                  ? (language === "vi" ? "Đang gửi..." : "Sending...")
                  : (language === "vi" ? "Gửi email" : "Send email")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
