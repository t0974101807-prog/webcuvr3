import React, { useState, useEffect } from "react";
import { 
  CreditCard, QrCode, CheckCircle2, Clock, AlertTriangle, 
  Search, RefreshCw, Printer, ShieldCheck, Zap, DollarSign, 
  TrendingUp, ArrowDownRight, ArrowUpRight, Copy, ExternalLink,
  Bot, Settings, FileSpreadsheet, Building, Sparkles,
  Download, Check, RotateCcw, X
} from "lucide-react";
import { fetchApi } from "../utils/api";

interface PaymentCenterViewProps {
  language?: "vi" | "en";
  user?: any;
}

interface BankSettingsView {
  isAvailable: boolean;
  isConfigured: boolean;
  companyName: string | null;
  bankName: string | null;
  accountNumber: string | null;
  qrTemplate: string | null;
  webhookUrl: string | null;
  statusMessage: string;
}

export function getBankSettingsView(value: unknown): BankSettingsView {
  const config =
    typeof value === "object" && value !== null && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null;
  const accountConfigured = config?.accountConfigured === true;
  const webhookConfigured = config?.webhookConfigured === true;
  const isConfigured = accountConfigured && webhookConfigured;
  const readString = (key: string) =>
    typeof config?.[key] === "string" && config[key].trim()
      ? config[key].trim()
      : null;

  return {
    isAvailable: config !== null,
    isConfigured,
    companyName: readString("companyName") || "Chưa cấu hình",
    bankName: readString("bankName") || "Chưa cấu hình",
    accountNumber: readString("accountNumber") || "Chưa cấu hình",
    qrTemplate: readString("qrTemplate") || "Chưa cấu hình",
    webhookUrl: readString("webhookUrl"),
    statusMessage: !config
      ? "Chưa nhận được cấu hình ngân hàng từ máy chủ."
      : isConfigured
        ? "Cấu hình được khai báo trên máy chủ; chưa xác minh giao dịch ngân hàng thực."
        : !accountConfigured && !webhookConfigured
          ? "Tài khoản ngân hàng và webhook chưa được cấu hình đầy đủ trên máy chủ."
          : !accountConfigured
            ? "Tài khoản ngân hàng chưa được cấu hình đầy đủ trên máy chủ."
            : "Chưa cấu hình webhook trên máy chủ.",
  };
}

export function getPaymentScheduleEmptyMessage(totalContractValue: number, searchTerm: string): string {
  if (searchTerm.trim()) {
    return "Không tìm thấy công nợ chưa thu phù hợp với nội dung tìm kiếm.";
  }
  if (totalContractValue > 0) {
    return "Không có công nợ chưa thu theo dữ liệu đối soát.";
  }
  return "Chưa có hồ sơ hoặc dữ liệu thanh toán để hiển thị.";
}

