import React from "react";
import { CalendarClock, Clock, Moon, Plus, ShieldCheck, Sparkles, Sun, Trash2, Users, Video } from "lucide-react";
import { ERPMeetingRoomModals } from "../../components/erp/ERPModuleRegistry";
import { fetchApi } from "../../utils/api";
import { getReviewCandidateGroup, getReviewCandidateGroups } from "./adversarialReview";

type MeetingAppointment = {
  id: string;
  title: string;
  roomName: string;
  startsAt: string;
  status: "scheduled" | "live";
  createdBy: number;
  creatorName: string;
  participants: Array<{ id: number; username: string; name: string }>;
};

type VideoMeetingWorkspaceProps = {
  language: "vi" | "en";
  videoMeetingTheme: "light" | "dark";
  setVideoMeetingTheme: (theme: "light" | "dark") => void;
  setShowVideoMeetingModal: (show: boolean) => void;
  meetingRooms: any[];
  setShowAddRoomModal: (show: boolean) => void;
  setRoomToDelete: (room: any) => void;
  setSelectedMeetingRoom: (room: any) => void;
  showAddRoomModal: boolean;
  newRoomData: any;
  setNewRoomData: (data: any) => void;
  handleCreateRoom: (event: React.FormEvent) => void;
  roomToDelete: any;
  handleConfirmDeleteRoom: () => void;
  users: any[];
  currentUser: any;
  records?: any[];
  appointments: MeetingAppointment[];
  setAppointments: React.Dispatch<React.SetStateAction<MeetingAppointment[]>>;
  setSelectedMeetingAppointment: (appointment: MeetingAppointment | null) => void;
};

