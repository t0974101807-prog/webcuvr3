import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Bell,
  BookOpen,
  Briefcase,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  FileCheck,
  FileText,
  Gavel,
  Image as ImageIcon,
  LayoutDashboard,
  MapPin,
  Menu,
  MessageSquare,
  Paperclip,
  PieChart,
  Plus,
  Scale,
  Search,
  Send,
  Trash2,
  UploadCloud,
  Users,
  Video,
  X,
} from "lucide-react";
import DatePickerInput from "../DatePickerInput";
import { cn } from "../erp/erpUiHelpers";
import { filterEventsBySearch } from "./eventSearch";
import { getCanonicalCaseCode } from "../../utils/formatCaseCode";
import { getStableCaseId } from "../../utils/caseIdentity";
import { resolveEventCaseLink } from "../../utils/eventCaseLink";
import { getReviewCandidateGroups } from "../../modules/VideoMeeting/adversarialReview";

export type ERPEventsModuleProps = {
  language: "vi" | "en";
  user: any;
  records: any[];
  users?: any[];
  events: any[];
  setEvents: (events: any[]) => void;
  myPermissions?: any;
  setHeaderInfo?: (info: { title: string; subtitle: React.ReactNode; rightContent?: React.ReactNode } | null) => void;
};

export function ERPEventsModule({
  language,
  user,
  records,
  users = [],
  events,
  setEvents,
  myPermissions,
  setHeaderInfo,
}: ERPEventsModuleProps) {
  const canManageEvents = myPermissions
    ? myPermissions.manageEvents
    : ["admin", "director", "deputyDirector", "deputy_director", "manager", "head_of_department", "manage"].includes(
        user?.role || "",
      );
  const canViewEventHistory = myPermissions
    ? myPermissions.viewEventHistory
    : ["admin", "director", "deputyDirector", "deputy_director"].includes(user?.role || "");
  const [showAddEvent, setShowAddEvent] = useState(false);
  const [calendarViewMode, setCalendarViewMode] = useState<"day" | "week" | "month">("week");
  const [history, setHistory] = useState<{ action: string; title: string; user: string; time: string }[]>(() => {
    try {
      const saved = localStorage.getItem("erp_event_history_v2");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem("erp_event_history_v2", JSON.stringify(history));
  }, [history]);

  const [showHistory, setShowHistory] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [unreadChatCount, setUnreadChatCount] = useState(1);
  const [chatMessages, setChatMessages] = useState<
    {
      id: number;
      sender: string;
      text: string;
      type?: "text" | "image" | "video" | "file";
      fileUrl?: string;
      fileName?: string;
    }[]
  >([
    {
      id: 1,
      sender: "A",
      text: "Chào mọi người, chiều nay có cuộc họp lúc 14:00 nhé.",
    },
    { id: 2, sender: "user", text: "Đã nhận thông tin." },
  ]);
  const [chatInput, setChatInput] = useState("");
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (showChat) {
      setUnreadChatCount(0);
      if (chatEndRef.current) {
        chatEndRef.current.scrollIntoView({ behavior: "smooth" });
      }
    }
  }, [showChat, chatMessages]);

  const handleSendMessage = () => {
    if (!chatInput.trim()) return;
    setChatMessages([...chatMessages, { id: Date.now(), sender: "user", text: chatInput }]);
    setChatInput("");
  };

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
          id: Date.now(),
          sender: "user",
          text: `Đã gửi ${type === "image" ? "hình ảnh" : type === "video" ? "video" : "tệp tin"}`,
          type,
          fileUrl,
          fileName: file.name,
        },
      ]);
    }
  };

  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [viewMode, setViewMode] = useState<"grid" | "list" | "kanban" | "admin">("grid");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedEvent, setSelectedEvent] = useState<any>(null);
  const [titleError, setTitleError] = useState(false);
  const [dateError, setDateError] = useState(false);
  const [eventFormData, setEventFormData] = useState({
    id: null as number | null,
    title: "",
    type: "Khác",
    startDate: "",
    startTime: "09:00",
    endDate: "",
    endTime: "10:00",
    location: "",
    priority: "Trung bình",
    allDay: false,
    reminder: "Không nhắc nhở",
    notes: "",
    caseId: "",
    caseCode: "",
  });
  const [reviewEnabled, setReviewEnabled] = useState(false);
  const [reviewCategory, setReviewCategory] = useState("Hình sự");
  const [reviewCaseIds, setReviewCaseIds] = useState("");
  const [reviewObjective, setReviewObjective] = useState("");
  const [reviewQuestions, setReviewQuestions] = useState("");
  const [reviewGroups, setReviewGroups] = useState<string[]>([]);
  const [caseLinkError, setCaseLinkError] = useState("");
  const candidateGroups = useMemo(
    () => getReviewCandidateGroups(users
      .filter((person) => !["customer", "external"].includes(String(person.accountType || person.account_type || "").toLowerCase()))
      .map((person) => ({
        id: Number(person.id),
        name: String(person.name || person.username || ""),
        role: String(person.role || ""),
        department: person.department || person.department_name || person.title,
        group: person.group,
      }))),
    [users],
  );

  const t = {
    vi: {
      title: "Sự kiện & Lịch công tác",
      weekFrom: "Tuần từ",
      search: "Tìm kiếm...",
      today: "Hôm nay",
      addEvent: "Thêm sự kiện",
      addEventTitle: "Thêm sự kiện mới",
      editEvent: "Sửa sự kiện",
      eventTitle: "Tiêu đề sự kiện",
      eventTitlePlaceholder: "Nhập tiêu đề sự kiện...",
      eventType: "Loại sự kiện",
      timeSection: "THỜI GIAN",
      startDate: "Bắt đầu",
      endDate: "Kết thúc",
      remindBefore: "Nhắc trước",
      locationParticipantsSection: "ĐỊA ĐIỂM & NGƯỜI THAM GIA",
      location: "Địa điểm",
      locationPlaceholder: "Nhập địa điểm tổ chức...",
      participants: "Phân công cho / Người tham gia",
      participantsNote: "* Chọn nhân viên để tạo Lịch công tác, để trống nếu là Sự kiện chung",
      additionalSettingsSection: "CÀI ĐẶT BỔ SUNG",
      permissionsSection: "PHÂN QUYỀN",
      personalDept: "Cá nhân / Phòng ban",
      wholeCompany: "Toàn công ty",
      importantSchedule: "Lịch quan trọng (Mọi người sẽ thấy và nhận thông báo)",
      notesAttachmentsSection: "GHI CHÚ & TỆP ĐÍNH KÈM",
      notesPlaceholder: "Nhập ghi chú...",
      cancel: "Hủy",
      save: "Lưu sự kiện",
      dayNames: ["Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ Nhật"],
      commentAlert: "Tính năng bình luận đang được phát triển.",
    },
    en: {
      title: "Events & Schedule",
      weekFrom: "Week of",
      search: "Search...",
      today: "Today",
      addEvent: "Add event",
      addEventTitle: "Add new event",
      editEvent: "Edit event",
      eventTitle: "Event title",
      eventTitlePlaceholder: "Enter event title...",
      eventType: "Event type",
      timeSection: "TIME",
      startDate: "Start",
      endDate: "End",
      remindBefore: "Remind before",
      locationParticipantsSection: "LOCATION & PARTICIPANTS",
      location: "Location",
      locationPlaceholder: "Enter event location...",
      participants: "Assign to / Participants",
      participantsNote: "* Select staff to create Work Schedule, leave blank for General Event",
      additionalSettingsSection: "ADDITIONAL SETTINGS",
      permissionsSection: "PERMISSIONS",
      personalDept: "Personal / Department",
      wholeCompany: "Whole company",
      importantSchedule: "Important schedule (Everyone will see and receive notifications)",
      notesAttachmentsSection: "NOTES & ATTACHMENTS",
      notesPlaceholder: "Enter notes...",
      cancel: "Cancel",
      save: "Save event",
      dayNames: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
      commentAlert: "Comment feature is under development.",
    },
  }[language];

  const [selectedDayIndex, setSelectedDayIndex] = useState(() => {
    const today = new Date();
    let day = today.getDay();
    return day === 0 ? 6 : day - 1;
  });

  const handlePrevWeek = () => {
    const newDate = new Date(currentDate);
    newDate.setDate(newDate.getDate() - 1);
    setCurrentDate(newDate);
    const day = newDate.getDay();
    setSelectedDayIndex(day === 0 ? 6 : day - 1);
  };

  const handleNextWeek = () => {
    const newDate = new Date(currentDate);
    newDate.setDate(newDate.getDate() + 1);
    setCurrentDate(newDate);
    const day = newDate.getDay();
    setSelectedDayIndex(day === 0 ? 6 : day - 1);
  };

  const handleToday = () => {
    const today = new Date();
    setCurrentDate(today);
    const day = today.getDay();
    setSelectedDayIndex(day === 0 ? 6 : day - 1);
  };

  const getWeekRangeString = () => {
    if (calendarViewMode === "month") {
      return language === "vi"
        ? `Tháng ${currentDate.getMonth() + 1} / ${currentDate.getFullYear()}`
        : `${currentDate.toLocaleString("en-US", { month: "long" })} ${currentDate.getFullYear()}`;
    }
    if (calendarViewMode === "day") {
      return language === "vi"
        ? `Ngày ${String(currentDate.getDate()).padStart(2, "0")}/${String(currentDate.getMonth() + 1).padStart(2, "0")}/${currentDate.getFullYear()}`
        : `Day ${String(currentDate.getDate()).padStart(2, "0")}/${String(currentDate.getMonth() + 1).padStart(2, "0")}/${currentDate.getFullYear()}`;
    }
    const startOfWeek = new Date(currentDate);
    const day = startOfWeek.getDay();
    startOfWeek.setDate(startOfWeek.getDate() - day + (day === 0 ? -6 : 1));

    const start = new Date(startOfWeek);
    const end = new Date(startOfWeek);
    end.setDate(end.getDate() + 6);

    const formatDate = (date: Date) => `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}/${date.getFullYear()}`;

    return `${t.weekFrom} ${formatDate(start)} - ${formatDate(end)}`;
  };

  const weekDays = Array.from({ length: 7 }).map((_, i) => {
    const d = new Date(currentDate);
    const day = d.getDay();
    d.setDate(d.getDate() - day + (day === 0 ? -6 : 1));
    d.setDate(d.getDate() + i);
    return d;
  });

  const formatDateStr = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  const colorMap: Record<string, string> = {
    orange: "bg-orange-50 border border-orange-100 border-l-4 border-l-orange-500 text-orange-800",
    emerald: "bg-emerald-50 border border-emerald-100 border-l-4 border-l-emerald-500 text-emerald-800",
    blue: "bg-blue-50 border border-blue-100 border-l-4 border-l-blue-500 text-blue-800",
    purple: "bg-purple-50 border border-purple-100 border-l-4 border-l-purple-500 text-purple-800",
    red: "bg-red-50 border border-red-100 border-l-4 border-l-red-500 text-red-800",
    amber: "bg-amber-50 border border-amber-100 border-l-4 border-l-amber-500 text-amber-800",
    slate: "bg-slate-50 border border-slate-100 border-l-4 border-l-slate-500 text-slate-800",
  };

  const dotColorMap: Record<string, string> = {
    orange: "bg-orange-500",
    emerald: "bg-emerald-500",
    blue: "bg-blue-500",
    purple: "bg-purple-500",
    red: "bg-red-500",
    amber: "bg-amber-500",
    slate: "bg-slate-300",
  };

  const handleSaveEvent = () => {
    let hasError = false;
    if (!eventFormData.title || !eventFormData.title.trim()) {
      setTitleError(true);
      hasError = true;
    } else {
      setTitleError(false);
    }
    if (!eventFormData.startDate) {
      setDateError(true);
      hasError = true;
    } else {
      setDateError(false);
    }
    if (hasError) return;

    const caseLink = resolveEventCaseLink(records, eventFormData);
    if (["invalid", "ambiguous", "mismatch"].includes(caseLink.status)) {
      setCaseLinkError(
        caseLink.status === "ambiguous"
          ? "Mã hồ sơ đang trùng; vui lòng chọn hồ sơ cụ thể."
          : caseLink.status === "mismatch"
            ? "Mã hồ sơ không khớp với hồ sơ đã chọn."
            : "Liên kết hồ sơ không hợp lệ.",
      );
      return;
    }
    setCaseLinkError("");

    const date = eventFormData.startDate;
    let color = "slate";
    let icon = "Calendar";

    switch (eventFormData.type) {
      case "Họp":
        color = "orange";
        icon = "Briefcase";
        break;
      case "Gặp khách hàng":
        color = "blue";
        icon = "Users";
        break;
      case "Công tác":
        color = "emerald";
        icon = "MapPin";
        break;
      case "Tòa án":
        color = "red";
        icon = "Gavel";
        break;
      case "Hồ sơ":
        color = "purple";
        icon = "FileText";
        break;
      default:
        color = "slate";
        icon = "Calendar";
    }

    if (eventFormData.id) {
      const updatedEventInfo = {
        id: eventFormData.id,
        title: eventFormData.title,
        date,
        startDate: date,
        start: eventFormData.startTime,
        startTime: eventFormData.startTime,
        end: eventFormData.endTime,
        endTime: eventFormData.endTime,
        type: eventFormData.type,
        location: eventFormData.location,
        priority: eventFormData.priority,
        allDay: eventFormData.allDay,
        reminder: eventFormData.reminder,
        notes: eventFormData.notes,
        color,
        icon,
        caseId: caseLink.status === "linked" ? caseLink.caseId : "",
        caseCode: caseLink.status === "linked" ? caseLink.caseCode : "",
        adversarialReview: reviewEnabled ? {
          category: reviewCategory,
          caseIds: reviewCaseIds.split(",").map((id) => id.trim()).filter(Boolean),
          selectedGroups: reviewGroups,
          objective: reviewObjective,
          questions: reviewQuestions,
        } : undefined,
      };

      setEvents(events.map((e) => (e.id === eventFormData.id ? updatedEventInfo : e)));
      setHistory((h) => [{ action: "Sửa", title: eventFormData.title, user: user?.name || user?.username || "Chưa rõ", time: new Date().toLocaleString("vi-VN") }, ...h]);
      if (selectedEvent && selectedEvent.id === eventFormData.id) {
        setSelectedEvent(updatedEventInfo);
      }
    } else {
      const newEvent = {
        id: Date.now(),
        title: eventFormData.title,
        date,
        startDate: date,
        start: eventFormData.startTime,
        startTime: eventFormData.startTime,
        end: eventFormData.endTime,
        endTime: eventFormData.endTime,
        type: eventFormData.type,
        location: eventFormData.location,
        priority: eventFormData.priority,
        allDay: eventFormData.allDay,
        reminder: eventFormData.reminder,
        notes: eventFormData.notes,
        color,
        icon,
        caseId: caseLink.status === "linked" ? caseLink.caseId : "",
        caseCode: caseLink.status === "linked" ? caseLink.caseCode : "",
        adversarialReview: reviewEnabled ? {
          category: reviewCategory,
          caseIds: reviewCaseIds.split(",").map((id) => id.trim()).filter(Boolean),
          selectedGroups: reviewGroups,
          objective: reviewObjective,
          questions: reviewQuestions,
        } : undefined,
      };
      setEvents([...events, newEvent]);
      setHistory((h) => [{ action: "Thêm", title: eventFormData.title, user: user?.name || user?.username || "Chưa rõ", time: new Date().toLocaleString("vi-VN") }, ...h]);
    }

    setShowAddEvent(false);
    setTitleError(false);
    setDateError(false);
    setEventFormData({
      id: null,
      title: "",
      type: "Khác",
      startDate: "",
      startTime: "09:00",
      endDate: "",
      endTime: "10:00",
      location: "",
      priority: "Trung bình",
      allDay: false,
      reminder: "Không nhắc nhở",
      notes: "",
      caseId: "",
      caseCode: "",
    });
    setReviewEnabled(false);
    setReviewCategory("Hình sự");
    setReviewCaseIds("");
    setReviewGroups([]);
    setReviewObjective("");
    setReviewQuestions("");
  };

  const handleEditEvent = (event: any) => {
    setTitleError(false);
    setDateError(false);
    setCaseLinkError("");
    const caseLink = resolveEventCaseLink(records, event);
    setEventFormData({
      id: event.id,
      title: event.title,
      type: event.type,
      startDate: event.date,
      startTime: event.start,
      endDate: event.date,
      endTime: event.end,
      location: event.location || "",
      priority: event.priority || "Trung bình",
      allDay: event.allDay || false,
      reminder: event.reminder || "Không nhắc nhở",
      notes: event.notes || "",
      caseId: caseLink.status === "linked" ? caseLink.caseId : String(event.caseId || event.case_id || ""),
      caseCode: caseLink.status === "linked" ? caseLink.caseCode : String(event.caseCode || event.case_code || ""),
    });
    setShowAddEvent(true);
  };

  const getEventCaseLabel = (event: any) => {
    const caseLink = resolveEventCaseLink(records, event);
    if (caseLink.status === "ambiguous") return "Mã hồ sơ trùng khớp";
    if (caseLink.status === "invalid" || caseLink.status === "mismatch") return "Liên kết hồ sơ không hợp lệ";
    if (caseLink.status !== "linked") return "";
    return caseLink.caseCode || (caseLink.caseId ? "Chưa cấp mã hồ sơ" : "");
  };

  const caseOptions = records
    .map((record) => ({
      id: getStableCaseId(record),
      code: getCanonicalCaseCode(record),
      name: record.client || record.clientName || record.title || "Hồ sơ",
    }))
    .filter((record) => record.id)
    .filter((record, index, list) => list.findIndex((candidate) => candidate.id === record.id) === index);

  const renderEventDetail = () => {
    if (!selectedEvent) return null;

    let eventDate = new Date(selectedEvent.date);
    if (isNaN(eventDate.getTime()) && selectedEvent.date) {
      const parts = String(selectedEvent.date).split(/[-/]/);
      if (parts.length === 3) {
        if (parts[0].length === 4) {
          eventDate = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        } else {
          eventDate = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
        }
      }
    }
    const hasValidDate = !isNaN(eventDate.getTime());
    const dayOfWeek = hasValidDate ? (eventDate.getDay() === 0 ? 6 : eventDate.getDay() - 1) : 0;
    const dayName = hasValidDate ? (t.dayNames[dayOfWeek] || "Chưa rõ") : "Chưa rõ";
    const dateStr = hasValidDate
      ? `${dayName}, ngày ${String(eventDate.getDate()).padStart(2, "0")}/${String(eventDate.getMonth() + 1).padStart(2, "0")}/${eventDate.getFullYear()}`
      : String(selectedEvent.date || "Chưa rõ");
    const shortDateStr = hasValidDate
      ? `${String(eventDate.getDate()).padStart(2, "0")}/${String(eventDate.getMonth() + 1).padStart(2, "0")}`
      : "Chi tiết";

    return (
      <div className="bg-slate-50 min-h-full flex flex-col flex-1 h-full rounded-lg overflow-hidden border border-slate-200">
        <div className="sticky top-0 bg-slate-50 z-20 px-4 py-3 flex justify-between items-center border-b border-slate-200">
          <button
            onClick={() => setSelectedEvent(null)}
            className="flex items-center gap-1 px-4 py-2 rounded-lg bg-white shadow-sm text-slate-800 font-medium hover:bg-slate-100 active:scale-95 cursor-pointer"
          >
            <ChevronLeft size={18} />
            {shortDateStr}
          </button>
          <button
            onClick={() => handleEditEvent(selectedEvent)}
            className="px-4 py-2 rounded-lg bg-white shadow-sm text-slate-800 font-medium hover:bg-slate-100 active:scale-95 cursor-pointer"
          >
            Sửa
          </button>
        </div>

        <div className="px-6 py-4 flex-1 overflow-y-auto">
          <h2 className="text-2xl font-bold text-slate-900 mb-2">
            {selectedEvent.start ? `${String(selectedEvent.start).replace(":", "h")} ` : ""}{selectedEvent.title}
          </h2>
          <div className="text-slate-800">{dateStr}</div>
          <div className="text-slate-500 text-sm mb-8">
            {selectedEvent.start || "Cả ngày"} {selectedEvent.end ? `- ${selectedEvent.end}` : ""}
          </div>

          <div className="bg-white rounded-lg p-4 flex justify-between items-center mb-4 shadow-sm">
            <span className="text-slate-800 font-medium">Lịch</span>
            <div className="flex items-center gap-2 text-slate-500">
              <div className={cn("w-2.5 h-2.5 rounded-lg", dotColorMap[selectedEvent.color] || "bg-slate-400")} />
              <span>{selectedEvent.type || "Chưa phân loại"}</span>
              <ChevronRight size={16} className="rotate-90" />
            </div>
          </div>

          <div className="bg-white rounded-lg p-4 flex justify-between items-center shadow-sm">
            <span className="text-slate-800 font-medium">Cảnh báo</span>
            <div className="flex items-center gap-2 text-slate-500">
              <span>{selectedEvent.reminder || "Không nhắc nhở"}</span>
              <ChevronRight size={16} className="rotate-90" />
            </div>
          </div>

          {selectedEvent.location && (
            <div className="bg-white rounded-lg p-4 flex justify-between items-center shadow-sm mt-4">
              <span className="text-slate-800 font-medium">Địa điểm</span>
              <div className="flex items-center gap-2 text-slate-500">
                <MapPin size={16} />
                <span>{selectedEvent.location}</span>
              </div>
            </div>
          )}

          {selectedEvent.notes && (
            <div className="bg-white rounded-lg p-4 shadow-sm mt-4">
              <span className="text-slate-800 font-medium block mb-2">Ghi chú</span>
              <p className="text-slate-600 text-sm whitespace-pre-line leading-relaxed">{selectedEvent.notes}</p>
            </div>
          )}

          {selectedEvent.adversarialReview?.result && (
            <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950" role="status">
              <p className="font-semibold">Đã quay ngẫu nhiên cặp phản biện</p>
              <p className="mt-1">
                Phản biện chính: <strong>{selectedEvent.adversarialReview.result.leadReviewer?.name || "—"}</strong>
                {" · Nhóm: "}
                {selectedEvent.adversarialReview.result.leadReviewer?.group || "—"}
              </p>
              <p className="mt-1">
                Vai: {selectedEvent.adversarialReview.result.roles?.caseSide} ↔ {selectedEvent.adversarialReview.result.roles?.opposingSide}
              </p>
              {selectedEvent.adversarialReview.result.supportReviewers?.length > 0 && (
                <p className="mt-1">
                  Hỗ trợ: {selectedEvent.adversarialReview.result.supportReviewers.map((reviewer: any) => reviewer.name).join(", ")}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="mt-auto p-6 flex justify-center bg-slate-50 border-t border-slate-200 shrink-0">
          <button
            onClick={() => setShowDeleteConfirm(true)}
            className="px-6 py-3 rounded-lg bg-white shadow-sm text-red-500 border border-red-100 font-medium hover:bg-red-50 hover:text-red-600 hover:border-red-200 active:scale-95 cursor-pointer flex items-center gap-2"
          >
            <Trash2 size={16} />
            Xóa sự kiện
          </button>
        </div>
      </div>
    );
  };

  const searchedEvents = useMemo(() => filterEventsBySearch(events, searchQuery), [events, searchQuery]);

  const listEvents = useMemo(() => {
    if (calendarViewMode === "day") {
      const dateStr = formatDateStr(weekDays[selectedDayIndex]);
      return searchedEvents.filter((e) => e.date === dateStr);
    }
    if (calendarViewMode === "week") {
      const weekDateStrs = weekDays.map((d) => formatDateStr(d));
      return searchedEvents.filter((e) => weekDateStrs.includes(e.date));
    }
    if (calendarViewMode === "month") {
      const currentMonth = currentDate.getMonth();
      const currentYear = currentDate.getFullYear();
      return searchedEvents.filter((e) => {
        if (!e.date) return false;
        const [year, month] = e.date.split("-");
        return Number(year) === currentYear && Number(month) - 1 === currentMonth;
      });
    }
    return searchedEvents;
  }, [searchedEvents, calendarViewMode, weekDays, selectedDayIndex, currentDate]);

  const renderModals = () => (
    <>
      {showHistory && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col">
            <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50 rounded-t-xl shrink-0">
              <h2 className="text-xl font-bold text-slate-800">Lịch sử hoạt động sự kiện</h2>
              <button onClick={() => setShowHistory(false)} className="text-slate-400 hover:text-slate-600 transition-colors p-1 hover:bg-slate-200 rounded-lg">
                <X size={20} />
              </button>
            </div>
            <div className="overflow-y-auto p-6 flex-1">
              {history.length === 0 ? (
                <div className="text-center text-slate-500 py-8">Chưa có lịch sử hoạt động nào.</div>
              ) : (
                <div className="space-y-4">
                  {history.map((h, i) => (
                    <div key={i} className="flex gap-4 p-4 border border-slate-100 rounded-lg bg-slate-50/50">
                      <div className={`mt-1 shrink-0 ${h.action === "Thêm" ? "text-green-500" : h.action === "Xóa" ? "text-red-500" : "text-blue-500"}`}>
                        {h.action === "Thêm" ? <Plus size={20} /> : h.action === "Xóa" ? <Trash2 size={20} /> : <Calendar size={20} />}
                      </div>
                      <div>
                        <p className="text-sm text-slate-800">
                          <span className="font-semibold">{h.user}</span> đã <span className={`font-semibold ${h.action === "Thêm" ? "text-green-600" : h.action === "Xóa" ? "text-red-600" : "text-blue-600"}`}>{h.action.toLowerCase()}</span> sự kiện:
                        </p>
                        <p className="text-base text-slate-900 font-semibold mt-1 mb-1">{h.title}</p>
                        <p className="text-xs text-slate-500">{h.time}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {showAddEvent && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl flex flex-col max-h-[90vh] overflow-hidden border border-slate-100">
            <div className="px-6 py-4 bg-[#0a2d37] text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 bg-amber-500/10 border border-amber-500/20 rounded-lg">
                  <Calendar size={18} className="text-amber-500 font-bold" />
                </div>
                <h3 className="text-base font-bold tracking-wide">{eventFormData.id ? t.editEvent : t.addEventTitle}</h3>
              </div>
              <button onClick={() => setShowAddEvent(false)} className="text-white/80 hover:text-white p-1 hover:bg-white/10 rounded-full transition-colors">
                <X size={18} />
              </button>
            </div>
            <div className="p-6 space-y-6 overflow-y-auto flex-1">
              <div>
                <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <FileText size={15} className="text-slate-400" /> TÊN SỰ KIỆN / TIÊU ĐỀ CÔNG VIỆC <span className="text-red-500">*</span>
                </h4>
                <input
                  type="text"
                  value={eventFormData.title}
                  onChange={(e) => {
                    setEventFormData({ ...eventFormData, title: e.target.value });
                    if (e.target.value.trim()) setTitleError(false);
                  }}
                  className={`w-full px-4 py-2.5 border rounded-xl focus:ring-2 focus:ring-[#0a2d37] focus:border-transparent outline-none text-sm font-semibold transition-all placeholder-slate-400 shadow-sm ${titleError ? "border-red-500 ring-2 ring-red-100" : "border-slate-200"}`}
                  placeholder="Ví dụ: Phiên tòa phúc thẩm tranh chấp hợp đồng..."
                />
                {titleError && <p className="text-red-500 text-xs mt-1.5 font-semibold flex items-center gap-1">⚠️ Vui lòng nhập tiêu đề sự kiện.</p>}
              </div>

              <div>
                <label htmlFor="event-case-link" className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                  Hồ sơ liên quan
                </label>
                <select
                  id="event-case-link"
                  value={eventFormData.caseId}
                  onChange={(e) => {
                    const selected = caseOptions.find((record) => record.id === e.target.value);
                    setEventFormData({
                      ...eventFormData,
                      caseId: selected?.id || "",
                      caseCode: selected?.code === "—" ? "" : selected?.code || "",
                    });
                    setCaseLinkError("");
                  }}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl bg-white text-sm font-medium text-slate-700 focus:ring-2 focus:ring-[#0a2d37] outline-none"
                >
                  <option value="">Không liên kết hồ sơ</option>
                  {caseOptions.map((record) => (
                    <option key={record.id} value={record.id}>
                      {record.code === "—" ? "Chưa cấp mã hồ sơ" : record.code} · {record.name}
                    </option>
                  ))}
                </select>
                {caseLinkError && <p className="mt-1.5 text-xs font-semibold text-red-600" role="alert">{caseLinkError}</p>}
              </div>

              <fieldset className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-3">
                <legend className="px-1 text-xs font-bold uppercase tracking-wider text-amber-800">Phản biện ngẫu nhiên</legend>
                <label className="flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reviewEnabled}
                    onChange={(e) => setReviewEnabled(e.target.checked)}
                    className="accent-amber-600"
                  />
                  Tạo phiên phản biện khi lưu lịch/sự kiện này
                </label>
                {reviewEnabled && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <fieldset className="md:col-span-2 rounded-lg border border-amber-200 bg-white/70 p-3">
                      <legend className="px-1 text-xs font-semibold text-amber-900">Nhóm nhân sự được quay ngẫu nhiên</legend>
                      <div className="flex flex-wrap gap-3">
                        <label className="flex items-center gap-2 text-sm font-normal">
                          <input type="checkbox" checked={reviewGroups.length === 0} onChange={() => setReviewGroups([])} className="accent-amber-600" />
                          Tất cả nhóm
                        </label>
                        {candidateGroups.map((group) => (
                          <label key={group} className="flex items-center gap-2 text-sm font-normal">
                            <input
                              type="checkbox"
                              checked={reviewGroups.includes(group)}
                              onChange={(event) => setReviewGroups((current) => event.target.checked
                                ? [...new Set([...current, group])]
                                : current.filter((item) => item !== group))}
                              className="accent-amber-600"
                            />
                            {group}
                          </label>
                        ))}
                      </div>
                      <p className="mt-1 text-xs font-normal text-amber-800">Chọn một, một số hoặc để trống để quay trên tất cả nhóm còn lại.</p>
                    </fieldset>
                    <label className="text-xs font-semibold text-slate-600">
                      Lĩnh vực
                      <select value={reviewCategory} onChange={(e) => setReviewCategory(e.target.value)} className="mt-1 w-full rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm font-normal">
                        {["Doanh nghiệp & Đầu tư", "Dân sự", "Hành chính", "Hình sự", "Hôn nhân & Gia đình", "Khác", "Kinh doanh & Thương mại", "Lao động", "Tư vấn pháp luật", "Đất đai & Bất động sản"].map((category) => <option key={category}>{category}</option>)}
                      </select>
                    </label>
                    <label className="text-xs font-semibold text-slate-600">
                      Mã/ID hồ sơ (phân cách bằng dấu phẩy)
                      <input required={reviewEnabled} value={reviewCaseIds} onChange={(e) => setReviewCaseIds(e.target.value)} placeholder="HS-001, HS-002" className="mt-1 w-full rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm font-normal" />
                    </label>
                    <label className="md:col-span-2 text-xs font-semibold text-slate-600">
                      Mục tiêu phản biện
                      <textarea value={reviewObjective} onChange={(e) => setReviewObjective(e.target.value)} rows={2} className="mt-1 w-full rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm font-normal" />
                    </label>
                    <label className="md:col-span-2 text-xs font-semibold text-slate-600">
                      Câu hỏi trọng tâm
                      <textarea value={reviewQuestions} onChange={(e) => setReviewQuestions(e.target.value)} rows={2} className="mt-1 w-full rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm font-normal" />
                    </label>
                    <p className="md:col-span-2 text-xs text-amber-800">Hệ thống sẽ chọn ngẫu nhiên nhân sự trong nhóm đã chọn, loại trừ người phụ trách. Lãnh đạo mới được thay đổi phân công.</p>
                  </div>
                )}
              </fieldset>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                    <Briefcase size={15} className="text-slate-400" /> PHÂN LOẠI CÔNG VIỆC
                  </h4>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { key: "Tòa án", label: "Phiên tòa", activeClass: "bg-red-50 border-red-300 text-red-700 font-bold shadow-sm ring-2 ring-red-100", inactiveClass: "bg-red-50/20 border-red-100/50 text-red-600/70 hover:bg-red-50 hover:text-red-700" },
                      { key: "Họp", label: "Họp nội bộ", activeClass: "bg-purple-50 border-purple-300 text-purple-700 font-bold shadow-sm ring-2 ring-purple-100", inactiveClass: "bg-purple-50/20 border-purple-100/50 text-purple-600/70 hover:bg-purple-50 hover:text-purple-700" },
                      { key: "Gặp khách hàng", label: "Khách hàng", activeClass: "bg-blue-50 border-blue-300 text-blue-700 font-bold shadow-sm ring-2 ring-blue-100", inactiveClass: "bg-blue-50/20 border-blue-100/50 text-blue-600/70 hover:bg-blue-50 hover:text-blue-700" },
                      { key: "Công tác", label: "Nghiên cứu", activeClass: "bg-emerald-50 border-emerald-300 text-emerald-700 font-bold shadow-sm ring-2 ring-emerald-100", inactiveClass: "bg-emerald-50/20 border-emerald-100/50 text-emerald-600/70 hover:bg-emerald-50 hover:text-emerald-700" },
                    ].map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setEventFormData({ ...eventFormData, type: item.key })}
                        className={cn("px-3 py-2.5 rounded-xl text-xs font-semibold transition-all duration-200 border text-center active:scale-95", eventFormData.type === item.key ? item.activeClass : item.inactiveClass)}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                    <AlertCircle size={15} className="text-slate-400" /> MỨC ĐỘ KHẨN CẤP / ƯU TIÊN
                  </h4>
                  <div className="flex gap-2">
                    {[
                      { key: "Thấp", label: "Thấp", activeClass: "bg-slate-100 border-slate-300 text-slate-800 font-bold ring-2 ring-slate-100", inactiveClass: "bg-slate-50/50 border-slate-200/60 text-slate-500 hover:bg-slate-50" },
                      { key: "Trung bình", label: "Trung bình", activeClass: "bg-amber-500 border-amber-600 text-white font-bold ring-2 ring-amber-100", inactiveClass: "bg-amber-50/50 border-amber-200/60 text-amber-600 hover:bg-amber-50" },
                      { key: "Cao", label: "Cao", activeClass: "bg-red-500 border-red-600 text-white font-bold ring-2 ring-red-100", inactiveClass: "bg-red-50/50 border-red-200/60 text-red-600 hover:bg-red-50" },
                    ].map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setEventFormData({ ...eventFormData, priority: item.key })}
                        className={cn("flex-1 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all duration-200 border text-center active:scale-95", (eventFormData.priority || "Trung bình") === item.key ? item.activeClass : item.inactiveClass)}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="bg-slate-50/60 p-4 rounded-2xl border border-slate-100 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                      <Clock size={13} className="text-slate-400" /> BẮT ĐẦU TỪ NGÀY / GIỜ
                    </label>
                    <div className="flex gap-2">
                      <div className="flex-1">
                        <DatePickerInput
                          value={eventFormData.startDate}
                          onChange={(val: string) => {
                            setEventFormData({ ...eventFormData, startDate: val });
                            setDateError(false);
                          }}
                          className={cn("w-full px-4 py-2 border rounded-xl bg-white text-sm font-medium focus:ring-2 focus:ring-[#0a2d37] outline-none transition-all", dateError ? "border-red-500 ring-2 ring-red-100" : "border-slate-200")}
                          placeholder="dd/mm/yyyy"
                        />
                      </div>
                      <div className="relative w-28 shrink-0">
                        <input type="time" value={eventFormData.startTime} onChange={(e) => setEventFormData({ ...eventFormData, startTime: e.target.value })} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10" />
                        <div className="w-full h-[38px] px-3 border border-slate-200 rounded-xl bg-white flex justify-between items-center text-slate-700 text-sm font-medium">
                          <span>{eventFormData.startTime || "--:--"}</span>
                          <Clock size={14} className="text-slate-400" />
                        </div>
                      </div>
                    </div>
                    {dateError && <p className="text-red-500 text-[11px] font-semibold mt-1">⚠️ Vui lòng chọn ngày bắt đầu.</p>}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                      <Clock size={13} className="text-slate-400" /> HOÀN THÀNH / KẾT THÚC LÚC
                    </label>
                    <div className="flex gap-2">
                      <div className="flex-1">
                        <DatePickerInput
                          value={eventFormData.endDate}
                          onChange={(val: string) => setEventFormData({ ...eventFormData, endDate: val })}
                          className="w-full px-4 py-2 border border-slate-200 rounded-xl bg-white text-sm font-medium focus:ring-2 focus:ring-[#0a2d37] outline-none transition-all"
                          placeholder="dd/mm/yyyy"
                        />
                      </div>
                      <div className="relative w-28 shrink-0">
                        <input type="time" value={eventFormData.endTime} onChange={(e) => setEventFormData({ ...eventFormData, endTime: e.target.value })} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10" />
                        <div className="w-full h-[38px] px-3 border border-slate-200 rounded-xl bg-white flex justify-between items-center text-slate-700 text-sm font-medium">
                          <span>{eventFormData.endTime || "--:--"}</span>
                          <Clock size={14} className="text-slate-400" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-slate-700">Công việc kéo dài cả ngày</p>
                    <p className="text-[11px] text-slate-400 font-medium">Không hiển thị khung giờ cụ thể trên dòng thời gian</p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer select-none">
                    <input type="checkbox" checked={eventFormData.allDay || false} onChange={(e) => setEventFormData({ ...eventFormData, allDay: e.target.checked })} className="sr-only peer" />
                    <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#0a2d37]" />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                    <MapPin size={14} className="text-slate-400" /> ĐỊA ĐIỂM DIỄN RA / ĐƯỜNG DẪN HỌP
                  </label>
                  <div className="relative">
                    <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4.5 h-4.5" />
                    <input
                      type="text"
                      value={eventFormData.location}
                      onChange={(e) => setEventFormData({ ...eventFormData, location: e.target.value })}
                      className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#0a2d37] outline-none text-sm font-medium placeholder-slate-400"
                      placeholder="Tòa án nhân dân, Phòng họp, Link Zoom..."
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                    <Bell size={14} className="text-slate-400" /> THIẾT LẬP THÔNG BÁO NHẮC NHỞ
                  </label>
                  <div className="relative">
                    <Bell className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4.5 h-4.5" />
                    <select value={eventFormData.reminder || "Không nhắc nhở"} onChange={(e) => setEventFormData({ ...eventFormData, reminder: e.target.value })} className="w-full pl-10 pr-10 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#0a2d37] outline-none appearance-none bg-white text-sm font-medium text-slate-700">
                      <option value="Không nhắc nhở">Không nhắc nhở</option>
                      <option value="15 phút">Trước 15 phút</option>
                      <option value="30 phút">Trước 30 phút</option>
                      <option value="1 giờ">Trước 1 giờ</option>
                      <option value="1 ngày">Trước 1 ngày</option>
                    </select>
                    <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4 pointer-events-none" />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                  <Users size={14} className="text-slate-400" /> PHÂN CÔNG CHO / NGƯỜI THAM GIA
                </label>
                <div className="relative">
                  <Users className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4.5 h-4.5" />
                  <input type="text" className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#0a2d37] outline-none text-sm font-medium placeholder-slate-400" placeholder={language === "vi" ? "Tìm kiếm nhân viên..." : "Search employees..."} />
                </div>
                <p className="text-[11px] text-slate-400 font-medium">{t.participantsNote}</p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                  <FileText size={14} className="text-slate-400" /> GHI CHÚ & TỆP ĐÍNH KÈM
                </label>
                <div className="space-y-3">
                  <textarea className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#0a2d37] outline-none text-sm placeholder-slate-400" rows={2} placeholder={t.notesPlaceholder} value={eventFormData.notes || ""} onChange={(e) => setEventFormData({ ...eventFormData, notes: e.target.value })} />
                  <div className="border border-dashed border-slate-200 hover:border-slate-300 rounded-xl p-3 text-center transition-all duration-300 hover:bg-slate-50 cursor-pointer active:scale-95 flex items-center justify-center gap-2">
                    <UploadCloud className="w-5 h-5 text-slate-400" />
                    <span className="text-xs text-slate-500 font-medium">{language === "vi" ? "Kéo thả tệp vào đây hoặc click để tải lên" : "Drag and drop files here or click to upload"}</span>
                  </div>
                </div>
              </div>
            </div>
            <div className="p-4 border-t border-slate-100 flex justify-end gap-3 bg-slate-50/50 shrink-0">
              <button type="button" onClick={() => setShowAddEvent(false)} className="px-5 py-2 text-slate-500 hover:text-slate-700 font-bold text-sm transition-colors rounded-xl hover:bg-slate-50 active:scale-95">{t.cancel}</button>
              <button type="button" onClick={handleSaveEvent} className="px-6 py-2 bg-[#0a2d37] hover:bg-[#0c3946] text-white font-bold text-sm rounded-xl shadow-md hover:shadow-lg transition-all duration-300 active:scale-95">{eventFormData.id ? t.save : "Thêm mới"}</button>
            </div>
          </div>
        </div>
      )}

      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black/55 flex items-center justify-center z-[150] p-4 animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden transform transition-all p-6 text-center border border-slate-100">
            <div className="w-14 h-14 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-4 text-red-500">
              <Trash2 size={28} />
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-2">Xác nhận xóa sự kiện</h3>
            <p className="text-slate-500 text-sm mb-6">
              Bạn có chắc chắn muốn xóa sự kiện <span className="font-semibold text-slate-800">"{selectedEvent?.title}"</span> không? Hành động này không thể hoàn tác.
            </p>
            <div className="flex gap-3 justify-center">
              <button type="button" onClick={() => setShowDeleteConfirm(false)} className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 transition-all active:scale-95 cursor-pointer text-sm">Hủy</button>
              <button
                type="button"
                onClick={() => {
                  if (selectedEvent) {
                    setEvents(events.filter((e) => e.id !== selectedEvent.id));
                    setHistory((h) => [{ action: "Xóa", title: selectedEvent.title, user: user?.name || user?.username || "Chưa rõ", time: new Date().toLocaleString("vi-VN") }, ...h]);
                    setShowDeleteConfirm(false);
                    setSelectedEvent(null);
                  }
                }}
                className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold transition-all active:scale-95 cursor-pointer text-sm shadow-md hover:shadow-lg"
              >
                Xác nhận xóa
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );

  const upcomingEvents = events
    .filter((e) => {
      const dStr = e.startDate || e.date;
      const tStr = e.startTime || e.start;
      if (!dStr || !tStr) return false;
      const eventDate = new Date(`${dStr}T${tStr}`);
      const now = new Date();
      const diff = eventDate.getTime() - now.getTime();
      return diff > 0 && diff < 24 * 60 * 60 * 1000;
    })
    .sort((a, b) => {
      const dStrA = a.startDate || a.date;
      const tStrA = a.startTime || a.start;
      const dStrB = b.startDate || b.date;
      const tStrB = b.startTime || b.start;
      return new Date(`${dStrA}T${tStrA}`).getTime() - new Date(`${dStrB}T${tStrB}`).getTime();
    });

  useEffect(() => {
    if (setHeaderInfo) {
      setHeaderInfo({
        title: t.title,
        subtitle: getWeekRangeString(),
        rightContent: (
          <div className="flex items-center bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden text-sm shrink-0">
            <div className="relative h-[32px] flex items-center hover:bg-slate-50 transition-all duration-300 border-r border-slate-200 bg-white">
              <select value={currentDate.getMonth()} onChange={(e) => { const newDate = new Date(currentDate); newDate.setMonth(parseInt(e.target.value)); setCurrentDate(newDate); const day = newDate.getDay(); setSelectedDayIndex(day === 0 ? 6 : day - 1); }} className="pl-3 pr-8 h-full text-slate-700 outline-none bg-transparent cursor-pointer font-medium appearance-none" style={{ WebkitAppearance: "none", MozAppearance: "none" }}>
                {Array.from({ length: 12 }).map((_, i) => (
                  <option key={i} value={i}>{language === "vi" ? `Tháng ${i + 1}` : `Month ${i + 1}`}</option>
                ))}
              </select>
              <ChevronDown size={14} className="absolute right-2 text-slate-500 pointer-events-none" />
            </div>
            <div className="relative h-[32px] flex items-center hover:bg-slate-50 transition-all duration-300 bg-white">
              <select value={currentDate.getFullYear()} onChange={(e) => { const newDate = new Date(currentDate); newDate.setFullYear(parseInt(e.target.value)); setCurrentDate(newDate); const day = newDate.getDay(); setSelectedDayIndex(day === 0 ? 6 : day - 1); }} className="pl-3 pr-8 h-full text-slate-700 outline-none bg-transparent cursor-pointer font-medium appearance-none" style={{ WebkitAppearance: "none", MozAppearance: "none" }}>
                {Array.from({ length: 11 }).map((_, i) => {
                  const year = new Date().getFullYear() - 5 + i;
                  return <option key={year} value={year}>{year}</option>;
                })}
              </select>
              <ChevronDown size={14} className="absolute right-2 text-slate-500 pointer-events-none" />
            </div>
          </div>
        ),
      });
    }
  }, [t.title, calendarViewMode, currentDate, language, setHeaderInfo]);

  if (selectedEvent) {
    return (
      <>
        {renderEventDetail()}
        {renderModals()}
      </>
    );
  }

  return (
    <div className="flex-1 flex flex-col h-full space-y-6">
      <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden flex flex-col flex-1 min-h-0">
        <div className="p-4 sm:p-6 pb-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="bg-[var(--color-primary)]/10 text-[var(--color-primary)] p-3 rounded-xl">
              <CalendarDays size={28} />
            </div>
            <div className="text-center sm:text-left text-[var(--color-primary)] font-serif tracking-tight flex flex-col justify-center">
              {(() => {
                const dayNamesVi = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
                const dayName = language === "vi" ? dayNamesVi[currentDate.getDay()] : currentDate.toLocaleString("en-US", { weekday: "long" });
                const dateString = language === "vi"
                  ? `${String(currentDate.getDate()).padStart(2, "0")}/${String(currentDate.getMonth() + 1).padStart(2, "0")}/${currentDate.getFullYear()}`
                  : `${currentDate.toLocaleString("en-US", { month: "short" })} ${String(currentDate.getDate()).padStart(2, "0")}, ${currentDate.getFullYear()}`;

                return (
                  <>
                    <span className="font-bold text-2xl md:text-3xl line-clamp-1">{dayName}</span>
                    <span className="text-base md:text-xl opacity-90 font-medium">{dateString}</span>
                  </>
                );
              })()}
            </div>
          </div>

          <div className="flex items-center gap-3 self-end md:self-auto">
            <div className="relative">
              <button className="relative p-2 text-slate-600 hover:bg-slate-100 rounded-lg active:scale-95" onClick={() => setShowNotifications(!showNotifications)}>
                <Bell size={20} />
                {upcomingEvents.length > 0 && (
                  <span className="absolute top-1 right-1 w-4 h-4 bg-red-500 text-white text-[10px] font-bold flex items-center justify-center rounded-full border-2 border-white">
                    {upcomingEvents.length}
                  </span>
                )}
              </button>
              {showNotifications && (
                <div className="absolute right-0 mt-2 w-80 bg-white rounded-lg shadow-lg border border-slate-200 z-50 overflow-hidden">
                  <div className="p-4 border-b border-slate-100 bg-slate-50">
                    <h3 className="font-bold text-slate-800">Thông báo sự kiện sắp tới</h3>
                  </div>
                  <div className="max-h-64 overflow-y-auto">
                    {upcomingEvents.length > 0 ? (
                      upcomingEvents.map((event) => (
                        <div key={event.id} className="p-4 border-b border-slate-100 hover:bg-slate-50 active:scale-95 cursor-pointer" onClick={() => { setSelectedEvent(event); setShowNotifications(false); }}>
                          <div className="flex items-start gap-3">
                            <div className={`w-2 h-2 rounded-lg mt-1.5 shrink-0 ${event.type === "Phiên tòa" ? "bg-red-500" : event.type === "Họp khách hàng" ? "bg-blue-500" : "bg-purple-500"}`} />
                            <div>
                              <p className="text-sm font-medium text-slate-800">{event.title}</p>
                              {getEventCaseLabel(event) && (
                                <p className="text-xs font-semibold text-slate-500 mt-1">Mã hồ sơ: {getEventCaseLabel(event)}</p>
                              )}
                              <p className="text-xs text-slate-500 mt-1">{event.startDate} {event.startTime}</p>
                            </div>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="p-6 text-center text-slate-500 text-sm">Không có sự kiện nào sắp diễn ra</div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="relative">
              <button className="p-2 text-slate-600 hover:bg-slate-100 rounded-lg active:scale-95" onClick={() => setShowChat(!showChat)}>
                <div className="relative">
                  <MessageSquare size={20} />
                  {unreadChatCount > 0 && <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-white" />}
                </div>
              </button>
              {showChat && (
                <div className="absolute right-0 mt-2 w-80 bg-white rounded-lg shadow-lg border border-slate-200 z-50 overflow-hidden flex flex-col" style={{ height: "400px" }}>
                  <div className="p-4 border-b border-slate-100 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 bg-[length:200%_200%] animate-gradient shadow-md text-white flex justify-between items-center">
                    <h3 className="font-bold">Trò chuyện nội bộ</h3>
                    <button onClick={() => setShowChat(false)} className="text-white/80 hover:text-white"><X size={16} /></button>
                  </div>
                  <div className="flex-1 p-4 bg-slate-50 overflow-y-auto flex flex-col gap-3">
                    <div className="text-center text-xs text-slate-400 my-2">Hôm nay</div>
                    {chatMessages.map((msg) => (
                      <div key={msg.id} className={`flex gap-2 ${msg.sender === "user" ? "flex-row-reverse" : ""}`}>
                        <div className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${msg.sender === "user" ? "bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 bg-[length:200%_200%] animate-gradient shadow-md text-white" : "bg-blue-100 text-blue-600"}`}>
                          {msg.sender === "user" ? user?.name?.charAt(0) || "U" : msg.sender}
                        </div>
                        <div className={`p-2 rounded-lg shadow-sm text-sm border ${msg.sender === "user" ? "bg-blue-50 text-slate-800 border-blue-100 rounded-lg" : "bg-white text-slate-700 border-slate-100 rounded-lg"}`}>
                          {msg.type === "image" && msg.fileUrl && <img src={msg.fileUrl} alt="Uploaded" className="max-w-[200px] rounded-lg mb-2" />}
                          {msg.type === "video" && msg.fileUrl && <video src={msg.fileUrl} controls className="max-w-[200px] rounded-lg mb-2" />}
                          {msg.type === "file" && msg.fileName && (
                            <div className="flex items-center gap-2 mb-2 p-2 bg-white/50 rounded-lg border border-slate-200">
                              <FileText size={16} className="text-slate-500" />
                              <span className="text-xs truncate max-w-[150px]">{msg.fileName}</span>
                            </div>
                          )}
                          {msg.text}
                        </div>
                      </div>
                    ))}
                    <div ref={chatEndRef} />
                  </div>
                  <div className="p-3 border-t border-slate-200 bg-white flex flex-col gap-2">
                    <div className="flex gap-2">
                      <label className="cursor-pointer p-1.5 text-slate-400 hover:text-slate-600 transition-all duration-300 hover:bg-slate-100 rounded-lg active:scale-95"><ImageIcon size={18} /><input type="file" accept="image/*" className="hidden" onChange={(e) => handleFileUpload(e, "image")} /></label>
                      <label className="cursor-pointer p-1.5 text-slate-400 hover:text-slate-600 transition-all duration-300 hover:bg-slate-100 rounded-lg active:scale-95"><Video size={18} /><input type="file" accept="video/*" className="hidden" onChange={(e) => handleFileUpload(e, "video")} /></label>
                      <label className="cursor-pointer p-1.5 text-slate-400 hover:text-slate-600 transition-all duration-300 hover:bg-slate-100 rounded-lg active:scale-95"><Paperclip size={18} /><input type="file" className="hidden" onChange={(e) => handleFileUpload(e, "file")} /></label>
                    </div>
                    <div className="flex gap-2">
                      <input type="text" placeholder="Nhập tin nhắn..." className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-[var(--color-primary)]" value={chatInput} onChange={(e) => setChatInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && handleSendMessage()} />
                      <button onClick={handleSendMessage} className="w-8 h-8 rounded-full bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 bg-[length:200%_200%] animate-gradient shadow-md text-white flex items-center justify-center hover:from-blue-700 hover:to-indigo-700 active:scale-95 shrink-0"><Send size={14} /></button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input type="search" aria-label={t.search} value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder={t.search} className="pl-10 pr-4 py-2 bg-slate-100 border-transparent rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:bg-white focus:border-blue-500 w-64 transition-all" />
            </div>
            <div className="w-10 h-10 rounded-full bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 bg-[length:200%_200%] animate-gradient shadow-md text-white flex items-center justify-center font-bold shadow-sm shrink-0">
              {user?.avatar ? <img src={user.avatar} alt={user.name} className="w-full h-full object-cover rounded-lg" /> : user?.name?.charAt(0) || "A"}
            </div>
          </div>
        </div>

        <div className="px-6 pb-4 flex flex-col gap-4 shrink-0 mt-2">
          <div className="flex flex-wrap items-center justify-between gap-4 mt-2">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg shadow-sm p-1">
                <button onClick={handlePrevWeek} className="w-[30px] h-[30px] flex items-center justify-center text-slate-600 hover:bg-slate-100 transition-all duration-300 rounded active:scale-95"><ChevronLeft size={18} /></button>
                <button onClick={handleToday} className="px-3 h-[30px] flex items-center justify-center hover:bg-slate-100 text-slate-700 font-medium rounded text-sm active:scale-95 border-x border-slate-100">
                  {(() => {
                    const today = new Date();
                    today.setHours(0, 0, 0, 0);
                    const current = new Date(currentDate);
                    current.setHours(0, 0, 0, 0);
                    const diffTime = current.getTime() - today.getTime();
                    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
                    if (diffDays === 0) return language === "vi" ? "Hôm nay" : "Today";
                    if (diffDays === -1) return language === "vi" ? "Hôm qua" : "Yesterday";
                    if (diffDays === 1) return language === "vi" ? "Ngày mai" : "Tomorrow";
                    return `${String(currentDate.getDate()).padStart(2, "0")}/${String(currentDate.getMonth() + 1).padStart(2, "0")}/${currentDate.getFullYear()}`;
                  })()}
                </button>
                <button onClick={handleNextWeek} className="w-[30px] h-[30px] flex items-center justify-center text-slate-600 hover:bg-slate-100 transition-all duration-300 rounded active:scale-95"><ChevronRight size={18} /></button>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button onClick={() => setShowHistory(true)} className="flex items-center gap-2 px-4 py-2 bg-slate-100 text-slate-700 rounded-lg font-medium hover:bg-slate-200 active:scale-95 whitespace-nowrap">
                <Calendar size={18} />
                Lịch sử
              </button>
              <button
                onClick={() => {
                  const selectedDateStr = formatDateStr(weekDays[selectedDayIndex]);
                  setEventFormData({
                    id: null,
                    title: "",
                    type: "Khác",
                    startDate: selectedDateStr,
                    startTime: "09:00",
                    endDate: selectedDateStr,
                    endTime: "10:00",
                    location: "",
                    priority: "Trung bình",
                    allDay: false,
                    reminder: "Không nhắc nhở",
                    notes: "",
                    caseId: "",
                    caseCode: "",
                  });
                  setShowAddEvent(true);
                }}
                className="flex items-center gap-2 px-4 py-2 bg-[#0052CC] text-white rounded-lg hover:bg-blue-700 font-medium active:scale-95 whitespace-nowrap"
              >
                <Plus size={18} />
                {t.addEvent}
              </button>
              <div className="flex items-center rounded-lg border border-slate-200 overflow-hidden bg-white">
                <button onClick={() => setViewMode("grid")} className={`p-2 border-r border-slate-200 active:scale-95 ${viewMode === "grid" ? "bg-slate-100 text-slate-800" : "bg-slate-50 text-slate-400 hover:text-slate-600"}`}><LayoutDashboard size={18} /></button>
                <button onClick={() => setViewMode("list")} className={`p-2 active:scale-95 ${viewMode === "list" ? "bg-slate-100 text-slate-800" : "bg-slate-50 text-slate-400 hover:text-slate-600"}`}><Menu size={18} /></button>
              </div>
            </div>
          </div>
        </div>

        {viewMode === "grid" ? (
          <>
            {calendarViewMode === "week" && (
              <div className="grid grid-cols-7 gap-4 px-6 pb-4 shrink-0">
                {weekDays.map((date, i) => {
                  const isSelected = i === selectedDayIndex;
                  const dateStr = formatDateStr(date);
                  const dayEvents = searchedEvents.filter((e) => e.date === dateStr);
                  const eventCount = dayEvents.length;
                  const dotColor = eventCount > 0 ? dotColorMap[dayEvents[0].color] : "bg-slate-300";

                  return (
                    <div key={i} onClick={() => { setSelectedDayIndex(i); setCurrentDate(weekDays[i]); }} className={cn("flex flex-col p-3 rounded-lg border-b-4 transition-all cursor-pointer", isSelected ? "bg-blue-50 border-blue-500" : "bg-white border-transparent hover:bg-slate-50")}>
                      <div className="font-medium text-slate-800 mb-1">{t.dayNames[i]}</div>
                      <div className={cn("text-xl font-bold mb-3", isSelected ? "text-blue-600" : "text-slate-800")}>{String(date.getDate()).padStart(2, "0")}/{String(date.getMonth() + 1).padStart(2, "0")}</div>
                      <div className="flex items-center gap-2 mt-auto">
                        <div className={cn("w-2 h-2 rounded-lg", dotColor)} />
                        <div className="flex-1 h-1.5 bg-slate-100 rounded-lg overflow-hidden"><div className={cn("h-full rounded-lg", dotColor)} style={{ width: `${Math.min(eventCount * 25, 100)}%` }} /></div>
                        <div className="text-xs font-bold text-slate-500 bg-slate-100 w-5 h-5 rounded-full flex items-center justify-center">{eventCount}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {calendarViewMode === "day" && (
              <div className="px-6 pb-4 shrink-0">
                <div className="flex flex-col p-4 rounded-lg border-b-4 bg-blue-50 border-blue-500">
                  <div className="font-medium text-slate-800 mb-1">{t.dayNames[selectedDayIndex]}</div>
                  <div className="text-2xl font-bold text-blue-600 mb-2">{String(weekDays[selectedDayIndex].getDate()).padStart(2, "0")}/{String(weekDays[selectedDayIndex].getMonth() + 1).padStart(2, "0")}</div>
                  <div className="text-sm text-slate-600">{searchedEvents.filter((e) => e.date === formatDateStr(weekDays[selectedDayIndex])).length} {language === "vi" ? "sự kiện" : "events"}</div>
                </div>
              </div>
            )}

            {calendarViewMode === "month" && (
              <div className="px-6 pb-4 shrink-0">
                <div className="grid grid-cols-7 gap-2">
                  {t.dayNames.map((day, i) => (
                    <div key={i} className="text-center font-medium text-slate-500 text-sm py-2">{day}</div>
                  ))}
                  {Array.from({ length: 35 }).map((_, i) => {
                    const date = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
                    const firstDayIndex = date.getDay() === 0 ? 6 : date.getDay() - 1;
                    date.setDate(date.getDate() - firstDayIndex + i);
                    const isCurrentMonth = date.getMonth() === currentDate.getMonth();
                    const isToday = date.toDateString() === new Date().toDateString();
                    const dateStr = formatDateStr(date);
                    const dayEvents = searchedEvents.filter((e) => e.date === dateStr);

                    return (
                      <div key={i} onClick={() => { setCurrentDate(date); setCalendarViewMode("day"); setSelectedDayIndex(date.getDay() === 0 ? 6 : date.getDay() - 1); }} className={cn("min-h-[80px] p-2 border border-slate-100 rounded-lg cursor-pointer transition-all duration-300 hover:bg-slate-50 active:scale-95", !isCurrentMonth && "opacity-40 bg-slate-50", isToday && "border-blue-500 bg-blue-50/30")}>
                        <div className={cn("text-sm font-medium mb-1", isToday ? "text-blue-600" : "text-slate-700")}>{date.getDate()}</div>
                        <div className="flex flex-col gap-1">
                          {dayEvents.slice(0, 3).map((e, j) => (
                            <div key={j} className={cn("text-[10px] px-1 rounded-lg truncate", colorMap[e.color] || "bg-slate-100 text-slate-700")} title={e.title}>
                              {getEventCaseLabel(e) && <span className="font-bold">{getEventCaseLabel(e)} · </span>}{e.title}
                            </div>
                          ))}
                          {dayEvents.length > 3 && <div className="text-[10px] text-slate-500 font-medium pl-1">+{dayEvents.length - 3} nữa</div>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {(calendarViewMode === "week" || calendarViewMode === "day") && (
              <div className="flex-1 border-t border-slate-200 bg-white overflow-y-auto relative">
                <div className="flex min-w-[800px]">
                  <div className="w-16 flex-shrink-0 border-r border-slate-200 bg-white relative z-10">
                    {Array.from({ length: 24 }).map((_, i) => (
                      <div key={i} className="h-[60px] relative">
                        <span className="absolute -top-2.5 right-2 text-xs text-slate-500 font-medium">{String(i).padStart(2, "0")}:00</span>
                      </div>
                    ))}
                  </div>

                  <div className={cn("flex-1 grid relative", calendarViewMode === "week" ? "grid-cols-7" : "grid-cols-1")}>
                    <div className="absolute inset-0 pointer-events-none flex flex-col">{Array.from({ length: 24 }).map((_, i) => <div key={i} className="h-[60px] border-b border-slate-100 w-full" />)}</div>
                    {(calendarViewMode === "week" ? Array.from({ length: 7 }) : [0]).map((_, idx) => {
                      const dayIndex = calendarViewMode === "week" ? idx : selectedDayIndex;
                      const columnDateStr = formatDateStr(weekDays[dayIndex]);
                      return (
                        <div key={dayIndex} className={cn("border-r border-slate-100 relative h-[1440px]", dayIndex === selectedDayIndex && calendarViewMode === "week" ? "bg-blue-50/30" : "")}>
                          {searchedEvents.filter((e) => e.date === columnDateStr).map((event) => {
                            const startStr = typeof event.start === "string" ? event.start : "00:00";
                            const endStr = typeof event.end === "string" ? event.end : "00:00";
                            const [startH, startM] = startStr.split(":").map(Number);
                            const [endH, endM] = endStr.split(":").map(Number);
                            const top = (isNaN(startH) ? 0 : startH) * 60 + (isNaN(startM) ? 0 : startM);
                            const height = Math.max(30, ((isNaN(endH) ? 0 : endH) - (isNaN(startH) ? 0 : startH)) * 60 + ((isNaN(endM) ? 0 : endM) - (isNaN(startM) ? 0 : startM)));
                            const IconComponent = event.icon === "Briefcase" ? Briefcase : event.icon === "Clock" ? Clock : event.icon === "FileText" ? FileText : event.icon === "FileCheck" ? FileCheck : event.icon === "Users" ? Users : event.icon === "Scale" ? Scale : event.icon === "PieChart" ? PieChart : event.icon === "Gavel" ? Gavel : event.icon === "Eye" ? Eye : event.icon === "Calendar" ? Calendar : event.icon === "BookOpen" ? BookOpen : Calendar;

                            return (
                              <div key={event.id} onClick={() => setSelectedEvent(event)} className={cn("absolute left-1 right-1 rounded-lg p-2 overflow-hidden cursor-pointer hover:shadow-md transition-shadow flex flex-col", colorMap[event.color])} style={{ top: `${top}px`, height: `${height}px` }}>
                                <div className="flex items-start gap-1.5 mb-1"><IconComponent size={14} className="mt-0.5 shrink-0 opacity-70" /><div className="font-semibold text-sm leading-tight">{event.title}</div></div>
                                {getEventCaseLabel(event) && <div className="text-xs font-semibold opacity-75 mb-1">Mã hồ sơ: {getEventCaseLabel(event)}</div>}
                                <div className="text-xs opacity-70 mb-1">{event.start} - {event.end}</div>
                                {event.location && <div className="flex items-center gap-1 text-xs opacity-70 mt-auto"><MapPin size={10} className="shrink-0" /><span className="truncate">{event.location}</span></div>}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="flex-1 overflow-y-auto p-6 bg-slate-50">
            <div className="max-w-4xl mx-auto space-y-4">
              {listEvents.map((event, idx) => {
                const IconComponent = event.icon === "Briefcase" ? Briefcase : event.icon === "Clock" ? Clock : event.icon === "FileText" ? FileText : event.icon === "FileCheck" ? FileCheck : event.icon === "Users" ? Users : event.icon === "Scale" ? Scale : event.icon === "PieChart" ? PieChart : event.icon === "Gavel" ? Gavel : event.icon === "Eye" ? Eye : event.icon === "Calendar" ? Calendar : event.icon === "BookOpen" ? BookOpen : Calendar;
                return (
                  <div key={idx} onClick={() => setSelectedEvent(event)} className="bg-white rounded-lg p-4 shadow-sm border border-slate-200 flex items-center gap-4 cursor-pointer hover:shadow-md transition-shadow">
                    <div className={cn("w-12 h-12 rounded-lg flex items-center justify-center shrink-0", colorMap[event.color])}><IconComponent size={20} /></div>
                    <div className="flex-1 min-w-0">
                      <h4 className="font-bold text-slate-800 truncate">{event.title}</h4>
                      {getEventCaseLabel(event) && <div className="text-xs font-semibold text-slate-500 mt-1">Mã hồ sơ: {getEventCaseLabel(event)}</div>}
                      <div className="flex items-center gap-4 mt-1 text-sm text-slate-500">
                        <div className="flex items-center gap-1"><Calendar size={14} /><span>{typeof event.date === "string" ? event.date.split("-").reverse().join("/") : ""}</span></div>
                        <div className="flex items-center gap-1"><Clock size={14} /><span>{event.start} - {event.end}</span></div>
                        {event.location && <div className="flex items-center gap-1"><MapPin size={14} /><span className="truncate">{event.location}</span></div>}
                      </div>
                    </div>
                    <div className="shrink-0"><span className="px-3 py-1 rounded-lg bg-slate-100 text-slate-600 text-xs font-medium">{event.type}</span></div>
                  </div>
                );
              })}
              {listEvents.length === 0 && <div className="text-center py-12 text-slate-500">{language === "vi" ? "Không có sự kiện nào" : "No events found"}</div>}
            </div>
          </div>
        )}

        <div className="p-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4 bg-slate-50 shrink-0">
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2"><div className="w-2 h-2 rounded-full bg-orange-500" /><span className="text-sm text-slate-600 font-medium">Họp</span></div>
            <div className="flex items-center gap-2"><div className="w-2 h-2 rounded-full bg-red-500" /><span className="text-sm text-slate-600 font-medium">Tòa án</span></div>
            <div className="flex items-center gap-2"><div className="w-2 h-2 rounded-full bg-blue-500" /><span className="text-sm text-slate-600 font-medium">Khách hàng</span></div>
            <div className="flex items-center gap-2"><div className="w-2 h-2 rounded-full bg-purple-500" /><span className="text-sm text-slate-600 font-medium">Hồ sơ</span></div>
            <div className="flex items-center gap-2"><div className="w-2 h-2 rounded-full bg-emerald-500" /><span className="text-sm text-slate-600 font-medium">Báo cáo</span></div>
          </div>

          <div className="flex items-center bg-white rounded-lg border border-slate-200 p-1">
            <button onClick={() => setCalendarViewMode("day")} className={`px-4 py-1.5 rounded-lg font-medium text-sm active:scale-95 ${calendarViewMode === "day" ? "bg-blue-50 text-blue-600" : "text-slate-600 hover:bg-slate-50"}`}>Ngày</button>
            <button onClick={() => setCalendarViewMode("week")} className={`px-4 py-1.5 rounded-lg font-medium text-sm active:scale-95 ${calendarViewMode === "week" ? "bg-blue-50 text-blue-600" : "text-slate-600 hover:bg-slate-50"}`}>Tuần</button>
            <button onClick={() => setCalendarViewMode("month")} className={`px-4 py-1.5 rounded-lg font-medium text-sm active:scale-95 ${calendarViewMode === "month" ? "bg-blue-50 text-blue-600" : "text-slate-600 hover:bg-slate-50"}`}>Tháng</button>
          </div>
        </div>

        {renderModals()}
      </div>
    </div>
  );
}
