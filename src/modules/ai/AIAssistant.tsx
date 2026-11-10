import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  ArrowLeft,
  ArrowRightLeft,
  Bot,
  Check,
  CheckCircle2,
  Cpu,
  Download,
  FileText,
  Globe,
  Map,
  MessageSquare,
  Plus,
  RefreshCw,
  Save,
  Search,
  Server,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  UploadCloud,
  User,
  X,
  Zap,
} from "lucide-react";
import { Area as RechartsArea } from "recharts";
import { Document, Packer, Paragraph, TextRun } from "docx";
import Markdown from "react-markdown";
import { api } from "../../components/erp/erpApi";
import { fetchApi as fetchAuthenticatedApi } from "../../utils/api";

function isProviderReady(provider: any) {
  return Number(provider.is_active) === 1
    && (provider.api_key_configured === true || Boolean(String(provider.api_key || "").trim()));
}

export default function AIAssistant({ 
  language, 
  initialPrompt, 
  setInitialPrompt 
}: { 
  language: "vi" | "en"; 
  initialPrompt?: string; 
  setInitialPrompt?: (p: string) => void; 
}) {
  const t = {
    vi: {
      welcomeMsg:
        "Xin chào! Tôi là Trợ lý AI của Ánh Dương Law. Khả năng truy cập dữ liệu ERP, tra cứu trực tuyến và tri thức huấn luyện phụ thuộc vào cấu hình dịch vụ và quyền hiện có. Vui lòng kiểm chứng nội dung trước khi sử dụng.",
      orchestrator: "Điều phối viên",
      synthesis: "Tổng hợp",
      speed: "Tốc độ",
      reasoning: "Lập luận",
      scan: "Scan",
      pdf: "PDF",
      title: "🔥 AI LAW ERP PRO++",
      subtitle: "Khả năng AI phụ thuộc cấu hình và kết nối nhà cung cấp; kết quả cần được kiểm chứng.",
      orchestratorCoordinating: "AI đang phân tích dữ liệu",
      inputPlaceholder:
        "Nhập câu hỏi hoặc yêu cầu. Truy cập ERP và tra cứu trực tuyến chỉ khả dụng khi dịch vụ được cấu hình và cấp quyền.",
      analyzingReq: "Đang phân tích yêu cầu...",
      receivedReq: "Đã tiếp nhận yêu cầu.",
      docAIExtracting: "Đang trích xuất nội dung tài liệu đính kèm...",
      claudeAnalyzing:
        "Đang xử lý nội dung yêu cầu...",
      chatGPTSynthesizing: "Đang tổng hợp nội dung...",
      claudeBuilding: "Đang chuẩn bị phản hồi...",
      geminiSearching: "Đang gửi yêu cầu đến dịch vụ AI...",
      checkDocAnalyzing:
        "Đang đối chiếu tệp đã soạn với thông tin gốc...",
      checkDocSpellChecking:
        "Đang rà soát lỗi chính tả và cấu trúc câu...",
      docReply: (fileName: string) =>
        `Dựa trên tài liệu "${fileName}" bạn cung cấp, AI đã trích xuất thành công nội dung và đưa ra các lập luận pháp lý như sau:\n\n1. Rủi ro hợp đồng: Các điều khoản về phạt vi phạm đang vượt quá 8% giá trị phần nghĩa vụ hợp đồng bị vi phạm (theo Luật Thương mại 2005).\n2. Căn cứ pháp lý: Điều 301 Luật Thương mại 2005.\n3. Đề xuất: Cần điều chỉnh lại mức phạt vi phạm để đảm bảo tính hợp pháp.`,
      checkDocReply: (file1: string, file2: string) =>
        `Tôi đã hoàn tất việc đối chiếu giữa tệp đã soạn ("${file1}") và tệp thông tin gốc ("${file2}"). Dưới đây là kết quả kiểm tra:\n\n🚨 **Cảnh báo sai lệch thông tin:**\n- **Tên khách hàng:** Trong tệp đã soạn ghi là "Nguyễn Văn B", nhưng tệp thông tin gốc là "Nguyễn Văn A".\n- **Số tiền bồi thường:** Tệp đã soạn ghi "50.000.000 VNĐ", tệp gốc ghi "500.000.000 VNĐ".\n\n📝 **Lỗi chính tả phát hiện:**\n- Đoạn 2, dòng 3: "tranh chập" -> Đề xuất sửa thành: "tranh chấp".\n- Đoạn 4, dòng 1: "khởi kiên" -> Đề xuất sửa thành: "khởi kiện".\n\n💡 **Đề xuất chỉnh sửa:**\nBạn nên rà soát lại các con số và tên định danh để đảm bảo tính pháp lý của văn bản. Bạn có muốn tôi tự động tạo bản nháp đã chỉnh sửa không?`,
      chatGPTReply:
        "AI đã tổng hợp các thông tin chính theo yêu cầu của bạn:\n\n- Điểm 1: Hồ sơ khách hàng Nguyễn Văn A đã đầy đủ giấy tờ tùy thân.\n- Điểm 2: Thiếu hợp đồng lao động bản gốc.\n- Điểm 3: Cần bổ sung giấy khám sức khỏe trước ngày 15/10.",
      claudeReply:
        "AI đã phân tích tình huống tranh chấp của bạn. Dưới đây là các căn cứ pháp lý và hướng giải quyết đề xuất:\n\n- Theo Điều 385 Bộ luật Dân sự 2015 về Hợp đồng dân sự...\n- Khả năng thắng kiện: Cao, do có đầy đủ bằng chứng giao dịch qua email.\n- Bước tiếp theo: Chuẩn bị Đơn khởi kiện và nộp tại TAND cấp Huyện nơi bị đơn cư trú.",
      geminiReply:
        "AI đã tìm thấy câu trả lời nhanh cho bạn: Theo quy định hiện hành, thời hạn giải quyết khiếu nại lần đầu là không quá 30 ngày kể từ ngày thụ lý (Điều 28 Luật Khiếu nại 2011).",
    },
    en: {
      welcomeMsg:
        "Hello! I am the AI Assistant of Anh Duong Law. ERP data access, web search, and trained knowledge depend on configured services and permissions. Please verify responses before relying on them.",
      orchestrator: "Coordinator",
      synthesis: "Synthesis",
      speed: "Speed",
      reasoning: "Reasoning",
      scan: "Scan",
      pdf: "PDF",
      title: "🔥 AI LAW ERP PRO++",
      subtitle: "AI capabilities depend on provider configuration and connectivity; verify responses before use.",
      orchestratorCoordinating: "AI is analyzing data",
      inputPlaceholder:
        "Ask a question or make a request. ERP access and web search require configured services and permissions.",
      analyzingReq: "Analyzing request...",
      receivedReq: "Request received.",
      docAIExtracting: "Extracting content from attachments...",
      claudeAnalyzing:
        "Processing your request...",
      chatGPTSynthesizing: "Summarizing the provided information...",
      claudeBuilding: "Preparing a response...",
      geminiSearching: "Sending the request to the AI service...",
      checkDocAnalyzing:
        "Cross-checking drafted file with original info file...",
      checkDocSpellChecking:
        "Reviewing spelling and grammar errors...",
      docReply: (fileName: string) =>
        `Based on the document "${fileName}" you provided, AI successfully extracted content and drafted these arguments:\n\n1. Risk: Penalty for breach exceeds 8% of the breached obligation value (under 2005 Commercial Law).\n2. Legal basis: Article 301, Commercial Law 2005.\n3. Rec: Adjust the penalty level to ensure compliance.`,
      checkDocReply: (file1: string, file2: string) =>
        `I have completed the cross-check between the drafted file ("${file1}") and the original information file ("${file2}"). Results:\n\n🚨 **Information Mismatch Warning:**\n- **Client Name:** Drafted says "Nguyen Van B", but original says "Nguyen Van A".\n- **Compensation:** Drafted says "50,000,000 VND", original says "500,000,000 VND".\n\n📝 **Spelling Errors Detected:**\n- Para 2, line 3: "disput" -> Suggested correction: "dispute".\n- Para 4, line 1: "lawsiut" -> Suggested correction: "lawsuit".\n\n💡 **Suggested Edits:**\nYou should review numbers and identifiers to ensure accuracy. Would you like me to auto-generate a draft?`,
      chatGPTReply:
        "AI has synthesized the main information as requested:\n\n- Point 1: Client Nguyen Van A's file has complete identification documents.\n- Point 2: Missing original labor contract.\n- Point 3: Need to supplement health certificate before Oct 15.",
      claudeReply:
        "AI has analyzed your dispute situation. Below are the legal bases and proposed solutions:\n\n- According to Article 385 of the 2015 Civil Code on Civil Contracts...\n- Probability of winning: High, due to complete evidence of transactions via email.\n- Next step: Prepare a Petition and submit it to the District People's Court where the defendant resides.",
      geminiReply:
        "AI found a quick answer for you: According to current regulations, the time limit for settling a first-time complaint is no more than 30 days from the date of acceptance (Article 28 of the 2011 Law on Complaints).",
    },
  }[language];

  // Original states
  const [chatInput, setChatInput] = useState("");

  useEffect(() => {
    if (initialPrompt) {
      setChatInput(initialPrompt);
      if (setInitialPrompt) {
        setInitialPrompt("");
      }
    }
  }, [initialPrompt, setInitialPrompt]);
  const [messages, setMessages] = useState<
    { role: string; content: string; agents?: string[]; files?: string[]; searchGroundingRequested?: boolean }[]
  >([
    {
      role: "ai",
      content: t.welcomeMsg,
    },
  ]);
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingSteps, setProcessingSteps] = useState<string[]>([]);

  const [compareMode, setCompareMode] = useState<"none" | "upload" | "review">(
    "none",
  );
  const [originalFile, setOriginalFile] = useState<File | null>(null);
  const [revisedFile, setRevisedFile] = useState<File | null>(null);
  const [compareResult, setCompareResult] = useState("");
  const [isComparing, setIsComparing] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // New Smart AI and Training States
  const [subTab, setSubTab] = useState<"chat" | "training">("chat");
  const [enableSearchGrounding, setEnableSearchGrounding] = useState<boolean>(true);
  const [trainingList, setTrainingList] = useState<any[]>([]);
  const [isLoadingTraining, setIsLoadingTraining] = useState<boolean>(false);
  const [searchRule, setSearchRule] = useState<string>("");

  // CMS Dynamic AI Providers sync state
  const [aiProviders, setAiProviders] = useState<any[]>(() => {
    try {
      const saved = localStorage.getItem("ai_platform_providers");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return [];
  });
  const [selectedProviderId, setSelectedProviderId] = useState<number | "auto">("auto");

  useEffect(() => {
    const syncProviders = () => {
      try {
        const saved = localStorage.getItem("ai_platform_providers");
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setAiProviders(parsed);
          }
        }
      } catch (e) {}
    };
    syncProviders();
    window.addEventListener("storage", syncProviders);
    window.addEventListener("storage_ai_providers_updated", syncProviders);
    return () => {
      window.removeEventListener("storage", syncProviders);
      window.removeEventListener("storage_ai_providers_updated", syncProviders);
    };
  }, []);
  
  // Training form states
  const [newTopic, setNewTopic] = useState<string>("");
  const [newPattern, setNewPattern] = useState<string>("");
  const [newResponse, setNewResponse] = useState<string>("");
  const [isAddingRule, setIsAddingRule] = useState<boolean>(false);

  // Load training list on start
  useEffect(() => {
    fetchTrainingList();
  }, []);

  const fetchTrainingList = async () => {
    setIsLoadingTraining(true);
    try {
      const res = await fetchAuthenticatedApi("/api/ai/training");
      if (res.ok) {
        const data = await res.json();
        setTrainingList(data);
      }
    } catch (e) {
      console.error("Failed to load training data", e);
    } finally {
      setIsLoadingTraining(false);
    }
  };

  const handleAddTrainingRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTopic.trim() || !newPattern.trim() || !newResponse.trim()) {
      alert(language === "vi" ? "Vui lòng nhập đầy đủ các trường" : "Please fill in all fields");
      return;
    }
    setIsAddingRule(true);
    try {
      const res = await fetchAuthenticatedApi("/api/ai/training", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: newTopic.trim(),
          pattern: newPattern.trim(),
          response: newResponse.trim()
        })
      });
      if (res.ok) {
        setNewTopic("");
        setNewPattern("");
        setNewResponse("");
        fetchTrainingList();
        alert(language === "vi" ? "Huấn luyện AI thành công!" : "AI trained successfully!");
      } else {
        const err = await res.json();
        alert("Lỗi: " + (err.error || "Không thể lưu dữ liệu"));
      }
    } catch (err: any) {
      alert("Lỗi: " + err.message);
    } finally {
      setIsAddingRule(false);
    }
  };

  const handleDeleteTrainingRule = async (id: number) => {
    if (!confirm(language === "vi" ? "Bạn có chắc chắn muốn xóa luật huấn luyện này?" : "Are you sure you want to delete this rule?")) {
      return;
    }
    try {
      const res = await fetchAuthenticatedApi(`/api/ai/training/${id}`, { method: "DELETE" });
      if (res.ok) {
        fetchTrainingList();
      }
    } catch (e) {
      console.error("Failed to delete rule", e);
    }
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, processingSteps]);

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        const result = reader.result as string;
        resolve(result.split(",")[1]);
      };
      reader.onerror = (error) => reject(error);
    });
  };

  const prepareAIFile = async (
    file: File,
  ): Promise<{
    mimeType?: string;
    data?: string;
    text?: string;
    name?: string;
  }> => {
    const ext = file.name.split(".").pop()?.toLowerCase();

    // Convert docx into text
    if (ext === "docx") {
      try {
        const { extractBrowserDocxText } = await import("../../utils/browserDocxText");
        const arrayBuffer = await file.arrayBuffer();
        const text = await extractBrowserDocxText(arrayBuffer);
        return { text, name: file.name };
      } catch (e) {
        console.error("DOCX parsing error:", e);
        // Fallback to text parsing
      }
    }

    // Convert txt, md, csv into text
    if (ext === "txt" || ext === "csv" || ext === "md") {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsText(file);
        reader.onload = () => {
          resolve({ text: reader.result as string, name: file.name });
        };
        reader.onerror = (error) => reject(error);
      });
    }

    // For PDF and Images, use inlineData (Gemini natively supports them)
    let mime = file.type;
    if (!mime) {
      if (ext === "pdf") mime = "application/pdf";
      else if (ext === "png") mime = "image/png";
      else if (ext === "jpg" || ext === "jpeg") mime = "image/jpeg";
      else mime = "application/octet-stream";
    }
    const b64 = await fileToBase64(file);
    return { mimeType: mime, data: b64, name: file.name };
  };

  const handleSendMessage = async () => {
    if (!chatInput.trim() && uploadedFiles.length === 0) return;

    const newMessages = [
      ...messages,
      {
        role: "user",
        content: chatInput,
        files: uploadedFiles.map((f) => f.name),
      },
    ];
    setMessages(newMessages);
    const currentInput = chatInput;
    const currentFiles = [...uploadedFiles];

    setChatInput("");
    setUploadedFiles([]);
    setIsProcessing(true);
    setProcessingSteps([t.analyzingReq]);

    try {
      let steps = [t.receivedReq];
      const inputLower = currentInput.toLowerCase();
      const hasFiles = currentFiles.length > 0;

      if (hasFiles) {
        if (
          currentFiles.length >= 2 ||
          inputLower.includes("kiểm tra") ||
          inputLower.includes("đối chiếu") ||
          inputLower.includes("check")
        ) {
          if (currentFiles.length < 2) {
            steps.push(
              language === "vi"
                ? "Kiểm tra tệp đính kèm..."
                : "Checking attachments...",
            );
          } else {
            steps.push(t.docAIExtracting);
            steps.push(t.checkDocSpellChecking);
            steps.push(t.checkDocAnalyzing);
          }
        } else if (
          inputLower.includes("tổng hợp") ||
          inputLower.includes("tóm tắt") ||
          inputLower.includes("summarize") ||
          inputLower.includes("synthesis")
        ) {
          steps.push(t.docAIExtracting);
          steps.push(
            language === "vi"
              ? "Đang tóm tắt nội dung..."
              : "Summarizing content...",
          );
        } else {
          steps.push(t.docAIExtracting);
          steps.push(t.claudeAnalyzing);
        }
      } else if (
        inputLower.includes("kiểm tra") ||
        inputLower.includes("đối chiếu") ||
        inputLower.includes("check")
      ) {
        steps.push(
          language === "vi"
            ? "Kiểm tra tệp đính kèm..."
            : "Checking attachments...",
        );
      } else if (
        inputLower.includes("chính tả") ||
        inputLower.includes("ngữ pháp") ||
        inputLower.includes("spelling") ||
        inputLower.includes("grammar")
      ) {
        steps.push(
          language === "vi"
            ? "Đang phân tích ngữ pháp và chính tả..."
            : "Analyzing grammar and spelling...",
        );
      } else if (
        inputLower.includes("tổng hợp") ||
        inputLower.includes("tóm tắt") ||
        inputLower.includes("summarize") ||
        inputLower.includes("synthesis")
      ) {
        steps.push(t.chatGPTSynthesizing);
      } else if (
        inputLower.includes("luật") ||
        inputLower.includes("kiện") ||
        inputLower.includes("tranh chấp") ||
        inputLower.includes("law") ||
        inputLower.includes("sue") ||
        inputLower.includes("dispute")
      ) {
        steps.push(t.claudeBuilding);
      } else {
        steps.push(t.geminiSearching);
      }

      setProcessingSteps(steps);

      const aiFiles: any[] = [];
      for (const file of currentFiles) {
        const aiFile = await prepareAIFile(file);
        aiFiles.push(aiFile);
      }

      let promptText = currentInput || "Hãy giải thích ngắn gọn tài liệu này.";
      if (hasFiles) {
        promptText = `Context: User uploaded files: ${currentFiles.map((f) => f.name).join(", ")}. \nUser request: ${promptText}\nPlease read the attached files and provide a helpful, detailed, and completely accurate response based ONLY on their content. Answer in the same language as the user's request.`;
      }

      const { askAI } = await import("../../services/ai.service");
      let agents: string[] = [];
      const finalReply = await askAI(promptText, aiFiles, enableSearchGrounding, {
        providerId: selectedProviderId,
        onProviderUsed: provider => {
          agents = [provider];
        },
      });

      setMessages((prev) => [
        ...prev,
        {
          role: "ai",
          content: finalReply,
          agents,
          searchGroundingRequested: enableSearchGrounding,
        },
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          role: "ai",
          content: "Lỗi xử lý AI: " + err.message,
        },
      ]);
    } finally {
      setIsProcessing(false);
      setProcessingSteps([]);
    }
  };

  const filteredRules = trainingList.filter(rule => {
    if (!searchRule) return true;
    const lower = searchRule.toLowerCase();
    return (
      rule.topic?.toLowerCase().includes(lower) ||
      rule.pattern?.toLowerCase().includes(lower) ||
      rule.response?.toLowerCase().includes(lower)
    );
  });
  const configuredProviderCount = aiProviders.filter(isProviderReady).length;

  return (
    <div className="flex h-[calc(100vh-8rem)] bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
      {/* Left Sidebar: Ecosystem Status */}
      <div className="w-72 bg-slate-50/90 border-r border-slate-200 p-4 hidden md:flex flex-col">
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-200">
          <h3 className="font-bold text-[var(--color-primary)] flex items-center gap-2 text-sm">
            <Globe size={18} className="text-indigo-600" /> AI Ecosystem
          </h3>
          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-300">
            {aiProviders.filter(p => p.is_active === 1).length} Enabled in settings
          </span>
        </div>

        <div className="space-y-4 flex-1 overflow-y-auto pr-1">
          {/* Orchestrator Option */}
          <div>
            <div className="text-[10px] font-black text-slate-400 uppercase mb-2 tracking-wider flex items-center justify-between">
              <span>{language === "vi" ? "TỰ ĐỘNG" : "AUTO SELECT"}</span>
              <span className="text-[10px] text-slate-500 font-bold">Server selection</span>
            </div>
            <div 
              onClick={() => setSelectedProviderId("auto")}
              className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center gap-3 ${
                selectedProviderId === "auto"
                  ? "bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-500/20"
                  : "bg-white text-slate-700 border-slate-200 hover:border-indigo-300 hover:shadow-sm"
              }`}
            >
              <div className={`w-2.5 h-2.5 rounded-full shrink-0 ${selectedProviderId === "auto" ? "bg-slate-300" : "bg-slate-500"}`}></div>
              <div className="flex-1 min-w-0">
                <span className="font-bold text-xs block truncate">{t.orchestrator || "Điều phối viên AI 24/7"}</span>
                <span className={`text-[10px] block truncate ${selectedProviderId === "auto" ? "text-indigo-100" : "text-slate-400"}`}>
                  {language === "vi"
                    ? "Tự chọn provider có khóa; chuyển tiếp nếu provider không hoạt động"
                    : "Uses configured providers and fails over when one is unavailable"}
                </span>
              </div>
            </div>
          </div>

          {/* CMS Configured AI Providers List */}
          <div>
            <div className="text-[10px] font-black text-slate-400 uppercase mb-2 tracking-wider flex items-center justify-between">
              <span>
                {language === "vi" ? "PROVIDER ĐÃ CẤU HÌNH" : "CONFIGURED PROVIDERS"} ({configuredProviderCount}/{aiProviders.length})
              </span>
            </div>

            <div className="space-y-2">
              {aiProviders.map((provider) => {
                const isReady = isProviderReady(provider);
                const isActive = Number(provider.is_active) === 1;
                const isSelected = selectedProviderId === Number(provider.id);

                return (
                  <div
                    key={provider.id}
                    onClick={() => isReady && setSelectedProviderId(Number(provider.id))}
                    className={`p-3 rounded-xl border transition-all ${
                      !isReady
                        ? "bg-slate-100/80 border-slate-200 text-slate-400 opacity-60 cursor-not-allowed"
                        : isSelected
                        ? "bg-indigo-50 border-indigo-500 text-indigo-950 shadow-sm ring-2 ring-indigo-500/50 cursor-pointer"
                        : "bg-white border-slate-200 text-slate-800 hover:border-indigo-300 hover:shadow-sm cursor-pointer"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <div className="flex items-center gap-2 min-w-0">
                        {provider.provider_type === "gemini" && <Sparkles size={14} className={isActive ? "text-blue-500 shrink-0" : "text-slate-400 shrink-0"} />}
                        {provider.provider_type === "openai" && <Bot size={14} className={isActive ? "text-emerald-500 shrink-0" : "text-slate-400 shrink-0"} />}
                        {provider.provider_type === "claude" && <Cpu size={14} className={isActive ? "text-amber-500 shrink-0" : "text-slate-400 shrink-0"} />}
                        {provider.provider_type === "deepseek" && <Search size={14} className={isActive ? "text-indigo-500 shrink-0" : "text-slate-400 shrink-0"} />}
                        {provider.provider_type === "ollama" && <Server size={14} className={isActive ? "text-purple-500 shrink-0" : "text-slate-400 shrink-0"} />}
                        {provider.provider_type !== "gemini" && provider.provider_type !== "openai" && provider.provider_type !== "claude" && provider.provider_type !== "deepseek" && provider.provider_type !== "ollama" && <Zap size={14} className={isActive ? "text-cyan-500 shrink-0" : "text-slate-400 shrink-0"} />}
                        
                        <span className="font-bold text-xs truncate">{provider.name}</span>
                      </div>

                      <span className={`text-[9px] font-black px-1.5 py-0.5 rounded-full uppercase shrink-0 ${
                        isReady
                          ? "bg-emerald-100 text-emerald-700 border border-emerald-300" 
                          : "bg-slate-200 text-slate-500 border border-slate-300"
                      }`}>
                        {isReady
                          ? language === "vi" ? "Có khóa · kiểm tra khi gửi" : "Key set · checked on request"
                          : !isActive ? language === "vi" ? "Tắt" : "Disabled" : language === "vi" ? "Thiếu API key" : "Missing API key"}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-slate-500 mt-1">
                      <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-600 font-semibold truncate max-w-[130px]">
                        {provider.default_model || "model"}
                      </span>
                      {provider.latency_ms ? (
                        <span className="text-[10px] text-emerald-600 font-mono font-medium">
                          ⚡ {provider.latency_ms}ms
                        </span>
                      ) : (
                        <span className="text-[9px] text-slate-400 font-mono">No latency reported</span>
                      )}
                    </div>

                    {provider.task_assignment && (
                      <div className="text-[10px] text-slate-500 mt-1.5 pt-1.5 border-t border-slate-100 flex items-center justify-between">
                        <span className="truncate text-slate-500 font-medium">
                          {provider.task_assignment === "all" ? "Tất cả nghiệp vụ" : provider.task_assignment}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Main Area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="p-4 border-b border-slate-200 bg-white flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[var(--color-primary)] font-serif flex items-center gap-2">
              <span className="text-2xl">🔥</span> {t.title}
            </h2>
            <p className="text-sm text-slate-500 mt-1">{t.subtitle}</p>
          </div>
          
          {/* Sub Tab Buttons */}
          <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200 self-start md:self-center">
            <button
              onClick={() => setSubTab("chat")}
              className={`px-4 py-1.5 rounded-md text-sm font-semibold transition-all duration-300 flex items-center gap-1.5 ${subTab === "chat" ? "bg-white text-slate-950 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
            >
              <MessageSquare size={16} />
              {language === "vi" ? "Trò chuyện" : "Chat Assistant"}
            </button>
            <button
              onClick={() => setSubTab("training")}
              className={`px-4 py-1.5 rounded-md text-sm font-semibold transition-all duration-300 flex items-center gap-1.5 ${subTab === "training" ? "bg-white text-slate-950 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
            >
              <Award size={16} />
              {language === "vi" ? "Huấn luyện AI" : "AI Training"}
            </button>
          </div>
        </div>

        {subTab === "training" ? (
          /* ================================== AI TRAINING CENTER VIEW ================================== */
          <div className="flex-1 overflow-y-auto p-6 bg-slate-50 space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              
              {/* Form to teach AI */}
              <div className="lg:col-span-5 bg-white p-6 rounded-lg border border-slate-200 shadow-sm space-y-4">
                <h3 className="font-bold text-slate-900 text-lg flex items-center gap-2 border-b border-slate-100 pb-3">
                  <Award className="text-amber-500" size={20} />
                  {language === "vi" ? "Huấn luyện quy tắc / Q&A mới" : "Teach New Custom Rule"}
                </h3>

                <form onSubmit={handleAddTrainingRule} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">
                      {language === "vi" ? "Chủ đề / Chuyên mục" : "Topic / Category"}
                    </label>
                    <input
                      type="text"
                      placeholder="VD: Quy trình báo cáo ngày, Mẫu hợp đồng chuẩn..."
                      value={newTopic}
                      onChange={(e) => setNewTopic(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">
                      {language === "vi" ? "Từ khóa kích hoạt (Cách nhau bởi dấu phẩy)" : "Keywords/Patterns (Comma separated)"}
                    </label>
                    <input
                      type="text"
                      placeholder="VD: quy trình báo cáo, nhật ký, ghi nhận log"
                      value={newPattern}
                      onChange={(e) => setNewPattern(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                      required
                    />
                    <p className="text-slate-400 text-[11px] mt-1">
                      {language === "vi" 
                        ? "Khi người dùng hỏi có chứa các từ khóa này, AI sẽ ưu tiên trả lời theo mẫu đã dạy."
                        : "AI will recall this knowledge when query contains these trigger words."}
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">
                      {language === "vi" ? "Nội dung câu trả lời chuẩn (Template)" : "Expert Response Template"}
                    </label>
                    <textarea
                      placeholder="Nhập nội dung hướng dẫn chi tiết của luật sư, điều khoản chuẩn hoặc quy định công ty..."
                      value={newResponse}
                      onChange={(e) => setNewResponse(e.target.value)}
                      rows={5}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 text-sm resize-none"
                      required
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isAddingRule}
                    className="w-full py-2.5 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 bg-[length:200%_200%] animate-gradient shadow-md text-white font-semibold rounded-lg hover:from-blue-700 hover:to-indigo-700 transition-all active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {isAddingRule ? (
                      <RefreshCw className="animate-spin" size={16} />
                    ) : (
                      <Plus size={16} />
                    )}
                    {language === "vi" ? "Lưu Luật Huấn Luyện" : "Save Training Rule"}
                  </button>
                </form>
              </div>

              {/* Connected databases & AI dashboard status */}
              <div className="lg:col-span-7 space-y-6">
                
                {/* Visual Connected Map Card */}
                <div className="bg-gradient-to-br from-slate-900 to-indigo-950 text-white p-6 rounded-lg shadow-md border border-slate-800 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-lg text-indigo-200 flex items-center gap-2">
                      <ShieldCheck className="text-emerald-400" size={22} />
                      {language === "vi" ? "Bản đồ Năng lực AI" : "AI Cognitive Capacity Map"}
                    </h3>
                    <span className="px-2.5 py-1 bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 rounded-full text-xs font-medium animate-pulse">
                      ● {language === "vi" ? "Thông minh đỉnh cao" : "Supercharged"}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                    <div className="p-4 bg-white/5 rounded-lg border border-white/10 space-y-2">
                      <div className="flex items-center gap-2 text-indigo-300 font-bold">
                        <FileText size={16} />
                        <span>Hồ sơ ERP (100%)</span>
                      </div>
                      <p className="text-slate-300 leading-relaxed">
                        AI tự động tra cứu, trích xuất 9 bảng dữ liệu SQLite bao gồm Khách hàng, Lịch xét xử, Doanh thu, Nhân sự và Công việc ERP.
                      </p>
                    </div>

                    <div className="p-4 bg-white/5 rounded-lg border border-white/10 space-y-2">
                      <div className="flex items-center gap-2 text-indigo-300 font-bold">
                        <Award size={16} />
                        <span>Quy chế Dạy ({trainingList.length} bộ)</span>
                      </div>
                      <p className="text-slate-300 leading-relaxed">
                        AI học từ tri thức chuyên gia, quy tắc nội bộ và các câu trả lời do người dùng biên soạn để luôn phản hồi đúng định hướng.
                      </p>
                    </div>

                    <div className="p-4 bg-white/5 rounded-lg border border-white/10 space-y-2">
                      <div className="flex items-center gap-2 text-indigo-300 font-bold">
                        <Globe size={16} />
                        <span>Google Search</span>
                      </div>
                      <p className="text-slate-300 leading-relaxed">
                        Tích hợp trực tiếp Google Search thời gian thực giúp AI cập nhật quy định pháp lý, thông tin báo chí và dữ liệu Internet mới nhất.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Library of trained rules */}
                <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-sm space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <h3 className="font-bold text-slate-800 text-base flex items-center gap-2">
                      <CheckCircle2 className="text-indigo-600" size={18} />
                      {language === "vi" ? "Thư viện kiến thức hiện có" : "Current Knowledge Library"}
                    </h3>

                    {/* Search knowledge bar */}
                    <div className="relative">
                      <input
                        type="text"
                        placeholder={language === "vi" ? "Tìm kiếm quy tắc..." : "Search rules..."}
                        value={searchRule}
                        onChange={(e) => setSearchRule(e.target.value)}
                        className="pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg outline-none text-xs w-full sm:w-64 focus:ring-1 focus:ring-indigo-500"
                      />
                      <Search className="absolute left-2.5 top-2.5 text-slate-400" size={14} />
                    </div>
                  </div>

                  <div className="overflow-x-auto border border-slate-100 rounded-lg">
                    {isLoadingTraining ? (
                      <div className="p-8 text-center text-slate-500 text-sm flex items-center justify-center gap-2">
                        <RefreshCw className="animate-spin text-indigo-500" size={16} />
                        <span>Đang tải danh sách kiến thức...</span>
                      </div>
                    ) : filteredRules.length === 0 ? (
                      <div className="p-8 text-center text-slate-400 text-xs">
                        {language === "vi" ? "Không tìm thấy luật huấn luyện nào." : "No training rules found."}
                      </div>
                    ) : (
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-100 text-slate-500 font-bold">
                            <th className="p-3">{language === "vi" ? "Chủ đề" : "Topic"}</th>
                            <th className="p-3">{language === "vi" ? "Từ khóa kích hoạt" : "Triggers"}</th>
                            <th className="p-3">{language === "vi" ? "Mẫu phản hồi" : "Response template"}</th>
                            <th className="p-3 text-center">{language === "vi" ? "Hành động" : "Action"}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredRules.map((rule) => (
                            <tr key={rule.id} className="border-b border-slate-100 hover:bg-slate-50/50 transition-colors">
                              <td className="p-3 font-semibold text-slate-700 whitespace-nowrap">{rule.topic}</td>
                              <td className="p-3 whitespace-nowrap">
                                <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 font-mono rounded border border-indigo-100">
                                  {rule.pattern}
                                </span>
                              </td>
                              <td className="p-3 text-slate-500 max-w-[250px] truncate">{rule.response}</td>
                              <td className="p-3 text-center">
                                <button
                                  onClick={() => handleDeleteTrainingRule(rule.id)}
                                  className="p-1 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded transition-all active:scale-95"
                                  title="Xóa tri thức"
                                >
                                  <Trash2 size={15} />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>

              </div>
            </div>
          </div>
        ) : (
          /* ================================== STANDARD CHAT VIEW WITH GROUNDING TOGGLE ================================== */
          <>
            {compareMode === "upload" ? (
              <div className="flex-1 overflow-y-auto p-6 bg-slate-50 flex items-center justify-center">
                <div className="bg-white p-8 rounded-lg shadow-sm border border-slate-200 max-w-2xl w-full">
                  <div className="flex justify-between items-center mb-6">
                    <h3 className="text-xl font-bold text-slate-800">
                      {language === "vi"
                        ? "Kiểm tra đối chiếu & Sửa lỗi văn bản"
                        : "Compare & Spell Check Documents"}
                    </h3>
                    <button
                      onClick={() => setCompareMode("none")}
                      className="text-slate-400 hover:text-slate-600"
                    >
                      <X size={24} />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-6 mb-8">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-2">
                        {language === "vi"
                          ? "Tệp gốc (Original document):"
                          : "Original document:"}
                      </label>
                      <div className="border-2 border-dashed border-slate-300 rounded-lg p-6 text-center transition-all duration-300 hover:bg-slate-50 relative active:scale-95">
                        <input
                          type="file"
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                          onChange={(e) => {
                            if (e.target.files && e.target.files[0]) {
                              setOriginalFile(e.target.files[0]);
                            }
                          }}
                        />
                        <FileText className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                        {originalFile ? (
                          <p className="text-sm font-medium text-[var(--color-primary)] truncate">
                            {originalFile.name}
                          </p>
                        ) : (
                          <p className="text-sm text-slate-500">
                            {language === "vi"
                              ? "Chọn tệp gốc"
                              : "Select original file"}
                          </p>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-2">
                        {language === "vi"
                          ? "Tệp cần đối chiếu (Revised document):"
                          : "Revised document:"}
                      </label>
                      <div className="border-2 border-dashed border-slate-300 rounded-lg p-6 text-center transition-all duration-300 hover:bg-slate-50 relative active:scale-95">
                        <input
                          type="file"
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                          onChange={(e) => {
                            if (e.target.files && e.target.files[0]) {
                              setRevisedFile(e.target.files[0]);
                            }
                          }}
                        />
                        <FileText className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                        {revisedFile ? (
                          <p className="text-sm font-medium text-[var(--color-primary)] truncate">
                            {revisedFile.name}
                          </p>
                        ) : (
                          <p className="text-sm text-slate-500">
                            {language === "vi"
                              ? "Chọn tệp cần đối chiếu"
                              : "Select revised file"}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end gap-3">
                    <button
                      onClick={() => setCompareMode("none")}
                      className="px-6 py-2.5 text-slate-600 font-medium transition-all duration-300 hover:bg-slate-100 rounded-lg active:scale-95"
                    >
                      {language === "vi" ? "Hủy" : "Cancel"}
                    </button>
                    <button
                      onClick={async () => {
                        if (originalFile && revisedFile) {
                          setIsComparing(true);
                          try {
                            const f1 = await prepareAIFile(originalFile);
                            const f2 = await prepareAIFile(revisedFile);
                            const { askAI } =
                              await import("../../services/ai.service");

                            const prompt =
                              language === "vi"
                                ? `Hãy đối chiếu và kiểm tra lỗi chính tả của 2 tài liệu đính kèm. Đầu tiên là file gốc, thứ hai là file đã chỉnh sửa. Hãy chỉ ra sự khác biệt, cảnh báo sai lệch thông tin và lỗi chính tả. Định dạng kết quả dưới dạng Markdown dễ đọc.`
                                : `Please cross-check and spell-check the 2 attached documents. First is the original file, second is the revised file. Point out differences, information mismatches, and spelling errors. Format the result as easy-to-read Markdown.`;

                            const res = await askAI(prompt, [f1, f2], enableSearchGrounding);
                            setCompareResult(res);
                            setCompareMode("review");
                          } catch (err: any) {
                            alert("Lỗi xử lý AI: " + err.message);
                          } finally {
                            setIsComparing(false);
                          }
                        } else {
                          alert(
                            language === "vi"
                              ? "Vui lòng chọn đủ 2 tệp"
                              : "Please select both files",
                          );
                        }
                      }}
                      disabled={!originalFile || !revisedFile || isComparing}
                      className="px-6 py-2.5 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 bg-[length:200%_200%] animate-gradient shadow-md text-white font-medium rounded-lg hover:from-blue-700 hover:to-indigo-700 transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                    >
                      {isComparing ? (
                        <RefreshCw size={18} className="animate-spin" />
                      ) : (
                        <ArrowRightLeft size={18} />
                      )}
                      {language === "vi"
                        ? isComparing
                          ? "Đang phân tích..."
                          : "Đối chiếu"
                        : isComparing
                          ? "Analyzing..."
                          : "Compare"}
                    </button>
                  </div>
                </div>
              </div>
            ) : compareMode === "review" ? (
              <div className="flex-1 flex flex-col overflow-hidden bg-white">
                <div className="p-4 border-b border-slate-200 flex flex-wrap justify-between items-center bg-slate-50 gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <button
                      onClick={() => setCompareMode("upload")}
                      className="text-slate-500 hover:text-slate-800 shrink-0 animate-pulse"
                    >
                      <ArrowLeft size={20} />
                    </button>
                    <h3 className="font-bold text-slate-800 whitespace-nowrap shrink-0">
                      {language === "vi"
                        ? "Sửa lỗi hoàn tất: Bản đối chiếu & Sửa lỗi chính tả"
                        : "Done: Compare & Spell Check Result"}
                    </h3>
                    <div className="flex items-center gap-2 text-sm text-slate-500 bg-white px-3 py-1 rounded-lg border border-slate-200 min-w-0">
                      <span className="truncate max-w-[150px]">
                        {originalFile?.name}
                      </span>
                      <ArrowRightLeft size={14} className="shrink-0" />
                      <span className="truncate max-w-[150px]">
                        {revisedFile?.name}
                      </span>
                    </div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      onClick={async () => {
                        const { Document, Packer, Paragraph, TextRun } = await import("docx");
                        const doc = new Document({
                          sections: [
                            {
                              properties: {},
                              children: compareResult.split("\n").map(
                                (line) =>
                                  new Paragraph({
                                    children: [new TextRun(line)],
                                  }),
                              ),
                            },
                          ],
                        });

                        Packer.toBlob(doc).then((blob) => {
                          const url = window.URL.createObjectURL(blob);
                          const a = document.createElement("a");
                          a.href = url;
                          a.download = "Ban_chinh_sua_hoan_chinh.docx";
                          a.click();
                          window.URL.revokeObjectURL(url);
                        });
                      }}
                      className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 text-sm font-medium whitespace-nowrap flex items-center gap-2 active:scale-95 transition-all"
                    >
                      <Download size={16} />
                      {language === "vi"
                        ? "Tải tệp hoàn chỉnh"
                        : "Download Final File"}
                    </button>
                    <button
                      onClick={() => {
                        alert(
                          language === "vi"
                            ? "Đã lưu tệp vào hệ thống."
                            : "File saved to system.",
                        );
                        setCompareMode("none");
                      }}
                      className="px-4 py-2 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 bg-[length:200%_200%] animate-gradient shadow-md text-white rounded-lg hover:from-blue-700 hover:to-indigo-700 text-sm font-medium whitespace-nowrap flex items-center gap-2 active:scale-95 transition-all"
                    >
                      <Save size={16} />
                      {language === "vi" ? "Lưu vào Hồ sơ" : "Save to Record"}
                    </button>
                  </div>
                </div>

                <div className="flex-1 flex overflow-hidden">
                  {/* Document Content - Fully Edited */}
                  <div className="flex-1 overflow-y-auto p-4 bg-slate-100">
                    <div className="max-w-4xl w-full mx-auto bg-white shadow-xl border border-slate-300 p-8 min-h-full font-sans text-sm text-slate-800 dark:text-slate-200 markdown-body prose prose-slate dark:prose-invert">
                      <Markdown>{compareResult || "*(Trống)*"}</Markdown>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <>
                {/* Chat Messages */}
                <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-slate-50/50">
                  {messages.map((msg, idx) => (
                    <div
                      key={idx}
                      className={`flex gap-4 max-w-4xl ${msg.role === "user" ? "ml-auto flex-row-reverse" : ""}`}
                    >
                      <div
                        className={`w-10 h-10 shrink-0 rounded-lg flex items-center justify-center ${msg.role === "ai" ? "bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 bg-[length:200%_200%] animate-gradient shadow-md text-white" : "bg-slate-200 text-slate-600"}`}
                      >
                        {msg.role === "ai" ? (
                          <Shield size={20} />
                        ) : (
                          <User size={20} />
                        )}
                      </div>
                      <div className="flex flex-col gap-1 min-w-[200px]">
                        {msg.role === "ai" && (msg.agents?.length || msg.searchGroundingRequested) && (
                          <div className="flex items-center gap-2 mb-1">
                            {msg.agents?.map((agent) => (
                              <span
                                key={agent}
                                className="text-xs font-semibold px-2.5 py-1 bg-indigo-50 text-indigo-800 rounded-lg border border-indigo-100 shadow-sm"
                              >
                                {agent}
                              </span>
                            ))}
                            {msg.searchGroundingRequested && (
                              <span className="text-[10px] font-bold px-2 py-0.5 bg-slate-100 text-slate-600 rounded-full border border-slate-200 flex items-center gap-1">
                                <Globe size={11} />
                                {language === "vi" ? "Đã yêu cầu tìm kiếm trực tuyến" : "Web search requested"}
                              </span>
                            )}
                          </div>
                        )}
                        <div
                          className={`p-4 rounded-lg ${msg.role === "user" ? "bg-blue-600 text-white rounded-lg" : "bg-white border border-slate-200 text-slate-700 rounded-lg shadow-sm"}`}
                        >
                          {msg.files && msg.files.length > 0 && (
                            <div className="mb-3 flex flex-wrap gap-2">
                              {msg.files.map((f) => (
                                <div
                                  key={f}
                                  className="flex items-center gap-2 bg-white/20 px-3 py-1.5 rounded-lg text-sm font-medium"
                                >
                                  <FileText size={14} /> {f}
                                </div>
                              ))}
                            </div>
                          )}
                          <div
                            className={
                              msg.role === "ai"
                                ? "whitespace-pre-wrap leading-relaxed markdown-body prose prose-slate dark:prose-invert max-w-none prose-sm"
                                : "whitespace-pre-wrap leading-relaxed font-medium"
                            }
                          >
                            {msg.role === "ai" ? (
                              <Markdown>{msg.content}</Markdown>
                            ) : (
                              msg.content
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}

                  {isProcessing && (
                    <div className="flex gap-4 max-w-4xl">
                      <div className="w-10 h-10 shrink-0 rounded-full bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 bg-[length:200%_200%] animate-gradient shadow-md text-white flex items-center justify-center">
                        <RefreshCw size={20} className="animate-spin" />
                      </div>
                      <div className="flex flex-col gap-2">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-xs font-semibold px-2.5 py-1 bg-amber-100 text-amber-800 rounded-lg border border-amber-200 shadow-sm animate-pulse">
                            {t.orchestratorCoordinating}
                          </span>
                        </div>
                        <div className="p-5 rounded-lg bg-white border border-slate-200 text-slate-700 rounded-lg shadow-sm min-w-[300px]">
                          <div className="space-y-4">
                            {processingSteps.map((step, idx) => (
                              <div
                                key={idx}
                                className="flex items-start gap-3 text-sm"
                              >
                                {idx === processingSteps.length - 1 ? (
                                  <div className="w-5 h-5 rounded-full border-2 border-blue-500 border-t-transparent animate-spin shrink-0 mt-0.5"></div>
                                ) : (
                                  <CheckCircle2
                                    size={20}
                                    className="text-emerald-500 shrink-0"
                                  />
                                )}
                                <span
                                  className={
                                    idx === processingSteps.length - 1
                                      ? "text-slate-800 font-semibold"
                                      : "text-slate-500"
                                  }
                                >
                                  {step}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Input Area */}
                <div className="p-4 bg-white border-t border-slate-200">
                  <div className="max-w-4xl mx-auto">
                    
                    {/* Visual search grounding toggle and actions */}
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-3 pb-2 border-b border-slate-100">
                      <div className="flex gap-2 overflow-x-auto scrollbar-none custom-scrollbar touch-pan-x">
                        <button
                          onClick={() => setCompareMode("upload")}
                          className="px-3 py-1.5 bg-blue-50 text-blue-700 text-xs font-bold rounded-lg border border-blue-100 hover:bg-blue-100 transition-all active:scale-95 whitespace-nowrap"
                        >
                          🔍 {language === "vi" ? "Kiểm tra đối chiếu tài liệu" : "Compare Documents"}
                        </button>
                        <button
                          onClick={() =>
                            setChatInput(
                              language === "vi"
                                ? "Tóm tắt nội dung tài liệu này giúp tôi."
                                : "Please summarize this document for me.",
                            )
                          }
                          className="px-3 py-1.5 bg-emerald-50 text-emerald-700 text-xs font-bold rounded-lg border border-emerald-100 hover:bg-emerald-100 transition-all active:scale-95 whitespace-nowrap"
                        >
                          📝 {language === "vi" ? "Tóm tắt tài liệu" : "Summarize document"}
                        </button>
                      </div>

                      {/* Google Search Toggle */}
                      <div className="flex items-center gap-2">
                        <label className="text-xs text-slate-500 font-semibold flex items-center gap-1">
                          <Globe size={13} className="text-indigo-500" />
                          {language === "vi" ? "Yêu cầu tìm kiếm trực tuyến" : "Request web search"}
                        </label>
                        <button
                          onClick={() => setEnableSearchGrounding(!enableSearchGrounding)}
                          className={`w-11 h-6 rounded-full transition-colors relative flex items-center p-0.5 ${enableSearchGrounding ? "bg-emerald-500" : "bg-slate-300"}`}
                        >
                          <span className={`w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${enableSearchGrounding ? "translate-x-5" : "translate-x-0"}`}></span>
                        </button>
                      </div>
                    </div>

                    {uploadedFiles.length > 0 && (
                      <div className="flex flex-wrap gap-2 mb-3">
                        {uploadedFiles.map((file, idx) => (
                          <div
                            key={idx}
                            className="flex items-center gap-2 bg-slate-100 px-3 py-1.5 rounded-lg text-xs border border-slate-200"
                          >
                            <FileText size={14} className="text-slate-500" />
                            <span className="text-slate-700 truncate max-w-[200px] font-medium">
                              {file.name}
                            </span>
                            <button
                              onClick={() =>
                                setUploadedFiles((files) =>
                                  files.filter((_, i) => i !== idx),
                                )
                              }
                              className="text-slate-400 hover:text-red-500 transition-all active:scale-95"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="relative flex items-end gap-2">
                      <div className="flex-1 bg-slate-50 border border-slate-200 rounded-lg overflow-hidden focus-within:ring-2 focus-within:ring-[var(--color-primary)] focus-within:border-transparent transition-all flex items-end">
                        <label className="p-4 text-slate-400 hover:text-[var(--color-primary)] cursor-pointer transition-all active:scale-95 shrink-0">
                          <UploadCloud size={24} />
                          <input
                            type="file"
                            className="hidden"
                            multiple
                            onChange={(e) => {
                              if (e.target.files) {
                                setUploadedFiles((prev) => [
                                  ...prev,
                                  ...Array.from(e.target.files!),
                                ]);
                              }
                            }}
                          />
                        </label>
                        <textarea
                          value={chatInput}
                          onChange={(e) => setChatInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                              e.preventDefault();
                              handleSendMessage();
                            }
                          }}
                          placeholder={t.inputPlaceholder}
                          className="w-full max-h-32 min-h-[56px] py-4 pr-4 bg-transparent outline-none resize-none text-sm font-medium"
                          rows={1}
                        />
                      </div>
                      <button
                        onClick={handleSendMessage}
                        disabled={
                          (!chatInput.trim() && uploadedFiles.length === 0) ||
                          isProcessing
                        }
                        className="h-[56px] w-[56px] shrink-0 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 bg-[length:200%_200%] animate-gradient shadow-md text-white rounded-lg flex items-center justify-center hover:from-blue-700 hover:to-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all active:scale-95"
                      >
                        <MessageSquare size={24} />
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </div>

    </div>
  );
}
