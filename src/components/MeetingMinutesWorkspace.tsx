import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  ShieldCheck,
  Upload,
  Volume2,
} from "lucide-react";
import { fetchApi } from "../utils/api";
import { createMeetingMinutesDocx } from "../utils/meetingMinutesDocx";

interface CaseRecord {
  id: string;
  systemId?: string;
  title?: string;
  caseName?: string;
  name?: string;
  code?: string;
}

interface MeetingMinute {
  id: string;
  title: string;
  sourceFilename: string;
  createdAt: string;
  createdBy: string;
}

interface MeetingMinuteDetail extends MeetingMinute {
  content: string;
}

interface MinutesPage {
  data: MeetingMinute[];
  pagination: {
    limit: number;
    offset: number;
    totalItems: number;
    hasNextPage: boolean;
  };
  permissions: {
    canImport: boolean;
  };
}

const PAGE_SIZE = 20;
const MAX_FILE_BYTES = 1024 * 1024;
const MAX_AUDIO_BYTES = 25 * 1024 * 1024;
const MAX_SPEECH_CHUNK_LENGTH = 6000;
const MEETILY_RELEASES_URL = "https://github.com/Zackriya-Solutions/meeting-minutes/releases/latest";

async function readJson(response: Response): Promise<any> {
  try {
    return await response.json();
  } catch {
    throw new Error("Máy chủ trả về dữ liệu không hợp lệ.");
  }
}

function getErrorMessage(payload: any, fallback: string): string {
  if (typeof payload?.error === "string") return payload.error;
  if (typeof payload?.error?.message === "string") return payload.error.message;
  return fallback;
}

