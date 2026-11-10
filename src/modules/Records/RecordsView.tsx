import React, { useState, useEffect, useRef, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import JSZip from "jszip";
import html2canvas from "html2canvas";
import QRCode from "qrcode";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import * as XLSX from "@e965/xlsx";
import {
  Users,
  Camera,
  Briefcase,
  FileText,
  DollarSign,
  Calculator,
  Upload,
  MessageSquare,
  LogOut,
  Shield,
  FileSearch,
  Activity,
  Menu,
  X,
  LayoutDashboard,
  Calendar,
  CalendarDays,
  FolderOpen,
  BarChart3,
  FileSpreadsheet,
  ShieldCheck,
  FileType,
  Bell,
  Settings,
  User,
  ChevronLeft,
  ChevronRight,
  Search,
  Plus,
  Filter,
  Download,
  UploadCloud,
  MoreVertical,
  CheckCircle2,
  Landmark,
  XCircle,
  Clock,
  PieChart,
  Globe,
  Award,
  Edit2,
  Trash2,
  RotateCcw,
  Check,
  Share2,
  Copy,
  ChevronDown,
  RefreshCw,
  AlertCircle,
  Save,
  Printer,
  MapPin,
  Map,
  Building2,
  Phone,
  Eye,
  Send,
  Star,
  ArrowLeft,
  ArrowRightLeft,
  Inbox,
  Trello,
  FileCheck,
  Scale,
  Gavel,
  BookOpen,
  BellRing,
  FileSignature,
  Wand2,
  TrendingUp,
  Image as ImageIcon,
  Video,
  Paperclip,
  AlertTriangle,
  CheckCircle,
  QrCode,
  Info,
  Loader2,
  Database,
  Zap,
  Sparkles,
  Moon,
  Sun,
  Cpu,
  Server,
  Maximize2,
  Minimize2,
  Bot,
  History,
} from "lucide-react";
import { api } from "../../components/erp/erpApi";
import { filterNonAdminPersonnel, formatPersonnelLabel } from "../../utils/personnelFilters";
import { DEFAULT_BRANCH_OPTIONS, filterPersonnelByBranch, isManagerLikePersonnel, isStaffLikePersonnel, isUserInBranch, normalizeBranchName } from "../../components/erp/branchHelpers";
import { shouldOpenCaseReceipt } from "../../utils/contractReceipt";
import { formatMoneyNumber, getRemainingPaymentValue, syncContractDetailsFromClientData, buildLegalCaseAnalysisPrompt } from "../../components/erp/erpDomainHelpers";
import { dedupeRecordsById } from "../../components/erp/recordHelpers";
import { formatCaseCode, formatDisplayDate } from "../../components/erp/erpFormatters";
import { getCanonicalCaseCode } from "../../utils/formatCaseCode";
import { getLunarDate } from "../../components/erp/lunarDate";
import { getRevenueValue, sumRecordRevenue } from "../../components/erp/financeHelpers";
import { canUserDeleteRecord, canUserEditRecord, checkPersonalAccess as isPersonalAccessAllowed, getRecordRevenueValue, isRecordOverdue, matchesRecordSearch } from "../../components/erp/recordAccessHelpers";
import { getRecordBlacklistViolations } from "../../components/erp/blacklist";
import {
  BRANCH_OPTIONS,
  CATEGORY_OPTIONS,
  CONSULTING_STEP_OPTIONS,
  COURT_OPTIONS,
  DOMAIN_OPTIONS,
  GENDER_OPTIONS,
  PRIORITY_OPTIONS,
  ROLE_OPTIONS,
  STATUS_OPTIONS,
  STEP_OPTIONS,
  Combobox,
} from "../../components/erp/ERPFormControls";
import { cn } from "../../components/erp/erpUiHelpers";
import { handleDownloadContract, processUploadedContract } from "../../utils/contractUtils";
import { translateRole } from "../../components/erp/erpUserFormatters";
import { uploadRecordAttachment } from "../../utils/recordAttachments";
import { formatLocalDateISO } from "../../utils/dateFormat";
import { getCaseProgressSummary } from "../cases/caseProgress";
import CaseReceiptModal from "../../components/CaseReceiptModal";
import type { CaseReceiptDraft } from "../../utils/caseReceipt";
import { resolveRecordIdentityForSave } from "../../utils/recordIdentity";
import CaseCollaborationPanel from "./CaseCollaborationPanel";
import {
  ERPRecordHeader,
  ERPRecordFilters,
  ERPRecordToolbar,
  ERPRecordStatusBar,
  ERPRecordGridView,
  ERPRecordListView,
  ERPRecordBasicInfo,
  ERPRecordContractInfo,
  ERPRecordWorkContent,
  ERPRecordStatusCase,
  ERPRecordDocumentSections,
  ERPRecordCaseDetails,
  ERPDeleteConfirmModal,
  ERPContractDetailsModal,
  ERPAIAnalysisModal,
  ERPChatModals,
  CccdOcrScanner,
  YeastarSoftphone,
} from "../../components/erp/ERPModuleRegistry";

const syncToFirebase = async (record: any) => {
  return record;
};


export default function RecordsView({
  activeModule,
  language,
  user,
  records,
  updateRecords,
  contractToView,
  setContractToView,
  myPermissions,
  users,
  unreadInternalChats,
  selectedCategoryProp,
  setSelectedCategoryProp,
  onCloseContractDetails,
  isDossierReportLocked = () => false,
  unlockRequests = [],
  fetchUnlockRequests = () => {},
  events = [],
  setEvents = () => {},
  notifications = [],
  setNotifications = () => {},
  dynamicBranchOptions: passedBranchOptions = DEFAULT_BRANCH_OPTIONS,
  onDeleteRecord = () => {},
  searchQueryProp,
  setSearchQueryProp,
  selectedBranchProp,
  setSelectedBranchProp,
  selectedAssigneeProp,
  setSelectedAssigneeProp,
  selectedStatusProp,
  setSelectedStatusProp,
  selectedPriorityProp,
  setSelectedPriorityProp,
  selectedSortByProp,
  setSelectedSortByProp,
  itemsPerPageProp,
  setItemsPerPageProp,
  trashToast,
  setTrashToast,
  renderLoadMoreControls,
  hasNextPageProp,
  caseTypes = [],
}: {
  activeModule: string;
  language: "vi" | "en";
  user?: any;
  records: any[];
  updateRecords: (records: any[], changedRecord?: any, deletedId?: string) => void;
  contractToView?: { record: any; type: "HĐDVPL" | "HĐUQ" } | null;
  setContractToView?: (val: null) => void;
  myPermissions?: any;
  users?: any[];
  unreadInternalChats?: Record<string, number>;
  selectedCategoryProp?: string;
  setSelectedCategoryProp?: (category: string) => void;
  onCloseContractDetails?: () => void;
  isDossierReportLocked?: (record: any) => boolean;
  unlockRequests?: any[];
  fetchUnlockRequests?: () => void;
  events?: any[];
  setEvents?: (events: any[]) => void;
  notifications?: any[];
  setNotifications?: (notifs: any[]) => void;
  dynamicBranchOptions?: string[];
  onDeleteRecord?: (id: string) => void;
  searchQueryProp?: string;
  setSearchQueryProp?: (val: string) => void;
  selectedBranchProp?: string;
  setSelectedBranchProp?: (val: string) => void;
  selectedAssigneeProp?: string;
  setSelectedAssigneeProp?: (val: string) => void;
  selectedStatusProp?: string;
  setSelectedStatusProp?: (val: string) => void;
  selectedPriorityProp?: string;
  setSelectedPriorityProp?: (val: string) => void;
  selectedSortByProp?: string;
  setSelectedSortByProp?: (val: string) => void;
  itemsPerPageProp?: number;
  setItemsPerPageProp?: (val: number) => void;
  trashToast?: any;
  setTrashToast?: (val: any) => void;
  renderLoadMoreControls?: (displayCount?: number) => React.ReactNode;
  hasNextPageProp?: boolean;
  caseTypes?: string[];
}) {
  // Exclude Administrator accounts and filter for Manager vs Staff role categories based on the real-time users prop
  const nonAdmins = React.useMemo(() => {
    return filterNonAdminPersonnel((users || []) as any[]).filter((u: any) => (u.role || "").toLowerCase() !== "client");
  }, [users]);

  const dynamicBranchOptions = React.useMemo(() => {
    if (passedBranchOptions && passedBranchOptions.length > 0) {
      return passedBranchOptions;
    }
    return DEFAULT_BRANCH_OPTIONS;
  }, [passedBranchOptions]);

  const dynamicStaffOptions = React.useMemo(() => {
    return nonAdmins.map((u: any) => u.name || u.username);
  }, [nonAdmins]);

  const dynamicUserAccountOptions = React.useMemo(() => {
    return nonAdmins.map((u: any) => formatPersonnelLabel(u));
  }, [nonAdmins]);

  const dynamicStaffAccountOptions = React.useMemo(() => {
    return nonAdmins.map((u: any) => ({
      label: formatPersonnelLabel(u),
      value: u.name || u.username,
    }));
  }, [nonAdmins]);

  const [formData, setFormData] = useState<any>({
    id: "",
    systemId: "",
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
    paymentInstallment1: "",
    paymentInstallment2: "",
    remainingPayment: "",
    paymentDate: "",
    paymentMethod: "",
    vatIncluded: "",
    vatPercent: "",
    contractDetails: {},
  });

  const dynamicManagerOptions = React.useMemo(() => {
    const branchFiltered = filterPersonnelByBranch(nonAdmins, formData.branch);
    const managers = branchFiltered.filter(isManagerLikePersonnel);
    const finalUsers = managers.length > 0 ? managers : branchFiltered;

    return finalUsers.map((u: any) => ({
      label: formatPersonnelLabel(u),
      value: u.name || u.username,
    }));
  }, [nonAdmins, formData.branch]);

  const dynamicAssigneeOptions = React.useMemo(() => {
    const branchFiltered = filterPersonnelByBranch(nonAdmins, formData.branch);
    const staff = branchFiltered.filter((u: any) => !isManagerLikePersonnel(u) && isStaffLikePersonnel(u));
    const finalUsers = staff.length > 0 ? staff : branchFiltered;

    return finalUsers.map((u: any) => ({
      label: formatPersonnelLabel(u),
      value: u.name || u.username,
    }));
  }, [nonAdmins, formData.branch]);
  const [viewingRecord, setViewingRecord] = useState<any>(null);
  const [showAddRecord, setShowAddRecord] = useState(false);
  const [caseReceiptRecord, setCaseReceiptRecord] = useState<Record<string, unknown> | null>(null);
  const [isSubmittingRecord, setIsSubmittingRecord] = useState(false);
  const [showYeastar, setShowYeastar] = useState(false);
  const [activeCallDossierId, setActiveCallDossierId] = useState<string | null>(null);
  const [yeastarPosition, setYeastarPosition] = useState({ x: 900, y: 150 });
  const [isDraggingYeastar, setIsDraggingYeastar] = useState(false);
  const dragRef = useRef<{ startX: number; startY: number; posX: number; posY: number }>({ startX: 0, startY: 0, posX: 0, posY: 0 });
  const [showCccdScanner, setShowCccdScanner] = useState(false);
  const [showContractDetailsModal, setShowContractDetailsModal] =
    useState(false);
  const [selectedContractType, setSelectedContractType] = useState<
    "HĐDVPL" | "HĐUQ" | null
  >(null);
  const handleCloseContractDetails = () => {
    setShowContractDetailsModal(false);
    if (onCloseContractDetails) {
      onCloseContractDetails();
    }
  };
  const [localItemsPerPage, setLocalItemsPerPage] = useState(10);
  const itemsPerPage = itemsPerPageProp !== undefined ? itemsPerPageProp : localItemsPerPage;
  const setItemsPerPage = setItemsPerPageProp !== undefined ? setItemsPerPageProp : setLocalItemsPerPage;
  const hasNextPage = hasNextPageProp !== undefined ? hasNextPageProp : false;
  const [currentPage, setCurrentPage] = useState(1);

  const [viewMode, setViewMode] = useState<
    "grid" | "list" | "kanban" | "admin"
  >("grid");
  const [activeTab, setActiveTab] = useState("all");

  const [isProcessingQR, setIsProcessingQR] = useState(false);
  const [qrFileUrl, setQrFileUrl] = useState<string | null>(null);
  const [copiedPhoneId, setCopiedPhoneId] = useState<string | null>(null);

  const handleCopyPhone = (id: string, phone: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!phone) return;
    try {
      navigator.clipboard?.writeText(phone);
      setCopiedPhoneId(id);
      setTimeout(() => setCopiedPhoneId(null), 2000);
    } catch {}
  };

  // Yeastar dragging & call synchronization effects
  const handleMouseDownYeastar = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest(".drag-handle")) {
      setIsDraggingYeastar(true);
      dragRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        posX: yeastarPosition.x,
        posY: yeastarPosition.y,
      };
      e.preventDefault();
    }
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDraggingYeastar) return;
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      setYeastarPosition({
        x: Math.max(10, Math.min(window.innerWidth - 340, dragRef.current.posX + dx)),
        y: Math.max(10, Math.min(window.innerHeight - 560, dragRef.current.posY + dy)),
      });
    };

    const handleMouseUp = () => {
      setIsDraggingYeastar(false);
    };

    if (isDraggingYeastar) {
      window.addEventListener("mousemove", handleMouseMove);
      window.addEventListener("mouseup", handleMouseUp);
    }

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isDraggingYeastar, yeastarPosition]);

  useEffect(() => {
    const handleCallStart = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail && customEvent.detail.dossierId) {
        setActiveCallDossierId(customEvent.detail.dossierId);
      }
      setShowYeastar(true);
    };

    const handleCallEnd = (e: Event) => {
      const customEvent = e as CustomEvent;
      const detail = customEvent.detail;
      
      if (detail && detail.dossierId) {
        setActiveCallDossierId((prev) => prev === detail.dossierId ? null : prev);
        
        // Automated Work Flow: Auto-generate Speech to Text and AI Summary
        const dossierId = detail.dossierId;
        const callLog = detail.log;
        
        if (callLog) {
          let foundRecord = records.find(r => r.id === dossierId);
          if (foundRecord) {
            let clientName = foundRecord.client || callLog.name || "Khách hàng";
            let clientPhone = foundRecord.clientPhone || callLog.phone || "0905123456";
            let complianceStatus = callLog.isViolated ? "Vi phạm" : "Tuân thủ";
            
            let practiceArea = foundRecord.practice_area || "tu_van";
            let category = foundRecord.category || "Tư vấn";
            let priority = foundRecord.priority || "Bình thường";
            let status = foundRecord.status || "Đang tư vấn";
            let contractProbability = "85%";
            let urgency = "★★★★☆ (Cao)";
            let missingDocs = ["Chứng minh nhân dân / CCCD", "Tài liệu chứng cứ liên quan"];
            let suggestedLawyer = foundRecord.mainAssignee || "Luật sư Lê Ánh Dương";
            let resultNotes = "Khách hàng đồng ý chuẩn bị hồ sơ để văn phòng đại diện làm việc.";
            
            // Customize based on simulation transcripts
            if (callLog.transcript.includes("bôi trơn") || callLog.transcript.includes("hối lộ")) {
              status = "Rà soát nội bộ";
              urgency = "★★★★★ (Khẩn cấp)";
              contractProbability = "0% (Hạn chế giao dịch)";
              resultNotes = "AI PHÁT HIỆN VI PHẠM PHÁP LUẬT & ĐẠO ĐỨC NGHỀ NGHIỆP: Nhân viên đề xuất bôi trơn cán bộ. Đã tự động phong tỏa hồ sơ và chuyển ban giám đốc rà soát kỷ luật.";
              priority = "Khẩn cấp";
            } else if (callLog.transcript.includes("trễ hạn") || callLog.transcript.includes("Landmark")) {
              status = "Đang giải quyết (Trễ hạn)";
              urgency = "★★★★★ (Khẩn cấp)";
              contractProbability = "70%";
              resultNotes = "AI phát hiện sai sót trễ hạn nộp hồ sơ Landmark 3 ngày. Khách hàng đang bức xúc. Đề xuất lãnh đạo can thiệp xoa dịu khách hàng gấp.";
              priority = "Khẩn cấp";
              missingDocs = ["Hợp đồng mua bán Landmark", "Hóa đơn đóng tiền đợt 1,2,3", "Thông báo trễ bàn giao từ CĐT"];
            } else if (callLog.transcript.includes("đất") || callLog.transcript.includes("Sổ đỏ") || callLog.transcript.includes("tranh chấp")) {
              status = "Đã tư vấn";
              urgency = "★★★★☆ (Cao)";
              contractProbability = "92%";
              resultNotes = "Tư vấn tranh chấp ranh giới quyền sử dụng đất. Đất có sổ đỏ ranh giới rõ ràng nhưng bị chồng lấn. Đề xuất hòa giải cơ sở trước khi khởi kiện.";
              priority = "Cao";
              missingDocs = ["Sổ đỏ gốc (bản sao)", "CCCD hai bên", "Biên bản hòa giải không thành của UBND xã", "Trích lục bản đồ địa chính"];
            } else {
              status = "Đã tư vấn";
              urgency = "★★★☆☆ (Bình thường)";
              contractProbability = "85%";
              resultNotes = "Tư vấn pháp lý sơ bộ thành công qua điện thoại Yeastar. Khách hàng đã hiểu quyền lợi và nghĩa vụ của mình, hẹn ngày đến văn phòng ký kết HĐDVPL.";
            }

            const timeStr = `${new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })} - ${new Date().toLocaleDateString("vi-VN")}`;
            
            const aiSummaryMarkdown = `
### 🤖 BIÊN BẢN TƯ VẤN PHÁP LÝ TỰ ĐỘNG (AI SYSTEM)
- **Thời điểm gọi**: ${timeStr}
- **Khách hàng**: ${clientName} (${clientPhone})
- **Chuyên viên tư vấn**: ${callLog.staffName || "Chuyên viên"}
- **Thời lượng cuộc gọi**: ${callLog.duration} giây
- **Kiểm soát chất lượng (Compliance)**: ${callLog.isViolated ? "🔴 VI PHẠM BLACKLIST" : "🟢 HOÀN TOÀN TUÂN THỦ"}

---

#### 1. BẢN GHI LỜI THOẠI (SPEECH TO TEXT):
${callLog.transcript.split("\n").map((line: string) => `> *${line}*`).join("\n")}

---

#### 2. KẾT QUẢ ĐÁNH GIÁ CUỘC GỌI TỪ AI:
- **Lĩnh vực phân loại**: ${category === "Tư vấn" ? "Tư vấn pháp luật dân sự & đất đai" : category}
- **Độ khẩn cấp vụ việc**: ${urgency}
- **Khả năng ký hợp đồng**: **${contractProbability}**
- **Luật sư phụ trách tối ưu**: **${suggestedLawyer}**

---

#### 3. DANH SÁCH TÀI LIỆU CẦN THU THẬP BỔ SUNG:
${missingDocs.map(doc => `- [ ] ${doc}`).join("\n")}

---

#### 4. KẾT LUẬN & ĐỀ XUẤT HÀNH ĐỘNG TIẾP THEO:
- **Nội dung xử lý**: ${resultNotes}
- **Lịch nhắc hẹn tự động**: Đã tạo lịch hẹn tự động cho Chuyên viên gọi lại chăm sóc sau 24 giờ.
`;

            const updatedRecord = {
              ...foundRecord,
              status,
              priority,
              generalNote: (foundRecord.generalNote ? foundRecord.generalNote + "\n\n" : "") + aiSummaryMarkdown,
              aiSummaryText: aiSummaryMarkdown,
              complianceStatus,
              contractProbability,
              urgency,
              missingDocs,
              lastCallTimestamp: timeStr,
              lastCallStatus: "connected",
              lastCallDuration: callLog.duration,
              transcriptText: callLog.transcript,
            };

            // Save & Sync through updateRecords
            const nextRecords = records.map(r => r.id === dossierId ? updatedRecord : r);
            updateRecords(nextRecords, updatedRecord);

            // Update viewing record in real time!
            if (viewingRecord && viewingRecord.id === dossierId) {
              setViewingRecord(updatedRecord);
            }

            // Create Calendar Event for automated callback
            const todayStr = formatLocalDateISO();
            const tomorrow = new Date();
            tomorrow.setDate(tomorrow.getDate() + 1);
            const tomorrowStr = formatLocalDateISO(tomorrow);

            const followUpEvent = {
              id: Date.now() + Math.random(),
              title: `[Tự động] Gọi lại chăm sóc: ${clientName}`,
              date: tomorrowStr,
              startDate: tomorrowStr,
              start: "09:00",
              startTime: "09:00",
              end: "10:00",
              endTime: "10:00",
              type: "Tư vấn",
              location: "Tổng đài Yeastar",
              priority: callLog.isViolated ? "Khẩn cấp" : "Bình thường",
              allDay: false,
              reminder: "15_min",
              notes: `Hệ thống tự động nhắc lịch chăm sóc khách hàng ${clientName} (${clientPhone}) sau cuộc gọi ngày ${timeStr}.\nKhả năng ký HĐ: ${contractProbability}.`,
              color: callLog.isViolated ? "rose" : "amber",
              icon: "PhoneCall"
            };
            if (setEvents) {
              setEvents([...events, followUpEvent]);
            }

            // Create live system notifications
            const systemNotif = {
              id: Date.now() + Math.random(),
              title: callLog.isViolated 
                ? `[CẢNH BÁO AI] Phát hiện vi phạm cuộc gọi ${dossierId}`
                : `[AI HOÀN THÀNH BIÊN BẢN] Tự động cập nhật hồ sơ ${dossierId}`,
              content: callLog.isViolated
                ? `AI phát hiện từ khóa cấm trong đàm thoại của nhân viên ${callLog.staffName}. Trạng thái hồ sơ chuyển sang Rà soát.`
                : `Hệ thống đã tự động lập biên bản tư vấn, cập nhật tài liệu cần thu thập và tạo lịch hẹn gọi lại chăm sóc khách hàng ${clientName}.`,
              time: timeStr,
              read: false,
              importance: callLog.isViolated ? "high" : "normal",
              sendTo: "all",
              selectedUsers: [],
              selectedCases: [dossierId],
              sender: "AI Telephony Assistant",
              displaySendTo: "Tất cả",
            };
            if (setNotifications) {
              setNotifications([systemNotif, ...(notifications || [])]);
            }
          }
        }
      } else {
        setActiveCallDossierId(null);
      }
    };

    window.addEventListener("yeastar-call", handleCallStart);
    window.addEventListener("yeastar-call-ended", handleCallEnd);

    return () => {
      window.removeEventListener("yeastar-call", handleCallStart);
      window.removeEventListener("yeastar-call-ended", handleCallEnd);
    };
  }, [records, updateRecords, viewingRecord, setViewingRecord, language, setEvents, events, setNotifications, notifications]);

  const handleFileUploadWithQR = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessingQR(true);
    setQrFileUrl(null);
    try {
      const record =
        formData && formData.title ? formData : viewingRecord || {};
      const contractId =
        selectedContractType === "HĐDVPL"
          ? record.contractId || record.id
          : record.authContractId || record.id;

      const requesterName =
        record.contractDetails?.requesterName ||
        record.clientName ||
        record.client ||
        "";
      const title = record.title || "Không xác định";
      const category = record.category || "Không xác định";
      const status = record.status || "Chưa rõ";
      const workStatus = record.workStatus || "Chưa cập nhật";
      const assignee = record.mainAssignee || "Chưa phân công";

      const lookupId = record.systemId || record.id || contractId || "UNKNOWN";
      const court = record.courtRegion || record.court || "Chưa cập nhật";

      const qrData = `${window.location.origin}/qr/${encodeURIComponent(lookupId)}`;

      const qrDataUrl = await QRCode.toDataURL(qrData, {
        width: 150,
        margin: 1,
        color: {
          dark: "#000000",
          light: "#ffffff",
        },
      });

      const arrayBuffer = await file.arrayBuffer();
      const pdfDoc = await PDFDocument.load(arrayBuffer);

      const qrImage = await pdfDoc.embedPng(qrDataUrl);
      const qrDims = qrImage.scale(1);

      const pages = pdfDoc.getPages();
      const lastPage = pages[pages.length - 1];

      const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

      lastPage.drawImage(qrImage, {
        x: 40,
        y: 40,
        width: qrDims.width,
        height: qrDims.height,
      });

      const normalizeForPdf = (str: string) => {
        return str
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/đ/g, "d")
          .replace(/Đ/g, "D");
      };

      pages.forEach((page) => {
        page.drawText(normalizeForPdf(lookupId), {
          x: 40,
          y: 20,
          size: 10,
          font: font,
          color: rgb(0, 0, 0),
        });
      });

      const pdfBytes = await pdfDoc.save();
      const blob = new Blob([pdfBytes as any], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      setQrFileUrl(url);
    } catch (error) {
      console.error("Error adding QR to file:", error);
      alert(
        "Có lỗi xảy ra khi gắn QR vào file. Vui lòng đảm bảo bạn chọn đúng định dạng PDF.",
      );
    } finally {
      setIsProcessingQR(false);
      if (e.target) {
        e.target.value = ""; // Reset input
      }
    }
  };

  useEffect(() => {
    const handleSetTab = (e: any) => {
      if (e.detail) {
        setActiveTab(e.detail);
      }
    };
    window.addEventListener("set-record-tab", handleSetTab);
    return () => window.removeEventListener("set-record-tab", handleSetTab);
  }, []);
  const [showChatModal, setShowChatModal] = useState(false);
  const [showInternalChatModal, setShowInternalChatModal] = useState(false);
  const [showAIModal, setShowAIModal] = useState(false);
  const [aiAnalysisResult, setAiAnalysisResult] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [kanbanGroupBy, setKanbanGroupBy] = useState<
    "status" | "assignee" | "category"
  >("status");
  const [selectedRecord, setSelectedRecord] = useState<any>(null);
  const [attachmentUploadFiles, setAttachmentUploadFiles] = useState<File[]>([]);

  useEffect(() => {
    if (viewingRecord && viewingRecord.id && viewingRecord.viewed === false) {
      const updated = { ...viewingRecord, viewed: true };
      setViewingRecord(updated);
      updateRecords(
        records.map((r) => (r.id === viewingRecord.id ? updated : r)),
        updated
      );
    }
  }, [viewingRecord, records, updateRecords]);

  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>("");
  const [reviewerName, setReviewerName] = useState<string>("");
  const [isCopiedReview, setIsCopiedReview] = useState<boolean>(false);

  useEffect(() => {
    if (viewingRecord) {
      const rev = viewingRecord.clientReview || {};
      setReviewRating(rev.rating || 5);
      setReviewComment(rev.comment || "Luật sư tư vấn rất tận tâm, chuyên nghiệp, hỗ trợ kịp thời và xử lý hồ sơ nhanh gọn hơn cam kết. Rất hài lòng!");
      setReviewerName(rev.reviewerName || viewingRecord.client || "Khách hàng ẩn danh");
    }
  }, [viewingRecord?.id]);

  const [attachmentAbbrs, setAttachmentAbbrs] = useState<Record<number, string>>({});
  const [showAttachmentModal, setShowAttachmentModal] = useState(false);
  const [globalRecordTypes, setGlobalRecordTypes] = useState<any[]>([]);

  useEffect(() => {
    if (showAIModal && (selectedRecord || viewingRecord)) {
      const record = selectedRecord || viewingRecord;
      const errorInfo = language === "vi" ? "Lỗi phân tích: " : "Analysis Error: ";
      const prompt = buildLegalCaseAnalysisPrompt(record, language);
      const caseId = record.id !== undefined && record.id !== null ? String(record.id) : "";

      setAiAnalysisResult(null);
      setIsAnalyzing(true);
      import("../../services/ai.service").then(({ askAI }) => {
        askAI(prompt, [], undefined, caseId ? { caseId } : {}).then((res) => {
          setAiAnalysisResult(res);
        }).catch((err) => {
          const missingKey = String(err.message || '').toLowerCase().includes('api key') || String(err.message || '').toLowerCase().includes('chưa cấu hình');
          if (missingKey) {
            const currentStatus = record.status || 'Chưa cập nhật';
            const missingFields = ['client', 'mainAssignee', 'court', 'workStatus']
              .filter(field => !record[field])
              .map(field => `- ${field}`)
              .join('\n') || '- Không phát hiện trường dữ liệu bắt buộc đang trống';
            setAiAnalysisResult(`## Phân tích sơ bộ hồ sơ\n\n> Chưa cấu hình API Key AI. Nội dung dưới đây là kiểm tra tự động từ dữ liệu ERP, không phải kết luận pháp lý của AI.\n\n### Tổng quan\n- **Mã hồ sơ:** ${getCanonicalCaseCode(record)}\n- **Mã hệ thống:** ${record.systemId || record.id || 'Chưa có'}\n- **Tên vụ việc:** ${record.title || 'Chưa có'}\n- **Trạng thái:** ${currentStatus}\n- **Khách hàng:** ${record.client || 'Chưa cập nhật'}\n- **Người phụ trách:** ${record.mainAssignee || 'Chưa phân công'}\n\n### Rủi ro vận hành cần kiểm tra\n${missingFields}\n\n### Việc cần làm tiếp theo\n1. Bổ sung các thông tin còn thiếu trong hồ sơ.\n2. Cập nhật ghi chú tiến độ sau mỗi mốc xử lý.\n3. Cấu hình API Key trong **Cài đặt AI** để chạy phân tích pháp lý, viện dẫn căn cứ và đề xuất chuyên sâu.`);
          } else {
            setAiAnalysisResult(errorInfo + err.message);
          }
        }).finally(() => {
          setIsAnalyzing(false);
        });
      });
    }
  }, [showAIModal, selectedRecord, viewingRecord, language]);

  useEffect(() => {
    const fetchRecordTypes = async () => {
      try {
        const data = await api.req("/api/record-types");
        setGlobalRecordTypes(data);
      } catch (e) {
        console.error("Error fetching record types:", e);
      }
    };
    fetchRecordTypes();
  }, []);

  // Moved formData useState up to enable dependency tracking in dynamic option memos

  useEffect(() => {
    const remaining = getRemainingPaymentValue(
      formData.feeAmount,
      formData.paymentInstallment1,
      formData.paymentInstallment2,
    );
    const formattedRemaining = formatMoneyNumber(remaining);

    if (formData.remainingPayment !== formattedRemaining) {
      setFormData((prev: any) => ({
        ...prev,
        remainingPayment: formattedRemaining,
      }));
    }
  }, [formData.feeAmount, formData.paymentInstallment1, formData.paymentInstallment2, formData.remainingPayment]);

  useEffect(() => {
    const nextFormData = syncContractDetailsFromClientData(formData);
    if (nextFormData !== formData) {
      setFormData(nextFormData);
    }
  }, [
    formData.clientName,
    formData.clientDob,
    formData.clientIdCard,
    formData.clientPhone,
    formData.clientAddress,
    formData.caseDescription,
    formData.courtRegion,
    formData.contractDetails,
  ]);

  const [chatMessages, setChatMessages] = useState<
    {
      sender: string;
      text: string;
      time: string;
      type?: "text" | "image" | "video" | "file";
      fileUrl?: string;
      fileName?: string;
    }[]
  >([
    {
      sender: "user",
      text: "Xin chào, tôi muốn hỏi về tiến độ hồ sơ.",
      time: "10:00 AM",
    },
    {
      sender: "editor",
      text: "Chào bạn, hồ sơ của bạn đang được xử lý ở bước thẩm định.",
      time: "10:05 AM",
    },
  ]);
  const [newMessage, setNewMessage] = useState("");

  const handleFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    type: "image" | "video" | "file",
  ) => {
    const file = e.target.files?.[0];
    if (file) {
      const fileUrl = URL.createObjectURL(file);
      setChatMessages([
        ...chatMessages,
        {
          sender: "user",
          text: `Đã gửi ${type === "image" ? "hình ảnh" : type === "video" ? "video" : "tệp tin"}`,
          time: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
          type,
          fileUrl,
          fileName: file.name,
        },
      ]);
    }
  };

  useEffect(() => {
    if (contractToView && contractToView.record) {
      setViewingRecord(contractToView.record);
      setFormData({
        ...formData,
        ...contractToView.record,
        contractDetails: contractToView.record.contractDetails || {},
      });
      setSelectedContractType(contractToView.type);
      setShowContractDetailsModal(true);
      if (setContractToView) {
        setContractToView(null);
      }
    }
  }, [contractToView]);

  const t = {
    vi: {
      addRecord: "Thêm mới",
      importExcel: "Nhập Excel",
      exportExcel: "Xuất Excel",
      addRecordTitle: "Thêm hồ sơ mới",
      recordId: "Mã hồ sơ",
      recordIdPlaceholder: "Nhập mã hồ sơ",
      caseName: "Tên vụ việc",
      caseNamePlaceholder: "Nhập tên vụ việc",
      client: "Khách hàng",
      clientPlaceholder: "Nhập tên khách hàng",
      lawyer: "Luật sư phụ trách",
      selectLawyer: "Chọn luật sư",
      specialist: "Chuyên viên phụ trách",
      selectSpecialist: "Chọn chuyên viên",
      court: "Tòa án",
      courtPlaceholder: "Nhập tên tòa án",
      status: "Trạng thái",
      notes: "Ghi chú thêm",
      notesPlaceholder: "Nhập ghi chú (nếu có)",
      cancel: "Hủy",
      save: "Lưu hồ sơ",
      view: "Xem",
      items: "mục",
      statusNew: "Tiếp nhận",
      statusProcessing: "Đang xử lý",
      statusCompleted: "Hoàn thành",
      statusPending: "Chờ xử lý",
      showing: "Đang xem",
      to: "đến",
      inTotal: "trong tổng số",
      records: "hồ sơ",
      prev: "Trước",
      next: "Tiếp",
      importAlert: "Tính năng nhập Excel đang được phát triển.",
      exportAlert: "Tính năng xuất Excel đang được phát triển.",
      all: "Tất cả",
      total: "Tổng số",
      aiAnalysis: "Phân tích & Đề xuất AI",
      chat: "Trao đổi",
      sendMessage: "Gửi tin nhắn",
      typeMessage: "Nhập tin nhắn...",
      selectBranch: "Chọn chi nhánh",
      selectCategory: "Chọn loại hồ sơ",
      allStatuses: "Tất cả trạng thái",
      search: "Tìm kiếm...",
      deadline: "Deadline",
      actions: "Hành động",
      viewDetails: "Xem chi tiết",
    },
    en: {
      addRecord: "Add new",
      importExcel: "Import Excel",
      exportExcel: "Export Excel",
      addRecordTitle: "Add new record",
      recordId: "Record ID",
      recordIdPlaceholder: "Enter record ID",
      caseName: "Case name",
      caseNamePlaceholder: "Enter case name",
      client: "Client",
      clientPlaceholder: "Enter client name",
      lawyer: "Lawyer in charge",
      selectLawyer: "Select lawyer",
      specialist: "Specialist in charge",
      selectSpecialist: "Select specialist",
      court: "Court",
      courtPlaceholder: "Enter court name",
      status: "Status",
      notes: "Additional notes",
      notesPlaceholder: "Enter notes (if any)",
      cancel: "Cancel",
      save: "Save record",
      view: "Show",
      items: "entries",
      statusNew: "Received",
      statusProcessing: "Processing",
      statusCompleted: "Completed",
      statusPending: "Pending",
      showing: "Showing",
      to: "to",
      inTotal: "of",
      records: "entries",
      prev: "Previous",
      next: "Next",
      importAlert: "Import Excel feature is under development.",
      exportAlert: "Export Excel feature is under development.",
      all: "All",
      total: "Total",
      aiAnalysis: "AI Analysis & Recommendation",
      chat: "Chat",
      sendMessage: "Send",
      typeMessage: "Type a message...",
      selectBranch: "Select branch",
      selectCategory: "Select category",
      allStatuses: "All statuses",
      search: "Search...",
      deadline: "Deadline",
      actions: "Actions",
      viewDetails: "View details",
    },
  }[language];

  const [localSearchQuery, setLocalSearchQuery] = useState("");
  const searchQuery = searchQueryProp !== undefined ? searchQueryProp : localSearchQuery;
  const setSearchQuery = setSearchQueryProp !== undefined ? setSearchQueryProp : setLocalSearchQuery;

  const [localSelectedCategory, setLocalSelectedCategory] = useState("");
  const selectedCategory = selectedCategoryProp !== undefined ? selectedCategoryProp : localSelectedCategory;
  const setSelectedCategory = setSelectedCategoryProp !== undefined ? setSelectedCategoryProp : setLocalSelectedCategory;

  const [localSelectedBranch, setLocalSelectedBranch] = useState("");
  const selectedBranch = selectedBranchProp !== undefined ? selectedBranchProp : localSelectedBranch;
  const setSelectedBranch = setSelectedBranchProp !== undefined ? setSelectedBranchProp : setLocalSelectedBranch;

  const [localSelectedAssignee, setLocalSelectedAssignee] = useState("");
  const selectedAssignee = selectedAssigneeProp !== undefined ? selectedAssigneeProp : localSelectedAssignee;
  const setSelectedAssignee = setSelectedAssigneeProp !== undefined ? setSelectedAssigneeProp : setLocalSelectedAssignee;

  const [localSelectedStatus, setLocalSelectedStatus] = useState("");
  const selectedStatus = selectedStatusProp !== undefined ? selectedStatusProp : localSelectedStatus;
  const setSelectedStatus = setSelectedStatusProp !== undefined ? setSelectedStatusProp : setLocalSelectedStatus;

  const [localSelectedPriority, setLocalSelectedPriority] = useState("");
  const selectedPriority = selectedPriorityProp !== undefined ? selectedPriorityProp : localSelectedPriority;
  const setSelectedPriority = setSelectedPriorityProp !== undefined ? setSelectedPriorityProp : setLocalSelectedPriority;

  const [localSelectedSortBy, setLocalSelectedSortBy] = useState("newest");
  const selectedSortBy = selectedSortByProp !== undefined ? selectedSortByProp : localSelectedSortBy;
  const setSelectedSortBy = setSelectedSortByProp !== undefined ? setSelectedSortByProp : setLocalSelectedSortBy;
  const [editingRecord, setEditingRecord] = useState<any>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(
    null,
  );

  const canViewAll = myPermissions
    ? myPermissions.viewAllRecords
    : [
        "admin",
        "manager",
        "head_of_department",
        "director",
        "deputyDirector",
        "deputy_director",
        "manage",
      ].includes(user?.role || "");

  const hasPersonalAccess = (record: any) => isPersonalAccessAllowed(record, user);

  const isOverdue = (deadlineStr: string, status: string) => isRecordOverdue(deadlineStr, status);

  const filteredRecords = dedupeRecordsById(records);
  const sortedRecords = filteredRecords;
  const paginatedRecords = filteredRecords;
  const totalPages = hasNextPage ? 2 : 1;

  const uniqueAssignees = useMemo(() => {
    const list = filteredRecords.map((r) => r.mainAssignee).filter(Boolean);
    return Array.from(new Set(list));
  }, [filteredRecords]);

  const canEditRecord = (record: any) => canUserEditRecord(record, myPermissions, user);

  const canDeleteRecord = (record: any) => canUserDeleteRecord(record, myPermissions, user);

  const handlePrevPage = () => {
    if (currentPage > 1) setCurrentPage(currentPage - 1);
  };

  const handleNextPage = () => {
    if (currentPage < totalPages) setCurrentPage(currentPage + 1);
  };

  const handleContractDetailsChange = (field: string, value: any) => {
    let newDetails: any = {
      ...formData.contractDetails,
      [field]: value,
    };
    if (field === "contractStatus") {
      newDetails.contractSignedAt = value === "signed"
        ? newDetails.contractSignedAt || formatLocalDateISO()
        : "";
    }

    if (field === "sameAsRequester" && value === true) {
      newDetails = {
        ...newDetails,
        beneficiaryName: newDetails.requesterName || "",
        beneficiaryDob: newDetails.requesterDob || "",
        beneficiaryIdCard: newDetails.requesterIdCard || "",
        beneficiaryPhone: newDetails.requesterPhone || "",
        beneficiaryEmail: newDetails.requesterEmail || "",
        beneficiaryAddress: newDetails.requesterAddress || "",
      };
    }

    if (field === "sameAsRequester2" && value === true) {
      newDetails = {
        ...newDetails,
        obligorName: newDetails.requesterName || "",
        obligorBusinessId: newDetails.requesterIdCard || "",
        obligorPhone: newDetails.requesterPhone || "",
        obligorEmail: newDetails.requesterEmail || "",
        obligorAddress: newDetails.requesterAddress || "",
      };
    }

    if (newDetails.sameAsRequester) {
      if (field === "requesterName") newDetails.beneficiaryName = value;
      if (field === "requesterDob") newDetails.beneficiaryDob = value;
      if (field === "requesterIdCard") newDetails.beneficiaryIdCard = value;
      if (field === "requesterPhone") newDetails.beneficiaryPhone = value;
      if (field === "requesterEmail") newDetails.beneficiaryEmail = value;
      if (field === "requesterAddress") newDetails.beneficiaryAddress = value;
    }

    if (newDetails.sameAsRequester2) {
      if (field === "requesterName") newDetails.obligorName = value;
      if (field === "requesterIdCard") newDetails.obligorBusinessId = value;
      if (field === "requesterPhone") newDetails.obligorPhone = value;
      if (field === "requesterEmail") newDetails.obligorEmail = value;
      if (field === "requesterAddress") newDetails.obligorAddress = value;
    }

    let updatedFormData = {
      ...formData,
      contractDetails: newDetails,
    };

    if (field === "beneficiaryName") updatedFormData.clientName = value;
    if (field === "beneficiaryDob") updatedFormData.clientDob = value;
    if (field === "beneficiaryIdCard") updatedFormData.clientIdCard = value;
    if (field === "beneficiaryPhone") updatedFormData.clientPhone = value;
    if (field === "beneficiaryAddress") updatedFormData.clientAddress = value;
    if (field === "requestContent") updatedFormData.caseDescription = value;
    if (field === "courtName") updatedFormData.courtRegion = value;

    if (newDetails.sameAsRequester && field.startsWith("requester")) {
      if (field === "requesterName") updatedFormData.clientName = value;
      if (field === "requesterDob") updatedFormData.clientDob = value;
      if (field === "requesterIdCard") updatedFormData.clientIdCard = value;
      if (field === "requesterPhone") updatedFormData.clientPhone = value;
      if (field === "requesterAddress") updatedFormData.clientAddress = value;
    }

    setFormData(updatedFormData);
  };

  const handleSaveRecord = async () => {
    if (isSubmittingRecord) return false;
    setIsSubmittingRecord(true);
    let recordIdentity: { id: string; systemId: string };
    try {
      recordIdentity = resolveRecordIdentityForSave(records, editingRecord, formData.systemId);
    } catch (identityError) {
      console.error("Failed to generate a unique record identity:", identityError);
      alert(language === "vi" ? "Không thể tạo mã hồ sơ an toàn. Vui lòng thử lưu lại." : "Unable to generate a secure record ID. Please try saving again.");
      setIsSubmittingRecord(false);
      return false;
    }
    const recordIdForAttachments = recordIdentity.id;
    const timestamp = new Date().toISOString();
    const actionLog = {
      timestamp,
      user: user?.name,
      action: editingRecord ? "Chỉnh sửa" : "Tạo mới",
    };

    let finalFormData = {
      ...formData,
      id: recordIdForAttachments,
      systemId: recordIdentity.systemId
    };
    if (
      formData.reportDomain ||
      formData.reportDocType ||
      formData.reportNote ||
      (formData.reportFiles && formData.reportFiles.length > 0)
    ) {
      const now = new Date();
      let hours = now.getHours();
      const ampm = hours >= 12 ? "PM" : "AM";
      hours = hours % 12;
      hours = hours ? hours : 12; // the hour '0' should be '12'
      const hoursStr = hours.toString().padStart(2, "0");
      const minutes = now.getMinutes().toString().padStart(2, "0");
      const seconds = now.getSeconds().toString().padStart(2, "0");
      const day = now.getDate().toString().padStart(2, "0");
      const month = (now.getMonth() + 1).toString().padStart(2, "0");
      const year = now.getFullYear();

      const timestampForReport = `${hoursStr}:${minutes}:${seconds} ${ampm} ${day}/${month}/${year}`;

      const getAbbreviation = (text: string) => {
        if (!text) return "DOC";
        return text.split(/[ -]/).filter((word: string) => word.length > 0).map((word: string) => {
          const char = word.charAt(0);
          return char.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toUpperCase();
        }).join("");
      };
      const abbreviation = getAbbreviation(formData.reportDocType);
      let reportAttachments: any[];
      try {
        reportAttachments = await Promise.all((formData.reportFiles || []).map((file: File, index: number) => {
          const ext = file.name.match(/\.[^.]+$/)?.[0] || "";
          return uploadRecordAttachment(file, recordIdForAttachments, api, `${recordIdForAttachments}_${abbreviation}_${index + 1}${ext}`);
        }));
      } catch (error: any) {
        setIsSubmittingRecord(false);
        alert(error?.message || (language === "vi" ? "Không thể tải tài liệu báo cáo lên máy chủ." : "Unable to upload report files to the server."));
        return false;
      }

      const newReport = {
        id: Date.now().toString(),
        timestamp: timestampForReport,
        domain: formData.reportDomain,
        docType: formData.reportDocType,
        note: formData.reportNote,
        files: reportAttachments,
      };

      const updatedAttachments = [...(formData.attachments || []), ...reportAttachments];
      finalFormData = {
        ...formData,
        id: recordIdForAttachments,
        reportHistory: [newReport, ...(formData.reportHistory || [])],
        ...(reportAttachments.length > 0 ? { attachments: updatedAttachments } : {}),
        reportDomain: "",
        reportDocType: "",
        reportNote: "",
        reportFiles: [],
      };
    }

    // Auto-update calendar with "next working time"
    if (finalFormData.nextWorkingDate) {
      const eventDate = finalFormData.nextWorkingDate;
      const eventTime = finalFormData.nextWorkingTime || "08:00";
      const clientName = finalFormData.clientName || finalFormData.client || "Khách hàng";
      const statusValue = finalFormData.status || "vụ án";
      const eventTitle = `Hòa giải (giai đoạn ${statusValue}) vụ việc ${clientName}`;
      
      const alreadyExists = events.some(e => e.date === eventDate && e.title === eventTitle);
      if (!alreadyExists) {
        const newEvent = {
          id: Date.now() + Math.random(),
          title: eventTitle,
          date: eventDate,
          time: eventTime,
          description: `Lịch làm việc tiếp theo cho hồ sơ ${finalFormData.id || finalFormData.systemId || ''}.`,
          category: "Lịch hòa giải",
          created_by: user?.name || "Hệ thống"
        };
        const updatedEvents = [...events, newEvent];
        setEvents(updatedEvents);
        localStorage.setItem("erp_events_v3", JSON.stringify(updatedEvents));
      }
      
      finalFormData.lastWorkDate = eventDate;
      finalFormData.lastWorkTime = eventTime;
    }

    let savedRecord: Record<string, unknown> | null = null;
    const branch = normalizeBranchName(
      finalFormData.branch || editingRecord?.branch || user?.branch || user?.office || "Chi nhánh Hà Nội"
    );
    try {
      if (editingRecord) {
        const updatedRecord = {
          ...editingRecord,
          ...finalFormData,
          branch,
          client: finalFormData.clientName || finalFormData.client || editingRecord.client,
          subAssignee:
            finalFormData.authStaff1 ||
            finalFormData.subAssignee ||
            editingRecord.subAssignee,
          court: finalFormData.courtRegion || finalFormData.court || editingRecord.court,
          auditLogs: [...(editingRecord.auditLogs || []), actionLog],
          practice_area: editingRecord.practice_area || finalFormData.practice_area || "tranh_tung",
        };
        await api.req("/api/erp-records", "POST", { id: editingRecord.id, data: updatedRecord });
        updateRecords(
          records.map((r) => (r.id === editingRecord.id ? updatedRecord : r)),
          updatedRecord
        );
        syncToFirebase(updatedRecord);
        if (viewingRecord?.id === editingRecord.id) {
          setViewingRecord(updatedRecord);
        }
        savedRecord = updatedRecord;
      } else {
        const generatedId = recordIdForAttachments;
        const newRecord = {
          ...finalFormData,
          id: generatedId,
          systemId: recordIdentity.systemId,
          code: finalFormData.code || getCanonicalCaseCode(finalFormData),
          caseCode: finalFormData.code || getCanonicalCaseCode(finalFormData),
          date: finalFormData.date || new Date().toLocaleDateString("vi-VN"),
          client: finalFormData.clientName || finalFormData.client || "Khách hàng",
          role: finalFormData.role || "Khách hàng",
          mainAssignee: finalFormData.mainAssignee || user?.name || "Hệ thống",
          branch,
          userEA: user?.username || "",
          subAssignee: finalFormData.authStaff1 || finalFormData.subAssignee,
          court: finalFormData.courtRegion || finalFormData.court,
          auditLogs: [actionLog],
          viewed: false,
          practice_area: finalFormData.practice_area || "tranh_tung",
        };
        await api.req("/api/erp-records", "POST", { id: generatedId, data: newRecord, createOnly: true });
        updateRecords([newRecord, ...records], newRecord);
        syncToFirebase(newRecord);
        savedRecord = newRecord;
      }
    } catch (saveError) {
      console.error("Failed to save record to server:", saveError);
      const errorMessage = saveError instanceof Error ? saveError.message : "";
      alert(errorMessage || (language === "vi" ? "Lỗi khi lưu hồ sơ lên hệ thống máy chủ!" : "Error saving record to the server."));
      setIsSubmittingRecord(false);
      return false;
    }
    const shouldOpenReceipt = shouldOpenCaseReceipt(finalFormData, editingRecord);
    setShowAddRecord(false);
    setEditingRecord(null);
    if (shouldOpenReceipt && savedRecord) {
      setCaseReceiptRecord(savedRecord);
    }
    setFormData({
      id: "",
      systemId: "",
      code: "",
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
    setTimeout(() => {
      setIsSubmittingRecord(false);
    }, 1000);
    return true;
  };

  const handleEdit = (record: any) => {
    setEditingRecord(record);
    const legacyAttachments = record.file && (!record.attachments || record.attachments.length === 0) ? [{ name: record.file, url: '' }] : [];
    setFormData({
      id: record.id || "",
      systemId: record.systemId || "",
      code: getCanonicalCaseCode(record) === "—" ? "" : getCanonicalCaseCode(record),
      title: record.title || "",
      category: record.category || "Hình sự",
      partner: record.partner || "",
      branch: normalizeBranchName(record.branch || "Chi nhánh Hà Nội"),
      mainAssignee: record.mainAssignee || "",
      manager: record.manager || "",
      status: record.status || "Tiếp nhận",
      caseType: record.caseType || "",
      priority: record.priority || "Bình thường",
      deadline: record.deadline || "",
      role: record.role || "",
      clientName: record.client || "",
      clientGender: record.clientGender || "",
      clientIdCard: record.clientIdCard || "",
      clientIdDate: record.clientIdDate || "",
      clientDob: record.clientDob || "",
      clientPhone: record.clientPhone || "",
      clientAddress: record.clientAddress || "",
      clientTempAddress: record.clientTempAddress || "",
      contractId: record.contractId || "",
      authContractId: record.authContractId || "",
      userEA: record.userEA || "",
      authStaff1: record.authStaff1 || "",
      courtRegion: record.courtRegion || "",
      authStaff2: record.authStaff2 || "",
      workStatus: record.workStatus || "",
      authStaff3: record.authStaff3 || "",
      nasLink: record.nasLink || "",
      lastWorkDate: record.lastWorkDate || "",
      receiveDate: record.receiveDate || "",
      submitDate: record.submitDate || "",
      trackingCode: record.trackingCode || "",
      generalNote: record.generalNote || "",
      feeNoticeDate: record.feeNoticeDate || "",
      feeSubmitDate: record.feeSubmitDate || "",
      feeAmount: record.feeAmount || "",
      tuapAmount: record.tuapAmount || "",
      feeNote: record.feeNote || "",
      evidenceContent: record.evidenceContent || "",
      evidenceRequestDate: record.evidenceRequestDate || "",
      evidenceLastWorkDate: record.evidenceLastWorkDate || "",
      evidenceNote: record.evidenceNote || "",
      mediate1Date: record.mediate1Date || "",
      mediate1Result: record.mediate1Result || "",
      mediate1Content: record.mediate1Content || "",
      mediate1Note: record.mediate1Note || "",
      mediate2Date: record.mediate2Date || "",
      mediate2Result: record.mediate2Result || "",
      mediate2Content: record.mediate2Content || "",
      mediate2Note: record.mediate2Note || "",
      mediate2ExtraNote: record.mediate2ExtraNote || "",
      reportDomain: record.reportDomain || "",
      reportDocType: record.reportDocType || "",
      reportNote: record.reportNote || "",
      reportFiles: record.reportFiles || [],
      reportHistory: record.reportHistory || [],
      attachments: [...(record.attachments || []), ...legacyAttachments],
      contractDetails: record.contractDetails || {},
    });
    setShowAddRecord(true);
  };

  const handleUpdateReport = async () => {
    if (isDossierReportLocked(viewingRecord)) {
      alert("Báo cáo của hồ sơ này đã bị khóa. Vui lòng gửi yêu cầu giải trình tới Kiểm soát chất lượng để mở khóa!");
      return;
    }

    const hasReportData = formData.reportDomain || formData.reportDocType || formData.reportNote || (formData.reportFiles && formData.reportFiles.length > 0);
    const hasNextWorkData = formData.nextWorkingDate;

    if (!hasReportData && !hasNextWorkData) {
      alert("Vui lòng điền thông tin báo cáo hoặc chọn thời gian làm việc tiếp theo!");
      return;
    }

    let updatedHistory = [...(formData.reportHistory || [])];
    let updatedAttachments = [...(formData.attachments || [])];

    if (hasReportData) {
      const now = new Date();
      let hours = now.getHours();
      const ampm = hours >= 12 ? "PM" : "AM";
      hours = hours % 12;
      hours = hours ? hours : 12;
      const hoursStr = hours.toString().padStart(2, "0");
      const minutes = now.getMinutes().toString().padStart(2, "0");
      const seconds = now.getSeconds().toString().padStart(2, "0");
      const day = now.getDate().toString().padStart(2, "0");
      const month = (now.getMonth() + 1).toString().padStart(2, "0");
      const year = now.getFullYear();

      const timestamp = `${hoursStr}:${minutes}:${seconds} ${ampm} ${day}/${month}/${year}`;

      let reportAttachments: any[] = [];
      if (formData.reportFiles && formData.reportFiles.length > 0) {
        const getAbbreviation = (text: string) => {
          if (!text) return "DOC";
          return text.split(/[ -]/).filter((word: string) => word.length > 0).map((word: string) => {
            const char = word.charAt(0);
            return char.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toUpperCase();
          }).join("");
        };
        const abbreviation = getAbbreviation(formData.reportDocType);
        try {
          reportAttachments = await Promise.all(formData.reportFiles.map((file: File, index: number) => {
            const ext = file.name.match(/\.[^.]+$/)?.[0] || "";
            const suffix = `${Date.now().toString().slice(-4)}-${index + 1}`;
            return uploadRecordAttachment(file, String(viewingRecord.id), api, `${viewingRecord.id}_${abbreviation}_${suffix}${ext}`);
          }));
        } catch (error: any) {
          alert(error?.message || (language === "vi" ? "Không thể tải tài liệu báo cáo lên máy chủ." : "Unable to upload report files to the server."));
          return;
        }
      }

      const newReport = {
        id: Date.now().toString(),
        timestamp,
        domain: formData.reportDomain,
        docType: formData.reportDocType,
        note: formData.reportNote,
        files: reportAttachments,
      };

      updatedHistory = [newReport, ...updatedHistory];

      updatedAttachments.push(...reportAttachments);
    }

    if (formData.nextWorkingDate) {
      const eventDate = formData.nextWorkingDate;
      const eventTime = formData.nextWorkingTime || "08:00";
      const clientName = formData.clientName || formData.client || viewingRecord?.client || "Khách hàng";
      const statusValue = formData.status || viewingRecord?.status || "vụ án";
      const eventTitle = `hòa giải (giai đoạn ${statusValue}) vụ việc ${clientName}`;

      const alreadyExists = events.some(e => e.date === eventDate && e.title === eventTitle);
      if (!alreadyExists) {
        const newEvent = {
          id: Date.now() + Math.random(),
          title: eventTitle,
          date: eventDate,
          time: eventTime,
          description: `Lịch làm việc tiếp theo cho hồ sơ ${formData.code || getCanonicalCaseCode(formData)} [mã hệ thống ${formData.systemId || viewingRecord?.systemId || viewingRecord?.id || ""}].`,
          category: "Lịch hòa giải",
          created_by: user?.name || "Hệ thống"
        };
        const updatedEvents = [...events, newEvent];
        setEvents(updatedEvents);
        localStorage.setItem("erp_events_v3", JSON.stringify(updatedEvents));
      }
    }

    const updatedRecord = {
      ...viewingRecord,
      ...formData,
      reportHistory: updatedHistory,
      attachments: updatedAttachments,
      reportDomain: "",
      reportDocType: "",
      reportNote: "",
      reportFiles: [],
      ...(formData.nextWorkingDate ? {
        lastWorkDate: formData.nextWorkingDate,
        lastWorkTime: formData.nextWorkingTime || "08:00",
        nextWorkingDate: formData.nextWorkingDate,
        nextWorkingTime: formData.nextWorkingTime || "08:00"
      } : {})
    };

    updateRecords(
      records.map((r) => (r.id === viewingRecord.id ? updatedRecord : r)),
      updatedRecord
    );
    syncToFirebase(updatedRecord);
    setViewingRecord(updatedRecord);

    setFormData({
      ...formData,
      reportHistory: updatedHistory,
      attachments: updatedAttachments,
      reportDomain: "",
      reportDocType: "",
      reportNote: "",
      reportFiles: [],
    });

    alert("Cập nhật báo cáo và lịch làm việc tiếp theo thành công!");
  };

  const handleDelete = (id: string) => {
    onDeleteRecord(id);
    const targetRec = records.find(
      (r) => String(r.id) === String(id) || String(r.contractId) === String(id) || String(r.systemId) === String(id)
    );
    const remaining = records.filter(
      (r) => String(r.id) !== String(id) && String(r.contractId) !== String(id) && String(r.systemId) !== String(id)
    );
    updateRecords(remaining, targetRec, id);
    setShowDeleteConfirm(null);
    if (viewingRecord?.id === id || (viewingRecord as any)?.contractId === id) {
      setViewingRecord(null);
    }

    setTrashToast?.({
      message: language === "vi" ? `Hồ sơ ${id} đã được di chuyển vào Thùng rác.` : `Record ${id} moved to Trash.`,
      recordId: id,
      recordData: targetRec,
      type: 'delete'
    });
  };

  const handleComplete = () => {
    if (viewingRecord && getCaseProgressSummary(viewingRecord.progressSteps).isComplete) {
      const timestamp = new Date().toISOString();
      const actionLog = {
        timestamp,
        user: user?.name,
        action: "Đánh dấu hoàn thành",
      };
      const updatedRecord = {
        ...viewingRecord,
        status: "Hoàn thành / Đóng hồ sơ",
        auditLogs: [...(viewingRecord.auditLogs || []), actionLog],
      };
      updateRecords(
        records.map((r) => (r.id === viewingRecord.id ? updatedRecord : r)),
        updatedRecord
      );
      syncToFirebase(updatedRecord);
      setViewingRecord(updatedRecord);
    }
  };

  const handleUpdateRecordField = (
    field: string,
    value: string,
    fieldLabel: string,
  ) => {
    if (viewingRecord) {
      const timestamp = new Date().toISOString();
      const actionLog = {
        timestamp,
        user: user?.name,
        action: `Cập nhật ${fieldLabel} thành "${value}"`,
      };
      const updatedRecord = {
        ...viewingRecord,
        [field]: value,
        auditLogs: [...(viewingRecord.auditLogs || []), actionLog],
      };
      updateRecords(
        records.map((r) => (r.id === viewingRecord.id ? updatedRecord : r)),
        updatedRecord
      );
      syncToFirebase(updatedRecord);
      setViewingRecord(updatedRecord);
    }
  };

  const getStatusColor = (status: string) => {
    if (!status)
      return "bg-slate-50 text-slate-600 border border-slate-200 shadow-sm";
    if (status.includes("Hoàn thành") || status.includes("Lưu trữ"))
      return "bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-sm";
    if (status.includes("Tiếp nhận"))
      return "bg-purple-50 text-purple-700 border border-purple-200 shadow-sm";
    if (status.includes("Đang xử lý") || status.includes("Đã phân công"))
      return "bg-blue-50 text-blue-700 border border-blue-200 shadow-sm";
    if (status.includes("Chờ") || status.includes("Tạm dừng"))
      return "bg-amber-50 text-amber-700 border border-amber-200 shadow-sm";
    if (status.includes("Đang làm việc") || status.includes("Đang xét xử"))
      return "bg-indigo-50 text-indigo-700 border border-indigo-200 shadow-sm";
    return "bg-slate-50 text-slate-600 border border-slate-200 shadow-sm";
  };

  const getStatusLineColor = (status: string) => {
    if (!status) return "bg-slate-400";
    if (status.includes("Hoàn thành") || status.includes("Lưu trữ"))
      return "bg-emerald-500";
    if (status.includes("Tiếp nhận")) return "bg-purple-500";
    if (status.includes("Đang xử lý") || status.includes("Đã phân công"))
      return "bg-blue-500";
    if (status.includes("Chờ") || status.includes("Tạm dừng"))
      return "bg-amber-500";
    if (status.includes("Đang làm việc") || status.includes("Đang xét xử"))
      return "bg-indigo-500";
    return "bg-slate-400";
  };

  const getStatusBadge = (status: string) => {
    return (
      <span
        className={cn(
          "px-3 py-1 rounded-lg text-sm font-medium",
          getStatusColor(status),
        )}
      >
        {status}
      </span>
    );
  };

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (evt) => {
        try {
          const bstr = evt.target?.result;
          const wb = XLSX.read(bstr, { type: 'binary' });
          const wsname = wb.SheetNames[0];
          const ws = wb.Sheets[wsname];
          const data: any[] = XLSX.utils.sheet_to_json(ws);
          
          if (data && data.length > 0) {
            const newRecords = [...records];
            data.forEach((row: any) => {
              const newId = Date.now().toString() + Math.floor(Math.random() * 1000);
              const rec = {
                id: newId,
                title: row["Tên vụ việc"] || row["Case Name"] || row["Tiêu đề"] || "Vụ việc chưa đặt tên",
                client: row["Khách hàng"] || row["Client"] || "Khách hàng mới",
                mainAssignee: row["Luật sư"] || row["Lawyer"] || row["Người phụ trách"] || user?.name || "",
                subAssignee: row["Chuyên viên"] || row["Specialist"] || "",
                court: row["Tòa án giải quyết"] || row["Court"] || "",
                status: row["Trạng thái"] || row["Status"] || "Mới tiếp nhận",
                category: row["Lĩnh vực"] || row["Category"] || "Hình sự",
                description: row["Mô tả"] || row["Description"] || "",
                date: new Date().toLocaleDateString("vi-VN"),
                practice_area: "tranh_tung"
              };
              newRecords.unshift(rec);
            });
            updateRecords(newRecords);
            alert(
              language === "vi"
                ? `Nhập thành công ${data.length} hồ sơ tranh tụng từ file Excel!`
                : `Successfully imported ${data.length} litigation records from Excel file!`
            );
          } else {
            alert(language === "vi" ? "File Excel không có dữ liệu!" : "Excel file contains no data!");
          }
        } catch (err: any) {
          console.error("Import error:", err);
          alert(language === "vi" ? "Đã có lỗi xảy ra khi đọc file Excel!" : "An error occurred while reading the Excel file!");
        }
      };
      reader.readAsBinaryString(file);
    }
  };

  const handleExport = () => {
    const headers = [
      "ID",
      t.caseName,
      t.client,
      t.lawyer,
      t.specialist,
      t.court,
      t.status,
    ];

    const data = [
      headers,
      ...records.map((r) => [
        r.id,
        r.title,
        r.client,
        r.mainAssignee,
        r.subAssignee,
        r.court,
        r.status,
      ]),
    ];

    const worksheet = XLSX.utils.aoa_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Records");
    XLSX.writeFile(workbook, "records.xlsx");
  };

  const handleExportCSV = () => {
    try {
      const headers = [
        "ID",
        language === "vi" ? "Tên vụ việc" : "Case Name",
        language === "vi" ? "Khách hàng" : "Client",
        language === "vi" ? "Luật sư" : "Lawyer",
        language === "vi" ? "Chuyên viên" : "Specialist",
        language === "vi" ? "Tòa án" : "Court",
        language === "vi" ? "Trạng thái" : "Status"
      ];

      const csvRows = [headers.join(",")];

      records.forEach((r) => {
        const row = [
          `"${r.id || ""}"`,
          `"${(r.title || "").replace(/"/g, '""')}"`,
          `"${(r.client || "").replace(/"/g, '""')}"`,
          `"${(r.mainAssignee || "").replace(/"/g, '""')}"`,
          `"${(r.subAssignee || "").replace(/"/g, '""')}"`,
          `"${(r.court || "").replace(/"/g, '""')}"`,
          `"${(r.status || "").replace(/"/g, '""')}"`,
        ];
        csvRows.push(row.join(","));
      });

      const csvContent = "\uFEFF" + csvRows.join("\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `Danh_sach_ho_so_va_vu_viec.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (error) {
      console.error("Export CSV error:", error);
    }
  };

  const handleDownloadAttachment = (att: any) => {
    const downloadName = att.originalName || att.fileName || att.name || "download";
    let url = att.url;

    if (!url) {
      alert("Tài liệu này chưa có đường dẫn tải xuống hợp lệ.");
      return;
    }

    const a = document.createElement("a");
    a.href = url;
    a.download = downloadName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    
  };

  const handleDownloadAllAttachments = async (record: any) => {
    const rawAttachments = record.attachments || [];
    const legacyAttachments = record.file && rawAttachments.length === 0 ? [{ name: record.file, url: '' }] : [];
    const attachments = [...rawAttachments, ...legacyAttachments];
    
    if (attachments.length === 0) {
      alert("Không có tài liệu nào để tải xuống.");
      return;
    }
    
    const zip = new JSZip();
    let hasFiles = false;
    
    for (const att of attachments) {
      if (att.url) {
        try {
          const response = await fetch(att.url);
          const blob = await response.blob();
          zip.file(att.name, blob);
          hasFiles = true;
        } catch(e) {
          console.error("Failed to fetch", att.url);
        }
      }
    }
    
    if (hasFiles) {
      const content = await zip.generateAsync({ type: "blob" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(content);
      a.download = `${record.id}_TatCaTaiLieu.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } else {
      alert("Không có tài liệu nào có đường dẫn tải xuống hợp lệ.");
    }
  };

  const handleUploadAttachmentChanged = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const filesArr = Array.from(e.target.files);
      setAttachmentUploadFiles(filesArr);
      const initialAbbrs: Record<number, string> = {};
      filesArr.forEach((_, i) => initialAbbrs[i] = "");
      setAttachmentAbbrs(initialAbbrs);
      setShowAttachmentModal(true);
    }
    e.target.value = '';
  };

  const handleConfirmUploadAttachments = async () => {
    if (!viewingRecord) return;
    try {
      const newAttachments = await Promise.all(attachmentUploadFiles.map((file, idx) => {
        const abbreviation = (attachmentAbbrs[idx]?.trim() || "DOC").replace(/[^a-zA-Z0-9_-]/g, "");
        const ext = file.name.match(/\.[^.]+$/)?.[0] || "";
        return uploadRecordAttachment(file, String(viewingRecord.id), api, `${viewingRecord.id}_${abbreviation}${ext}`);
      }));

      const currentAttachments = viewingRecord.attachments || [];
      if (viewingRecord.file && currentAttachments.length === 0) {
        currentAttachments.push({ name: viewingRecord.file, url: "" });
      }

      const updatedRecord = {
        ...viewingRecord,
        attachments: [...currentAttachments, ...newAttachments],
        file: undefined,
      };

      updateRecords(
        records.map((record) => record.id === viewingRecord.id ? updatedRecord : record),
        updatedRecord,
      );
      setViewingRecord(updatedRecord);
      setShowAttachmentModal(false);
      setAttachmentUploadFiles([]);
      setAttachmentAbbrs({});
    } catch (error: any) {
      alert(error?.message || (language === "vi" ? "Không thể tải tài liệu lên máy chủ." : "Unable to upload files to the server."));
    }
  };

  const handleUploadFormAttachments = async (files: File[]) => {
    const recordId = String(viewingRecord?.id || formData.id || "").trim();
    if (!recordId) {
      alert(language === "vi" ? "Vui lòng lưu hồ sơ trước khi tải tài liệu lên." : "Save the record before uploading attachments.");
      return [];
    }
    return Promise.all(files.map((file) => uploadRecordAttachment(file, recordId, api)));
  };

  const handleSaveCaseReceipt = async (
    record: Record<string, unknown>,
    draft: CaseReceiptDraft,
    file: File,
  ) => {
    const recordId = String(record.id || "").trim();
    if (!recordId) throw new Error("Hồ sơ chưa có mã để lưu biên nhận.");

    const uploadedFile = await uploadRecordAttachment(file, recordId, api);
    const attachments = Array.isArray(record.attachments) ? record.attachments : [];
    const updatedRecord = {
      ...record,
      attachments: [...attachments, uploadedFile],
      caseReceipt: {
        draft,
        savedAt: new Date().toISOString(),
        savedBy: user?.name || user?.username || "",
        file: uploadedFile,
      },
      auditLogs: [
        ...(Array.isArray(record.auditLogs) ? record.auditLogs : []),
        {
          timestamp: new Date().toISOString(),
          user: user?.name || user?.username || "Hệ thống",
          action: "Lưu biên nhận hồ sơ",
        },
      ],
    };

    try {
      await api.req("/api/erp-records", "POST", { id: recordId, data: updatedRecord });
    } catch (saveError) {
      console.error("Failed to save case receipt metadata:", saveError);
      throw new Error(
        saveError instanceof Error
          ? `Đã tải PDF lên nhưng chưa cập nhật được hồ sơ: ${saveError.message}`
          : "Đã tải PDF lên nhưng chưa cập nhật được hồ sơ.",
      );
    }

    updateRecords(
      records.map((item) => String(item.id) === recordId ? updatedRecord : item),
      updatedRecord,
    );
    syncToFirebase(updatedRecord);
    if (String(viewingRecord?.id || "") === recordId) {
      setViewingRecord(updatedRecord);
    }
    return uploadedFile.url;
  };

  const renderViewingRecord = viewingRecord && (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <button
          onClick={() => setViewingRecord(null)}
          className="flex items-center gap-2 text-gray-600 hover:text-[var(--color-text-dark)] transition-all duration-300 active:scale-95"
        >
          <ArrowLeft size={20} />
          <span className="font-medium">
            {language === "vi" ? "Quay lại" : "Back"}
          </span>
        </button>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-6">
        <div className="flex flex-wrap justify-between items-start mb-4 gap-2">
          <div className="flex flex-wrap items-center gap-3">
            {getStatusBadge(viewingRecord.status)}
            <span className="bg-purple-100 text-purple-700 px-3 py-1 rounded-lg text-sm font-medium">
              {t.recordId}: {viewingRecord.id}
            </span>
            <span className="bg-gray-100 text-gray-700 px-3 py-1 rounded-lg text-sm font-medium">
              {viewingRecord.category}
            </span>
          </div>
          <span className="text-gray-600 text-sm flex items-center gap-1">
            <Clock size={14} /> {formatDisplayDate(viewingRecord.date)}
          </span>
        </div>

        <h3 className="text-2xl font-bold text-[var(--color-text-dark)] mb-6 font-serif">
          {viewingRecord.title}
        </h3>

        {(() => {
          const violations = getRecordBlacklistViolations(viewingRecord);
          if (violations.length > 0) {
            return (
              <div className="mb-6 p-4 bg-red-50 border-2 border-red-200 rounded-2xl flex items-start gap-3 text-sm text-red-800 font-medium shadow-sm animate-pulse">
                <span className="text-xl">⚠️</span>
                <div>
                  <span className="font-extrabold text-base block text-red-900">
                    {language === "vi" 
                      ? "Cảnh báo sàng lọc: Cần rà soát từ khóa trong hồ sơ"
                      : "Screening alert: Review matched keywords in this record"}
                  </span>
                  <p className="text-xs text-red-700 mt-1">
                    {language === "vi"
                      ? "Đây là cảnh báo theo từ khóa cấu hình, không phải kết luận vi phạm. Vui lòng rà soát ngữ cảnh trước khi đánh giá."
                      : "This is a configured keyword alert, not a finding of misconduct. Review the context before making an assessment."}
                  </p>
                  <div className="flex flex-wrap gap-1.5 mt-2.5">
                    {violations.map((v: string, i: number) => (
                      <span key={i} className="text-xs bg-red-600 text-white font-black px-2.5 py-1 rounded-lg shadow-sm uppercase tracking-wide">
                        {v}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            );
          }
          return null;
        })()}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column: Details */}
          <div className="lg:col-span-2 space-y-8">
            <div className="space-y-8">
              {/* 1. Thông tin chung */}
              <div>
                <h4 className="text-sm font-bold text-[var(--color-text-dark)] mb-4 uppercase tracking-wider border-b pb-2">
                  {language === "vi"
                    ? "1. Thông tin chung"
                    : "1. General Information"}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6 text-sm text-gray-700">
                  <div className="flex flex-col gap-1">
                    <span className="text-gray-600 text-xs uppercase tracking-wider font-medium">
                      {language === "vi" ? "Loại hồ sơ" : "Category"}
                    </span>
                    <span className="font-medium text-[var(--color-text-dark)]">
                      {viewingRecord.category || "---"}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-gray-600 text-xs uppercase tracking-wider font-medium">
                      {language === "vi" ? "Lĩnh vực" : "Domain"}
                    </span>
                    <span className="font-medium text-[var(--color-text-dark)]">
                      {viewingRecord.caseType || "---"}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-gray-600 text-xs uppercase tracking-wider font-medium">
                      {language === "vi" ? "Mã hồ sơ (Tự động)" : "Record ID"}
                    </span>
                    <span className="font-medium text-[var(--color-text-dark)]">
                      {getCanonicalCaseCode(viewingRecord)}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-gray-600 text-xs uppercase tracking-wider font-medium">
                      {language === "vi" ? "Mã hệ thống" : "System ID"}
                    </span>
                    <span className="font-medium text-[var(--color-text-dark)]">
                      {viewingRecord.systemId || viewingRecord.id || "---"}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-gray-600 text-xs uppercase tracking-wider font-medium">
                      {language === "vi" ? "Chi nhánh" : "Branch"}
                    </span>
                    <span className="font-medium text-[var(--color-text-dark)]">
                      {viewingRecord.branch || "---"}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-gray-600 text-xs uppercase tracking-wider font-medium">
                      {language === "vi" ? "Quản lý" : "Manager"}
                    </span>
                    <span className="font-medium text-[var(--color-text-dark)]">
                      {viewingRecord.manager || "---"}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-gray-600 text-xs uppercase tracking-wider font-medium">
                      {language === "vi" ? "Tòa án giải quyết" : "Court"}
                    </span>
                    <span className="font-medium text-[var(--color-text-dark)]">
                      {viewingRecord.courtRegion ||
                        viewingRecord.court ||
                        "---"}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-gray-600 text-xs uppercase tracking-wider font-medium">
                      {language === "vi" ? "Địa chỉ tòa án" : "Court Address"}
                    </span>
                    <span className="font-medium text-[var(--color-text-dark)]">
                      {viewingRecord.courtAddress || "---"}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-gray-600 text-xs uppercase tracking-wider font-medium">
                      {language === "vi" ? "Chức danh thực hiện" : "Role"}
                    </span>
                    <span className="font-medium text-[var(--color-text-dark)]">
                      {translateRole(viewingRecord.role || "---", language)}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-gray-600 text-xs uppercase tracking-wider font-medium">
                      {language === "vi" ? "Phụ trách chính" : "Main Assignee"}
                    </span>
                    <span className="font-medium text-[var(--color-text-dark)]">
                      {viewingRecord.mainAssignee || "---"}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-gray-600 text-xs uppercase tracking-wider font-medium">
                      {language === "vi" ? "Phụ trách phụ" : "Sub Assignee"}
                    </span>
                    <span className="font-medium text-[var(--color-text-dark)]">
                      {viewingRecord.subAssignee ||
                        viewingRecord.assignee2 ||
                        "---"}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-gray-600 text-xs uppercase tracking-wider font-medium">
                      {language === "vi" ? "Mức độ ưu tiên" : "Priority"}
                    </span>
                    <span
                      className={cn(
                        "font-medium flex items-center gap-1.5",
                        viewingRecord.priority === "Khẩn cấp"
                          ? "text-red-600"
                          : viewingRecord.priority === "Cao"
                            ? "text-orange-600"
                            : viewingRecord.priority === "Trung bình"
                              ? "text-blue-600"
                              : "text-gray-600",
                      )}
                    >
                      <AlertCircle
                        size={14}
                        className={cn(
                          viewingRecord.priority === "Khẩn cấp"
                            ? "text-red-500"
                            : viewingRecord.priority === "Cao"
                              ? "text-orange-500"
                              : viewingRecord.priority === "Trung bình"
                                ? "text-blue-500"
                                : "text-gray-400",
                        )}
                      />
                      {viewingRecord.priority || "---"}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1 sm:col-span-2">
                    <span className="text-gray-600 text-xs uppercase tracking-wider font-medium">
                      {language === "vi"
                        ? "Nội dung vụ việc"
                        : "Case Description"}
                    </span>
                    <span className="font-medium text-[var(--color-text-dark)]">
                      {viewingRecord.caseDescription || "---"}
                    </span>
                  </div>
                </div>
              </div>

              {/* 2. Thông tin khách hàng */}
              <div>
                <h4 className="text-sm font-bold text-[var(--color-text-dark)] mb-4 uppercase tracking-wider border-b pb-2">
                  {language === "vi"
                    ? "2. Thông tin khách hàng"
                    : "2. Client Information"}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6 text-sm text-gray-700">
                  <div className="flex flex-col gap-1">
                    <span className="text-gray-600 text-xs uppercase tracking-wider font-medium">
                      {language === "vi" ? "Khách hàng" : "Client"}
                    </span>
                    <span className="font-medium text-[var(--color-text-dark)]">
                      {viewingRecord.client || "---"}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-gray-600 text-xs uppercase tracking-wider font-medium">
                      {language === "vi" ? "SĐT Khách hàng" : "Client Phone"}
                    </span>
                    <span className="font-medium text-[var(--color-text-dark)]">
                      {viewingRecord.clientPhone || "---"}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1 sm:col-span-2">
                    <span className="text-gray-600 text-xs uppercase tracking-wider font-medium">
                      {language === "vi"
                        ? "Địa chỉ thường trú"
                        : "Permanent Address"}
                    </span>
                    <span className="font-medium text-[var(--color-text-dark)]">
                      {viewingRecord.clientAddress || "---"}
                    </span>
                  </div>
                  {viewingRecord.clientTempAddress && (
                    <div className="flex flex-col gap-1 sm:col-span-2">
                      <span className="text-gray-600 text-xs uppercase tracking-wider font-medium">
                        {language === "vi"
                          ? "Địa chỉ tạm trú"
                          : "Temporary Address"}
                      </span>
                      <span className="font-medium text-[var(--color-text-dark)]">
                        {viewingRecord.clientTempAddress}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* AI Consultation Summary (Biên bản tư vấn AI) */}
              {(viewingRecord.aiSummaryText || viewingRecord.lastCallTimestamp) && (
                <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-6 shadow-sm space-y-6 mt-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-2">
                      <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg shrink-0">
                        <Scale size={18} />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-slate-800 uppercase tracking-wide">
                          {language === "vi" ? "🤖 BIÊN BẢN TƯ VẤN PHÁP LÝ AI" : "🤖 AI LEGAL CONSULTATION MINUTES"}
                        </h4>
                        <p className="text-[10px] text-slate-500 font-medium">
                          {language === "vi" ? `Lập tự động lúc: ${viewingRecord.lastCallTimestamp || '---'}` : `Auto-generated at: ${viewingRecord.lastCallTimestamp || '---'}`}
                        </p>
                      </div>
                    </div>
                    {viewingRecord.complianceStatus && (
                      <span className={cn(
                        "px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider",
                        viewingRecord.complianceStatus === "Vi phạm" 
                          ? "bg-rose-100 text-rose-700 border border-rose-200" 
                          : "bg-emerald-100 text-emerald-700 border border-emerald-200"
                      )}>
                        {viewingRecord.complianceStatus === "Vi phạm" 
                          ? (language === "vi" ? "🔴 VI PHẠM TỪ CẤM" : "🔴 COMPLIANCE VIOLATION") 
                          : (language === "vi" ? "🟢 TUÂN THỦ CHUẨN MỰC" : "🟢 COMPLIANT")}
                      </span>
                    )}
                  </div>

                  {/* AI Metrics Grid */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="bg-white border border-slate-150 p-3 rounded-xl shadow-sm text-center">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">
                        {language === "vi" ? "Khả năng ký HĐ" : "Sign Probability"}
                      </span>
                      <span className="text-lg font-black text-indigo-600 font-mono">
                        {viewingRecord.contractProbability || "85%"}
                      </span>
                    </div>

                    <div className="bg-white border border-slate-150 p-3 rounded-xl shadow-sm text-center">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">
                        {language === "vi" ? "Độ khẩn cấp" : "Urgency"}
                      </span>
                      <span className="text-sm font-bold text-slate-700">
                        {viewingRecord.urgency || "★★★☆☆"}
                      </span>
                    </div>

                    <div className="bg-white border border-slate-150 p-3 rounded-xl shadow-sm text-center">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">
                        {language === "vi" ? "Lĩnh vực tối ưu" : "Best Match Area"}
                      </span>
                      <span className="text-xs font-bold text-slate-700 block truncate">
                        {viewingRecord.category || "Tư vấn"}
                      </span>
                    </div>

                    <div className="bg-white border border-slate-150 p-3 rounded-xl shadow-sm text-center">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">
                        {language === "vi" ? "Luật sư đề xuất" : "Suggested Lawyer"}
                      </span>
                      <span className="text-xs font-bold text-slate-700 block truncate font-sans">
                        {viewingRecord.mainAssignee || "L.S Lê Ánh Dương"}
                      </span>
                    </div>
                  </div>

                  {/* Missing/Required documents */}
                  {viewingRecord.missingDocs && viewingRecord.missingDocs.length > 0 && (
                    <div className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-inner">
                      <span className="text-xs font-bold text-slate-600 uppercase tracking-wider block mb-2.5">
                        {language === "vi" ? "📁 Hồ sơ, tài liệu cần bổ sung thu thập:" : "📁 Required Documents Checklist:"}
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {viewingRecord.missingDocs.map((doc: string, idx: number) => (
                          <div key={idx} className="flex items-center gap-2 bg-slate-50/50 p-2 rounded-lg border border-slate-100 text-xs font-medium text-slate-700">
                            <span className="text-amber-500 font-bold">⚠️</span>
                            <span>{doc}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* AI full report */}
                  <div className="space-y-2">
                    <span className="text-xs font-bold text-slate-600 uppercase tracking-wider block">
                      {language === "vi" ? "📝 Chi tiết biên bản tư vấn & Bản thoại" : "📝 Full Consult Summary & Audio Transcript"}
                    </span>
                    <div className="bg-white border border-slate-200 rounded-xl p-4 text-xs font-medium text-slate-700 max-h-[350px] overflow-y-auto font-mono whitespace-pre-wrap leading-relaxed shadow-sm">
                      {viewingRecord.aiSummaryText}
                    </div>
                  </div>
                </div>
              )}

              {/* 3. Thời gian */}
              <div>
                <h4 className="text-sm font-bold text-[var(--color-text-dark)] mb-4 uppercase tracking-wider border-b pb-2">
                  {language === "vi" ? "3. Thời gian" : "3. Time"}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-y-4 gap-x-6 text-sm text-gray-700">
                  <div className="flex flex-col gap-1">
                    <span className="text-gray-600 text-xs uppercase tracking-wider font-medium">
                      {language === "vi" ? "Ngày bắt đầu" : "Start Date"}
                    </span>
                    <span className="font-medium text-[var(--color-text-dark)]">
                      {formatDisplayDate(viewingRecord.date)}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-gray-600 text-xs uppercase tracking-wider font-medium">
                      {language === "vi" ? "Ngày đến hạn" : "Deadline"}
                    </span>
                    <span className="font-medium text-[var(--color-text-dark)]">
                      {formatDisplayDate(viewingRecord.deadline)}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-gray-600 text-xs uppercase tracking-wider font-medium">
                      {language === "vi"
                        ? "Ngày hoàn thành"
                        : "Completion Date"}
                    </span>
                    <span className="font-medium text-[var(--color-text-dark)]">
                      {formatDisplayDate(viewingRecord.completionDate) ||
                        (language === "vi"
                          ? "Chưa hoàn thành"
                          : "Not completed")}
                    </span>
                  </div>
                </div>
              </div>

              {/* 4. Thông tin hợp đồng */}
              <div>
                <h4 className="text-sm font-bold text-[var(--color-text-dark)] mb-4 uppercase tracking-wider border-b pb-2">
                  {language === "vi"
                    ? "4. Thông tin hợp đồng"
                    : "4. Contract Information"}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6 text-sm text-gray-700">
                  <div className="flex flex-col gap-1">
                    <span className="text-gray-600 text-xs uppercase tracking-wider font-medium">
                      {language === "vi"
                        ? "Mã HĐ chính (HĐDVPL)"
                        : "Main Contract ID"}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-[var(--color-text-dark)]">
                        {viewingRecord.contractId || "---"}
                      </span>
                      {viewingRecord.contractId && (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => {
                              setFormData({
                                ...formData,
                                contractDetails:
                                  viewingRecord.contractDetails || {},
                              });
                              setSelectedContractType("HĐDVPL");
                              setShowContractDetailsModal(true);
                            }}
                            className="p-1 rounded-lg hover:bg-gradient-to-r hover:from-blue-500 hover:to-purple-500 hover:text-white text-slate-400 transition-all duration-300 active:scale-95"
                            title="Xem chi tiết"
                          >
                            <Eye size={16} />
                          </button>
                          <button
                            onClick={() =>
                              handleDownloadContract(viewingRecord)
                            }
                            className="p-1 rounded-lg hover:bg-gradient-to-r hover:from-blue-500 hover:to-indigo-500 hover:text-white text-blue-500 transition-all duration-300 active:scale-95"
                            title="Tải xuống hợp đồng (mẫu)"
                          >
                            <Download size={16} />
                          </button>
                          <label
                            className="p-1 rounded-lg hover:bg-gradient-to-r hover:from-purple-500 hover:to-pink-500 hover:text-white text-purple-500 transition-all duration-300 active:scale-95 cursor-pointer flex items-center justify-center relative overflow-hidden"
                            title="Tải tệp PDF/Word lên để đóng dấu QR"
                          >
                            <input
                              type="file"
                              accept="application/pdf,.doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                              className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                              onChange={(e) => {
                                if (e.target.files && e.target.files[0]) {
                                  processUploadedContract(
                                    e.target.files[0],
                                    viewingRecord.contractId,
                                  );
                                  e.target.value = "";
                                }
                              }}
                            />
                            <Upload size={16} />
                          </label>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-gray-600 text-xs uppercase tracking-wider font-medium">
                      {language === "vi"
                        ? "Mã HĐ ủy quyền (HĐUQ)"
                        : "Auth Contract ID"}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-[var(--color-text-dark)]">
                        {viewingRecord.authContractId || "---"}
                      </span>
                      {viewingRecord.authContractId && (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => {
                              setFormData({
                                ...formData,
                                contractDetails:
                                  viewingRecord.contractDetails || {},
                              });
                              setSelectedContractType("HĐUQ");
                              setShowContractDetailsModal(true);
                            }}
                            className="p-1 rounded-lg hover:bg-gradient-to-r hover:from-blue-500 hover:to-purple-500 hover:text-white text-slate-400 transition-all duration-300 active:scale-95"
                            title="Xem chi tiết"
                          >
                            <Eye size={16} />
                          </button>
                          <button
                            onClick={() =>
                              handleDownloadContract(viewingRecord, "HĐUQ")
                            }
                            className="p-1 rounded-lg hover:bg-gradient-to-r hover:from-blue-500 hover:to-indigo-500 hover:text-white text-blue-500 transition-all duration-300 active:scale-95"
                            title="Tải xuống hợp đồng (mẫu)"
                          >
                            <Download size={16} />
                          </button>
                          <label
                            className="p-1 rounded-lg hover:bg-gradient-to-r hover:from-purple-500 hover:to-pink-500 hover:text-white text-purple-500 transition-all duration-300 active:scale-95 cursor-pointer flex items-center justify-center relative overflow-hidden"
                            title="Tải tệp PDF/Word lên để đóng dấu QR"
                          >
                            <input
                              type="file"
                              accept="application/pdf,.doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                              className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                              onChange={(e) => {
                                if (e.target.files && e.target.files[0]) {
                                  processUploadedContract(
                                    e.target.files[0],
                                    viewingRecord.authContractId,
                                  );
                                  e.target.value = "";
                                }
                              }}
                            />
                            <Upload size={16} />
                          </label>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-gray-600 text-xs uppercase tracking-wider font-medium">
                      {language === "vi"
                        ? "Tổng giá trị hợp đồng"
                        : "Total Contract Value"}
                    </span>
                    <span className="font-medium text-[var(--color-text-dark)]">
                      {viewingRecord.feeAmount
                        ? `${viewingRecord.feeAmount} VNĐ`
                        : "0 VNĐ"}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-gray-600 text-xs uppercase tracking-wider font-medium">
                      {language === "vi" ? "Thanh toán đợt 1" : "Installment 1"}
                    </span>
                    <span className="font-medium text-[var(--color-text-dark)]">
                      {viewingRecord.paymentInstallment1
                        ? `${viewingRecord.paymentInstallment1} VNĐ`
                        : "---"}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-gray-600 text-xs uppercase tracking-wider font-medium">
                      {language === "vi" ? "Thanh toán đợt 2" : "Installment 2"}
                    </span>
                    <span className="font-medium text-[var(--color-text-dark)]">
                      {viewingRecord.paymentInstallment2
                        ? `${viewingRecord.paymentInstallment2} VNĐ`
                        : "---"}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-gray-600 text-xs uppercase tracking-wider font-medium">
                      {language === "vi" ? "Còn lại" : "Remaining"}
                    </span>
                    <span className="font-medium text-[var(--color-text-dark)]">
                      {viewingRecord.remainingPayment
                        ? `${viewingRecord.remainingPayment} VNĐ`
                        : "---"}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-gray-600 text-xs uppercase tracking-wider font-medium">
                      {language === "vi" ? "Ngày thanh toán" : "Payment Date"}
                    </span>
                    <span className="font-medium text-[var(--color-text-dark)]">
                      {viewingRecord.paymentDate || "---"}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-gray-600 text-xs uppercase tracking-wider font-medium">
                      {language === "vi"
                        ? "Phương thức thanh toán"
                        : "Payment Method"}
                    </span>
                    <span className="font-medium text-[var(--color-text-dark)]">
                      {viewingRecord.paymentMethod || "---"}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-gray-600 text-xs uppercase tracking-wider font-medium">
                      {language === "vi"
                        ? "Giá trị HĐ đã bao gồm VAT?"
                        : "VAT Included?"}
                    </span>
                    <span className="font-medium text-[var(--color-text-dark)]">
                      {viewingRecord.vatIncluded || "---"}
                    </span>
                  </div>
                  {(viewingRecord.vatIncluded === "Có" ||
                    viewingRecord.vatIncluded === "Chưa bao gồm") && (
                    <div className="flex flex-col gap-1">
                      <span className="text-gray-600 text-xs uppercase tracking-wider font-medium">
                        {language === "vi" ? "% VAT" : "VAT %"}
                      </span>
                      <span className="font-medium text-[var(--color-text-dark)]">
                        {viewingRecord.vatPercent || "---"}
                      </span>
                    </div>
                  )}
                </div>
                {viewingRecord.contractDetails?.contractStatus === "signed" && (
                  <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-emerald-900">Hợp đồng dịch vụ pháp lý đã ký</p>
                        <p className="mt-1 text-sm text-emerald-800">
                          {viewingRecord.contractDetails.contractSignedAt
                            ? `Ngày ký: ${formatDisplayDate(viewingRecord.contractDetails.contractSignedAt)}. `
                            : ""}
                          Có thể lập lại biên nhận hồ sơ để giao khách hàng.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setCaseReceiptRecord(viewingRecord)}
                        className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-800"
                      >
                        Lập biên nhận hồ sơ
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* 5. Tiến độ Hoàn thành Hồ sơ & Tính toán */}
            <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-sm mt-6">
              <h4 className="text-sm font-bold text-[var(--color-text-dark)] mb-5 uppercase tracking-wider border-b pb-2 flex items-center gap-2">
                <Activity size={16} className="text-[var(--color-accent)]" />
                {language === "vi" ? "5. Tiến độ & Kiểm tra hoàn thành hồ sơ" : "5. Case Progress & Completion Checklist"}
              </h4>

              {(() => {
                const progress = getCaseProgressSummary(viewingRecord.progressSteps);
                const currentSteps = progress.steps;
                const progressPct = progress.percent;

                return (
                  <div className="space-y-6">
                    {/* Progress bar visual */}
                    <div className="bg-slate-50 border border-slate-100 p-5 rounded-2xl flex flex-col md:flex-row items-center gap-6">
                      {/* Circular progress visual or elegant text */}
                      <div className="relative shrink-0 flex items-center justify-center w-24 h-24 rounded-full bg-white shadow-md border-4 border-slate-100">
                        <svg className="absolute inset-0 w-full h-full transform -rotate-90">
                          <circle
                            cx="48"
                            cy="48"
                            r="40"
                            className="stroke-current text-slate-100"
                            strokeWidth="8"
                            fill="transparent"
                          />
                          <circle
                            cx="48"
                            cy="48"
                            r="40"
                            className="stroke-current text-[var(--color-primary)]"
                            strokeWidth="8"
                            fill="transparent"
                            strokeDasharray={`${2 * Math.PI * 40}`}
                            strokeDashoffset={`${2 * Math.PI * 40 * (1 - progressPct / 100)}`}
                            strokeLinecap="round"
                          />
                        </svg>
                        <div className="text-center z-10">
                          <span className="text-2xl font-black text-slate-800 font-mono leading-none block">{progressPct}%</span>
                          <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">{language === "vi" ? "Tiến độ" : "Progress"}</span>
                        </div>
                      </div>

                      {/* Text and dynamic feedback */}
                      <div className="flex-1 w-full space-y-2">
                        <div className="flex justify-between items-baseline">
                          <h5 className="font-bold text-slate-800 text-sm">
                            {language === "vi" ? "Tính toán tiến độ hoàn thành" : "Calculated Case Completion"}
                          </h5>
                          <span className="text-xs font-semibold text-slate-500">
                            {progress.completedCount}/{progress.totalCount} {language === "vi" ? "bước hoàn thành" : "steps completed"}
                          </span>
                        </div>
                        
                        {/* Horizontal bar */}
                        <div className="w-full h-3 bg-slate-200 rounded-full overflow-hidden p-0.5 border border-slate-300/30">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[var(--color-primary)] to-[var(--color-accent)] transition-all duration-700 ease-out"
                            style={{ width: `${progressPct}%` }}
                          ></div>
                        </div>

                        <p className="text-xs text-slate-500 font-medium">
                          {progressPct === 100
                            ? (language === "vi" ? "🎉 Tuyệt vời! Hồ sơ đã hoàn thành tất cả các bước chuẩn bị." : "🎉 Excellent! Case has completed all operational phases.")
                            : (language === "vi" ? `Hồ sơ đã đạt ${progressPct}% tiến độ. Vui lòng hoàn thành các bước còn lại để bàn giao.` : `Case is at ${progressPct}% completion progress. Continue checking steps to finish.`)}
                        </p>
                      </div>
                    </div>

                    {/* Interactive checklist */}
                    <div className="space-y-3">
                      <span className="text-xs font-bold text-slate-600 uppercase tracking-wider block mb-2">
                        {language === "vi" ? "Danh sách hạng mục công việc (Checklist)" : "Completion Checklist Milestones"}
                      </span>

                      <div className="grid grid-cols-1 gap-2">
                        {currentSteps.map((step: any) => (
                          <div
                            key={step.id}
                            onClick={() => {
                              const updatedSteps = currentSteps.map((s: any) =>
                                s.id === step.id ? { ...s, completed: !s.completed } : s
                              );
                              const newPct = getCaseProgressSummary(updatedSteps).percent;

                              const updatedRecord = {
                                ...viewingRecord,
                                progressSteps: updatedSteps,
                                calculatedProgress: newPct
                              };

                              updateRecords(
                                records.map((r: any) => (r.id === viewingRecord.id ? updatedRecord : r)),
                                updatedRecord
                              );
                              syncToFirebase(updatedRecord);
                              setViewingRecord(updatedRecord);
                            }}
                            className={`flex items-center justify-between p-3 rounded-xl border transition-all duration-300 cursor-pointer select-none ${
                              step.completed
                                ? "bg-emerald-50/60 border-emerald-200/60 text-slate-800"
                                : "bg-white border-slate-150 hover:bg-slate-50/50"
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <div className={`w-5 h-5 rounded flex items-center justify-center border transition-all duration-300 ${
                                step.completed
                                  ? "bg-emerald-600 border-emerald-600 text-white"
                                  : "border-slate-300 bg-white"
                              }`}>
                                {step.completed && <Check size={14} strokeWidth={3} />}
                              </div>
                              <span className={`text-xs font-medium ${step.completed ? "line-through text-slate-400" : "text-slate-700"}`}>
                                {step.label}
                              </span>
                            </div>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              step.completed ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"
                            }`}>
                              {step.weight}%
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Add custom step form */}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const target = e.target as any;
                        const label = target.elements.stepLabel.value.trim();
                        const weight = parseInt(target.elements.stepWeight.value) || 10;
                        if (!label) return;

                        const newStep = {
                          id: Date.now(),
                          label,
                          weight,
                          completed: false
                        };

                        const updatedSteps = [...currentSteps, newStep];
                        const cWeight = updatedSteps.filter((s: any) => s.completed).reduce((sum: number, s: any) => sum + (s.weight || 0), 0);
                        const tWeight = updatedSteps.reduce((sum: number, s: any) => sum + (s.weight || 0), 0);
                        const newPct = tWeight > 0 ? Math.round((cWeight / tWeight) * 100) : 0;

                        const updatedRecord = {
                          ...viewingRecord,
                          progressSteps: updatedSteps,
                          calculatedProgress: newPct
                        };

                        updateRecords(
                          records.map((r: any) => (r.id === viewingRecord.id ? updatedRecord : r)),
                          updatedRecord
                        );
                        syncToFirebase(updatedRecord);
                        setViewingRecord(updatedRecord);
                        target.reset();
                      }}
                      className="flex flex-col sm:flex-row items-stretch gap-2 pt-3 border-t border-slate-100"
                    >
                      <input
                        type="text"
                        name="stepLabel"
                        placeholder={language === "vi" ? "Thêm nhiệm vụ mới..." : "Add new subtask..."}
                        className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                        required
                      />
                      <div className="flex gap-2">
                        <select
                          name="stepWeight"
                          className="px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                        >
                          <option value="5">5%</option>
                          <option value="10">10%</option>
                          <option value="15">15%</option>
                          <option value="20">20%</option>
                          <option value="25">25%</option>
                        </select>
                        <button
                          type="submit"
                          className="px-3 py-1.5 bg-[var(--color-primary)] hover:bg-[var(--color-primary)]/90 text-white text-xs font-bold rounded-lg transition-all duration-300 shrink-0"
                        >
                          {language === "vi" ? "Thêm" : "Add"}
                        </button>
                      </div>
                    </form>
                  </div>
                );
              })()}
            </div>

            <CaseCollaborationPanel record={viewingRecord} language={language} />

            <div>
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-sm font-bold text-[var(--color-text-dark)] uppercase tracking-wider">
                  {language === "vi" ? "Tài liệu đính kèm" : "Attachments"}
                </h4>
                <div className="flex gap-2">
                  <button 
                    onClick={() => handleDownloadAllAttachments(viewingRecord)}
                    className="inline-flex items-center gap-2 px-3 py-1.5 bg-blue-50 text-blue-600 rounded-lg text-xs font-medium transition-all duration-300 hover:bg-blue-100 active:scale-95"
                  >
                    <Download size={14} /> {language === "vi" ? "Tải tất cả (ZIP)" : "Download All (ZIP)"}
                  </button>
                  <label className="inline-flex items-center gap-2 px-3 py-1.5 bg-[var(--color-primary)] text-white rounded-lg text-xs font-medium cursor-pointer transition-all duration-300 hover:opacity-90 active:scale-95">
                    <UploadCloud size={14} /> {language === "vi" ? "Tải tài liệu lên" : "Upload Document"}
                    <input type="file" className="hidden" multiple onChange={handleUploadAttachmentChanged} />
                  </label>
                </div>
              </div>
              
              <div className="flex flex-col gap-2">
                {(() => {
                  const rawAttachments = viewingRecord.attachments || [];
                  const legacyAttachments = viewingRecord.file && rawAttachments.length === 0 ? [{ name: viewingRecord.file, url: '' }] : [];
                  const attachments = [...rawAttachments, ...legacyAttachments];
                  return (
                    <>
                      {attachments.map((att: any, idx: number) => (
                          <div key={idx} className="flex items-center justify-between p-3 bg-white border border-gray-100 rounded-lg shadow-sm transition-all duration-300 hover:border-blue-200">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 shrink-0 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center">
                                <FileText size={16} />
                              </div>
                              <div>
                                <p className="text-sm font-medium text-slate-800 break-all">{att.name}</p>
                                {att.originalName && <p className="text-xs text-slate-400 break-all">{att.originalName}</p>}
                              </div>
                            </div>
                            <button onClick={() => handleDownloadAttachment(att)} className="p-2 shrink-0 text-slate-400 hover:text-blue-600 transition-all duration-300 hover:bg-blue-50 rounded-lg active:scale-95" title={language === "vi" ? "Tải xuống" : "Download"}>
                              <Download size={16} />
                            </button>
                          </div>
                      ))}
                      {attachments.length === 0 && (
                        <div className="p-4 text-center border-2 border-dashed border-gray-200 rounded-lg text-gray-500 text-sm">
                          {language === "vi" ? "Chưa có tài liệu đính kèm" : "No attachments yet"}
                        </div>
                      )}
                    </>
                  )
                })()}
              </div>
            </div>

            {/* Review & Case Sharing Tool */}
            <div className="bg-gradient-to-br from-slate-50 to-slate-100/50 p-6 rounded-2xl border border-slate-200/60 shadow-sm space-y-6 mt-6">
              <div className="border-b border-slate-200/80 pb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="p-2 bg-[var(--color-primary)]/10 text-[var(--color-primary)] rounded-lg">
                    <Share2 size={18} />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-[var(--color-text-dark)] uppercase tracking-wide">
                      {language === "vi" ? "Đánh giá & Chia sẻ hồ sơ" : "Client Reviews & Social Share"}
                    </h4>
                    <p className="text-[11px] text-slate-500 font-medium">
                      {language === "vi" ? "Tạo ảnh đánh giá vụ việc thành công để chia sẻ" : "Generate beautiful rating testimonial cards"}
                    </p>
                  </div>
                </div>
              </div>

              {/* Review inputs */}
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                      {language === "vi" ? "Người đánh giá" : "Reviewer Name"}
                    </label>
                    <input
                      type="text"
                      value={reviewerName}
                      onChange={(e) => setReviewerName(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium text-slate-700 shadow-sm"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-600 uppercase tracking-wider block">
                      {language === "vi" ? "Số sao đánh giá" : "Rating Star"}
                    </label>
                    <div className="flex items-center gap-1.5 h-10">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setReviewRating(star)}
                          className="text-amber-400 hover:scale-110 transition-transform focus:outline-none"
                        >
                          <Star size={22} fill={star <= reviewRating ? "currentColor" : "none"} />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                    {language === "vi" ? "Ý kiến đánh giá của khách hàng" : "Client Review Statement"}
                  </label>
                  <textarea
                    rows={2}
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium text-slate-700 shadow-sm resize-none"
                    placeholder={language === "vi" ? "Nhập nội dung ý kiến phản hồi..." : "Input client testimonial..."}
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      const updatedRecord = {
                        ...viewingRecord,
                        clientReview: {
                          rating: reviewRating,
                          comment: reviewComment,
                          reviewerName,
                          date: new Date().toISOString()
                        }
                      };
                      updateRecords(
                        records.map((r: any) => (r.id === viewingRecord.id ? updatedRecord : r)),
                        updatedRecord
                      );
                      syncToFirebase(updatedRecord);
                      setViewingRecord(updatedRecord);
                      
                      // Show success animation on the button
                      const btn = document.getElementById('save-review-btn');
                      if (btn) {
                        const originalText = btn.innerHTML;
                        btn.innerHTML = language === "vi" ? "✓ Đã lưu thành công" : "✓ Saved Successfully";
                        btn.classList.add('bg-emerald-600', 'text-white');
                        setTimeout(() => {
                          btn.innerHTML = originalText;
                          btn.classList.remove('bg-emerald-600', 'text-white');
                        }, 2000);
                      }
                    }}
                    id="save-review-btn"
                    className="px-4 py-2 bg-[var(--color-primary)] hover:bg-[var(--color-primary)]/90 text-white text-xs font-bold rounded-lg transition-all duration-300 shadow-md flex items-center gap-1.5"
                  >
                    <Save size={14} />
                    {language === "vi" ? "Lưu Đánh Giá" : "Save Review"}
                  </button>
                </div>
              </div>

              {/* Share Card & Actions */}
              <div className="border-t border-slate-200/80 pt-5 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                    {language === "vi" ? "Xem trước thẻ chia sẻ" : "Share Card Preview"}
                  </span>
                  
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const shareUrl = `https://anhduonglaw.vn/share/record-${viewingRecord.id}`;
                        navigator.clipboard.writeText(shareUrl);
                        setIsCopiedReview(true);
                        setTimeout(() => setIsCopiedReview(false), 2000);
                      }}
                      className="p-2 bg-white hover:bg-slate-50 text-slate-600 border border-slate-200 rounded-lg shadow-sm transition-all duration-300 hover:text-blue-600 active:scale-95 flex items-center gap-1 text-xs font-bold"
                      title={language === "vi" ? "Sao chép liên kết" : "Copy Share Link"}
                    >
                      {isCopiedReview ? <Check size={14} className="text-green-600" /> : <Copy size={14} />}
                      {isCopiedReview ? (language === "vi" ? "Đã sao chép" : "Copied") : (language === "vi" ? "Sao chép" : "Copy")}
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        const cardElement = document.getElementById(`share-card-${viewingRecord.id}`);
                        if (cardElement) {
                          try {
                            const canvas = await html2canvas(cardElement, {
                              useCORS: true,
                              allowTaint: false,
                              scale: 2,
                            });
                            const dataUrl = canvas.toDataURL("image/png");
                            const link = document.createElement("a");
                            link.download = `DanhGia_HoSo_${viewingRecord.id}.png`;
                            link.href = dataUrl;
                            document.body.appendChild(link);
                            link.click();
                            document.body.removeChild(link);
                          } catch (error) {
                            console.error("Error generating share card:", error);
                          }
                        }
                      }}
                      className="p-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow-sm transition-all duration-300 active:scale-95 flex items-center gap-1 text-xs font-bold"
                    >
                      <Download size={14} />
                      {language === "vi" ? "Tải ảnh thẻ" : "Download Card"}
                    </button>
                  </div>
                </div>

                {/* The beautifully designed physical Share Card that html2canvas will target */}
                <div className="overflow-hidden rounded-xl border border-slate-200 shadow-inner bg-slate-100 p-4 flex justify-center">
                  <div
                    id={`share-card-${viewingRecord.id}`}
                    className="w-full max-w-md bg-gradient-to-br from-[#0C3645] to-[#041a22] text-white p-6 rounded-2xl relative overflow-hidden shadow-2xl border-2 border-[#D4AF37]/30 font-sans"
                    style={{ minHeight: "340px" }}
                  >
                    {/* Background gold decorative radial accent */}
                    <div className="absolute -top-20 -right-20 w-44 h-44 rounded-full bg-[#D4AF37]/10 blur-3xl pointer-events-none"></div>
                    <div className="absolute -bottom-20 -left-20 w-44 h-44 rounded-full bg-cyan-500/10 blur-3xl pointer-events-none"></div>

                    {/* Card Header with Logo/Name */}
                    <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-4">
                      <div className="flex items-center gap-2">
                        <div className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center border border-[#D4AF37]/30">
                          <Scale size={16} className="text-[#D4AF37]" />
                        </div>
                        <div>
                          <h5 className="text-xs font-extrabold tracking-wider text-white uppercase leading-none font-serif">
                            ÁNH DƯƠNG LAW FIRM
                          </h5>
                          <span className="text-[9px] text-[#D4AF37] tracking-[0.15em] font-medium leading-none block mt-0.5 uppercase">
                            Vững Pháp Lý - Sáng Tương Lai
                          </span>
                        </div>
                      </div>
                      <div className="px-2 py-0.5 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-full text-[9px] font-bold uppercase tracking-wider">
                        {language === "vi" ? "Hoàn thành xuất sắc" : "Successfully Completed"}
                      </div>
                    </div>

                    {/* Card Body Case Title */}
                    <div className="mb-4">
                      <span className="text-[10px] text-cyan-400 font-bold uppercase tracking-widest block mb-0.5">
                        {viewingRecord.category || (language === "vi" ? "VỤ VIỆC DÂN SỰ" : "CASE FILE")}
                      </span>
                      <h4 className="text-base font-bold text-white tracking-tight leading-snug font-serif line-clamp-2">
                        {viewingRecord.title}
                      </h4>
                      <div className="flex gap-4 mt-2 text-[10px] text-slate-300 font-medium">
                        <span>{language === "vi" ? "Mã hồ sơ:" : "Case code:"} <strong className="text-[#D4AF37]">{getCanonicalCaseCode(viewingRecord)}</strong></span>
                        <span>{language === "vi" ? "Mã hệ thống:" : "System ID:"} <strong className="text-white">{viewingRecord.systemId || viewingRecord.id || "—"}</strong></span>
                        <span>{language === "vi" ? "Luật sư chính:" : "Counsel:"} <strong className="text-white">{viewingRecord.mainAssignee || "Ánh Dương"}</strong></span>
                      </div>
                    </div>

                    {/* Card Testimonial quote from customer */}
                    <div className="bg-white/5 border border-white/10 rounded-xl p-4 relative">
                      <span className="absolute -top-3 left-4 text-3xl text-[#D4AF37] font-serif leading-none pointer-events-none">“</span>
                      <p className="text-xs text-slate-200 italic leading-relaxed pl-3 pr-2 relative z-10 pt-1 line-clamp-3">
                        {reviewComment || (language === "vi" ? "Hồ sơ được giải quyết vô cùng nhanh chóng, chuyên nghiệp và uy tín!" : "Extremely professional, speedy, and reputable service!")}
                      </p>
                      
                      <div className="flex items-center justify-between mt-3 pt-2 border-t border-white/5 pl-3">
                        <div>
                          <span className="text-[11px] font-bold text-[#D4AF37] block">
                            {reviewerName || viewingRecord.client || (language === "vi" ? "Khách hàng Ánh Dương Law" : "Client")}
                          </span>
                          <span className="text-[9px] text-slate-400 block mt-0.5">
                            {language === "vi" ? "Đã xác thực dịch vụ" : "Verified Client"}
                          </span>
                        </div>

                        {/* Stars */}
                        <div className="flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Star
                              key={star}
                              size={12}
                              className="text-[#D4AF37]"
                              fill={star <= reviewRating ? "#D4AF37" : "none"}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Card Footer contacts */}
                    <div className="flex items-center justify-between text-[8px] text-slate-400 mt-5 pt-3 border-t border-white/5">
                      <span className="flex items-center gap-1">
                        <MapPin size={8} className="text-[#D4AF37]" />
                        {language === "vi" ? "Hà Nội - TP. Hồ Chí Minh" : "Hanoi - Ho Chi Minh City"}
                      </span>
                      <span className="font-mono">hotline: 0988.123.456</span>
                      <span className="font-medium text-cyan-400">www.anhduonglaw.vn</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Audit & Report History moved to bottom */}
          </div>

          {/* Right Column: Actions */}
          <div className="bg-slate-50 rounded-lg p-5 border border-slate-100 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="text-sm font-bold text-[var(--color-text-dark)] mb-4 uppercase tracking-wider">
                {language === "vi" ? "Thao tác" : "Actions"}
              </div>

              <div className="mb-4 space-y-2">
                <label className="text-xs font-semibold text-slate-500 uppercase">
                  {language === "vi" ? "Cập nhật trạng thái" : "Update Status"}
                </label>
                <select
                  value={viewingRecord.status || ""}
                  onChange={(e) =>
                    handleUpdateRecordField(
                      "status",
                      e.target.value,
                      language === "vi" ? "Trạng thái" : "Status",
                    )
                  }
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {STATUS_OPTIONS.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </div>

              <div className="mb-4 space-y-2">
                <label className="text-xs font-semibold text-slate-500 uppercase">
                  {language === "vi" ? "Mức độ ưu tiên" : "Priority"}
                </label>
                <select
                  value={viewingRecord.priority || ""}
                  onChange={(e) =>
                    handleUpdateRecordField(
                      "priority",
                      e.target.value,
                      language === "vi" ? "Mức độ ưu tiên" : "Priority",
                    )
                  }
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {PRIORITY_OPTIONS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <button
                onClick={handleComplete}
                disabled={viewingRecord.status?.includes("Hoàn thành") || !getCaseProgressSummary(viewingRecord.progressSteps).isComplete}
                title={getCaseProgressSummary(viewingRecord.progressSteps).isComplete
                  ? undefined
                  : language === "vi" ? "Hoàn thành checklist tiến độ trước khi đóng hồ sơ." : "Complete all progress checklist steps before closing the record."}
                className="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-lg text-green-700 font-medium transition-all duration-300 hover:bg-green-50 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm flex items-center justify-center gap-2"
              >
                <CheckCircle size={18} />
                {language === "vi" ? "Hoàn thành hồ sơ" : "Complete Record"}
              </button>
              {!getCaseProgressSummary(viewingRecord.progressSteps).isComplete && (
                <p className="mt-2 text-xs text-amber-700" role="status">
                  {language === "vi"
                    ? "Vui lòng hoàn tất tất cả bước trong checklist trước khi đóng hồ sơ."
                    : "Complete every progress checklist step before closing the record."}
                </p>
              )}
              <button
                onClick={() => {
                  setSelectedRecord(viewingRecord);
                  setShowAIModal(true);
                }}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-purple-600 text-white font-medium transition-all duration-300 hover:bg-purple-700 active:scale-95 shadow-sm"
              >
                <Star size={18} />
                {t.aiAnalysis}
              </button>
              <button
                onClick={() => {
                  setSelectedRecord(viewingRecord);
                  setShowChatModal(true);
                }}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium transition-all duration-300 active:scale-95 shadow-sm"
              >
                <MessageSquare size={18} />
                {language === "vi" ? "Khách hàng" : "Client Chat"}
              </button>
              <button
                onClick={() => {
                  setSelectedRecord(viewingRecord);
                  setShowInternalChatModal(true);
                }}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-indigo-600 text-white font-medium transition-all duration-300 hover:bg-indigo-700 active:scale-95 shadow-sm"
              >
                <div className="relative">
                  <Users size={18} />
                  {(unreadInternalChats || {})[viewingRecord?.id || viewingRecord?.systemId] > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500 border border-white"></span>
                    </span>
                  )}
                </div>
                {language === "vi" ? "Nội bộ" : "Internal Chat"}
              </button>
            </div>

            <div className="flex items-center justify-center gap-6 mt-8 pt-6 border-t border-slate-200">
              {canEditRecord(viewingRecord) && (
                <button
                  onClick={() => handleEdit(viewingRecord)}
                  className="text-gray-400 hover:text-blue-600 transition-all duration-300 active:scale-95 flex flex-col items-center gap-1"
                >
                  <Edit2 size={20} />
                  <span className="text-[10px] font-medium uppercase">
                    {language === "vi" ? "Sửa" : "Edit"}
                  </span>
                </button>
              )}
              {canDeleteRecord(viewingRecord) && (
                <button
                  onClick={() => setShowDeleteConfirm(viewingRecord.id)}
                  className="text-gray-400 hover:text-red-600 transition-all duration-300 active:scale-95 flex flex-col items-center gap-1"
                >
                  <Trash2 size={20} />
                  <span className="text-[10px] font-medium uppercase">
                    {language === "vi" ? "Xóa" : "Delete"}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>

        {(() => {
          const parseDateString = (tsString: string) => {
            if (!tsString) return 0;
            if (tsString.includes('T')) return new Date(tsString).getTime();
            
            const pmMatch = tsString.match(/(\d+):(\d+):(\d+)\s+(AM|PM)\s+(\d+)\/(\d+)\/(\d+)/i);
            if (pmMatch) {
               let [_, h, m, s, ampm, d, mo, y] = pmMatch;
               let hour = parseInt(h, 10);
               if (ampm.toUpperCase() === "PM" && hour < 12) hour += 12;
               if (ampm.toUpperCase() === "AM" && hour === 12) hour = 0;
               return new Date(parseInt(y, 10), parseInt(mo, 10) - 1, parseInt(d, 10), hour, parseInt(m, 10), parseInt(s, 10)).getTime();
            }

            const match2 = tsString.match(/(\d+):(\d+):(\d+)\s+(\d+)\/(\d+)\/(\d+)/i);
            if (match2) {
               let [_, h, m, s, d, mo, y] = match2;
               return new Date(parseInt(y, 10), parseInt(mo, 10) - 1, parseInt(d, 10), parseInt(h, 10), parseInt(m, 10), parseInt(s, 10)).getTime();
            }
            
            const fallback = new Date(tsString).getTime();
            return isNaN(fallback) ? 0 : fallback;
          };

          const formatParsedDate = (ms: number) => {
            if (!ms) return "";
            const d = new Date(ms);
            const pad = (n: number) => n.toString().padStart(2, '0');
            return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
          };

          const allLogs = [
            ...(viewingRecord.reportHistory || []).map((r: any) => ({ ...r, _type: 'report', ms: parseDateString(r.timestamp) })),
            ...(viewingRecord.auditLogs || []).map((l: any) => ({ ...l, _type: 'audit', ms: parseDateString(l.timestamp) }))
          ].sort((a, b) => b.ms - a.ms);

          const groupedLogs: Array<{ ms: number, audit?: any, report?: any }> = [];
          for (const log of allLogs) {
            const existingGroup = groupedLogs.find(g => Math.abs(g.ms - log.ms) < 120000 && (!g[log._type as 'audit' | 'report']));
            if (existingGroup) {
              if (log._type === 'audit') existingGroup.audit = log;
              if (log._type === 'report') existingGroup.report = log;
            } else {
              groupedLogs.push({
                ms: log.ms,
                audit: log._type === 'audit' ? log : undefined,
                report: log._type === 'report' ? log : undefined,
              });
            }
          }
          
          const canViewHistory = user?.role === 'admin' || myPermissions?.viewReports || myPermissions?.viewAllRecords || myPermissions?.editAllRecords;
          
          if (groupedLogs.length === 0 || !canViewHistory) return null;
          
          return (
            <div className="mt-8 border-t border-gray-100 pt-6">
              <h4 className="text-lg font-bold text-[var(--color-text-dark)] mb-4">
                {language === "vi" ? "Lịch sử báo cáo & Thay đổi" : "Report & Audit History"}
              </h4>
              <div className="space-y-4">
                {groupedLogs.map((group, i: number) => {
                  const { audit, report, ms } = group;
                  const displayTime = formatParsedDate(ms);
                  const userName = audit?.user || "Unknown";
                  let actionText = audit?.action;
                  
                  if (report && (!actionText || actionText === "Chỉnh sửa")) {
                     actionText = language === "vi" ? `Cập nhật báo cáo ${report.docType || ""}` : `Updated report ${report.docType || ""}`;
                  } else if (report && actionText && actionText !== "Chỉnh sửa") {
                     actionText = `${actionText} & ${language === "vi" ? `Cập nhật báo cáo ${report.docType || ""}` : `Updated report ${report.docType || ""}`}`;
                  } else if (!actionText && report) {
                     actionText = language === "vi" ? `Cập nhật báo cáo ${report.docType || ""}` : `Updated report ${report.docType || ""}`;
                  }

                  return (
                    <div
                      key={`group-${i}`}
                      className="p-4 bg-slate-50 border border-slate-100 rounded-lg flex flex-col gap-3 text-sm"
                    >
                      <div className="flex justify-between items-start text-[var(--color-text-dark)] mb-1">
                        <div className="flex flex-col gap-0.5">
                          {audit && (
                            <span className="font-semibold text-[var(--color-text-dark)]">
                              {userName}
                            </span>
                          )}
                          <span className="text-gray-600 font-medium">
                            {actionText}
                          </span>
                        </div>
                        <span className="text-gray-500 text-xs font-mono font-medium opacity-90 border border-gray-200 bg-white px-2 py-1 rounded">
                          {displayTime}
                        </span>
                      </div>
                      
                      {report && (
                        <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-sm mt-1">
                          {report.files && report.files.length > 0 && (
                            <div className="flex flex-wrap gap-2 items-center justify-end mb-3">
                              {report.files.map((f: any, fileIdx: number) => (
                                <button
                                  key={fileIdx}
                                  onClick={() => handleDownloadAttachment({
                                    name: f.name,
                                    url: f.url || viewingRecord.attachments?.find((a: any) => a.originalName === f.name || a.name === f.name)?.url || ''
                                  })}
                                  className="flex items-center gap-1 text-blue-600 bg-blue-50 px-2 py-1.5 rounded text-xs font-medium hover:bg-blue-100 transition-all duration-300 active:scale-95 cursor-pointer border border-blue-100"
                                  title={language === "vi" ? "Tải xuống" : "Download"}
                                >
                                  <FileText size={14} />
                                  <span className="truncate max-w-[200px]">{f.name}</span>
                                </button>
                              ))}
                            </div>
                          )}
                          {/* Fallback for legacy log.fileName */}
                          {report.fileName && (!report.files || report.files.length === 0) && (
                            <button
                              onClick={() => handleDownloadAttachment({
                                name: report.fileName,
                                url: report.url || viewingRecord.attachments?.find((a: any) => a.originalName === report.fileName || a.name === report.fileName)?.url || ''
                              })}
                              className="flex items-center gap-1 text-blue-600 bg-blue-50 px-2 py-1.5 rounded text-xs font-medium hover:bg-blue-100 transition-all duration-300 active:scale-95 cursor-pointer mb-3 border border-blue-100 w-fit ml-auto"
                              title={language === "vi" ? "Tải xuống" : "Download"}
                            >
                              <FileText size={14} />
                              <span className="truncate max-w-[200px]">{report.fileName}</span>
                            </button>
                          )}
                          
                          <div className="grid grid-cols-2 gap-4 text-xs text-slate-600 mb-2">
                            <div>
                              <span className="font-semibold text-slate-700 uppercase tracking-wider text-[10px] block mb-0.5">
                                {language === "vi" ? "Lĩnh vực" : "Domain"}
                              </span>
                              <span className="font-medium text-slate-800">{report.domain || "-"}</span>
                            </div>
                            <div>
                              <span className="font-semibold text-slate-700 uppercase tracking-wider text-[10px] block mb-0.5">
                                {language === "vi" ? "Văn bản" : "Document"}
                              </span>
                              <span className="font-medium text-slate-800">{report.docType || "-"}</span>
                            </div>
                          </div>
                          {report.note && (
                            <div className="text-xs text-slate-600 border-t border-slate-100 pt-2 mt-2">
                              <span className="font-semibold text-slate-700 uppercase tracking-wider text-[10px] block mb-1">
                                {language === "vi" ? "Ghi chú" : "Notes"}
                              </span>
                              <p className="whitespace-pre-wrap leading-relaxed bg-slate-50 p-2 rounded border border-slate-100">{report.note}</p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      {showAttachmentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">
            <h3 className="text-xl font-bold text-gray-800 mb-4">{language === "vi" ? "Nhập tên viết tắt cho tài liệu" : "Enter document abbreviations"}</h3>
            <p className="text-sm text-gray-600 mb-6">{language === "vi" ? "Tên file sẽ được lưu với định dạng: [Mã hồ sơ]_[Tên viết tắt]" : "File name will be stored as: [Record ID]_[Abbreviation]"}</p>
            
            <div className="space-y-4 mb-6">
              {attachmentUploadFiles.map((f, i) => (
                <div key={i} className="flex flex-col gap-2 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="flex items-center gap-2">
                    <FileText size={16} className="text-blue-500" />
                    <span className="text-sm font-medium text-slate-800 break-all">{f.name}</span>
                  </div>
                  <input 
                    type="text" 
                    placeholder={language === "vi" ? "VD: DKK (Đơn khởi kiện)" : "Ex: DKK"}
                    value={attachmentAbbrs[i] || ""}
                    onChange={e => setAttachmentAbbrs({...attachmentAbbrs, [i]: e.target.value.toUpperCase()})}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                  <div className="text-xs text-slate-500">
                    {language === "vi" ? "Kết quả:" : "Result:"} <span className="font-medium text-blue-600">{viewingRecord?.id}_{attachmentAbbrs[i] || "DOC"}{f.name.match(/\.[^.]+$/)?.[0] || ""}</span>
                  </div>
                </div>
              ))}
            </div>
            
            <div className="flex justify-end gap-3 sticky bottom-0 bg-white pt-4 border-t border-slate-100">
              <button 
                onClick={() => { setShowAttachmentModal(false); setAttachmentUploadFiles([]); }}
                className="px-4 py-2 border border-slate-200 bg-white text-slate-700 rounded-lg font-medium hover:bg-slate-50 transition-all"
              >
                {language === "vi" ? "Hủy" : "Cancel"}
              </button>
              <button 
                onClick={handleConfirmUploadAttachments}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-all shadow-sm"
              >
                {language === "vi" ? "Tải lên tài liệu" : "Upload Documents"}
              </button>
            </div>
          </div>
        </div>
      )}
      {renderViewingRecord || (
        <div className="flex flex-col lg:flex-row gap-6 items-start">
          <div className="flex-1 w-full space-y-6">
            {/* Header & Filters */}
          <div className="flex flex-col gap-4 mb-6">
            <ERPRecordHeader
              language={language}
              t={t}
              viewMode={viewMode}
              setViewMode={setViewMode}
              canViewAll={canViewAll}
              fileInputRef={fileInputRef}
              handleImport={handleImport}
              handleExport={handleExport}
              handleExportCSV={handleExportCSV}
              records={records}
              setEditingRecord={setEditingRecord}
              setFormData={setFormData}
              setShowAddRecord={setShowAddRecord}
              setShowCccdScanner={setShowCccdScanner}
              isLitigationModule={activeModule === "tranh_tung"}
            />

            <div className="flex flex-wrap gap-3 items-center justify-between">
              <div className="flex flex-wrap gap-3 items-center">
                <ERPRecordFilters
                  language={language}
                  t={t}
                  selectedAssignee={selectedAssignee}
                  setSelectedAssignee={setSelectedAssignee}
                  selectedBranch={selectedBranch}
                  setSelectedBranch={setSelectedBranch}
                  selectedStatus={selectedStatus}
                  setSelectedStatus={setSelectedStatus}
                  selectedPriority={selectedPriority}
                  setSelectedPriority={setSelectedPriority}
                  selectedCategory={selectedCategory}
                  setSelectedCategory={setSelectedCategory}
                  uniqueAssignees={uniqueAssignees}
                  dynamicBranchOptions={dynamicBranchOptions}
                  STATUS_OPTIONS={STATUS_OPTIONS}
                  globalRecordTypes={globalRecordTypes || []}
                />
                <ERPRecordToolbar
                  language={language}
                  t={t}
                  selectedSortBy={selectedSortBy}
                  setSelectedSortBy={setSelectedSortBy}
                  searchQuery={searchQuery}
                  setSearchQuery={setSearchQuery}
                />
              </div>
            </div>

            <ERPRecordStatusBar
              language={language}
              t={t}
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              itemsPerPage={itemsPerPage}
              setItemsPerPage={setItemsPerPage}
              filteredRecordsLength={filteredRecords.length}
            />
          </div>

          {/* View Content */}
          {viewMode === "grid" ? (
            <ERPRecordGridView
              records={paginatedRecords}
              language={language}
              formatCaseCode={formatCaseCode}
              formatDisplayDate={formatDisplayDate}
              getStatusColor={getStatusColor}
              isOverdue={isOverdue}
              getRecordBlacklistViolations={getRecordBlacklistViolations}
              setViewingRecord={setViewingRecord}
              canEditRecord={canEditRecord}
              handleEdit={handleEdit}
              canDeleteRecord={canDeleteRecord}
              setShowDeleteConfirm={setShowDeleteConfirm}
              setShowYeastar={setShowYeastar}
              activeCallDossierId={activeCallDossierId}
              setActiveCallDossierId={setActiveCallDossierId}
              renderLoadMoreControls={() => renderLoadMoreControls?.(filteredRecords.length)}
            />
          ) : viewMode === "list" ? (
            <ERPRecordListView
              records={paginatedRecords}
              language={language}
              formatDisplayDate={formatDisplayDate}
              getStatusColor={getStatusColor}
              isOverdue={isOverdue}
              setViewingRecord={setViewingRecord}
              canEditRecord={canEditRecord}
              handleEdit={handleEdit}
              canDeleteRecord={canDeleteRecord}
              setShowDeleteConfirm={setShowDeleteConfirm}
              activeCallDossierId={activeCallDossierId}
              setActiveCallDossierId={setActiveCallDossierId}
              renderLoadMoreControls={() => renderLoadMoreControls?.(filteredRecords.length)}
            />
          ) : viewMode === "admin" && canViewAll ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="bg-gradient-to-r from-blue-500 via-sky-500 to-blue-600 bg-[length:200%_200%] animate-gradient shadow-md rounded-xl p-4 border border-blue-400/50">
                  <div className="text-white/90 text-sm font-medium mb-1 drop-shadow-sm">
                    {language === "vi" ? "Tổng Hồ Sơ" : "Total Records"}
                  </div>
                  <div className="text-3xl font-bold text-white drop-shadow-md">
                    {filteredRecords.length}
                  </div>
                </div>
                <div className="bg-gradient-to-r from-emerald-500 via-teal-500 to-green-500 bg-[length:200%_200%] animate-gradient shadow-md rounded-xl p-4 border border-emerald-400/50">
                  <div className="text-white/90 text-sm font-medium mb-1 drop-shadow-sm">
                    {language === "vi" ? "Đã Hoàn Thành" : "Completed"}
                  </div>
                  <div className="text-3xl font-bold text-white drop-shadow-md">
                    {
                      records.filter(
                        (r) =>
                          r.status &&
                          r.status.toLowerCase().includes("hoàn thành"),
                      ).length
                    }
                  </div>
                </div>
                <div className="bg-red-50 border border-red-200 rounded-xl p-4">
                  <div className="text-red-600 text-sm font-semibold mb-1">
                    {language === "vi" ? "Quá Hạn" : "Overdue"}
                  </div>
                  <div className="text-3xl font-bold text-red-700">
                    {
                      records.filter((r) => {
                        if (
                          !r.deadline ||
                          (r.status &&
                            r.status.toLowerCase().includes("hoàn thành"))
                        )
                          return false;
                        const parts = r.deadline.split("/");
                        if (parts.length === 3) {
                          const time = new Date(
                            parseInt(parts[2]),
                            parseInt(parts[1]) - 1,
                            parseInt(parts[0]),
                          ).getTime();
                          return time < Date.now();
                        }
                        return false;
                      }).length
                    }
                  </div>
                </div>
                <div className="bg-orange-50 border border-orange-200 rounded-xl p-4">
                  <div className="text-orange-600 text-sm font-semibold mb-1">
                    {language === "vi" ? "Ưu tiên Cao" : "High Priority"}
                  </div>
                  <div className="text-3xl font-bold text-orange-700">
                    {
                      records.filter(
                        (r) => r.priority === "Gấp" || r.priority === "Rất gấp",
                      ).length
                    }
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                  <h3 className="font-bold text-slate-800 flex items-center gap-2">
                    <Briefcase size={18} className="text-blue-600" />
                    {language === "vi"
                      ? "Tình Trạng Phân Công (Workload)"
                      : "Assignee Workload"}
                  </h3>
                </div>
                <div className="p-6 overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-slate-200 text-sm text-slate-500 uppercase tracking-wider">
                        <th className="pb-3 pr-4 font-semibold">
                          {language === "vi" ? "Người phụ trách" : "Assignee"}
                        </th>
                        <th className="pb-3 px-4 font-semibold text-center">
                          {language === "vi" ? "Đang Xử Lý" : "In Progress"}
                        </th>
                        <th className="pb-3 px-4 font-semibold text-center">
                          {language === "vi" ? "Hoàn Thành" : "Completed"}
                        </th>
                        <th className="pb-3 pl-4 font-semibold">
                          {language === "vi" ? "Ghi chú" : "Notes"}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {uniqueAssignees.map((assignee) => {
                        const pRecords = records.filter(
                          (r) => r.mainAssignee === assignee,
                        );
                        const completed = pRecords.filter(
                          (r) =>
                            r.status &&
                            r.status.toLowerCase().includes("hoàn thành"),
                        ).length;
                        const inProgress = pRecords.length - completed;

                        return (
                          <tr
                            key={assignee}
                            className="hover:bg-slate-50 transition-colors"
                          >
                            <td className="py-4 pr-4 font-medium text-slate-800">
                              {assignee}
                            </td>
                            <td className="py-4 px-4 text-center">
                              <span
                                className={cn(
                                  "px-3 py-1 rounded-full text-xs font-bold",
                                  inProgress > 0
                                    ? "bg-blue-100 text-blue-700"
                                    : "bg-slate-100 text-slate-500",
                                )}
                              >
                                {inProgress}
                              </span>
                            </td>
                            <td className="py-4 px-4 text-center">
                              <span
                                className={cn(
                                  "px-3 py-1 rounded-full text-xs font-bold",
                                  completed > 0
                                    ? "bg-green-100 text-green-700"
                                    : "bg-slate-100 text-slate-500",
                                )}
                              >
                                {completed}
                              </span>
                            </td>
                            <td className="py-4 pl-4 text-sm text-slate-500">
                              {inProgress > 3
                                ? language === "vi"
                                  ? "Khối lượng công việc cao"
                                  : "Heavy workload"
                                : ""}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            // kanban
            <div className="space-y-4">
              <div className="flex justify-end mb-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-slate-600">
                    {language === "vi" ? "Nhóm theo:" : "Group by:"}
                  </span>
                  <select
                    value={kanbanGroupBy}
                    onChange={(e: any) => setKanbanGroupBy(e.target.value)}
                    className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-sm font-medium text-slate-700 outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                  >
                    <option value="status">
                      {language === "vi" ? "Trạng thái" : "Status"}
                    </option>
                    <option value="assignee">
                      {language === "vi" ? "Người phụ trách" : "Assignee"}
                    </option>
                    <option value="category">
                      {language === "vi" ? "Loại hồ sơ" : "Category"}
                    </option>
                  </select>
                </div>
              </div>
              <div className="flex gap-6 overflow-x-auto pb-6 touch-pan-x min-h-[600px] snap-x">
                {(() => {
                  let columns: { id: string; label: string; records: any[] }[] =
                    [];
                  if (kanbanGroupBy === "status") {
                    columns = STATUS_OPTIONS.map((status) => ({
                      id: status,
                      label: status,
                      records: filteredRecords.filter(
                        (r) => r.status === status,
                      ),
                    }));
                  } else if (kanbanGroupBy === "assignee") {
                    const assignees = Array.from(
                      new Set(
                        filteredRecords.map(
                          (r) => r.mainAssignee || "Chưa phân công",
                        ),
                      ),
                    );
                    columns = assignees.map((assignee) => ({
                      id: assignee,
                      label: assignee,
                      records: filteredRecords.filter(
                        (r) =>
                          (r.mainAssignee || "Chưa phân công") === assignee,
                      ),
                    }));
                  } else if (kanbanGroupBy === "category") {
                    const categories = Array.from(
                      new Set(filteredRecords.map((r) => r.category || "Khác")),
                    );
                    columns = categories.map((category) => ({
                      id: category,
                      label: category,
                      records: filteredRecords.filter(
                        (r) => (r.category || "Khác") === category,
                      ),
                    }));
                  }

                  return columns.map((col) => {
                    const statusRecords = col.records;
                    return (
                      <div
                        key={col.id}
                        className="shrink-0 w-80 flex flex-col bg-slate-50/80 rounded-xl border border-slate-200 snap-center shadow-sm h-[600px]"
                      >
                        <div className="p-3.5 font-semibold text-sm flex justify-between items-center bg-white rounded-t-xl border-b border-slate-200 group relative">
                          <div className="flex items-center gap-2.5">
                            <div
                              className={cn(
                                "w-2.5 h-2.5 rounded-full",
                                kanbanGroupBy === "status"
                                  ? getStatusLineColor(col.label)
                                  : "bg-blue-500",
                              )}
                            ></div>
                            <span className="text-slate-800">{col.label}</span>
                          </div>
                          <span className="bg-slate-100 text-slate-600 py-0.5 px-2 rounded-full text-xs font-bold">
                            {statusRecords.length}
                          </span>
                        </div>
                        <div className="p-3 flex-1 overflow-y-auto flex flex-col gap-3 custom-scrollbar">
                          {statusRecords.map((record, idx) => (
                            <div
                              key={`${record.id}-${record.category || ""}-${idx}`}
                              className="bg-white p-4 rounded-lg shadow-sm border border-slate-200 cursor-pointer transition-all duration-300 hover:shadow-md hover:border-blue-300 active:scale-[0.98] group flex flex-col relative overflow-hidden"
                              onClick={() => setViewingRecord(record)}
                            >
                              <div
                                className={cn(
                                  "absolute top-0 left-0 w-1 h-full",
                                  getStatusLineColor(record.status),
                                )}
                              ></div>
                              <div className="flex justify-between items-start mb-2 pl-2">
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded tracking-wider uppercase bg-gradient-to-r from-[#3b82f6] via-[#6366f1] to-[#8b5cf6] bg-[length:200%_200%] animate-gradient text-white shadow-sm border border-blue-400/30 w-fit">
                                  {formatCaseCode(getCanonicalCaseCode(record))}
                                </span>
                                <span className="text-[10px] font-mono text-slate-500 pl-2">
                                  Mã hệ thống: {record.systemId || record.id || "—"}
                                </span>
                                {canEditRecord(record) && (
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleEdit(record);
                                    }}
                                    className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-blue-600 transition-all p-1.5 -mr-1.5 -mt-1.5 rounded-md hover:bg-blue-50 z-10"
                                  >
                                    <Edit2 size={14} />
                                  </button>
                                )}
                              </div>
                              <h4 className="font-medium text-slate-800 text-sm mb-3 line-clamp-2 leading-snug pl-2">
                                {record.title}
                              </h4>

                              <div className="flex flex-col gap-2 mt-auto pl-2">
                                {kanbanGroupBy !== "status" && (
                                  <div className="flex items-center gap-1.5">
                                    <span
                                      className={cn(
                                        "px-2 py-0.5 rounded text-[10px] font-bold whitespace-nowrap",
                                        getStatusColor(record.status),
                                      )}
                                    >
                                      {record.status}
                                    </span>
                                  </div>
                                )}
                                {(kanbanGroupBy !== "category" ||
                                  record.priority) && (
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    {kanbanGroupBy !== "category" &&
                                      record.category && (
                                        <span className="px-2 py-0.5 rounded text-[10px] font-bold whitespace-nowrap bg-slate-100 text-slate-600 border border-slate-200">
                                          {record.category}
                                        </span>
                                      )}
                                    {record.priority && (
                                      <span
                                        className={cn(
                                          "px-2 py-0.5 rounded text-[10px] font-bold uppercase whitespace-nowrap border tracking-wider",
                                          record.priority === "Cao"
                                            ? "bg-orange-50 text-orange-600 border-orange-200"
                                            : record.priority === "Khẩn cấp"
                                              ? "bg-red-50 text-red-600 border-red-200"
                                              : "bg-slate-50 text-slate-500 border-slate-200",
                                        )}
                                      >
                                        {record.priority}
                                      </span>
                                    )}
                                  </div>
                                )}
                                {record.deadline && (
                                  <div
                                    className={cn(
                                      "flex items-center gap-1.5 text-xs font-medium w-fit px-2 py-1 rounded",
                                      isOverdue(record.deadline, record.status)
                                        ? "text-red-700 bg-red-50 font-bold"
                                        : "text-orange-600 bg-orange-50",
                                    )}
                                  >
                                    {isOverdue(
                                      record.deadline,
                                      record.status,
                                    ) ? (
                                      <AlertCircle
                                        size={12}
                                        className="text-red-600 animate-pulse"
                                      />
                                    ) : (
                                      <Clock size={12} />
                                    )}
                                    <span>
                                      {formatDisplayDate(record.deadline)}
                                    </span>
                                  </div>
                                )}
                                <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100 mt-1">
                                  <div
                                    className="flex items-center gap-2"
                                    title={
                                      record.mainAssignee || "Chưa phân công"
                                    }
                                  >
                                    <div className="w-6 h-6 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center font-bold text-[10px] border border-slate-200 shadow-sm">
                                      {record.mainAssignee
                                        ? record.mainAssignee
                                            .charAt(0)
                                            .toUpperCase()
                                        : "?"}
                                    </div>
                                    <span className="font-medium truncate max-w-[120px]">
                                      {record.mainAssignee || "Chưa phân công"}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                          {statusRecords.length === 0 && (
                            <div className="border-2 border-dashed border-slate-200 rounded-lg h-24 flex items-center justify-center text-slate-400 text-sm font-medium bg-slate-50/50">
                              {language === "vi" ? "Trống" : "Empty"}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          )}

          </div>
        </div>
      )}

      {showAddRecord && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-5xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-6 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-2xl font-bold text-slate-800 font-serif">
                  {editingRecord ? "Cập nhật hồ sơ" : "Báo cáo chi tiết hồ sơ"}
                </h2>
                <div className="text-sm text-slate-500 mt-1 flex items-center gap-2">
                  <span>
                    Mã hồ sơ:{" "}
                    <span className="font-medium text-slate-700">
                      {formData.code || getCanonicalCaseCode(formData)}
                    </span>
                  </span>
                  <span className="text-slate-300">|</span>
                  <span>
                    Mã hệ thống:{" "}
                    <span className="font-medium text-slate-700">
                      {formData.systemId || "---"}
                    </span>
                  </span>
                </div>
                <div className="text-lg font-medium text-slate-800 mt-2">
                  {formData.title || "---"}
                </div>
              </div>
              <button
                onClick={() => {
                  setShowAddRecord(false);
                  setEditingRecord(null);
                }}
                className="text-slate-400 hover:text-slate-600 transition-all duration-300 active:scale-95"
              >
                <X size={24} />
              </button>
            </div>
            <div className="p-6 overflow-y-auto">
              {/* THÔNG TIN CHUNG */}
              <ERPRecordBasicInfo
                formData={formData}
                setFormData={setFormData}
                caseTypes={caseTypes}
                globalRecordTypes={globalRecordTypes || []}
                dynamicBranchOptions={dynamicBranchOptions}
                dynamicManagerOptions={dynamicManagerOptions}
                dynamicAssigneeOptions={dynamicAssigneeOptions}
                STATUS_OPTIONS={STATUS_OPTIONS}
                PRIORITY_OPTIONS={PRIORITY_OPTIONS}
                ROLE_OPTIONS={ROLE_OPTIONS}
                GENDER_OPTIONS={GENDER_OPTIONS}
                records={records}
                editingRecord={editingRecord}
                isLitigationModule={activeModule === "tranh_tung"}
              />

              <ERPRecordContractInfo
                formData={formData}
                setFormData={setFormData}
                dynamicUserAccountOptions={dynamicUserAccountOptions}
                dynamicAssigneeOptions={dynamicAssigneeOptions}
                records={records}
                setSelectedContractType={setSelectedContractType}
                setShowContractDetailsModal={setShowContractDetailsModal}
              />

              <ERPRecordWorkContent
                formData={formData}
                setFormData={setFormData}
                dynamicAssigneeOptions={dynamicAssigneeOptions}
                STATUS_OPTIONS={STATUS_OPTIONS}
              />

              <ERPRecordStatusCase
                formData={formData}
                setFormData={setFormData}
                STATUS_OPTIONS={STATUS_OPTIONS}
              />

              {/* CHI TIẾT TÌNH TRẠNG HỒ SƠ */}
              <div className="space-y-4 mt-8">
                <div className="border-b border-slate-300 pb-2 flex items-center flex-wrap gap-1">
                  <h3 className="text-lg font-serif font-bold text-[var(--color-primary)] uppercase">
                    Chi tiết tình trạng hồ sơ -{" "}
                  </h3>
                  <div className="relative inline-block">
                    <span className="text-lg font-bold text-[var(--color-primary)] uppercase hover:underline cursor-pointer flex items-center gap-1">
                      {formData.procedureStep
                        ? formData.procedureStep
                        : formData.status
                          ? formData.status
                          : "ĐANG XỬ LÝ"}
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                    </span>
                    <select
                      value={formData.procedureStep || ""}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          procedureStep: e.target.value,
                        })
                      }
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    >
                      <option value="" disabled>
                        {formData.status
                          ? formData.status.toUpperCase()
                          : "ĐANG XỬ LÝ"}
                      </option>
                      {STEP_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <ERPRecordCaseDetails
                  formData={formData}
                  setFormData={setFormData}
                />
              </div>

              

              <ERPRecordDocumentSections
                formData={formData}
                setFormData={setFormData}
                language={language}
                viewingRecord={viewingRecord}
                user={user}
                myPermissions={myPermissions}
                unlockRequests={unlockRequests || []}
                fetchUnlockRequests={fetchUnlockRequests}
                api={api}
                onUploadAttachments={handleUploadFormAttachments}
                handleUpdateReport={handleUpdateReport}
                handleDownloadAttachment={handleDownloadAttachment}
                isDossierReportLocked={isDossierReportLocked}
              />
            </div>
            <div className="p-6 border-t border-slate-200 flex items-center justify-end gap-3 shrink-0 bg-slate-50">
              <button
                onClick={() => {
                  setShowAddRecord(false);
                  setEditingRecord(null);
                }}
                className="px-6 py-2 border border-slate-200 text-slate-600 rounded-lg transition-all duration-300 hover:bg-white font-medium transition-all duration-300 active:scale-95"
              >
                {t.cancel}
              </button>
              <button
                onClick={handleSaveRecord}
                disabled={isSubmittingRecord}
                className={`px-6 py-2 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 bg-[length:200%_200%] animate-gradient shadow-md text-white rounded-lg transition-all duration-300 hover:from-blue-700 hover:to-indigo-700 font-medium transition-all duration-300 active:scale-95 flex items-center gap-2 ${isSubmittingRecord ? 'opacity-60 cursor-not-allowed' : ''}`}
              >
                <Check size={18} />
                {isSubmittingRecord ? (language === "vi" ? "Đang lưu..." : "Saving...") : t.save}
              </button>
            </div>
          </div>
        </div>
      )}

      <ERPDeleteConfirmModal
        language={language}
        showDeleteConfirm={showDeleteConfirm}
        onCancel={() => setShowDeleteConfirm(null)}
        onConfirm={() => {
          if (showDeleteConfirm) {
            handleDelete(showDeleteConfirm);
          }
        }}
        t={t}
      />

      {showContractDetailsModal && (
        <ERPContractDetailsModal
          formData={formData}
          language={language}
          selectedContractType={selectedContractType}
          viewingRecord={viewingRecord}
          handleCloseContractDetails={handleCloseContractDetails}
          handleContractDetailsChange={handleContractDetailsChange}
          onSaveRecord={async () => {
            const saved = await handleSaveRecord();
            if (saved) setShowContractDetailsModal(false);
          }}
          onUploadAttachments={handleUploadFormAttachments}
        />
      )}

      {caseReceiptRecord && (
        <CaseReceiptModal
          record={caseReceiptRecord}
          user={user}
          onSaveReceipt={(draft, file) => handleSaveCaseReceipt(caseReceiptRecord, draft, file)}
          onClose={() => setCaseReceiptRecord(null)}
        />
      )}

      <ERPAIAnalysisModal
        showAIModal={showAIModal}
        selectedRecord={selectedRecord}
        viewingRecord={viewingRecord}
        language={language}
        t={t}
        isAnalyzing={isAnalyzing}
        aiAnalysisResult={aiAnalysisResult}
        onClose={() => setShowAIModal(false)}
      />

      <ERPChatModals
        showChatModal={showChatModal}
        showInternalChatModal={showInternalChatModal}
        selectedRecord={selectedRecord}
        viewingRecord={viewingRecord}
        users={users || []}
        user={user}
        language={language}
        onCloseChat={() => setShowChatModal(false)}
        onCloseInternalChat={() => setShowInternalChatModal(false)}
      />
      {showCccdScanner && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="w-full max-w-4xl">
            <CccdOcrScanner
              language={language}
              user={user}
              onClose={() => setShowCccdScanner(false)}
              onSave={async (recordPayload: any, isDraft: boolean) => {
                const newId = "HS-" + Date.now().toString().slice(-6);
                const completeRecord = {
                  ...recordPayload,
                  id: newId,
                  systemId: "SYS-" + Date.now().toString().slice(-6),
                };
                
                try {
                  await api.req("/api/erp-records", "POST", { id: newId, data: completeRecord, createOnly: true });
                  
                  if (!isDraft && Number(recordPayload.feeAmount) > 0) {
                    await api.req("/api/finance/transactions", "POST", {
                      type: "thu",
                      amount: Number(recordPayload.feeAmount),
                      category: "Phí dịch vụ",
                      description: `Ghi nhận doanh thu từ hồ sơ quét CCCD ${newId}: ${recordPayload.title}`,
                      date: formatLocalDateISO()
                    });
                  }
                  
                  const currentRecords = await api.req("/api/erp-records");
                  updateRecords(currentRecords);
                  
                  setShowCccdScanner(false);
                  alert(
                    language === "vi"
                      ? (isDraft ? "Đã lưu nháp hồ sơ thành công! Đề nghị sớm hoàn thành hồ sơ mới để tính hoa hồng." : "Đã hạch toán & Tạo hồ sơ mới thành công!")
                      : (isDraft ? "Draft saved successfully! Please complete it to qualify for commissions." : "Dossier created & recorded successfully!")
                  );
                } catch (e) {
                  console.error(e);
                  alert("Có lỗi xảy ra khi lưu hồ sơ.");
                }
              }}
            />
          </div>
        </div>
      )}

      {/* Floating Global Yeastar Dialer Trigger Button */}
      <button
        onClick={() => setShowYeastar(!showYeastar)}
        className="fixed bottom-6 right-6 z-[9998] w-14 h-14 rounded-full bg-gradient-to-r from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-lg hover:from-emerald-600 hover:to-teal-700 active:scale-95 transition-all duration-300 group cursor-pointer border-2 border-white/85"
        title={language === "vi" ? "Mở bàn phím tổng đài" : "Open Softphone"}
      >
        <span className="absolute inset-0 rounded-full border-4 border-emerald-400/40 animate-ping opacity-40 group-hover:scale-110 transition-transform"></span>
        <Phone size={24} className="fill-white" />
      </button>

      {/* Draggable Yeastar Softphone Panel */}
      {showYeastar && (
        <div 
          style={{
            position: "fixed",
            left: `${yeastarPosition.x}px`,
            top: `${yeastarPosition.y}px`,
            zIndex: 9999,
          }}
          className="shadow-2xl rounded-3xl select-none"
          onMouseDown={handleMouseDownYeastar}
        >
          <YeastarSoftphone language={language} user={user} onClose={() => setShowYeastar(false)} />
        </div>
      )}
    </div>
  );
}