export default function VideoMeetingWorkspace({
  language,
  videoMeetingTheme,
  setVideoMeetingTheme,
  setShowVideoMeetingModal,
  meetingRooms,
  setShowAddRoomModal,
  setRoomToDelete,
  setSelectedMeetingRoom,
  showAddRoomModal,
  newRoomData,
  setNewRoomData,
  handleCreateRoom,
  roomToDelete,
  handleConfirmDeleteRoom,
  users,
  currentUser,
  records = [],
  appointments,
  setAppointments,
  setSelectedMeetingAppointment,
}: VideoMeetingWorkspaceProps) {
  const [appointmentTitle, setAppointmentTitle] = React.useState("");
  const [appointmentStartsAt, setAppointmentStartsAt] = React.useState("");
  const [appointmentParticipantIds, setAppointmentParticipantIds] = React.useState<number[]>([]);
  const [reviewEnabled, setReviewEnabled] = React.useState(false);
  const [reviewCategory, setReviewCategory] = React.useState("Hình sự");
  const [reviewCaseId, setReviewCaseId] = React.useState("");
  const [reviewObjective, setReviewObjective] = React.useState("");
  const [reviewQuestions, setReviewQuestions] = React.useState("");
  const [reviewGroups, setReviewGroups] = React.useState<string[]>([]);
  const [reviewAssignment, setReviewAssignment] = React.useState<any>(null);
  const [appointmentError, setAppointmentError] = React.useState<string | null>(null);
  const [isSavingAppointment, setIsSavingAppointment] = React.useState(false);

  const handleScheduleAppointment = async (event: React.FormEvent) => {
    event.preventDefault();
    setAppointmentError(null);
    setIsSavingAppointment(true);
    try {
      const response = await fetchApi("/api/meetings/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: appointmentTitle,
          startsAt: new Date(appointmentStartsAt).toISOString(),
          participantIds: appointmentParticipantIds,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error?.message || data.error || "Không thể tạo lịch họp.");
      }
      if (reviewEnabled) {
        const reviewResponse = await fetchApi("/api/meetings/reviews/prepare", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: appointmentTitle,
            category: reviewCategory,
            caseIds: [reviewCaseId],
            primaryUserId: currentUser?.id,
            supportCount: 1,
            selectedGroups: reviewGroups,
            objective: reviewObjective,
            questions: reviewQuestions,
            sourceType: "video_meeting",
            sourceId: data.id,
          }),
        });
        const reviewData = await reviewResponse.json();
        if (!reviewResponse.ok) {
          throw new Error(reviewData.error?.message || reviewData.error || "Không thể tạo phiên phản biện.");
        }
        setReviewAssignment(reviewData);
      }
      setAppointments((current) => [data, ...current.filter((appointment) => appointment.id !== data.id)]);
      setAppointmentTitle("");
      setAppointmentStartsAt("");
      setAppointmentParticipantIds([]);
      setReviewEnabled(false);
      setReviewCaseId("");
      setReviewObjective("");
      setReviewQuestions("");
      setReviewGroups([]);
    } catch (error) {
      setAppointmentError(error instanceof Error ? error.message : "Không thể tạo lịch họp.");
    } finally {
      setIsSavingAppointment(false);
    }
  };

  const handleCancelAppointment = async (appointment: MeetingAppointment) => {
    setAppointmentError(null);
    try {
      const response = await fetchApi(`/api/meetings/appointments/${encodeURIComponent(appointment.id)}/cancel`, {
        method: "POST",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || data.error || "Không thể hủy lịch họp.");
      setAppointments((current) => current.filter((item) => item.id !== appointment.id));
    } catch (error) {
      setAppointmentError(error instanceof Error ? error.message : "Không thể hủy lịch họp.");
    }
  };

  const internalUsers = users.filter((person) =>
    !["customer", "external"].includes(String(person.accountType || person.account_type || "").toLowerCase())
  );
  const candidateGroups = React.useMemo(
    () => getReviewCandidateGroups(internalUsers.map((person) => ({
      id: Number(person.id),
      name: String(person.name || person.username || ""),
      role: String(person.role || ""),
      department: person.department || person.department_name || person.title,
      group: person.group,
    }))),
    [internalUsers],
  );

  return (
<div className={`video-meeting-workspace space-y-6 animate-in fade-in duration-300 p-2 sm:p-4 rounded-3xl transition-colors duration-300 ${
                videoMeetingTheme === "dark" ? "theme-dark bg-slate-950/90 text-slate-100 border border-slate-800" : "theme-light bg-transparent text-slate-900"
              }`}>
                {/* Header Banner */}
                <div className={`rounded-2xl p-6 sm:p-8 border relative overflow-hidden ${
                  videoMeetingTheme === "dark"
                    ? "bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white shadow-xl border-slate-800"
                    : "bg-white text-slate-900 border-slate-200 shadow-sm"
                }`}>
                  <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                    <div className="space-y-2 max-w-2xl">
                      <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-mono font-bold ${
                        videoMeetingTheme === "dark"
                          ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                          : "bg-[#E8F1F1] border-[#B8D5D7] text-[#01434E]"
                      }`}>
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                        LiveKit WebRTC • Kết nối media TLS/SRTP
                      </div>
                      <h2 className={`text-2xl sm:text-3xl font-bold font-serif tracking-tight ${videoMeetingTheme === "dark" ? "text-white" : "text-slate-900"}`}>
                        Trung Tâm Họp Trực Tuyến & Tư Vấn Pháp Lý
                      </h2>
                      <p className={`text-xs sm:text-sm leading-relaxed ${videoMeetingTheme === "dark" ? "text-slate-300" : "text-slate-600"}`}>
                        Kết nối audio/video nhiều người bằng LiveKit và link mời có thời hạn. Ghi hình server và biên bản AI chỉ khả dụng khi được cấu hình riêng.
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row items-center gap-3 shrink-0 w-full md:w-auto">
                      {/* Local Tab Theme Toggle Button [ ☼ ] / [ ☾ ] */}
                      <button
                        type="button"
                        onClick={() => {
                          const next = videoMeetingTheme === "dark" ? "light" : "dark";
                          setVideoMeetingTheme(next);
                          try {
                            localStorage.setItem("video_meeting_theme_mode", next);
                          } catch {}
                        }}
                        className={`px-3.5 py-3 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-md active:scale-95 ${
                          videoMeetingTheme === "dark"
                            ? "bg-slate-800 hover:bg-slate-700 text-amber-300 border-amber-500/30"
                            : "bg-white hover:bg-slate-50 text-slate-700 border-slate-200"
                        }`}
                        title="Chuyển đổi Giao diện Độc lập cho Tab Họp trực tuyến"
                      >
                        {videoMeetingTheme === "dark" ? (
                          <>
                            <Sun size={16} className="text-amber-400" />
                            <span>[ ☼ ] Giao diện Sáng</span>
                          </>
                        ) : (
                          <>
                            <Moon size={16} className="text-indigo-300" />
                            <span className="text-slate-700">[ ☾ ] Giao diện Tối</span>
                          </>
                        )}
                      </button>

                      <button
                        onClick={() => setShowVideoMeetingModal(true)}
                        className="w-full sm:w-auto px-6 py-3.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs uppercase tracking-wider rounded-xl shadow-lg transition-all duration-300 active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Video size={18} />
                        <span className="text-white">Mở Phòng Họp Ngay</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Status Quick Stats */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className={`p-5 rounded-2xl border shadow-sm flex items-center gap-4 transition-colors ${
                    videoMeetingTheme === "dark" ? "bg-slate-900 border-slate-800 text-slate-100" : "bg-white border-slate-200/80 text-slate-800"
                  }`}>
                    <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                      <Video size={24} />
                    </div>
                    <div>
                      <span className={`text-xs font-medium block ${videoMeetingTheme === "dark" ? "text-slate-400" : "text-slate-500"}`}>Trạng thái Camera & Mic</span>
                      <span className={`text-sm font-bold ${videoMeetingTheme === "dark" ? "text-slate-100" : "text-slate-800"}`}>Kiểm tra khi vào phòng</span>
                    </div>
                  </div>

                  <div className={`p-5 rounded-2xl border shadow-sm flex items-center gap-4 transition-colors ${
                    videoMeetingTheme === "dark" ? "bg-slate-900 border-slate-800 text-slate-100" : "bg-white border-slate-200/80 text-slate-800"
                  }`}>
                    <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                      <ShieldCheck size={24} />
                    </div>
                    <div>
                      <span className={`text-xs font-medium block ${videoMeetingTheme === "dark" ? "text-slate-400" : "text-slate-500"}`}>Bảo vệ luồng media</span>
                      <span className={`text-sm font-bold ${videoMeetingTheme === "dark" ? "text-slate-100" : "text-slate-800"}`}>TLS/SRTP qua LiveKit</span>
                    </div>
                  </div>

                  <div className={`p-5 rounded-2xl border shadow-sm flex items-center gap-4 transition-colors ${
                    videoMeetingTheme === "dark" ? "bg-slate-900 border-slate-800 text-slate-100" : "bg-white border-slate-200/80 text-slate-800"
                  }`}>
                    <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                      <Sparkles size={24} />
                    </div>
                    <div>
                      <span className={`text-xs font-medium block ${videoMeetingTheme === "dark" ? "text-slate-400" : "text-slate-500"}`}>Biên bản cuộc họp</span>
                      <span className={`text-sm font-bold ${videoMeetingTheme === "dark" ? "text-slate-100" : "text-slate-800"}`}>Chưa cấu hình</span>
                    </div>
                  </div>

                  <div className={`p-5 rounded-2xl border shadow-sm flex items-center gap-4 transition-colors ${
                    videoMeetingTheme === "dark" ? "bg-slate-900 border-slate-800 text-slate-100" : "bg-white border-slate-200/80 text-slate-800"
                  }`}>
                    <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                      <Users size={24} />
                    </div>
                    <div>
                      <span className={`text-xs font-medium block ${videoMeetingTheme === "dark" ? "text-slate-400" : "text-slate-500"}`}>Phòng họp chờ</span>
                      <span className={`text-sm font-bold ${videoMeetingTheme === "dark" ? "text-slate-100" : "text-slate-800"}`}>{meetingRooms.length} Phòng khả dụng</span>
                    </div>
                  </div>
                </div>

                <section className={`rounded-2xl border p-5 sm:p-6 space-y-5 ${
                  videoMeetingTheme === "dark" ? "bg-slate-900 border-slate-800 text-slate-100" : "bg-white border-slate-200 text-slate-800"
                }`} aria-labelledby="meeting-appointments-heading">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-800 flex items-center justify-center shrink-0">
                      <CalendarClock size={20} />
                    </div>
                    <div>
                      <h3 id="meeting-appointments-heading" className="font-serif font-bold text-lg">Lên lịch cuộc họp</h3>
                      <p className={`text-sm mt-1 ${videoMeetingTheme === "dark" ? "text-slate-400" : "text-slate-600"}`}>
                        Người được mời nhận thông báo khi đến giờ; phòng họp không tự bật camera hoặc micro.
                      </p>
                    </div>
                  </div>

                  <form onSubmit={handleScheduleAppointment} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-3">
                      <div>
                        <label htmlFor="meeting-appointment-title" className="block text-sm font-semibold mb-1.5">Tên cuộc họp</label>
                        <input
                          id="meeting-appointment-title"
                          required
                          maxLength={150}
                          value={appointmentTitle}
                          onChange={(event) => setAppointmentTitle(event.target.value)}
                          placeholder="Ví dụ: Tư vấn hồ sơ tranh chấp hợp đồng"
                          className={`w-full rounded-lg border px-3 py-2.5 text-sm ${
                            videoMeetingTheme === "dark" ? "bg-slate-950 border-slate-700 text-white" : "bg-white border-slate-300 text-slate-900"
                          }`}
                        />
                      </div>
                      <div>
                        <label htmlFor="meeting-appointment-time" className="block text-sm font-semibold mb-1.5">Ngày và giờ bắt đầu</label>
                        <input
                          id="meeting-appointment-time"
                          type="datetime-local"
                          required
                          value={appointmentStartsAt}
                          onChange={(event) => setAppointmentStartsAt(event.target.value)}
                          min={(() => {
                            const minDate = new Date(Date.now() + 60_000);
                            minDate.setMinutes(minDate.getMinutes() - minDate.getTimezoneOffset());
                            return minDate.toISOString().slice(0, 16);
                          })()}
                          className={`w-full rounded-lg border px-3 py-2.5 text-sm ${
                            videoMeetingTheme === "dark" ? "bg-slate-950 border-slate-700 text-white" : "bg-white border-slate-300 text-slate-900"
                          }`}
                        />
                      </div>
                    </div>
                    <fieldset className={`rounded-lg border p-3 ${videoMeetingTheme === "dark" ? "border-slate-700" : "border-slate-200"}`}>
                      <legend className="px-1 text-sm font-semibold">Mời nhân sự tham dự</legend>
                      <div className="max-h-36 overflow-y-auto space-y-2">
                        {internalUsers.map((person) => {
                          const id = Number(person.id);
                          const label = String(person.name || person.username || `Nhân sự ${id}`);
                          return (
                            <label key={id} className="flex items-center gap-2 text-sm cursor-pointer">
                              <input
                                type="checkbox"
                                checked={appointmentParticipantIds.includes(id)}
                                onChange={(event) => setAppointmentParticipantIds((current) =>
                                  event.target.checked ? [...new Set([...current, id])] : current.filter((item) => item !== id)
                                )}
                                className="accent-teal-700"
                              />
                              <span>{label}</span>
                            </label>
                          );
                        })}
                        {internalUsers.length === 0 && (
                          <p className="text-sm text-slate-500">Không có danh sách nhân sự để mời; bạn vẫn có thể tạo lịch cho mình.</p>
                        )}
                      </div>
                    </fieldset>
                    <fieldset className={`md:col-span-2 rounded-lg border p-3 space-y-3 ${videoMeetingTheme === "dark" ? "border-slate-700" : "border-slate-200"}`}>
                      <legend className="px-1 text-sm font-semibold">Phản biện ngẫu nhiên</legend>
                      <label className="flex items-center gap-2 text-sm cursor-pointer">
                        <input
                          type="checkbox"
                          checked={reviewEnabled}
                          onChange={(event) => setReviewEnabled(event.target.checked)}
                          className="accent-amber-600"
                        />
                        <span>Tạo phiên phản biện cho cuộc họp này (cần xác nhận)</span>
                      </label>
                      {reviewEnabled && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <fieldset className={`md:col-span-2 rounded-lg border p-3 ${videoMeetingTheme === "dark" ? "border-slate-700" : "border-amber-200"}`}>
                            <legend className="px-1 text-xs font-semibold">Nhóm nhân sự được quay ngẫu nhiên</legend>
                            <div className="flex flex-wrap gap-3">
                              <label className="flex items-center gap-2 text-sm">
                                <input
                                  type="checkbox"
                                  checked={reviewGroups.length === 0}
                                  onChange={() => setReviewGroups([])}
                                  className="accent-amber-600"
                                />
                                Tất cả nhóm
                              </label>
                              {candidateGroups.map((group) => (
                                <label key={group} className="flex items-center gap-2 text-sm">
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
                            <p className="mt-1 text-xs text-slate-500">Chọn một, một số hoặc để trống để quay trên tất cả nhóm còn lại.</p>
                          </fieldset>
                          <label className="text-sm">
                            <span className="block font-medium mb-1">Lĩnh vực</span>
                            <select
                              value={reviewCategory}
                              onChange={(event) => setReviewCategory(event.target.value)}
                              className={`w-full rounded-lg border px-3 py-2 ${videoMeetingTheme === "dark" ? "bg-slate-950 border-slate-700" : "bg-white border-slate-300"}`}
                            >
                              {["Doanh nghiệp & Đầu tư", "Dân sự", "Hành chính", "Hình sự", "Hôn nhân & Gia đình", "Khác", "Kinh doanh & Thương mại", "Lao động", "Tư vấn pháp luật", "Đất đai & Bất động sản"].map((category) => <option key={category}>{category}</option>)}
                            </select>
                          </label>
                          <label className="text-sm">
                            <span className="block font-medium mb-1">Mã hồ sơ / ID hồ sơ</span>
                            <input
                              required={reviewEnabled}
                              value={reviewCaseId}
                              onChange={(event) => setReviewCaseId(event.target.value)}
                              placeholder="Nhập mã hoặc ID hồ sơ"
                              className={`w-full rounded-lg border px-3 py-2 ${videoMeetingTheme === "dark" ? "bg-slate-950 border-slate-700" : "bg-white border-slate-300"}`}
                            />
                          </label>
                          <label className="text-sm md:col-span-2">
                            <span className="block font-medium mb-1">Mục tiêu phản biện</span>
                            <textarea value={reviewObjective} onChange={(event) => setReviewObjective(event.target.value)} rows={2} className={`w-full rounded-lg border px-3 py-2 ${videoMeetingTheme === "dark" ? "bg-slate-950 border-slate-700" : "bg-white border-slate-300"}`} />
                          </label>
                          <label className="text-sm md:col-span-2">
                            <span className="block font-medium mb-1">Câu hỏi trọng tâm</span>
                            <textarea value={reviewQuestions} onChange={(event) => setReviewQuestions(event.target.value)} rows={2} className={`w-full rounded-lg border px-3 py-2 ${videoMeetingTheme === "dark" ? "bg-slate-950 border-slate-700" : "bg-white border-slate-300"}`} />
                          </label>
                          {reviewAssignment && (
                            <div className="md:col-span-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-950" role="status">
                              <p className="font-semibold">Đã quay ngẫu nhiên cặp phản biện</p>
                              <p className="mt-1">
                                Người phụ trách: <strong>{currentUser?.name || currentUser?.username || "—"}</strong>
                                {" · "}
                                Phản biện chính: <strong>{reviewAssignment.leadReviewer?.name || "—"}</strong>
                                {" · Nhóm: "}
                                {getReviewCandidateGroup(reviewAssignment.leadReviewer || {})}
                              </p>
                              <p className="mt-1">
                                Vai: {reviewAssignment.roles?.caseSide} ↔ {reviewAssignment.roles?.opposingSide}
                              </p>
                              {reviewAssignment.supportReviewers?.length > 0 && (
                                <p className="mt-1">Hỗ trợ: {reviewAssignment.supportReviewers.map((reviewer: any) => reviewer.name).join(", ")}</p>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </fieldset>
                    <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3">
                      <p className={`text-xs ${videoMeetingTheme === "dark" ? "text-slate-400" : "text-slate-500"}`}>
                        Bạn sẽ tự động được thêm vào danh sách tham dự.
                      </p>
                      <button
                        type="submit"
                        disabled={isSavingAppointment || !appointmentStartsAt}
                        className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-900 disabled:opacity-50"
                      >
                        <Plus size={16} />
                        {isSavingAppointment ? "Đang lưu…" : "Tạo lịch họp"}
                      </button>
                    </div>
                    {appointmentError && (
                      <p className="md:col-span-2 text-sm text-red-700" role="alert">{appointmentError}</p>
                    )}
                  </form>

                  <div className={`border-t pt-4 space-y-3 ${videoMeetingTheme === "dark" ? "border-slate-800" : "border-slate-200"}`}>
                    <h4 className="font-semibold">Lịch họp sắp tới</h4>
                    {appointments.length === 0 ? (
                      <p className={`py-5 text-center text-sm ${videoMeetingTheme === "dark" ? "text-slate-400" : "text-slate-500"}`}>
                        Chưa có cuộc họp nào được lên lịch.
                      </p>
                    ) : appointments.map((appointment) => {
                      const canCancel = appointment.status === "scheduled"
                        && (Number(appointment.createdBy) === Number(currentUser?.id)
                          || ["admin", "director"].includes(String(currentUser?.role || "").toLowerCase()));
                      return (
                        <article key={appointment.id} className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border p-3 ${
                          videoMeetingTheme === "dark" ? "border-slate-700 bg-slate-950/50" : "border-slate-200 bg-slate-50"
                        }`}>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h5 className="font-semibold text-sm">{appointment.title}</h5>
                              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                                appointment.status === "live" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"
                              }`}>
                                {appointment.status === "live" ? "Đang diễn ra" : "Đã lên lịch"}
                              </span>
                            </div>
                            <p className={`mt-1 flex items-center gap-1.5 text-xs ${videoMeetingTheme === "dark" ? "text-slate-400" : "text-slate-600"}`}>
                              <Clock size={14} />
                              {new Date(appointment.startsAt).toLocaleString(language === "vi" ? "vi-VN" : "en-US")}
                              <span aria-hidden="true">·</span>
                              {appointment.participants.length} người tham dự
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            {appointment.status === "live" ? (
                              <button
                                type="button"
                                onClick={() => setSelectedMeetingAppointment(appointment)}
                                className="rounded-lg bg-teal-800 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-900"
                              >
                                Tham gia
                              </button>
                            ) : (
                              <span className="text-xs text-slate-500">Phòng mở khi đến giờ</span>
                            )}
                            {canCancel && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (window.confirm(`Hủy cuộc họp “${appointment.title}”?`)) {
                                    void handleCancelAppointment(appointment);
                                  }
                                }}
                                className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-white"
                              >
                                Hủy lịch
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>

                {/* Pre-configured Live Rooms */}
                <div className={`rounded-2xl border p-6 shadow-sm space-y-4 transition-colors ${
                  videoMeetingTheme === "dark" ? "bg-slate-900 border-slate-800 text-slate-100" : "bg-white border-slate-200/80 text-slate-800"
                }`}>
                  <div className={`flex items-center justify-between border-b pb-4 ${
                    videoMeetingTheme === "dark" ? "border-slate-800" : "border-slate-100"
                  }`}>
                    <div>
                      <h3 className={`font-serif font-bold text-lg ${videoMeetingTheme === "dark" ? "text-slate-100" : "text-slate-800"}`}>Danh sách Phòng Họp Đang Khả Dụng</h3>
                      <p className={`text-xs mt-0.5 ${videoMeetingTheme === "dark" ? "text-slate-400" : "text-slate-500"}`}>Chọn phòng họp tương ứng để kích hoạt cuộc gọi truyền hình trực tiếp, hoặc thêm/xóa phòng họp</p>
                    </div>
                    <button
                      onClick={() => setShowAddRoomModal(true)}
                      className="px-4 py-2 bg-indigo-50 text-indigo-600 hover:bg-indigo-100 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <Plus size={16} />
                      <span>Tạo Phòng Mới</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {meetingRooms.length === 0 ? (
                      <div className="col-span-3 py-12 text-center text-slate-400 font-medium">
                        Chưa có phòng họp nào. Vui lòng nhấn "Tạo Phòng Mới" để khởi tạo.
                      </div>
                    ) : (
                      meetingRooms.map((room) => (
                        <div key={room.id} className={`p-5 rounded-xl border transition-all space-y-4 flex flex-col justify-between ${
                          videoMeetingTheme === "dark"
                            ? "bg-slate-950/80 border-slate-800 hover:border-indigo-500/50 text-slate-100"
                            : "bg-slate-50/50 border-slate-200 hover:border-indigo-300 text-slate-800"
                        }`}>
                          <div className="space-y-2">
                            <div className="flex items-center justify-between">
                              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${room.statusClass || 'bg-indigo-100 text-indigo-700'}`}>
                                {room.status || '🟢 Đang mở'}
                              </span>
                              
                              <div className="flex items-center gap-2">
                                <span className="text-[11px] font-mono text-slate-400">{room.code}</span>
                                <button
                                  type="button"
                                  onClick={() => setRoomToDelete(room)}
                                  className="p-1 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                                  title="Xóa phòng họp này"
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                            </div>
                            <h4 className={`font-bold text-sm ${videoMeetingTheme === "dark" ? "text-slate-100" : "text-slate-800"}`}>{room.title}</h4>
                            <p className={`text-xs leading-relaxed ${videoMeetingTheme === "dark" ? "text-slate-400" : "text-slate-500"}`}>{room.desc}</p>
                          </div>
                          
                          <button
                            onClick={() => {
                              setSelectedMeetingRoom(room);
                              setShowVideoMeetingModal(true);
                            }}
                            className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-lg transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                          >
                            <Video size={15} />
                            <span>Vào Phòng Họp</span>
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <ERPMeetingRoomModals
                  showAddRoomModal={showAddRoomModal}
                  newRoomData={newRoomData}
                  setNewRoomData={setNewRoomData}
                  language={language}
                  handleCreateRoom={handleCreateRoom}
                  roomToDelete={roomToDelete}
                  onCloseAddRoom={() => setShowAddRoomModal(false)}
                  onCloseDeleteRoom={() => setRoomToDelete(null)}
                  onConfirmDeleteRoom={handleConfirmDeleteRoom}
                />
              </div>
  );
}