function formatSubtitleTimestamp(seconds: number, separator: string): string {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const secs = safeSeconds % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}${separator}${String(secs).padStart(2, "0")}`;
}

function parseSubtitleTimestamp(value: string): number {
  const match = value.match(/^(\d{1,2}):(\d{2})(?:[:.](\d{2}))?$/);
  if (!match) return 0;
  const [, hour, minute, second = "0"] = match;
  return Number(hour) * 3600 + Number(minute) * 60 + Number(second);
}

function buildSubtitleFile(content: string, format: "srt" | "vtt"): string {
  const lines = content.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  const cues: Array<{ start: number; end: number; text: string }> = [];
  lines.forEach((line, index) => {
    const timestampMatch = line.match(/(?:^|\s)(\d{1,2}:\d{2}(?:[:.]\d{2})?)\s*(?:-|–|to)?\s*(\d{1,2}:\d{2}(?:[:.]\d{2})?)?/i);
    const start = timestampMatch ? parseSubtitleTimestamp(timestampMatch[1]) : index * 4;
    const end = timestampMatch?.[2] ? parseSubtitleTimestamp(timestampMatch[2]) : start + 4;
    const text = line.replace(timestampMatch?.[0] || "", "").replace(/^[-–]\s*/, "").trim() || line;
    cues.push({ start: Math.max(0, start), end: Math.max(start + 1, end), text });
  });
  if (!cues.length) return format === "vtt" ? "WEBVTT\n\n" : "";
  if (format === "vtt") {
    return `WEBVTT\n\n${cues.map((cue) => `${formatSubtitleTimestamp(cue.start, ".")}000 --> ${formatSubtitleTimestamp(cue.end, ".")}000\n${cue.text}`).join("\n\n")}\n`;
  }
  return cues.map((cue, index) => `${index + 1}\n${formatSubtitleTimestamp(cue.start, ",")}000 --> ${formatSubtitleTimestamp(cue.end, ",")}000\n${cue.text}`).join("\n\n") + "\n";
}

function splitSpeechText(text: string): string[] {
  const chunks: string[] = [];
  let remaining = text.trim();
  while (remaining.length > MAX_SPEECH_CHUNK_LENGTH) {
    const limit = MAX_SPEECH_CHUNK_LENGTH;
    const boundary = Math.max(
      remaining.lastIndexOf("\n", limit - 1),
      remaining.lastIndexOf(". ", limit - 1),
      remaining.lastIndexOf("? ", limit - 1),
      remaining.lastIndexOf("! ", limit - 1),
    );
    const splitAt = boundary > limit * 0.6
      ? boundary + 1
      : Math.max(remaining.lastIndexOf(" ", limit), Math.floor(limit * 0.6));
    chunks.push(remaining.slice(0, splitAt).trim());
    remaining = remaining.slice(splitAt).trim();
  }
  if (remaining) chunks.push(remaining);
  return chunks;
}

export default function MeetingMinutesWorkspace() {
  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [selectedCaseId, setSelectedCaseId] = useState("");
  const [caseLoadError, setCaseLoadError] = useState("");
  const [minutesPage, setMinutesPage] = useState<MinutesPage | null>(null);
  const [minutesOffset, setMinutesOffset] = useState(0);
  const [minutesLoading, setMinutesLoading] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedMinute, setSelectedMinute] = useState<MeetingMinuteDetail | null>(null);
  const [title, setTitle] = useState("");
  const [sourceFilename, setSourceFilename] = useState("");
  const [content, setContent] = useState("");
  const [draftCaseId, setDraftCaseId] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [hotwords, setHotwords] = useState("");
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isGeneratingSpeech, setIsGeneratingSpeech] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const speechAudioRef = useRef<HTMLAudioElement | null>(null);
  const speechObjectUrlRef = useRef<string | null>(null);
  const speechRequestRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let cancelled = false;
    const loadCases = async () => {
      setCaseLoadError("");
      try {
        const response = await fetchApi("/api/erp-records/all");
        const payload = await readJson(response);
        if (!response.ok || !Array.isArray(payload?.data)) {
          throw new Error(getErrorMessage(payload, "Không thể tải danh sách hồ sơ được phép truy cập."));
        }
        if (cancelled) return;
        const accessibleCases = payload.data.filter(
          (record: CaseRecord) => typeof record?.id === "string" && record.id.trim().length > 0,
        );
        setCases(accessibleCases);
        setSelectedCaseId((current) => current || accessibleCases[0]?.id || "");
      } catch (error) {
        if (!cancelled) {
          setCaseLoadError(error instanceof Error ? error.message : "Không thể tải danh sách hồ sơ.");
        }
      }
    };
    void loadCases();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedCaseId) {
      setMinutesPage(null);
      setSelectedMinute(null);
      return;
    }
    let cancelled = false;
    const loadMinutes = async () => {
      setMinutesLoading(true);
      setErrorMessage("");
      setMinutesPage(null);
      setSelectedMinute(null);
      try {
        const query = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(minutesOffset) });
        const response = await fetchApi(
          `/api/meetings/cases/${encodeURIComponent(selectedCaseId)}/minutes?${query}`,
        );
        const payload = await readJson(response);
        if (!response.ok || !Array.isArray(payload?.data) || !payload?.pagination) {
          throw new Error(getErrorMessage(payload, "Không thể tải danh sách biên bản."));
        }
        if (!cancelled) setMinutesPage(payload as MinutesPage);
      } catch (error) {
        if (!cancelled) {
          setMinutesPage(null);
          setErrorMessage(error instanceof Error ? error.message : "Không thể tải danh sách biên bản.");
        }
      } finally {
        if (!cancelled) setMinutesLoading(false);
      }
    };
    void loadMinutes();
    return () => {
      cancelled = true;
    };
  }, [selectedCaseId, minutesOffset, refreshKey]);

  useEffect(() => {
    setIsSpeaking(false);
    setIsGeneratingSpeech(false);
    return () => {
      speechRequestRef.current?.abort();
      speechAudioRef.current?.pause();
      speechAudioRef.current = null;
      if (speechObjectUrlRef.current) URL.revokeObjectURL(speechObjectUrlRef.current);
      speechObjectUrlRef.current = null;
    };
  }, [selectedCaseId, selectedMinute?.id]);

  const handleFileSelection = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    setErrorMessage("");
    setSuccessMessage("");
    setContent("");
    setSourceFilename("");
    setTitle("");
    setDraftCaseId("");
    setAudioFile(null);
    if (audioInputRef.current) audioInputRef.current.value = "";

    if (!/\.(?:txt|md)$/i.test(file.name)) {
      setErrorMessage("Chỉ nhận tệp biên bản .txt hoặc .md; không tải tệp âm thanh lên.");
      event.currentTarget.value = "";
      return;
    }
    if (file.size === 0 || file.size > MAX_FILE_BYTES) {
      setErrorMessage("Tệp phải có nội dung và không vượt quá 1 MiB.");
      event.currentTarget.value = "";
      return;
    }

    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      if (!text.trim() || text.includes("\u0000")) {
        throw new Error("Tệp không chứa văn bản UTF-8 hợp lệ.");
      }
      setSourceFilename(file.name);
      setTitle(file.name.replace(/\.(?:txt|md)$/i, "").slice(0, 150));
      setContent(text);
      setDraftCaseId(selectedCaseId);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Không thể đọc tệp văn bản UTF-8.");
      event.currentTarget.value = "";
    }
  };

  const handleAudioSelection = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0] || null;
    setErrorMessage("");
    setSuccessMessage("");
    setAudioFile(null);
    if (!file) return;
    if (file.size === 0 || file.size > MAX_AUDIO_BYTES) {
      setErrorMessage("Tệp âm thanh phải có nội dung và không vượt quá 25 MiB.");
      event.currentTarget.value = "";
      return;
    }
    if (!/\.(?:avi|flac|m4a|mkv|mov|mp3|mp4|ogg|opus|wav|webm)$/i.test(file.name)) {
      setErrorMessage("Chọn tệp WAV, MP3, M4A, MP4, WebM, OGG, OPUS, FLAC, MOV, MKV hoặc AVI.");
      event.currentTarget.value = "";
      return;
    }
    setAudioFile(file);
    setContent("");
    setSourceFilename("");
    setTitle("");
    setDraftCaseId("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleTranscribeAudio = async () => {
    if (!selectedCaseId || !audioFile || isTranscribing) return;
    const transcribingCaseId = selectedCaseId;
    setErrorMessage("");
    setSuccessMessage("");
    setIsTranscribing(true);
    try {
      const formData = new FormData();
      formData.append("audio", audioFile);
      if (hotwords.trim()) formData.append("hotwords", hotwords.trim().slice(0, 500));
      const response = await fetchApi(
        `/api/meetings/cases/${encodeURIComponent(transcribingCaseId)}/transcribe`,
        { method: "POST", body: formData },
      );
      const payload = await readJson(response);
      if (!response.ok || typeof payload?.transcript !== "string" || !payload.transcript.trim()) {
        throw new Error(getErrorMessage(payload, "Không thể phiên âm tệp."));
      }
      const basename = audioFile.name
        .replace(/\.[^.]+$/, "")
        .replace(/[\\/]/g, "_")
        .slice(0, 240) || "ban-phien-am";
      setSourceFilename(`${basename}.txt`);
      setTitle(basename.slice(0, 150));
      setContent(payload.transcript);
      setDraftCaseId(transcribingCaseId);
      setSuccessMessage("Đã phiên âm. Hãy xem lại nội dung và bấm Lưu vào hồ sơ khi sẵn sàng.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Không thể phiên âm tệp.");
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleImport = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedCaseId || draftCaseId !== selectedCaseId || !sourceFilename || !content || isSaving) return;
    setErrorMessage("");
    setSuccessMessage("");
    setIsSaving(true);
    try {
      const response = await fetchApi(
        `/api/meetings/cases/${encodeURIComponent(selectedCaseId)}/minutes`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title, sourceFilename, content }),
        },
      );
      const payload = await readJson(response);
      if (!response.ok) throw new Error(getErrorMessage(payload, "Không thể lưu biên bản."));
      setTitle("");
      setSourceFilename("");
      setContent("");
      setDraftCaseId("");
      setAudioFile(null);
      if (audioInputRef.current) audioInputRef.current.value = "";
      if (fileInputRef.current) fileInputRef.current.value = "";
      setMinutesOffset(0);
      setSuccessMessage("Biên bản đã được lưu vào hồ sơ đã chọn.");
      setRefreshKey((current) => current + 1);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Không thể lưu biên bản.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleOpenMinute = async (minute: MeetingMinute) => {
    if (selectedMinute?.id === minute.id) {
      setSelectedMinute(null);
      return;
    }
    setErrorMessage("");
    try {
      const response = await fetchApi(
        `/api/meetings/cases/${encodeURIComponent(selectedCaseId)}/minutes/${encodeURIComponent(minute.id)}`,
      );
      const payload = await readJson(response);
      if (!response.ok || typeof payload?.content !== "string") {
        throw new Error(getErrorMessage(payload, "Không thể mở biên bản."));
      }
      setSelectedMinute(payload as MeetingMinuteDetail);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Không thể mở biên bản.");
    }
  };

  const handleDownloadMinute = async (format: "txt" | "srt" | "vtt" | "docx" = "txt") => {
    if (!selectedMinute) return;
    const basename = selectedMinute.sourceFilename.replace(/\.(txt|md)$/i, "") || "ban-phien-am";
    if (format === "docx") {
      const blob = await createMeetingMinutesDocx({
        title: selectedMinute.title,
        sourceFilename: selectedMinute.sourceFilename,
        createdAt: selectedMinute.createdAt,
        content: selectedMinute.content,
      });
      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = `${basename}.docx`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 0);
      return;
    }
    const text = format === "txt"
      ? selectedMinute.content
      : buildSubtitleFile(selectedMinute.content, format);
    const mimeType = format === "txt" ? "text/plain;charset=utf-8" : `application/${format === "vtt" ? "vtt" : "x-subrip"};charset=utf-8`;
    const downloadUrl = URL.createObjectURL(new Blob([text], { type: mimeType }));
    const link = document.createElement("a");
    link.href = downloadUrl;
    link.download = `${basename}.${format}`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 0);
  };

  const handleSpeakMinute = () => {
    if (speechAudioRef.current || speechRequestRef.current) {
      speechRequestRef.current?.abort();
      speechRequestRef.current = null;
      speechAudioRef.current?.pause();
      speechAudioRef.current = null;
      if (speechObjectUrlRef.current) URL.revokeObjectURL(speechObjectUrlRef.current);
      speechObjectUrlRef.current = null;
      setIsSpeaking(false);
      setIsGeneratingSpeech(false);
      return;
    }
    if (!selectedMinute || !selectedCaseId) return;

    const controller = new AbortController();
    speechRequestRef.current = controller;
    setErrorMessage("");
    const chunks = splitSpeechText(selectedMinute.content);
    const playChunk = async (index: number) => {
      if (controller.signal.aborted) return;
      setIsGeneratingSpeech(true);
      try {
        const response = await fetchApi(
          `/api/meetings/cases/${encodeURIComponent(selectedCaseId)}/speech`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: chunks[index] }),
            signal: controller.signal,
          },
        );
        if (!response.ok) {
          const payload = await readJson(response);
          throw new Error(getErrorMessage(payload, "Không thể tạo giọng đọc."));
        }
        const objectUrl = URL.createObjectURL(await response.blob());
        if (controller.signal.aborted) {
          URL.revokeObjectURL(objectUrl);
          return;
        }
        const audio = new Audio(objectUrl);
        speechObjectUrlRef.current = objectUrl;
        speechAudioRef.current = audio;
        audio.onended = () => {
          audio.pause();
          speechAudioRef.current = null;
          if (speechObjectUrlRef.current) URL.revokeObjectURL(speechObjectUrlRef.current);
          speechObjectUrlRef.current = null;
          if (index + 1 < chunks.length) {
            void playChunk(index + 1);
          } else {
            speechRequestRef.current = null;
            setIsSpeaking(false);
          }
        };
        audio.onerror = () => {
          setErrorMessage("Không thể phát tệp giọng đọc.");
          controller.abort();
          speechAudioRef.current = null;
          speechRequestRef.current = null;
          setIsSpeaking(false);
          if (speechObjectUrlRef.current) URL.revokeObjectURL(speechObjectUrlRef.current);
          speechObjectUrlRef.current = null;
        };
        await audio.play();
        setIsSpeaking(true);
      } catch (error) {
        if (!controller.signal.aborted) {
          setErrorMessage(error instanceof Error ? error.message : "Không thể tạo giọng đọc.");
          speechAudioRef.current = null;
          speechRequestRef.current = null;
          setIsSpeaking(false);
          if (speechObjectUrlRef.current) URL.revokeObjectURL(speechObjectUrlRef.current);
          speechObjectUrlRef.current = null;
        }
      } finally {
        setIsGeneratingSpeech(false);
      }
    };
    void playChunk(0);
  };

  const currentPage = minutesPage
    ? Math.floor(minutesPage.pagination.offset / minutesPage.pagination.limit) + 1
    : 1;
  const totalPages = minutesPage
    ? Math.max(1, Math.ceil(minutesPage.pagination.totalItems / minutesPage.pagination.limit))
    : 1;
  const canImportMinutes = Boolean(minutesPage?.permissions.canImport);
  const contentByteLength = new Blob([content]).size;

  return (
    <section className="space-y-5" aria-labelledby="meetily-companion-title">
      <header className="flex flex-col gap-3 border-b border-[#15233d] pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 id="meetily-companion-title" className="text-sm font-black uppercase tracking-widest text-white">
            Meetily · Biên bản họp
          </h2>
          <p className="mt-1 text-xs leading-5 text-slate-400">
            Có thể nhập biên bản văn bản hoặc tải bản ghi đã được phép xử lý để phiên âm bằng VibeVoice.
            Hệ thống không tự truy cập micro hay ghi âm cuộc họp.
          </p>
        </div>
        <a
          href={MEETILY_RELEASES_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex shrink-0 items-center gap-2 self-start rounded-lg border border-[#35445f] px-3 py-2 text-xs font-bold text-slate-200 transition hover:border-[#e2b13c] hover:text-white"
        >
          Tải Meetily Desktop
          <ExternalLink size={14} aria-hidden="true" />
        </a>
      </header>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(16rem,0.8fr)_minmax(0,1.2fr)]">
        <aside className="space-y-4 rounded-xl border border-[#15233d] bg-slate-950 p-4">
          <div className="flex items-start gap-3">
            <ShieldCheck size={18} className="mt-0.5 shrink-0 text-emerald-400" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-bold text-white">Quy trình riêng tư</h3>
              <ol className="mt-2 list-inside list-decimal space-y-2 text-xs leading-5 text-slate-400">
                <li>Ghi âm bằng công cụ họp đã được cho phép; ứng dụng này không tự bật micro hoặc ghi âm.</li>
                <li>Tải tệp âm thanh để gửi tới VibeVoice ASR đã cấu hình, hoặc nhập biên bản .txt/.md.</li>
                <li>Xem lại bản phiên âm rồi chủ động lưu vào hồ sơ được cấp quyền.</li>
              </ol>
              <p className="mt-3 text-xs leading-5 text-slate-500">
                Tệp âm thanh không được lưu vào hệ thống. Nội dung âm thanh/văn bản được gửi tới máy chủ VibeVoice
                do đơn vị triển khai cấu hình; kiểm tra chính sách dữ liệu trước khi xử lý hồ sơ mật.
              </p>
            </div>
          </div>

          {selectedCaseId && minutesPage && !canImportMinutes && (
            <p role="status" className="border-t border-[#15233d] pt-4 text-xs leading-5 text-slate-400">
              Tài khoản này chỉ được xem biên bản; cần quyền chỉnh sửa hồ sơ để nhập tệp.
            </p>
          )}
          <form onSubmit={handleImport} className="space-y-3 border-t border-[#15233d] pt-4">
            <section className="space-y-3 border-b border-[#15233d] pb-4" aria-labelledby="meeting-audio-transcription">
              <h3 id="meeting-audio-transcription" className="flex items-center gap-2 text-sm font-bold text-white">
                <FileText size={15} aria-hidden="true" />
                Phiên âm bằng VibeVoice
              </h3>
              <p className="text-[11px] leading-5 text-slate-400">
                Chỉ gửi bản ghi đã được phép xử lý tới máy chủ VibeVoice được cấu hình. Tệp âm thanh chỉ dùng để phiên âm,
                không được lưu; bạn có thể xem lại bản chép lời trước khi lưu vào hồ sơ.
              </p>
              <input
                ref={audioInputRef}
                id="meeting-audio-file"
                type="file"
                accept=".avi,.flac,.m4a,.mkv,.mov,.mp3,.mp4,.ogg,.opus,.wav,.webm,audio/*,video/*"
                onChange={handleAudioSelection}
                disabled={!canImportMinutes || isTranscribing || isSaving}
                className="block w-full cursor-pointer rounded-lg border border-[#35445f] bg-[#0a1224] text-xs text-slate-300 file:mr-3 file:border-0 file:bg-slate-800 file:px-3 file:py-2.5 file:font-semibold file:text-slate-100 hover:file:bg-slate-700"
              />
              {audioFile && (
                <p className="break-all text-xs text-slate-500">
                  Tệp đã chọn: {audioFile.name} · {(audioFile.size / (1024 * 1024)).toFixed(1)} MiB
                </p>
              )}
              <div>
                <label htmlFor="meeting-audio-hotwords" className="mb-1.5 block text-xs font-semibold text-slate-300">
                  Tên riêng hoặc thuật ngữ pháp lý (không bắt buộc)
                </label>
                <input
                  id="meeting-audio-hotwords"
                  value={hotwords}
                  maxLength={500}
                  onChange={(event) => setHotwords(event.currentTarget.value)}
                  disabled={!canImportMinutes || isTranscribing}
                  placeholder="Ví dụ: tên các bên, mã hồ sơ"
                  className="w-full rounded-lg border border-[#35445f] bg-[#0a1224] px-3 py-2.5 text-sm text-white outline-none focus:border-[#e2b13c]"
                />
              </div>
              <button
                type="button"
                onClick={() => void handleTranscribeAudio()}
                disabled={!canImportMinutes || isTranscribing || isSaving || !audioFile || !selectedCaseId}
                className="inline-flex items-center gap-2 rounded-lg border border-[#e2b13c] px-3 py-2.5 text-xs font-black text-[#e2b13c] transition hover:bg-[#e2b13c]/10 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FileText size={14} aria-hidden="true" />
                {isTranscribing ? "ĐANG PHIÊN ÂM..." : "PHIÊN ÂM TỆP"}
              </button>
            </section>
            <h3 className="flex items-center gap-2 text-sm font-bold text-white">
              <Upload size={15} aria-hidden="true" />
              Nhập biên bản vào hồ sơ
            </h3>
            <div>
              <label htmlFor="meeting-minutes-case" className="mb-1.5 block text-xs font-semibold text-slate-300">
                Hồ sơ vụ việc
              </label>
              <select
                id="meeting-minutes-case"
                value={selectedCaseId}
                onChange={(event) => {
                  setSelectedCaseId(event.currentTarget.value);
                  setMinutesOffset(0);
                  setSuccessMessage("");
                }}
                disabled={cases.length === 0 || isTranscribing || isSaving}
                className="w-full rounded-lg border border-[#35445f] bg-[#0a1224] px-3 py-2.5 text-sm text-white outline-none focus:border-[#e2b13c] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {cases.length === 0 && <option value="">Không có hồ sơ được phép truy cập</option>}
                {cases.map((record) => (
                  <option key={record.id} value={record.id}>
                    {record.title || record.caseName || record.name || "Hồ sơ vụ việc"}
                    {" · "}
                    {record.code || record.systemId || record.id}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="meeting-minutes-file" className="mb-1.5 block text-xs font-semibold text-slate-300">
                Tệp biên bản (.txt, .md; tối đa 1 MiB)
              </label>
              <input
                ref={fileInputRef}
                id="meeting-minutes-file"
                type="file"
                accept=".txt,.md,text/plain,text/markdown"
                onChange={handleFileSelection}
                disabled={!canImportMinutes || isSaving}
                className="block w-full cursor-pointer rounded-lg border border-[#35445f] bg-[#0a1224] text-xs text-slate-300 file:mr-3 file:border-0 file:bg-slate-800 file:px-3 file:py-2.5 file:font-semibold file:text-slate-100 hover:file:bg-slate-700"
              />
            </div>

            {sourceFilename && draftCaseId !== selectedCaseId && (
              <p role="alert" className="text-xs text-amber-300">
                Tệp nháp thuộc hồ sơ khác. Hãy chọn lại hồ sơ đó để tiếp tục lưu.
              </p>
            )}
            {sourceFilename && (
              <>
                <div>
                  <label htmlFor="meeting-minutes-title" className="mb-1.5 block text-xs font-semibold text-slate-300">
                    Tên biên bản
                  </label>
                  <input
                    id="meeting-minutes-title"
                    value={title}
                    maxLength={150}
                    onChange={(event) => setTitle(event.currentTarget.value)}
                    required
                    className="w-full rounded-lg border border-[#35445f] bg-[#0a1224] px-3 py-2.5 text-sm text-white outline-none focus:border-[#e2b13c]"
                  />
                </div>
                <p className="break-all text-xs text-slate-500">Tệp đã chọn: {sourceFilename}</p>
                <div>
                  <label htmlFor="meeting-minutes-draft-content" className="mb-1.5 block text-xs font-semibold text-slate-300">
                    Xem lại và chỉnh sửa nội dung biên bản
                  </label>
                  <textarea
                    id="meeting-minutes-draft-content"
                    value={content}
                    onChange={(event) => setContent(event.currentTarget.value)}
                    disabled={!canImportMinutes || isSaving}
                    rows={10}
                    className="w-full rounded-lg border border-[#35445f] bg-[#0a1224] px-3 py-2.5 text-sm leading-6 text-white outline-none focus:border-[#e2b13c] disabled:opacity-60"
                  />
                  <p className="mt-1 text-right text-[11px] text-slate-500">
                    {contentByteLength.toLocaleString("vi-VN")} / 1.048.576 byte
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={!canImportMinutes || isSaving || !selectedCaseId || draftCaseId !== selectedCaseId || !title.trim() || !content.trim() || contentByteLength > MAX_FILE_BYTES}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#e2b13c] px-3 py-2.5 text-xs font-black text-slate-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Upload size={14} aria-hidden="true" />
                  {isSaving ? "ĐANG LƯU..." : "LƯU VÀO HỒ SƠ"}
                </button>
              </>
            )}
            <p className="text-[11px] leading-5 text-slate-500">
              Âm thanh chỉ gửi đi khi bạn bấm “Phiên âm”; bản chép lời chỉ được lưu vào hồ sơ khi bạn bấm “Lưu”.
            </p>
          </form>
        </aside>

        <div className="min-w-0 space-y-4 rounded-xl border border-[#15233d] bg-slate-950 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                <FileText size={16} className="text-[#e2b13c]" aria-hidden="true" />
                Biên bản đã lưu
              </h3>
              <p className="mt-1 text-xs text-slate-500">Nội dung chỉ tải khi mở biên bản và được hiển thị dưới dạng văn bản thuần.</p>
            </div>
            {minutesPage && (
              <span className="text-xs text-slate-400">
                {minutesPage.pagination.totalItems} biên bản
              </span>
            )}
          </div>

          {caseLoadError && <p role="alert" className="rounded-lg border border-rose-900/70 bg-rose-950/30 p-3 text-xs text-rose-200">{caseLoadError}</p>}
          {errorMessage && <p role="alert" className="rounded-lg border border-rose-900/70 bg-rose-950/30 p-3 text-xs text-rose-200">{errorMessage}</p>}
          {successMessage && <p role="status" className="rounded-lg border border-emerald-900/70 bg-emerald-950/30 p-3 text-xs text-emerald-200">{successMessage}</p>}

          {minutesLoading ? (
            <div className="space-y-2" aria-busy="true" aria-label="Đang tải biên bản">
              <div className="h-14 animate-pulse rounded-lg bg-slate-900" />
              <div className="h-14 animate-pulse rounded-lg bg-slate-900" />
            </div>
          ) : !selectedCaseId ? (
            <p role="status" className="rounded-lg border border-dashed border-[#35445f] px-4 py-8 text-center text-xs leading-5 text-slate-400">
              {caseLoadError ? "Không tải được danh sách hồ sơ. Vui lòng tải lại trang." : "Tài khoản chưa được cấp quyền truy cập hồ sơ nào."}
            </p>
          ) : minutesPage?.data.length ? (
            <>
              <ul className="space-y-2">
                {minutesPage.data.map((minute) => (
                  <li key={minute.id} className="rounded-lg border border-[#24334c] bg-[#0a1224]">
                    <button
                      type="button"
                      onClick={() => void handleOpenMinute(minute)}
                      aria-expanded={selectedMinute?.id === minute.id}
                      className="flex w-full flex-col gap-2 p-3 text-left sm:flex-row sm:items-center sm:justify-between"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-slate-100">{minute.title}</span>
                        <span className="mt-1 block break-all text-xs text-slate-500">
                          {minute.sourceFilename} · {minute.createdBy} · {new Date(minute.createdAt).toLocaleString("vi-VN")}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs font-semibold text-[#e2b13c]">
                        {selectedMinute?.id === minute.id ? "Đóng nội dung" : "Xem nội dung"}
                      </span>
                    </button>
                    {selectedMinute?.id === minute.id && (
                      <div className="border-t border-[#24334c] p-3">
                        <div className="mb-2 flex flex-wrap justify-end gap-2">
                          <button
                                    type="button"
                                    onClick={() => void handleSpeakMinute()}
                                    className="inline-flex items-center gap-1.5 rounded-md border border-[#35445f] px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-[#e2b13c]"
                                  >
                                    <Volume2 size={13} aria-hidden="true" />
                                    {isGeneratingSpeech ? "DỪNG TẠO GIỌNG" : isSpeaking ? "DỪNG ĐỌC" : "ĐỌC BIÊN BẢN"}
                                  </button>
                                  <button
                            type="button"
                            onClick={() => handleDownloadMinute("txt")}
                            className="inline-flex items-center gap-1.5 rounded-md border border-[#35445f] px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-[#e2b13c]"
                          >
                            <Download size={13} aria-hidden="true" />
                            TXT
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadMinute("srt")}
                            className="inline-flex items-center gap-1.5 rounded-md border border-[#35445f] px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-[#e2b13c]"
                          >
                            SRT
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadMinute("vtt")}
                            className="inline-flex items-center gap-1.5 rounded-md border border-[#35445f] px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-[#e2b13c]"
                          >
                            VTT
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDownloadMinute("docx")}
                            className="inline-flex items-center gap-1.5 rounded-md border border-[#35445f] px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-[#e2b13c]"
                          >
                            DOCX
                          </button>
                        </div>
                        <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-md bg-slate-950 p-3 text-xs leading-5 text-slate-300">
                          {selectedMinute.content}
                        </pre>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
              {totalPages > 1 && (
                <nav aria-label="Phân trang biên bản" className="flex items-center justify-between border-t border-[#15233d] pt-3">
                  <button
                    type="button"
                    disabled={minutesOffset === 0 || minutesLoading}
                    onClick={() => setMinutesOffset((offset) => Math.max(0, offset - PAGE_SIZE))}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-300 hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft size={14} aria-hidden="true" />
                    Trước
                  </button>
                  <span aria-live="polite" className="text-xs text-slate-400">Trang {currentPage}/{totalPages}</span>
                  <button
                    type="button"
                    disabled={!minutesPage.pagination.hasNextPage || minutesLoading}
                    onClick={() => setMinutesOffset((offset) => offset + PAGE_SIZE)}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-300 hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Sau
                    <ChevronRight size={14} aria-hidden="true" />
                  </button>
                </nav>
              )}
            </>
          ) : (
            <p role="status" className="rounded-lg border border-dashed border-[#35445f] px-4 py-8 text-center text-xs leading-5 text-slate-400">
              Chưa có biên bản cho hồ sơ này. Biên bản mới sẽ được lưu tại cơ sở dữ liệu của hệ thống.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
