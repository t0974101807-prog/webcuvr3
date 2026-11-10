import { fetchApi } from "../utils/api";

export interface AskAIOptions {
  caseId?: string;
  providerId?: number | "auto";
  onProviderUsed?: (provider: string) => void;
}

export async function askAI(
  prompt: string,
  files?: { mimeType?: string; data?: string; text?: string; name?: string }[],
  enableSearchGrounding?: boolean,
  options: AskAIOptions = {},
) {
  try {
    let finalPrompt = prompt;
    const formattedFiles: any[] = [];
    
    if (files && files.length > 0) {
      for (const f of files) {
        if (f.text) {
          finalPrompt += `\n\n--- Document: ${f.name || ''} ---\n${f.text}\n--- End Document ---\n`;
        } else if (f.data && f.mimeType) {
          formattedFiles.push({ mimeType: f.mimeType, data: f.data });
        } else {
          throw new Error(`Tệp đính kèm "${f.name || "không tên"}" không có nội dung để phân tích.`);
        }
      }
    }

    const res = await fetchApi("/api/ai/ask", {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        prompt: finalPrompt,
        files: formattedFiles,
        enableSearchGrounding: enableSearchGrounding,
        ...(options.caseId ? { caseId: options.caseId } : {}),
        ...(options.providerId && options.providerId !== "auto" ? { providerId: options.providerId } : {}),
      })
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Lỗi khi gọi API AI");
    }

    if (typeof data.providerUsed === "string" && data.providerUsed.trim()) {
      options.onProviderUsed?.(data.providerUsed.trim());
    }
    return data.text || "(Không nhận được phản hồi)";
  } catch (e: any) {
    console.error("AI Error:", e);
    throw new Error(e.message);
  }
}
