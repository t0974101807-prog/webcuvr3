import React, { type Dispatch, type SetStateAction, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  Calendar,
  ChevronDown,
  Clock,
  Edit2,
  FileText,
  MessageSquare,
  Plus,
  Send,
  Trash2,
  User,
  Users,
  X,
} from "lucide-react";
import { cn } from "../../components/erp/erpUiHelpers";
import { ROLE_OPTIONS } from "../../components/erp/ERPFormControls";
import { fetchApi } from "../../utils/api";
import {
  isDueNotification,
  isNotificationHighPriority,
  isNotificationUnread,
  normalizeNotificationImportance,
  toEventPriorityLabel,
  upsertNotification,
} from "../../utils/notifications";
import { formatLocalDateISO } from "../../utils/dateFormat";

export default function NotificationsView({
  language,
  notifications,
  setNotifications,
  records,
  currentUser,
  users,
  events = [],
  setEvents,
}: {
  language: "vi" | "en";
  notifications: any[];
  setNotifications: Dispatch<SetStateAction<any[]>>;
  records?: any[];
  currentUser?: any;
  users?: any[];
  events?: any[];
  setEvents?: (e: any) => void;
}) {
  const [showAddNotification, setShowAddNotification] = useState(false);
  const [activeTab, setActiveTab] = useState<"all" | "unread" | "high" | "due">("all");
  const [operationError, setOperationError] = useState<string | null>(null);
  const [formData, setFormData] = useState<{
    titleType: string;
    customTitle: string;
    content: string;
    importance: string;
    sendTo: string;
    selectedCases: number[];
    shareDuration: string;
    selectedUsers: string[];
  }>({
    titleType: "general",
    customTitle: "",
    content: "",
    importance: "normal",
    sendTo: "all",
    selectedCases: [],
    shareDuration: "stop",
    selectedUsers: [],
  });

  const now = new Date();
  const currentDateStr = `${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()}`;

  const t = {
    vi: {
      title: "Thông báo",
      subtitle: currentDateStr,
      systemNotifications: "Thông báo hệ thống",
      addNotification: "Thêm thông báo",
      markAllRead: "Đánh dấu tất cả đã đọc",
      addNewNotification: "Thêm thông báo mới",
      cancel: "Hủy",
      sendNotification: "Gửi thông báo",
      notificationTitleType: "Nhóm thông báo",
      titleGeneral: "Thông báo chung",
      titleReminder: "Nhắc nhở công việc",
      titleMeeting: "Lịch họp/Sự kiện",
      titleCaseDiscussion: "Trao đổi nghiệp vụ",
      titleOther: "Khác",
      notificationTitle: "Tiêu đề thông báo",
      notificationTitlePlaceholder: "Nhập tiêu đề của bạn",
      notificationTitlePlaceholder2: "Nhập tiêu đề thông báo (ngắn gọn, súc tích)",
      notificationTitleHint: "Tiêu đề sẽ hiển thị trong danh sách thông báo.",
      selectedCases: "Chọn hồ sơ (Danh sách)",
      shareDuration: "Thời gian chia sẻ hồ sơ",
      durationStop: "Ngừng chia sẻ",
      duration24h: "24 giờ",
      duration48h: "48 giờ",
      duration7days: "7 ngày",
      duration30days: "30 ngày",
      durationUnlimited: "Không giới hạn",
      content: "Nội dung thông báo",
      contentPlaceholder: "Nhập nội dung chi tiết",
      contentPlaceholder2: "Nhập nội dung thông báo gửi đến nhân viên...",
      contentHint: "Nội dung chi tiết của thông báo. Hỗ trợ xuống dòng.",
      importance: "Mức độ quan trọng",
      low: "Thấp",
      lowDesc: "Ít quan trọng",
      normal: "Bình thường",
      normalDesc: "Thông tin chung",
      important: "Quan trọng",
      importantDesc: "Cần chú ý",
      urgent: "Khẩn cấp",
      urgentDesc: "Cần xử lý ngay",
      sendTo: "Gửi đến",
      sendToHint: "Chọn đối tượng sẽ nhận được thông báo.",
      categoryHint: "Chọn nhóm phù hợp với nội dung thông báo.",
      notificationHelper: "Tạo thông báo để gửi đến nhân viên trong hệ thống.",
      specificAccounts: "Tài khoản cụ thể",
      allEmployees: "Tất cả nhân viên",
      onlyLawyers: "Chỉ Luật sư",
      onlySpecialists: "Chỉ Chuyên viên pháp lý",
      teamBuilding: "TEAM BILDING",
      date20: "Ngày 20",
      time: "08:26 15/03/2026",
      delete: "Xóa",
    },
    en: {
      title: "Notifications",
      subtitle: currentDateStr,
      systemNotifications: "System Notifications",
      addNotification: "Add Notification",
      markAllRead: "Mark all as read",
      addNewNotification: "Add New Notification",
      cancel: "Cancel",
      sendNotification: "Send Notification",
      notificationTitleType: "Notification Category",
      titleGeneral: "General Notification",
      titleReminder: "Task Reminder",
      titleMeeting: "Meeting/Event",
      titleCaseDiscussion: "Professional Exchange",
      titleOther: "Other",
      notificationTitle: "Notification Title",
      notificationTitlePlaceholder: "Enter your title",
      notificationTitlePlaceholder2: "Enter notification title (short, concise)",
      notificationTitleHint: "The title will appear in the notification list.",
      selectedCases: "Select Cases (List)",
      shareDuration: "Sharing Duration",
      durationStop: "Stop sharing",
      duration24h: "24 hours",
      duration48h: "48 hours",
      duration7days: "7 days",
      duration30days: "30 days",
      durationUnlimited: "Unlimited",
      content: "Notification Content",
      contentPlaceholder: "Enter detailed content",
      contentPlaceholder2: "Enter notification content to send to employees...",
      contentHint: "Detailed content of the notification. Supports new lines.",
      importance: "Importance Level",
      low: "Low",
      lowDesc: "Less important",
      normal: "Normal",
      normalDesc: "General info",
      important: "Important",
      importantDesc: "Needs attention",
      urgent: "Urgent",
      urgentDesc: "Needs immediate action",
      sendTo: "Send To",
      sendToHint: "Select who will receive the notification.",
      categoryHint: "Select a category suitable for the notification.",
      notificationHelper: "Create a notification to send to employees in the system.",
      specificAccounts: "Specific Accounts",
      allEmployees: "All Employees",
      onlyLawyers: "Lawyers Only",
      onlySpecialists: "Specialists Only",
      teamBuilding: "TEAM BUILDING",
      date20: "20th",
      time: "08:26 03/15/2026",
      delete: "Delete",
    },
  }[language];

  const uniqueUsers = Array.from(new Set(records?.map((r) => r.mainAssignee).filter(Boolean)));

  const handleAddNotification = async () => {
    let finalTitle = formData.customTitle;
    if (!finalTitle) finalTitle = t.titleGeneral;

    const now = new Date();
    const timeString = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")} ${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()}`;

    let finalContent = formData.content;

    let displaySendToText = formData.sendTo;
    if (formData.sendTo === "specific") {
      if (formData.selectedUsers.length > 0) {
        if (users && users.length > 0) {
          displaySendToText = formData.selectedUsers.map(username => {
            const u = users.find(user => user.username === username);
            if (u) {
              return `${u.name || u.username} - ${u.title || (u.role === 'admin' ? 'Quản trị viên' : 'Nhân viên')}`;
            }
            return username;
          }).join(", ");
        } else {
          displaySendToText = formData.selectedUsers.join(", ");
        }
      } else {
        displaySendToText = language === "vi" ? "Chưa chọn tài khoản" : "No selected accounts";
      }
    }

    const notificationPayload = {
      title: finalTitle,
      content: finalContent,
      time: timeString,
      read: false,
      importance: formData.importance,
      sendTo: formData.sendTo,
      selectedUsers: formData.selectedUsers,
      selectedCases: formData.selectedCases,
      sender: currentUser?.name || currentUser?.username || "System",
      displaySendTo: displaySendToText,
    };

    try {
      setOperationError(null);
      const response = await fetchApi("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(notificationPayload),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Không thể gửi thông báo.");
      const createdNotification = { ...notificationPayload, id: result.id, created_at: new Date().toISOString() };
      setNotifications((current) => upsertNotification(current, createdNotification));
    } catch (error) {
      setOperationError(error instanceof Error ? error.message : "Không thể gửi thông báo.");
      return;
    }

    // Đồng bộ sang Lịch biểu điều hành / System Events theo thời gian thực
    if (setEvents) {
      const todayIso = formatLocalDateISO();
      const calEvt = {
        id: Date.now() + 1,
        title: finalTitle,
        description: finalContent,
        date: todayIso,
        startDate: todayIso,
        time: timeString,
        type: formData.titleType === "meeting" ? "Lịch họp" : formData.titleType === "reminder" ? "Nhắc nhở" : "Sự kiện",
        priority: toEventPriorityLabel(formData.importance),
        status: "Sắp diễn ra",
        location: "Văn phòng Luật Ánh Dương / Trực tuyến",
        client: displaySendToText,
        participants: formData.sendTo === "specific" ? formData.selectedUsers : [],
        reminder: "none",
        origin: "notification",
      };
      setEvents((prev: any[]) => [...(prev || []), calEvt]);
    }

    setShowAddNotification(false);
    setFormData({
      titleType: "general",
      customTitle: "",
      content: "",
      importance: "normal",
      sendTo: "all",
      selectedCases: [],
      shareDuration: "stop",
      selectedUsers: [],
    });
  };

  const handleDeleteNotification = async (id: any) => {
    try {
      setOperationError(null);
      const response = await fetchApi(`/api/notifications/${encodeURIComponent(String(id))}`, { method: "DELETE" });
      if (!response.ok) throw new Error("Không thể ẩn thông báo này.");
      setNotifications((current) => current.filter((notification) => String(notification.id) !== String(id)));
    } catch (error) {
      setOperationError(error instanceof Error ? error.message : "Không thể ẩn thông báo này.");
    }
  };

  const baseVisibleNotifications = useMemo(() => {
    return [...(notifications || [])];
  }, [notifications]);

  const filteredNotifications = useMemo(() => {
    if (activeTab === "unread") {
      return baseVisibleNotifications.filter(isNotificationUnread);
    }
    if (activeTab === "high") {
      return baseVisibleNotifications.filter(isNotificationHighPriority);
    }
    if (activeTab === "due") {
      return baseVisibleNotifications.filter(isDueNotification);
    }
    return baseVisibleNotifications;
  }, [baseVisibleNotifications, activeTab]);
  const unreadCount = baseVisibleNotifications.filter(isNotificationUnread).length;
  const highPriorityCount = baseVisibleNotifications.filter(isNotificationHighPriority).length;
  const dueCount = baseVisibleNotifications.filter(isDueNotification).length;

  const handleMarkAllRead = async () => {
    const visibleIds = new Set(baseVisibleNotifications.map((n) => n.id));
    try {
      setOperationError(null);
      const response = await fetchApi("/api/notifications/read-all", { method: "PUT" });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Không thể cập nhật trạng thái đọc.");
      const updatedIds = new Set((result.ids || Array.from(visibleIds)).map(String));
      setNotifications((current) => current.map((n) => updatedIds.has(String(n.id)) ? { ...n, read: true } : n));
    } catch (error) {
      setOperationError(error instanceof Error ? error.message : "Không thể cập nhật trạng thái đọc.");
    }
  };

  const handleMarkAsRead = async (id: string | number) => {
    try {
      setOperationError(null);
      const response = await fetchApi(`/api/notifications/${encodeURIComponent(String(id))}/read`, { method: "PUT" });
      if (!response.ok) throw new Error("Không thể đánh dấu thông báo đã đọc.");
      setNotifications((current) => current.map((n) => String(n.id) === String(id) ? { ...n, read: true } : n));
    } catch (error) {
      setOperationError(error instanceof Error ? error.message : "Không thể đánh dấu thông báo đã đọc.");
    }
  };

  const getCategoryIcon = (title: string, importance: unknown) => {
    const lowerTitle = (title || "").toLowerCase();
    if (normalizeNotificationImportance(importance) === "urgent") {
      return { icon: AlertTriangle, bgGradient: "from-rose-500 to-red-600", textClass: "text-rose-700", bgClass: "bg-rose-50" };
    }
    if (lowerTitle.includes("họp") || lowerTitle.includes("meeting") || lowerTitle.includes("lịch")) {
      return { icon: Calendar, bgGradient: "from-blue-500 to-indigo-500", textClass: "text-blue-600", bgClass: "bg-blue-50" };
    }
    if (lowerTitle.includes("nhắc") || lowerTitle.includes("reminder") || lowerTitle.includes("hạn")) {
      return { icon: Clock, bgGradient: "from-amber-500 to-orange-500", textClass: "text-amber-600", bgClass: "bg-amber-50" };
    }
    if (lowerTitle.includes("trao đổi") || lowerTitle.includes("thảo luận") || lowerTitle.includes("discussion")) {
      return { icon: MessageSquare, bgGradient: "from-purple-500 to-pink-500", textClass: "text-purple-600", bgClass: "bg-purple-50" };
    }
    if (lowerTitle.includes("khẩn") || lowerTitle.includes("urgent") || lowerTitle.includes("báo động")) {
      return { icon: AlertTriangle, bgGradient: "from-rose-500 to-red-600", textClass: "text-rose-600", bgClass: "bg-rose-50 animate-pulse" };
    }
    return { icon: Bell, bgGradient: "from-indigo-500 to-purple-500", textClass: "text-indigo-600", bgClass: "bg-indigo-50" };
  };

  const getImportanceBadge = (importance: unknown) => {
    switch (normalizeNotificationImportance(importance)) {
      case "low":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black tracking-wider uppercase bg-slate-50 text-slate-500 border border-slate-200">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
            {language === "vi" ? "Thấp" : "Low"}
          </span>
        );
      case "important":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black tracking-wider uppercase bg-orange-50 text-orange-600 border border-orange-200 shadow-sm shadow-orange-100">
            <AlertCircle size={11} />
            {language === "vi" ? "Quan trọng" : "Important"}
          </span>
        );
      case "urgent":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black tracking-wider uppercase bg-rose-50 text-rose-600 border border-rose-200 shadow-sm shadow-rose-100 animate-pulse">
            <AlertTriangle size={11} />
            {language === "vi" ? "Khẩn cấp" : "Urgent"}
          </span>
        );
      case "normal":
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black tracking-wider uppercase bg-blue-50 text-blue-600 border border-blue-200 shadow-sm shadow-blue-100">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
            {language === "vi" ? "Bình thường" : "Normal"}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {operationError && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{operationError}</div>}
      <div className="bg-white rounded-3xl shadow-md border border-slate-100 overflow-hidden">
        {/* Header Section */}
        <div className="p-6 md:p-8 border-b border-slate-100 bg-gradient-to-r from-white via-slate-50/50 to-white">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-600 shadow-inner">
                <Bell size={24} className="animate-pulse" />
              </div>
              <div>
                <h4 className="text-2xl font-black text-slate-800 tracking-tight">
                  {language === "vi" ? "DANH SÁCH THÔNG BÁO" : "NOTIFICATIONS FEED"}
                </h4>
                <p className="text-xs text-slate-400 uppercase tracking-wider font-semibold mt-0.5">
                  {language === "vi" ? "Kênh phát sóng & thông điệp hệ thống" : "System Broadcasts & Alerts Feed"}
                </p>
              </div>
            </div>
            
            <div className="flex items-center gap-3">
              <button
                onClick={() => void handleMarkAllRead()}
                className="px-4 py-3 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-2xl font-bold text-sm tracking-wide active:scale-95 transition-all"
              >
                {t.markAllRead}
              </button>
              <button
                onClick={() => setShowAddNotification(true)}
                className="flex items-center justify-center gap-2 px-5 py-3 bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 bg-[length:200%_200%] hover:bg-[100%_0] transition-all duration-500 shadow-lg shadow-indigo-100 hover:shadow-indigo-200 text-white rounded-2xl font-bold text-sm tracking-wide active:scale-95 transform"
              >
                <Plus size={18} />
                {t.addNotification}
              </button>
            </div>
          </div>

          {/* Image 3 Inspired Filter Tab Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100/80 border border-slate-200/40 rounded-2xl w-fit">
              <button
                onClick={() => setActiveTab("all")}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all duration-300 ${
                  activeTab === "all"
                    ? "bg-white text-slate-800 shadow-sm border border-slate-200/50"
                    : "text-slate-500 hover:text-slate-800 hover:bg-white/40"
                }`}
              >
                {language === "vi" ? "Tất cả thông báo" : "All broadcasts"}
              </button>
              <button
                onClick={() => setActiveTab("unread")}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all duration-300 ${
                  activeTab === "unread"
                    ? "bg-white text-slate-800 shadow-sm border border-slate-200/50"
                    : "text-slate-500 hover:text-slate-800 hover:bg-white/40"
                }`}
              >
                {language === "vi" ? `Chưa đọc (${unreadCount})` : `Unread (${unreadCount})`}
              </button>
              <button
                onClick={() => setActiveTab("high")}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all duration-300 ${
                  activeTab === "high"
                    ? "bg-white text-slate-800 shadow-sm border border-slate-200/50"
                    : "text-slate-500 hover:text-slate-800 hover:bg-white/40"
                }`}
              >
                {language === "vi" ? `Quan trọng / Khẩn cấp (${highPriorityCount})` : `High priority (${highPriorityCount})`}
              </button>
              <button
                onClick={() => setActiveTab("due")}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all duration-300 ${
                  activeTab === "due"
                    ? "bg-white text-slate-800 shadow-sm border border-slate-200/50"
                    : "text-slate-600 hover:text-slate-900 hover:bg-white/60"
                }`}
              >
                {language === "vi" ? `Đến hạn / Nhắc việc (${dueCount})` : `Due / Reminders (${dueCount})`}
              </button>
            </div>
            
            <div className="text-right hidden md:block">
              <span className="text-[11px] font-bold tracking-widest text-slate-400 font-mono">
                LAWFIRM ERP NOTIFICATIONS
              </span>
            </div>
          </div>
        </div>

        {showAddNotification && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-3xl flex flex-col max-h-[90vh] overflow-hidden border border-slate-100 transform transition-all duration-300 animate-in fade-in zoom-in-95">
              <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between shrink-0 bg-slate-50/50">
                <h3 className="text-lg font-black text-slate-800 uppercase tracking-tight">
                  {t.addNewNotification}
                </h3>
                <button
                  onClick={() => setShowAddNotification(false)}
                  className="text-slate-400 hover:text-slate-600 bg-white hover:bg-slate-100 p-1.5 rounded-full border border-slate-200/60 shadow-sm transition-colors"
                >
                  <X size={20} />
                </button>
              </div>
              
              <div className="p-6 space-y-6 overflow-y-auto flex-1 bg-white">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                    {t.notificationTitleType} <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 border-r border-slate-200 pr-3 my-2">
                      <Users size={18} />
                    </div>
                    <select
                      value={formData.titleType}
                      onChange={(e) => setFormData({ ...formData, titleType: e.target.value })}
                      className="w-full pl-14 pr-10 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none appearance-none font-bold text-slate-700 bg-white"
                    >
                      <option value="general">{t.titleGeneral}</option>
                      <option value="reminder">{t.titleReminder}</option>
                      <option value="meeting">{t.titleMeeting}</option>
                      <option value="case_discussion">{t.titleCaseDiscussion}</option>
                      <option value="other">{t.titleOther}</option>
                    </select>
                    <div className="absolute inset-y-0 right-0 flex items-center pr-4 pointer-events-none text-slate-400">
                      <ChevronDown size={18} />
                    </div>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{t.categoryHint}</p>
                </div>

                {formData.titleType === "case_discussion" && records && records.length > 0 && (
                  <div className="bg-indigo-50/50 p-4 rounded-2xl border border-indigo-100/60">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-2.5">
                      Chọn hồ sơ trao đổi
                    </label>
                    <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 bg-white rounded-xl border border-slate-200/60">
                      {records.map((record) => (
                        <div key={record.id} className="flex items-center gap-3 p-3 hover:bg-slate-50 transition-colors">
                          <input
                            type="checkbox"
                            id={`case-${record.id}`}
                            checked={formData.selectedCases.includes(record.id)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setFormData({ ...formData, selectedCases: [...formData.selectedCases, record.id] });
                              } else {
                                setFormData({ ...formData, selectedCases: formData.selectedCases.filter((id: number) => id !== record.id) });
                              }
                            }}
                            className="w-4 h-4 text-indigo-600 focus:ring-indigo-500 border-slate-300 rounded cursor-pointer"
                          />
                          <label htmlFor={`case-${record.id}`} className="text-sm cursor-pointer select-none text-slate-700 flex-1 font-medium">
                            {record.code ? `${record.code} - ` : ''}{record.title || 'Không tên'}
                          </label>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                    {t.sendTo} <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 border-r border-slate-200 pr-3 my-2">
                      <User size={18} />
                    </div>
                    <select
                      value={formData.sendTo}
                      onChange={(e) => setFormData({ ...formData, sendTo: e.target.value })}
                      className="w-full pl-14 pr-10 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none appearance-none font-bold text-slate-700 bg-white"
                    >
                      <option value="all">{t.allEmployees}</option>
                      <option value="specific">{t.specificAccounts}</option>
                      {ROLE_OPTIONS.map((role) => (
                        <option key={role} value={role}>{role}</option>
                      ))}
                    </select>
                    <div className="absolute inset-y-0 right-0 flex items-center pr-4 pointer-events-none text-slate-400">
                      <ChevronDown size={18} />
                    </div>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{t.sendToHint}</p>
                </div>

                {formData.sendTo === "specific" && users && users.length > 0 && (
                  <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-200/60">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-2.5">
                      {t.specificAccounts}
                    </label>
                    <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 bg-white rounded-xl border border-slate-200/60">
                      {users.map((user) => (
                        <div key={user.username} className="flex items-center gap-3 p-3 hover:bg-slate-50 transition-colors">
                          <input
                            type="checkbox"
                            id={`user-${user.username}`}
                            checked={formData.selectedUsers.includes(user.username)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setFormData({ ...formData, selectedUsers: [...formData.selectedUsers, user.username] });
                              } else {
                                setFormData({ ...formData, selectedUsers: formData.selectedUsers.filter(u => u !== user.username) });
                              }
                            }}
                            className="w-4 h-4 text-indigo-600 focus:ring-indigo-500 border-slate-300 rounded cursor-pointer"
                          />
                          <label htmlFor={`user-${user.username}`} className="text-sm cursor-pointer select-none text-slate-700 flex-1 font-semibold">
                            {user.name || user.username}{user.title ? ` - ${user.title}` : (user.role === 'admin' ? '' : ' - Nhân viên')}
                          </label>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                    {t.importance} <span className="text-red-500">*</span>
                  </label>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    {[
                      {
                        value: "low",
                        label: t.low,
                        sublabel: t.lowDesc,
                        icon: <div className="w-3.5 h-3.5 rounded-full bg-slate-400" />,
                        activeClass: "border-slate-400 ring-4 ring-slate-100 bg-slate-50",
                        textClass: "text-slate-800",
                        radioClass: "border-slate-500 text-slate-500"
                      },
                      {
                        value: "normal",
                        label: t.normal,
                        sublabel: t.normalDesc,
                        icon: <div className="w-3.5 h-3.5 rounded-full border-[3px] border-blue-200 bg-blue-600" />,
                        activeClass: "border-indigo-500 ring-4 ring-indigo-50 bg-indigo-50/50",
                        textClass: "text-indigo-700",
                        radioClass: "border-indigo-600 text-indigo-600"
                      },
                      {
                        value: "important",
                        label: t.important,
                        sublabel: t.importantDesc,
                        icon: <AlertCircle size={16} className="text-orange-500" />,
                        activeClass: "border-orange-500 ring-4 ring-orange-50 bg-orange-50/50",
                        textClass: "text-orange-700",
                        radioClass: "border-orange-500 text-orange-500"
                      },
                      {
                        value: "urgent",
                        label: t.urgent,
                        sublabel: t.urgentDesc,
                        icon: <AlertTriangle size={16} className="text-red-500" />,
                        activeClass: "border-red-500 ring-4 ring-red-50 bg-red-50/50",
                        textClass: "text-red-700",
                        radioClass: "border-red-600 text-red-600"
                      }
                    ].map((level) => {
                      const isActive = formData.importance === level.value;
                      return (
                        <div
                          key={level.value}
                          onClick={() => setFormData({ ...formData, importance: level.value })}
                          className={`cursor-pointer rounded-2xl border p-3 flex items-center gap-3 transition-all duration-200 ${
                            isActive ? level.activeClass : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          <div className={`w-4 h-4 rounded-full border-[1.5px] flex items-center justify-center shrink-0 ${isActive ? level.radioClass : 'border-slate-300'}`}>
                            {isActive && <div className="w-2 h-2 rounded-full bg-current" />}
                          </div>
                          <div className="flex items-center gap-2">
                            {level.icon}
                            <div>
                              <div className={`font-bold text-[13px] ${isActive ? level.textClass : 'text-slate-700'}`}>{level.label}</div>
                              <div className={`text-[10px] font-medium ${isActive ? level.textClass.replace('700', '600').replace('800', '500') : 'text-slate-400'}`}>{level.sublabel}</div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                    {t.notificationTitle} <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 border-r border-slate-200 pr-3 my-2">
                      <FileText size={18} />
                    </div>
                    <input
                      type="text"
                      value={formData.customTitle}
                      onChange={(e) => setFormData({ ...formData, customTitle: e.target.value })}
                      placeholder={t.notificationTitlePlaceholder2}
                      className="w-full pl-14 pr-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none font-semibold text-slate-800 placeholder-slate-400 transition-all"
                    />
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{t.notificationTitleHint}</p>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                    {t.content} <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <div className="absolute top-3 left-0 pl-3.5 flex items-start pointer-events-none text-slate-400 border-r border-slate-200 pr-3 bottom-3">
                      <Edit2 size={18} className="mt-0.5" />
                    </div>
                    <textarea
                      value={formData.content}
                      onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                      placeholder={t.contentPlaceholder2}
                      rows={4}
                      className="w-full pl-14 pr-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none font-semibold text-slate-800 min-h-[120px] resize-y placeholder-slate-400 transition-all"
                    />
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{t.contentHint}</p>
                </div>
              </div>
              
              <div className="px-6 py-5 border-t border-slate-100 flex justify-end gap-3 bg-slate-50/50 shrink-0">
                <button
                  onClick={() => setShowAddNotification(false)}
                  className="px-6 py-2.5 bg-white border border-slate-200 text-slate-700 font-bold rounded-xl hover:bg-slate-50 transition-all active:scale-95 text-sm"
                >
                  {t.cancel}
                </button>
                <button
                  onClick={handleAddNotification}
                  disabled={!formData.customTitle || !formData.content}
                  className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white font-bold rounded-xl transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
                >
                  <Send size={18} />
                  {t.sendNotification}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Dynamic Interactive List Grid */}
        <div className="p-6 md:p-8 space-y-4 bg-slate-50/20">
          {filteredNotifications.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-3xl border border-dashed border-slate-200">
              <div className="w-16 h-16 rounded-full bg-slate-50 flex items-center justify-center mx-auto mb-4 text-slate-300">
                <Bell size={32} />
              </div>
              <h5 className="font-bold text-slate-700 text-lg">
                {language === "vi" ? "Chưa có thông báo nào" : "Feed is clear"}
              </h5>
              <p className="text-sm text-slate-400 mt-1 max-w-xs mx-auto">
                {language === "vi"
                  ? "Tất cả các thông báo mới hoặc cập nhật từ hệ thống sẽ hiển thị tại đây."
                  : "Any new announcements or priority updates will show up here."}
              </p>
            </div>
          ) : (
            filteredNotifications.map((notification) => {
              const isUnread = isNotificationUnread(notification);
              const category = getCategoryIcon(notification.title, notification.importance ?? notification.priority);
              const CategoryIconComponent = category.icon;
              
              const senderInitials = (notification.sender || "System")
                .split(" ")
                .map((n: string) => n[0])
                .join("")
                .substring(0, 2)
                .toUpperCase();

              return (
                <div
                  key={notification.id}
                  onClick={() => isUnread && void handleMarkAsRead(notification.id)}
                  className={cn(
                    "group relative rounded-[24px] p-5 md:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-all duration-300 border bg-white",
                    !isUnread
                      ? "border-slate-100 shadow-sm" 
                      : "border-amber-100 shadow-md shadow-amber-50/35 border-l-[6px] border-l-amber-500"
                  )}
                >
                  <div className="flex items-start gap-4">
                    <div className={cn(
                      "w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-md transition-transform duration-300 group-hover:scale-110",
                      !isUnread
                        ? "bg-slate-50 text-slate-400" 
                        : `${category.bgClass} ${category.textClass}`
                    )}>
                      <CategoryIconComponent size={22} />
                    </div>

                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h5 className={cn(
                          "font-black text-base tracking-tight",
                          !isUnread ? "text-slate-700" : "text-slate-950"
                        )}>
                          {notification.title}
                        </h5>
                        
                        {getImportanceBadge(notification.importance ?? notification.priority)}

                        {isUnread && (
                          <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                        )}
                      </div>

                      <p className={cn(
                        "text-sm whitespace-pre-wrap leading-relaxed max-w-3xl",
                        !isUnread ? "text-slate-600" : "text-slate-700"
                      )}>
                        {notification.content}
                      </p>

                      {notification.displaySendTo && (
                        <div className="flex items-center gap-1.5 pt-1 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                          <span>{language === "vi" ? "Gửi đến" : "Audience"}:</span>
                          <span className="text-slate-500">{notification.displaySendTo}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between md:justify-end gap-4 pt-3 md:pt-0 border-t border-slate-100 md:border-t-0 shrink-0">
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-2 bg-slate-50 pl-2 pr-3 py-1 rounded-full border border-slate-200/50">
                        <div className="w-6 h-6 rounded-full bg-gradient-to-br from-indigo-500 to-purple-500 text-white font-mono text-[10px] font-black flex items-center justify-center shrink-0 shadow-sm">
                          {senderInitials}
                        </div>
                        <span className="text-xs font-bold text-slate-500">
                          {notification.sender || "System"}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 text-slate-400 text-xs font-bold">
                        <Clock size={13} />
                        <span>{notification.time}</span>
                      </div>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDeleteNotification(notification.id);
                      }}
                      className="p-2 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all active:scale-95"
                      title={t.delete}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
