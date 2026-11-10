import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Bot, CheckCircle2, Plug, Power, RefreshCw, ShieldCheck } from "lucide-react";

type FetchApi = (url: string, options?: any) => Promise<Response>;

type McpTool = {
  name: string;
  title?: string;
  description?: string;
  inputSchema: Record<string, unknown>;
};

type ConnectionStatus = {
  configured: boolean;
  connected: boolean;
  transport: "stdio";
  confirmationRequired: true;
};

type PendingCall = {
  tool: McpTool;
  args: Record<string, unknown>;
  token: string;
  expiresAt: string;
};

async function readApiResponse(response: Response) {
  let payload: any;
  try {
    payload = await response.json();
  } catch {
    throw new Error("Máy chủ trả về phản hồi không hợp lệ.");
  }
  if (!response.ok || payload?.success === false) {
    throw new Error(payload?.error || `Yêu cầu thất bại (${response.status}).`);
  }
  return payload;
}

export function OpenMausBotMcpPanel({ fetchApi }: { fetchApi?: FetchApi }) {
  const [status, setStatus] = useState<ConnectionStatus>({
    configured: false,
    connected: false,
    transport: "stdio",
    confirmationRequired: true,
  });
  const [tools, setTools] = useState<McpTool[]>([]);
  const [selectedToolName, setSelectedToolName] = useState("");
  const [argsText, setArgsText] = useState("{}");
  const [pendingCall, setPendingCall] = useState<PendingCall | null>(null);
  const [resultText, setResultText] = useState("");
  const [errorText, setErrorText] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  const request = useCallback<FetchApi>((url, options) => {
    if (fetchApi) return fetchApi(url, options);
    return fetch(url, { credentials: "include", ...options });
  }, [fetchApi]);

  const selectedTool = useMemo(
    () => tools.find((tool) => tool.name === selectedToolName),
    [selectedToolName, tools],
  );

  const refreshStatus = useCallback(async () => {
    const response = await request("/api/ai/openmausbot/status");
    const payload = await readApiResponse(response);
    setStatus({
      configured: Boolean(payload.configured),
      connected: Boolean(payload.connected),
      transport: "stdio",
      confirmationRequired: true,
    });
  }, [request]);

  useEffect(() => {
    void refreshStatus().catch((error: unknown) => {
      setErrorText(error instanceof Error ? error.message : "Không thể kiểm tra trạng thái OpenMausBot.");
    });
  }, [refreshStatus]);

  async function loadTools() {
    setIsBusy(true);
    setErrorText("");
    setResultText("");
    try {
      const response = await request("/api/ai/openmausbot/tools");
      const payload = await readApiResponse(response);
      const loadedTools = Array.isArray(payload.tools) ? payload.tools as McpTool[] : [];
      setTools(loadedTools);
      setSelectedToolName(loadedTools[0]?.name || "");
      setStatus((current) => ({ ...current, connected: true }));
    } catch (error) {
      setErrorText(error instanceof Error ? error.message : "Không thể kết nối OpenMausBot.");
    } finally {
      setIsBusy(false);
    }
  }

  async function disconnect() {
    setIsBusy(true);
    setErrorText("");
    try {
      const response = await request("/api/ai/openmausbot/disconnect", { method: "POST" });
      await readApiResponse(response);
      setTools([]);
      setSelectedToolName("");
      setPendingCall(null);
      setStatus((current) => ({ ...current, connected: false }));
    } catch (error) {
      setErrorText(error instanceof Error ? error.message : "Không thể ngắt kết nối OpenMausBot.");
    } finally {
      setIsBusy(false);
    }
  }

  async function prepareCall() {
    if (!selectedTool) return;
    setErrorText("");
    setResultText("");

    let args: unknown;
    try {
      args = JSON.parse(argsText);
    } catch {
      setErrorText("Tham số phải là JSON hợp lệ.");
      return;
    }
    if (!args || typeof args !== "object" || Array.isArray(args)) {
      setErrorText("Tham số phải là một JSON object.");
      return;
    }

    setIsBusy(true);
    try {
      const response = await request("/api/ai/openmausbot/prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toolName: selectedTool.name, args }),
      });
      const payload = await readApiResponse(response);
      setPendingCall({
        tool: selectedTool,
        args: payload.args,
        token: payload.token,
        expiresAt: payload.expiresAt,
      });
    } catch (error) {
      setErrorText(error instanceof Error ? error.message : "Không thể chuẩn bị hành động.");
    } finally {
      setIsBusy(false);
    }
  }

  async function confirmCall() {
    if (!pendingCall) return;
    setIsBusy(true);
    setErrorText("");
    try {
      const response = await request("/api/ai/openmausbot/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          toolName: pendingCall.tool.name,
          args: pendingCall.args,
          confirmationToken: pendingCall.token,
        }),
      });
      const payload = await readApiResponse(response);
      setResultText(JSON.stringify(payload.result, null, 2));
      setPendingCall(null);
      await refreshStatus();
    } catch (error) {
      setErrorText(error instanceof Error ? error.message : "Không thể thực thi hành động.");
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <section className="space-y-5">
      <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
            <Bot size={22} />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900">OpenMausBot • MCP</h3>
            <p className="mt-1 text-sm text-slate-600">
              Kết nối MCP qua stdio tới OpenMausBot desktop cục bộ hoặc máy chủ HTTPS; ERP không mở listener mới.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
              <span className={`rounded-full px-2.5 py-1 font-semibold ${status.configured ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
                {status.configured ? "Đã cấu hình lệnh MCP" : "Chưa cấu hình lệnh MCP"}
              </span>
              <span className={`rounded-full px-2.5 py-1 font-semibold ${status.connected ? "bg-sky-50 text-sky-700" : "bg-slate-100 text-slate-600"}`}>
                {status.connected ? "Đã kết nối" : "Chưa kết nối"}
              </span>
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void loadTools()}
            disabled={isBusy || !status.configured}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plug size={15} />
            {isBusy ? "Đang kết nối..." : status.connected ? "Tải lại công cụ" : "Kết nối"}
          </button>
          {status.connected && (
            <button
              type="button"
              onClick={() => void disconnect()}
              disabled={isBusy}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Power size={15} />
              Ngắt kết nối
            </button>
          )}
        </div>
      </header>

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
        <div className="flex items-start gap-2">
          <ShieldCheck size={18} className="mt-0.5 shrink-0" />
          <p>
            Mỗi lần gọi công cụ đều cần xác nhận riêng. Kiểm tra kỹ tên công cụ và tham số trước khi duyệt;
            nội dung có thể được gửi tới bot hoặc tác động đến đội OpenMausBot đang chạy. Kết nối MCP thành công
            chưa đảm bảo bot đã ghép phiên. Nếu công cụ báo cần pairing, mở OpenMausBot → Settings → Phone →
            Set up a phone để tạo mã dùng một lần, đổi mã tại loopback API như hướng dẫn trong README, rồi đặt
            OPENMAUSBOT_TOKEN cùng OMB_PORT hoặc OPENMAUSBOT_URL trong .env phía máy chủ và khởi động lại ERP.
            Không nhập pairing code/token vào ERP, chat, hoặc trình duyệt.
          </p>
        </div>
      </div>

      {!status.configured && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-700">
          <h4 className="font-bold text-slate-900">Cấu hình kết nối phía máy chủ</h4>
          <p className="mt-2">
            Cài lệnh MCP chính thức trên máy ERP và khởi động OpenMausBot desktop. Để trống URL/port để
            tự dò desktop cục bộ; có thể ghim cổng đang dùng hoặc cấu hình máy chủ HTTPS từ xa:
          </p>
          <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-950 p-3 text-xs text-slate-100">
            OPENMAUSBOT_MCP_COMMAND=openmausbot{"\n"}OPENMAUSBOT_MCP_ARGS=[&quot;mcp&quot;]{"\n"}# Optional local port: OMB_PORT=8799{"\n"}# Remote only: OPENMAUSBOT_URL=https://your-openmausbot-host
          </pre>
          <p className="mt-2 text-xs text-slate-500">
            Chỉ dùng HTTP cho loopback; máy chủ từ xa phải dùng HTTPS. Nếu dùng token, đặt
            OPENMAUSBOT_TOKEN phía máy chủ và chỉ định URL hoặc OMB_PORT. Không dán token vào trình duyệt
            hoặc commit vào Git; xem hướng dẫn upstream để cài lệnh và ghép nối.
          </p>
        </div>
      )}

      {status.connected && (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <h4 className="font-bold text-slate-900">Công cụ MCP ({tools.length})</h4>
              <button
                type="button"
                onClick={() => void loadTools()}
                disabled={isBusy}
                aria-label="Tải lại danh sách công cụ"
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
              >
                <RefreshCw size={16} />
              </button>
            </div>

            {tools.length === 0 ? (
              <p className="text-sm text-slate-500">OpenMausBot chưa công bố công cụ MCP nào.</p>
            ) : (
              <>
                <label className="block space-y-1.5 text-sm font-medium text-slate-700">
                  Công cụ
                  <select
                    value={selectedToolName}
                    onChange={(event) => setSelectedToolName(event.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5"
                  >
                    {tools.map((tool) => (
                      <option key={tool.name} value={tool.name}>{tool.title || tool.name}</option>
                    ))}
                  </select>
                </label>

                {selectedTool?.description && (
                  <p className="text-sm leading-relaxed text-slate-600">{selectedTool.description}</p>
                )}

                <label className="block space-y-1.5 text-sm font-medium text-slate-700">
                  Tham số JSON
                  <textarea
                    value={argsText}
                    onChange={(event) => setArgsText(event.target.value)}
                    rows={9}
                    spellCheck={false}
                    className="w-full resize-y rounded-lg border border-slate-300 bg-slate-950 p-3 font-mono text-xs text-slate-100"
                    aria-label="Tham số công cụ dạng JSON"
                  />
                </label>

                {selectedTool && (
                  <details className="rounded-lg border border-slate-200 p-3">
                    <summary className="cursor-pointer text-xs font-semibold text-slate-600">Lược đồ tham số</summary>
                    <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap text-xs text-slate-600">
                      {JSON.stringify(selectedTool.inputSchema, null, 2)}
                    </pre>
                  </details>
                )}

                <button
                  type="button"
                  onClick={() => void prepareCall()}
                  disabled={isBusy || !selectedTool}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  <AlertTriangle size={15} />
                  Chuẩn bị và xem xác nhận
                </button>
              </>
            )}
          </div>

          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h4 className="font-bold text-slate-900">Kết quả</h4>
            {errorText && (
              <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                {errorText}
              </div>
            )}
            {resultText ? (
              <pre className="max-h-[36rem] overflow-auto whitespace-pre-wrap rounded-lg bg-slate-950 p-4 text-xs text-slate-100">
                {resultText}
              </pre>
            ) : (
              <div className="flex min-h-40 items-center justify-center rounded-lg border border-dashed border-slate-300 text-center text-sm text-slate-500">
                Kết quả công cụ sẽ hiển thị sau khi bạn xác nhận thực thi.
              </div>
            )}
          </div>
        </div>
      )}

      {errorText && !status.connected && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          {errorText}
        </div>
      )}

      {pendingCall && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true" aria-labelledby="openmausbot-confirm-title">
          <div className="w-full max-w-2xl space-y-4 rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="rounded-lg bg-amber-100 p-2 text-amber-800"><AlertTriangle size={19} /></div>
              <div>
                <h3 id="openmausbot-confirm-title" className="font-bold text-slate-900">Xác nhận hành động OpenMausBot</h3>
                <p className="mt-1 text-sm text-slate-600">
                  Bạn sắp gọi <code className="rounded bg-slate-100 px-1.5 py-0.5">{pendingCall.tool.name}</code>.
                  Xác nhận này chỉ dùng một lần và hết hạn lúc {new Date(pendingCall.expiresAt).toLocaleTimeString()}.
                </p>
              </div>
            </div>
            {pendingCall.tool.description && <p className="text-sm text-slate-700">{pendingCall.tool.description}</p>}
            <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-950 p-4 text-xs text-slate-100">
              {JSON.stringify(pendingCall.args, null, 2)}
            </pre>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingCall(null)}
                disabled={isBusy}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => void confirmCall()}
                disabled={isBusy}
                className="inline-flex items-center gap-2 rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-600 disabled:opacity-50"
              >
                <CheckCircle2 size={15} />
                {isBusy ? "Đang thực thi..." : "Xác nhận và thực thi"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
