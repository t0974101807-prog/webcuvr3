import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  BarChart3,
  DollarSign,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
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
import { rgb } from "pdf-lib";
import * as XLSX from "@e965/xlsx";
import { api } from "../../components/erp/erpApi";
import {
  calculateFullPayroll,
  getPayrollTaxBrackets,
} from "../../components/erp/payrollCalculations";
import { getPayrollOverview, isVirtualPayrollRow } from "./payrollOverview";
import { isAdminAccount } from "../../utils/personnelFilters";
import { numberToWords } from "../../utils/numberToWords";
import { translateRole } from "../../components/erp/erpUserFormatters";

const renderTaxDetails = (row: any, language: "vi" | "en") => {
  const gross = row.gross || 0;
  const dependents = row.dependents || 0;
  const personalDeduction = 15500000;
  const dependentDeduction = 6200000 * dependents;
  const insurance = Math.round(Math.min(gross, 2340000 * 20) * 0.08 + Math.min(gross, 2340000 * 20) * 0.015 + Math.min(gross, 4960000 * 20) * 0.01);
  const taxableIncome = Math.max(0, gross - insurance - personalDeduction - dependentDeduction);

  let remaining = taxableIncome;
  let totalTax = 0;
  const rows: any[] = [];

  getPayrollTaxBrackets(language).forEach((bracket) => {
    const amount = Math.min(remaining, bracket.max);
    const tax = amount * (bracket.rate / 100);
    remaining = Math.max(0, remaining - bracket.max);
    totalTax += tax;
    rows.push({ label: bracket.label, rate: `${bracket.rate}%`, amount, tax });
  });

  return (
    <div className="mt-8 border-t border-slate-200 pt-6 space-y-6">
      <h3 className="font-bold text-slate-800 text-lg uppercase mb-4">
        {language === "vi" ? "Chi tiết thuế TNCN" : "Personal income tax details"}
      </h3>
      <div className="overflow-x-auto border border-slate-200 rounded-lg">
        <table className="w-full min-w-max text-left bg-white text-sm">
          <thead className="bg-slate-800 text-white">
            <tr>
              <th className="px-4 py-3">{language === "vi" ? "Mức chịu thuế" : "Tax bracket"}</th>
              <th className="px-4 py-3 text-center">{language === "vi" ? "Thuế suất" : "Rate"}</th>
              <th className="px-4 py-3 text-right">{language === "vi" ? "Lương chịu thuế" : "Taxable amount"}</th>
              <th className="px-4 py-3 text-right">{language === "vi" ? "Tiền nộp" : "Tax amount"}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {rows.map((tr, idx) => (
              <tr key={idx}>
                <td className="px-4 py-2">{tr.label}</td>
                <td className="px-4 py-2 text-center">{tr.rate}</td>
                <td className="px-4 py-2 text-right">{tr.amount.toLocaleString("en-US")}</td>
                <td className="px-4 py-2 text-right">{tr.tax.toLocaleString("en-US")}</td>
              </tr>
            ))}
            <tr className="bg-slate-100">
              <td colSpan={3} className="px-4 py-3 text-right font-bold">
                {language === "vi" ? "Tổng thuế TNCN" : "Total PIT"}
              </td>
              <td className="px-4 py-3 text-right font-bold">
                {Math.round(totalTax).toLocaleString("en-US")}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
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
          // Luôn đồng bộ lại toàn bộ số liệu khi hiển thị
          setPayrolls(data.map((d: any) => calculateFullPayroll(d)));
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
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {paginatedPayrolls.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-3 py-8 text-left text-slate-500">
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
            {(() => {
              const gross = selectedPayroll.gross || 0;
              const food = selectedPayroll.food_allowance || 0;
              const gas = selectedPayroll.gas_allowance || 0;
              const phone = selectedPayroll.phone_allowance || 0;
              const other = selectedPayroll.other_benefits || 0;
              const bonus = selectedPayroll.bonus || 0;
              const violations = selectedPayroll.violations || 0;
              const insurance = selectedPayroll.insurance || 0;
              const tax = selectedPayroll.tax || 0;
              const totalSalary = gross + food + gas + phone;
              const netSalary = totalSalary + other + bonus - violations - insurance - tax;
              selectedPayroll.total_salary_computed = totalSalary;
              selectedPayroll.net_computed = netSalary;
              return null;
            })()}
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
                    {`${currentYear}-${currentMonth.toString().padStart(2, "0")}`}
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

            <div className="flex justify-end gap-4 p-6 border-t border-slate-200 bg-white rounded-lg shrink-0 mt-2">
              <button
                onClick={() => setSelectedPayroll(null)}
                className="px-6 py-2.5 text-slate-800 transition-all duration-300 hover:bg-slate-100 rounded-lg transition-all duration-300 active:scale-95 font-medium text-sm"
              >
                {language === "vi" ? "Đóng" : "Close"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