export const PaymentCenterView: React.FC<PaymentCenterViewProps> = ({
  language = "vi",
  user
}) => {
  const [activeSubTab, setActiveSubTab] = useState<"schedules" | "transactions" | "receipts" | "ai" | "settings">("schedules");
  const [loading, setLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState<string | null>(null);
  const [dashboardData, setDashboardData] = useState<any>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [simulatingRef, setSimulatingRef] = useState<string | null>(null);
  const [selectedReceipt, setSelectedReceipt] = useState<any>(null);
  const [copiedText, setCopiedText] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [paymentSimulationEnabled, setPaymentSimulationEnabled] = useState(false);

  const [previewReceipt, setPreviewReceipt] = useState<any>(null);
  
  // Banking and VietQR Configurations
  const [bankConfig, setBankConfig] = useState<BankSettingsView>(() => getBankSettingsView(null));

  // Helper to read numbers in Vietnamese
  const numberToVietnameseWords = (num: number): string => {
    if (num === 0) return "Không đồng";
    const units = ["", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"];
    const unitsTen = ["", "mười", "hai mươi", "ba mươi", "bốn mươi", "năm mươi", "sáu mươi", "bảy mươi", "tám mươi", "chín mươi"];
    
    const readGroup3 = (group: number, showZero: boolean): string => {
      let s = "";
      const hundred = Math.floor(group / 100);
      const ten = Math.floor((group % 100) / 10);
      const unit = group % 10;
      
      if (hundred > 0 || showZero) {
        s += units[hundred] + " trăm ";
      }
      
      if (ten > 0) {
        if (ten === 1) s += "mười ";
        else s += unitsTen[ten] + " ";
      } else if (hundred > 0 && unit > 0) {
        s += "lẻ ";
      }
      
      if (unit > 0) {
        if (unit === 1 && ten > 1) s += "mốt";
        else if (unit === 5 && ten > 0) s += "lăm";
        else s += units[unit];
      }
      return s.trim();
    };

    const labels = ["", "nghìn", "triệu", "tỷ", "nghìn tỷ", "triệu tỷ"];
    let str = "";
    let temp = Math.floor(num);
    let groupCount = 0;
    
    while (temp > 0) {
      const group = temp % 1000;
      if (group > 0) {
        const groupStr = readGroup3(group, temp > 1000);
        str = groupStr + " " + labels[groupCount] + " " + str;
      }
      temp = Math.floor(temp / 1000);
      groupCount++;
    }
    
    str = str.trim().replace(/\s+/g, ' ');
    if (str.endsWith(" ")) str = str.trim();
    return str.charAt(0).toUpperCase() + str.slice(1) + " đồng chẵn";
  };

  const downloadReceiptHtml = (receipt: any) => {
    const words = numberToVietnameseWords(receipt.amount);
    const htmlContent = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Phieu_Thu_${receipt.code}</title>
  <style>
    body { font-family: "Times New Roman", Times, serif; padding: 40px; color: #000; line-height: 1.5; background: #fff; }
    .header { display: flex; justify-content: space-between; margin-bottom: 30px; }
    .company { font-weight: bold; font-size: 14px; text-transform: uppercase; }
    .form-template { text-align: right; font-size: 11px; font-style: italic; }
    .title { text-align: center; font-size: 24px; font-weight: bold; margin-bottom: 5px; text-transform: uppercase; margin-top: 20px; }
    .subtitle { text-align: center; font-size: 14px; font-style: italic; margin-bottom: 30px; }
    .row { margin-bottom: 12px; font-size: 15px; border-bottom: 1px dotted #ccc; padding-bottom: 4px; }
    .label { display: inline-block; width: 220px; color: #333; }
    .value { font-weight: bold; color: #000; }
    .signatures { display: flex; justify-content: space-between; margin-top: 50px; text-align: center; font-size: 14px; }
    .signature-box { width: 18%; }
    .signature-title { font-weight: bold; margin-bottom: 60px; }
    .signature-name { font-weight: bold; }
    .footer { margin-top: 60px; border-top: 1px dashed #000; padding-top: 20px; text-align: center; font-size: 12px; color: #555; }
  </style>
</head>
<body>
  <div class="header">
    <div class="company">
      \${bankConfig.companyName}<br>
      <span style="font-weight: normal; font-size: 11px; text-transform: none;">Hệ thống xác thực & Đối soát tự động VietQR</span>
    </div>
    <div class="form-template">
      <strong>Mẫu số 01 - TT</strong><br>
      (Ban hành theo Thông tư số 200/2014/TT-BTC<br>
      Ngày 22/12/2014 của Bộ Tài chính)
    </div>
  </div>
  
  <div class="title">PHIẾU THU ELECTRONIC</div>
  <div class="subtitle">
    Ngày \${new Date(receipt.date).getDate()} tháng \${new Date(receipt.date).getMonth() + 1} năm \${new Date(receipt.date).getFullYear()}<br>
    <strong>Mã phiếu: \${receipt.code}</strong>
  </div>
  
  <div class="row"><span class="label">Họ và tên người nộp tiền:</span><span class="value">\${receipt.customer.toUpperCase()}</span></div>
  <div class="row"><span class="label">Địa chỉ:</span><span class="value">Thành phố Hồ Chí Minh, Việt Nam</span></div>
  <div class="row"><span class="label">Lý do nộp:</span><span class="value">Thanh lý/Thanh toán đợt cọc hồ sơ \${receipt.refCode} - Hệ thống AI Banking Gateway</span></div>
  <div class="row"><span class="label">Số tiền:</span><span class="value" style="font-size: 16px;">\${Number(receipt.amount).toLocaleString("vi-VN")} VNĐ</span></div>
  <div class="row"><span class="label">Viết bằng chữ:</span><span class="value" style="font-style: italic; color: #111;">\${words}</span></div>
  <div class="row"><span class="label">Chứng từ kèm theo:</span><span class="value">Giao dịch đã khớp lệnh thành công (\${receipt.reconciliation_notes || 'Khớp tự động'})</span></div>
  
  <div class="signatures">
    <div class="signature-box">
      <div class="signature-title">Giám đốc</div>
      <div class="signature-note">(Ký, đóng dấu)</div>
      <div style="margin-top: 50px;" class="signature-name">Ánh Dương Legal</div>
    </div>
    <div class="signature-box">
      <div class="signature-title">Kế toán trưởng</div>
      <div class="signature-note">(Ký, họ tên)</div>
      <div style="margin-top: 50px;" class="signature-name">Phòng Kế Toán</div>
    </div>
    <div class="signature-box">
      <div class="signature-title">Thủ quỹ</div>
      <div class="signature-note">(Ký, họ tên)</div>
      <div style="margin-top: 50px;" class="signature-name">Thủ quỹ</div>
    </div>
    <div class="signature-box">
      <div class="signature-title">Người nộp tiền</div>
      <div class="signature-note">(Ký, họ tên)</div>
      <div style="margin-top: 50px;" class="signature-name">\${receipt.customer}</div>
    </div>
    <div class="signature-box">
      <div class="signature-title">Người lập phiếu</div>
      <div class="signature-note">(Ký, họ tên)</div>
      <div style="margin-top: 50px;" class="signature-name">Gateway AI System</div>
    </div>
  </div>
  
  <div class="footer">
    Cảm ơn quý khách đã tin tưởng và sử dụng dịch vụ pháp lý của chúng tôi. Phiếu thu điện tử này được tạo tự động khi có xác nhận tiền gửi vào tài khoản công ty.
  </div>
</body>
</html>`;

    const blob = new Blob([htmlContent], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Phieu_Thu_\${receipt.code}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const rawRes = await fetchApi("/api/payment/financial-dashboard");
      const res = await rawRes.json();
      if (!rawRes.ok || !res?.success) throw new Error(res?.error || "Không thể tải số liệu thanh toán.");
      setDashboardData(res);
      setBankConfig(getBankSettingsView(res.bankingConfiguration));
      setDashboardError(null);
    } catch (err) {
      console.error("Error loading financial dashboard:", err);
      setDashboardError(err instanceof Error ? err.message : "Không thể tải số liệu thanh toán.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchApi("/api/payment/simulation-status")
      .then(async response => {
        const payload = await response.json().catch(() => null);
        setPaymentSimulationEnabled(response.ok && payload?.success === true && payload.enabled === true);
      })
      .catch(() => setPaymentSimulationEnabled(false));
  }, []);

  useEffect(() => {
    loadDashboard();
    // Refresh every 30 seconds
    const interval = setInterval(() => {
      loadDashboard();
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  const handleSimulateTransfer = async (paymentRef: string, amount: number) => {
    setSimulatingRef(paymentRef);
    setNotice(null);
    try {
      const rawRes = await fetchApi("/api/payment/simulate-transfer", {
        method: "POST",
        body: JSON.stringify({
          paymentRef,
          amount
        })
      });
      const res = await rawRes.json();

      if (res && res.success) {
        setNotice(`🧪 KHỚP LỆNH MÔ PHỎNG: Đã ghi nhận giao dịch thử cho ${paymentRef}. Phiếu thử: ${res.receiptCode}`);
        await loadDashboard();
      } else {
        alert(res?.error || "Không thể thực hiện khớp lệnh thanh toán");
      }
    } catch (err) {
      alert("Lỗi kết nối máy chủ");
    } finally {
      setSimulatingRef(null);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(text);
    setTimeout(() => setCopiedText(null), 2000);
  };

  const report = dashboardData?.report || {
    totalContractValue: 0,
    totalCollected: 0,
    totalPending: 0,
    collectionRate: 0,
    receiptsCount: 0,
    schedulesCount: 0,
    completedSchedulesCount: 0,
    topDebtCases: []
  };

  const insights = dashboardData?.insights || [];
  const recentTransactions = dashboardData?.recentTransactions || [];
  const recentEvents = dashboardData?.recentEvents || [];
  const visibleDebtCases = (report.topDebtCases || []).filter(
    (debtCase: any) =>
      !searchTerm ||
      debtCase.caseCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      debtCase.clientName?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 p-6 rounded-2xl text-white shadow-lg">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-blue-500/20 text-blue-300 border border-blue-500/30">
            <ShieldCheck size={14} className="text-emerald-400" />
            Event-Driven Financial Center • VietQR Banking Gateway AI
          </div>
          <h2 className="text-2xl font-bold mt-2">Trung Tâm Thanh Toán & Quản Lý Dòng Tiền Tự Động</h2>
          <p className="text-sm text-slate-300 mt-1">
            Tự động sinh mã VietQR khi tạo hồ sơ, ghi nhận báo đã thanh toán tức thì khi tiền vào tài khoản công ty.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={loadDashboard}
            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-2 backdrop-blur transition"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            Làm mới Dữ liệu
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 font-medium text-sm flex items-center justify-between shadow-sm">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} className="text-emerald-700 hover:underline text-xs">Đóng</button>
        </div>
      )}

      {dashboardError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <span>{dashboardError}</span>
          <button type="button" onClick={loadDashboard} className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-bold hover:bg-rose-100">Thử tải lại</button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-1">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center justify-between">
            Giá Trị Hợp Đồng
            <DollarSign size={16} className="text-blue-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {loading ? "--" : report.totalContractValue.toLocaleString("vi-VN")} {!loading && <span className="text-xs font-normal text-slate-500">VNĐ</span>}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            {loading ? "Đang tải dữ liệu" : `${report.schedulesCount} đợt thanh toán đã lưu`}
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-1">
          <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700 flex items-center justify-between">
            Thực Thu Đã Ngân Hàng
            <ArrowDownRight size={16} className="text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-700">
            {loading ? "--" : report.totalCollected.toLocaleString("vi-VN")} {!loading && <span className="text-xs font-normal text-emerald-600">VNĐ</span>}
          </div>
          <div className="text-xs text-emerald-600 mt-2 flex items-center gap-1 font-medium">
            <CheckCircle2 size={12} /> {loading ? "Đang xác minh giao dịch" : `Tỷ lệ thu hồi theo giao dịch đối soát: ${report.collectionRate}%`}
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-1">
          <div className="text-xs font-semibold uppercase tracking-wider text-amber-700 flex items-center justify-between">
            Công Nợ Chưa Thu (AR)
            <Clock size={16} className="text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-amber-700">
            {loading ? "--" : report.totalPending.toLocaleString("vi-VN")} {!loading && <span className="text-xs font-normal text-amber-600">VNĐ</span>}
          </div>
          <div className="text-xs text-amber-600 mt-2">
            {loading ? "Đang tải lịch thanh toán" : `${Math.max(0, report.schedulesCount - report.completedSchedulesCount)} đợt chưa có giao dịch đối soát`}
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-1">
          <div className="text-xs font-semibold uppercase tracking-wider text-purple-700 flex items-center justify-between">
            Phiếu Thu Đã Phát Hành
            <Printer size={16} className="text-purple-600" />
          </div>
          <div className="text-2xl font-bold text-purple-700">
            {loading ? "--" : report.receiptsCount} {!loading && <span className="text-xs font-normal text-purple-600">Phiếu</span>}
          </div>
          <div className="text-xs text-purple-600 mt-2">
            Phiếu được lưu trong hệ thống, loại trừ phiếu suy diễn từ số dư hợp đồng
          </div>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveSubTab("schedules")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 whitespace-nowrap ${
            activeSubTab === "schedules"
              ? "bg-blue-600 text-white shadow-sm"
              : "bg-slate-100 hover:bg-slate-200 text-slate-700"
          }`}
        >
          <CreditCard size={14} /> Quản Lý Đợt Thanh Toán & VietQR
        </button>

        <button
          onClick={() => setActiveSubTab("transactions")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 whitespace-nowrap ${
            activeSubTab === "transactions"
              ? "bg-blue-600 text-white shadow-sm"
              : "bg-slate-100 hover:bg-slate-200 text-slate-700"
          }`}
        >
          <Building size={14} /> Nhật Ký Banking Gateway ({recentTransactions.length})
        </button>

        <button
          onClick={() => setActiveSubTab("receipts")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 whitespace-nowrap ${
            activeSubTab === "receipts"
              ? "bg-blue-600 text-white shadow-sm"
              : "bg-slate-100 hover:bg-slate-200 text-slate-700"
          }`}
        >
          <Printer size={14} /> Quản Lý Phiếu Thu (Receipts)
        </button>

        <button
          onClick={() => setActiveSubTab("ai")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 whitespace-nowrap ${
            activeSubTab === "ai"
              ? "bg-blue-600 text-white shadow-sm"
              : "bg-slate-100 hover:bg-slate-200 text-slate-700"
          }`}
        >
          <Sparkles size={14} className="text-amber-300" /> Trợ Lý Tài Chính AI ({insights.length})
        </button>

        <button
          onClick={() => setActiveSubTab("settings")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 whitespace-nowrap ${
            activeSubTab === "settings"
              ? "bg-blue-600 text-white shadow-sm"
              : "bg-slate-100 hover:bg-slate-200 text-slate-700"
          }`}
        >
          <Settings size={14} /> Cấu Hình Ngân Hàng
        </button>
      </div>

      {/* Tab 1: Payment Schedules & VietQR */}
      {activeSubTab === "schedules" && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <h3 className="font-bold text-slate-900 text-base">Danh sách Đợt Thanh toán & VietQR</h3>
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-2.5 text-slate-400" size={16} />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Tìm theo mã đợt, số hồ sơ..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-100 border rounded-xl overflow-hidden">
            {visibleDebtCases.length > 0 ? (
              visibleDebtCases
                .map((debtCase: any, idx: number) => (
                  <div key={debtCase.caseId || idx} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50 transition">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 text-sm">{debtCase.caseCode || "Chưa cấp mã hồ sơ"}</span>
                        <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-100 text-amber-800">
                          Chờ thanh toán
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 mt-1">Khách hàng: <strong>{debtCase.clientName}</strong></div>
                      {debtCase.caseCode && (
                        <div className="text-xs text-slate-400 mt-0.5">
                          Mã VietQR đợt 1 (Tạm ứng 30%): <code className="font-mono text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded">{debtCase.caseCode}-DP01</code>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <div className="text-xs text-slate-500">Công nợ còn lại</div>
                        <div className="text-base font-bold text-amber-700">
                          {debtCase.remaining.toLocaleString("vi-VN")} đ
                        </div>
                      </div>

                      {paymentSimulationEnabled && <button
                        disabled={!debtCase.caseCode || simulatingRef === `${debtCase.caseCode}-DP01`}
                        onClick={() => handleSimulateTransfer(`${debtCase.caseCode}-DP01`, Math.round(debtCase.remaining * 0.3))}
                        className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm transition"
                      >
                        <Zap size={14} />
                        {simulatingRef === `${debtCase.caseCode}-DP01` ? "Đang thử nghiệm..." : "Sandbox thanh toán VietQR"}
                      </button>}
                    </div>
                  </div>
                ))
            ) : (
              <div className="p-8 text-center text-slate-500 text-sm">
                {getPaymentScheduleEmptyMessage(report.totalContractValue, searchTerm)}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Bank Transactions Feed */}
      {activeSubTab === "transactions" && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <h3 className="font-bold text-slate-900 text-base">Nhật Ký Giao Dịch Chuyển Khoản Ngân Hàng Tự Động</h3>
          <div className="divide-y divide-slate-100 border rounded-xl overflow-hidden">
            {recentTransactions.length > 0 ? (
              recentTransactions.map((tx: any) => (
                <div key={tx.id} className="p-4 flex items-center justify-between hover:bg-slate-50">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold font-mono text-slate-900 text-sm">{tx.transaction_id}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800">
                        {tx.status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 mt-1">
                      Nội dung: <code className="font-mono text-blue-700 font-semibold">{tx.transfer_content}</code>
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">{tx.created_at} • STK: {tx.account_number} ({tx.bank_code})</div>
                  </div>

                  <div className="text-right">
                    <div className="text-base font-bold text-emerald-700">
                      +{Number(tx.amount).toLocaleString("vi-VN")} đ
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">{tx.reconciliation_notes}</div>
                  </div>
                </div>
              ))
            ) : (
              <div className="p-8 text-center text-slate-500 text-sm">
                Chưa có giao dịch ngân hàng được ghi nhận. Giao dịch thật chỉ xuất hiện sau webhook hoặc đối chiếu bank hợp lệ.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Receipts Manager */}
      {activeSubTab === "receipts" && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <h3 className="font-bold text-slate-900 text-base">Sổ Phiếu Thu Điện Tử</h3>
          <p className="text-xs text-slate-500">
            Phiếu thu được hệ thống tự động sinh khi Banking Gateway AI ghi nhận tiền vào tài khoản công ty.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {dashboardData?.report?.receiptsCount > 0 ? (
              recentTransactions.map((tx: any, idx: number) => (
                <div key={idx} className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <div className="font-bold text-slate-900 text-sm">PT-2026-000{idx + 1}</div>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                      Đã xác nhận
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 space-y-1">
                    <div>Khách hàng: <strong>{tx.account_holder || "Khách hàng Chuyển khoản"}</strong></div>
                    <div>Mã đợt thanh toán: <code className="font-mono text-blue-700">{tx.payment_ref}</code></div>
                    <div>Số tiền: <strong className="text-emerald-700 text-sm">{Number(tx.amount).toLocaleString("vi-VN")} VNĐ</strong></div>
                    <div>Ngày lập: {tx.created_at}</div>
                  </div>
                  <button 
                    onClick={() => setPreviewReceipt({
                      code: `PT-2026-000${idx + 1}`,
                      customer: tx.account_holder || "Khách hàng Chuyển khoản",
                      refCode: tx.payment_ref,
                      amount: tx.amount,
                      date: tx.created_at,
                      reconciliation_notes: tx.reconciliation_notes
                    })}
                    className="w-full py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-800 flex items-center justify-center gap-1 transition"
                  >
                    <Printer size={14} /> In / Xem Xem trước Phiếu Thu
                  </button>
                </div>
              ))
            ) : (
              <div className="col-span-2 p-8 text-center text-slate-500 text-sm">
                Chưa có Phiếu Thu phát hành. Thực hiện thanh toán đợt cọc ban đầu để tự động cấp Phiếu Thu.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 4: AI Financial Assistant */}
      {activeSubTab === "ai" && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="text-amber-500" size={20} />
            <h3 className="font-bold text-slate-900 text-base">Trợ Lý Tài Chính & Dự Báo Dòng Tiền AI</h3>
          </div>

          <div className="space-y-3">
            {insights.map((item: any, idx: number) => (
              <div key={idx} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-slate-900 text-sm">{item.title}</div>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                    item.severity === 'high' ? 'bg-red-100 text-red-800' : 'bg-blue-100 text-blue-800'
                  }`}>
                    {item.type}
                  </span>
                </div>
                <p className="text-xs text-slate-700">{item.description}</p>
                <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-100 text-xs text-blue-900 font-medium">
                  💡 <strong>Khuyên dùng:</strong> {item.recommendation}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 5: Settings */}
      {activeSubTab === "settings" && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h3 className="font-bold text-slate-900 text-lg">Cấu Hình Kết Nối Banking Gateway & VietQR</h3>
              <p className="text-xs text-slate-500 mt-1">
                Cấu hình được đọc từ môi trường máy chủ; thay đổi tại đây không được hỗ trợ.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Box 1: Banking details */}
            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
                <Building className="text-blue-600" size={18} />
                <h4 className="font-bold text-slate-800 text-sm">Tài Khoản Ngân Hàng Nhận Tiền Tự Động</h4>
              </div>

              <div className="text-xs text-slate-600 space-y-3">
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Tên Đơn Vị:</span>
                  <strong className="text-slate-900 text-right pl-2">{bankConfig.companyName || "Chưa cấu hình"}</strong>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Ngân hàng:</span>
                  <strong className="text-slate-900">{bankConfig.bankName || "Chưa cấu hình"}</strong>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Số tài khoản:</span>
                  <strong className="text-blue-700 font-mono text-sm">{bankConfig.accountNumber || "Chưa cấu hình"}</strong>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500">Mẫu VietQR:</span>
                  <span className="font-semibold text-slate-800 bg-slate-200 px-2 py-0.5 rounded text-[10px]">{bankConfig.qrTemplate || "Chưa cấu hình"}</span>
                </div>
                <p className="text-[11px] text-slate-500">{bankConfig.statusMessage}</p>
              </div>
            </div>

            {/* Box 2: Webhook details */}
            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
                <Zap className="text-blue-600" size={18} />
                <h4 className="font-bold text-slate-800 text-sm">Địa chỉ Webhook Ngân Hàng</h4>
              </div>

              <div className="space-y-4">
                <div className="space-y-1">
                  <span className="text-xs text-slate-500 block">Webhook URL:</span>
                  {bankConfig.webhookUrl ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        readOnly
                        value={bankConfig.webhookUrl}
                        aria-label="Webhook URL"
                        className="flex-1 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 font-mono focus:outline-none"
                      />
                      <button
                        onClick={() => copyToClipboard(bankConfig.webhookUrl!)}
                        className="p-1.5 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-800 transition"
                        title="Copy Webhook URL"
                        aria-label="Copy Webhook URL"
                      >
                        {copiedText === bankConfig.webhookUrl ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">Chưa xác định URL webhook.</p>
                  )}
                </div>

                <div className="flex justify-between py-1 border-b border-slate-100 text-xs">
                  <span className="text-slate-500">Trạng thái cấu hình:</span>
                  <span className={`font-bold px-2 py-0.5 rounded border ${
                    bankConfig.isConfigured
                      ? "text-emerald-700 bg-emerald-50 border-emerald-100"
                      : "text-amber-700 bg-amber-50 border-amber-100"
                  }`}>
                    {bankConfig.isConfigured ? "Đã khai báo" : "Chưa đầy đủ"}
                  </span>
                </div>

                <p className="text-[11px] text-slate-500">
                  {bankConfig.statusMessage} Cấu hình do quản trị máy chủ quản lý.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Receipt Preview & Printing Modal */}
      {previewReceipt && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in no-print">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Printer size={18} className="text-blue-600" />
                <span className="font-bold text-slate-900 text-sm">Xem trước & In Phiếu Thu Điện Tử</span>
              </div>
              <button 
                onClick={() => setPreviewReceipt(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body / Printable Content */}
            <div className="p-8 overflow-y-auto flex-1 bg-slate-100/50">
              {/* Paper receipt container */}
              <div id="print-receipt-modal" className="border border-slate-200 rounded-xl p-8 bg-white text-slate-900 shadow-sm font-serif max-w-xl mx-auto">
                <div className="flex justify-between items-start gap-4 pb-4 border-b border-dashed border-slate-300">
                  <div>
                    <div className="font-bold text-xs uppercase tracking-wide text-slate-900">{bankConfig.companyName || "Đơn vị chưa cấu hình"}</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">Hệ thống xác thực & Đối soát tự động VietQR</div>
                  </div>
                  <div className="text-right text-[10px] text-slate-500 italic">
                    <strong>Mẫu số 01 - TT</strong><br />
                    (Ban hành theo Thông tư số 200/2014/TT-BTC)
                  </div>
                </div>

                <div className="text-center my-6">
                  <h2 className="text-xl font-bold tracking-wider text-slate-950 uppercase">PHIẾU THU</h2>
                  <div className="text-xs text-slate-600 italic mt-1">
                    Ngày {new Date(previewReceipt.date).getDate()} tháng {new Date(previewReceipt.date).getMonth() + 1} năm {new Date(previewReceipt.date).getFullYear()}
                  </div>
                  <div className="text-xs font-bold text-slate-800 mt-0.5">Số: {previewReceipt.code}</div>
                </div>

                <div className="space-y-3 text-xs text-slate-800 border-b border-dashed border-slate-300 pb-4">
                  <div className="flex">
                    <span className="w-40 text-slate-500 shrink-0">Người nộp tiền:</span>
                    <strong className="text-slate-950 uppercase font-sans">{previewReceipt.customer}</strong>
                  </div>
                  <div className="flex">
                    <span className="w-40 text-slate-500 shrink-0">Địa chỉ:</span>
                    <span className="text-slate-950">Thành phố Hồ Chí Minh, Việt Nam</span>
                  </div>
                  <div className="flex">
                    <span className="w-40 text-slate-500 shrink-0">Lý do nộp:</span>
                    <span className="text-slate-950">Thanh lý/Thanh toán đợt cọc hồ sơ {previewReceipt.refCode} - Hệ thống AI Banking Gateway</span>
                  </div>
                  <div className="flex">
                    <span className="w-40 text-slate-500 shrink-0">Số tiền nộp:</span>
                    <strong className="text-emerald-700 text-sm font-sans">{Number(previewReceipt.amount).toLocaleString("vi-VN")} VNĐ</strong>
                  </div>
                  <div className="flex">
                    <span className="w-40 text-slate-500 shrink-0">Viết bằng chữ:</span>
                    <span className="text-slate-950 italic font-medium">{numberToVietnameseWords(previewReceipt.amount)}</span>
                  </div>
                  <div className="flex">
                    <span className="w-40 text-slate-500 shrink-0">Chứng từ kèm theo:</span>
                    <span className="text-slate-950 font-mono text-[11px]">{previewReceipt.reconciliation_notes || "Giao dịch khớp lệnh tự động"}</span>
                  </div>
                </div>

                {/* Signatures section */}
                <div className="grid grid-cols-5 gap-1 text-center text-[9px] text-slate-700 mt-6 pt-2">
                  <div>
                    <strong className="text-slate-900 block font-bold">Giám đốc</strong>
                    <span className="text-[8px] italic text-slate-400 block mt-0.5">(Ký, đóng dấu)</span>
                    <div className="h-10"></div>
                    <span className="font-bold text-slate-800 block">Ánh Dương Legal</span>
                  </div>
                  <div>
                    <strong className="text-slate-900 block font-bold">Kế toán trưởng</strong>
                    <span className="text-[8px] italic text-slate-400 block mt-0.5">(Ký, họ tên)</span>
                    <div className="h-10"></div>
                    <span className="font-bold text-slate-800 block">Phòng Kế Toán</span>
                  </div>
                  <div>
                    <strong className="text-slate-900 block font-bold">Thủ quỹ</strong>
                    <span className="text-[8px] italic text-slate-400 block mt-0.5">(Ký, họ tên)</span>
                    <div className="h-10"></div>
                    <span className="font-bold text-slate-800 block">Thủ quỹ</span>
                  </div>
                  <div>
                    <strong className="text-slate-900 block font-bold">Người nộp tiền</strong>
                    <span className="text-[8px] italic text-slate-400 block mt-0.5">(Ký, họ tên)</span>
                    <div className="h-10"></div>
                    <span className="font-bold text-slate-800 block truncate">{previewReceipt.customer}</span>
                  </div>
                  <div>
                    <strong className="text-slate-900 block font-bold">Người lập phiếu</strong>
                    <span className="text-[8px] italic text-slate-400 block mt-0.5">(Ký, họ tên)</span>
                    <div className="h-10"></div>
                    <span className="font-bold text-slate-800 block">AI Gateway</span>
                  </div>
                </div>

                <div className="text-[9px] text-slate-400 italic text-center mt-10 border-t border-slate-100 pt-3">
                  Phiếu thu điện tử này được tạo tự động bởi hệ thống AI Banking Gateway.
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-3">
              <button
                onClick={() => downloadReceiptHtml(previewReceipt)}
                className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition"
              >
                <Download size={14} /> Tải xuống Phiếu Thu (.html)
              </button>
              <button
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
              >
                <Printer size={14} /> In Phiếu Thu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
