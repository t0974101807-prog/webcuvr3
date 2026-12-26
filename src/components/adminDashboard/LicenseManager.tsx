import { FormEvent, useCallback, useEffect, useState } from "react";
import { Check, Copy, KeyRound, Plus, RefreshCw, ShieldOff } from "lucide-react";
import { fetchApi } from "../../utils/api";

interface LicenseKey {
  id: string;
  key_prefix: string;
  label: string;
  status: "active" | "expired" | "revoked";
  max_activations: number;
  activation_count: number;
  expires_at: string | null;
  created_at: string;
  revoked_at: string | null;
}

interface CreatedLicense {
  id: string;
  key: string;
  expiresAt: string | null;
}

interface CreatedOfflineLicense {
  licenseToken: string;
  expiresAt: string | null;
  installationId: string;
}

function formatDate(value: string | null): string {
  if (!value) return "Không thời hạn";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("vi-VN");
}

function responseError(result: unknown, fallback: string): string {
  if (result && typeof result === "object" && "error" in result && typeof result.error === "string") {
    return result.error;
  }
  return fallback;
}

export default function LicenseManager() {
  const [keys, setKeys] = useState<LicenseKey[]>([]);
  const [label, setLabel] = useState("");
  const [maxActivations, setMaxActivations] = useState("5");
  const [validDays, setValidDays] = useState("");
  const [createdLicense, setCreatedLicense] = useState<CreatedLicense | null>(null);
  const [targetInstallationId, setTargetInstallationId] = useState("");
  const [offlineValidDays, setOfflineValidDays] = useState("");
  const [createdOfflineLicense, setCreatedOfflineLicense] = useState<CreatedOfflineLicense | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const loadKeys = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const response = await fetchApi("/api/licensing/keys");
      const result = await response.json();
      if (!response.ok || !result?.success || !Array.isArray(result.keys)) {
        throw new Error(responseError(result, "Không thể tải danh sách key."));
      }
      setKeys(result.keys as LicenseKey[]);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Không thể tải danh sách key.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadKeys();
  }, [loadKeys]);

  const createKey = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);
    setError("");
    setNotice("");
    setCreatedLicense(null);
    try {
      const response = await fetchApi("/api/licensing/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label,
          maxActivations: Number(maxActivations),
          validDays: validDays ? Number(validDays) : null,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result?.success || typeof result.license?.key !== "string") {
        throw new Error(responseError(result, "Không thể tạo key."));
      }
      setCreatedLicense(result.license as CreatedLicense);
      setNotice("Key đã được tạo. Hãy sao chép và gửi cho người dùng; máy chủ chỉ hiển thị key đầy đủ lần này.");
      setLabel("");
      await loadKeys();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Không thể tạo key.");
    } finally {
      setIsSaving(false);
    }
  };

  const issueOfflineLicense = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);
    setError("");
    setNotice("");
    setCreatedOfflineLicense(null);

    try {
      const response = await fetchApi("/api/licensing/licenses/issue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          installationId: targetInstallationId.trim(),
          validDays: offlineValidDays ? Number(offlineValidDays) : null,
        }),
      });

      const result = await response.json();
      if (!response.ok || !result?.success || typeof result.licenseToken !== "string") {
        throw new Error(responseError(result, "Không thể cấp giấy phép offline."));
      }

      setCreatedOfflineLicense({
        licenseToken: result.licenseToken,
        expiresAt: result.expiresAt ?? null,
        installationId: result.installationId,
      });
      setNotice("Đã cấp giấy phép offline. Sao chép mã và gửi đúng khách hàng có Installation ID tương ứng.");
      setTargetInstallationId("");
    } catch (issueError) {
      setError(issueError instanceof Error ? issueError.message : "Không thể cấp giấy phép offline.");
    } finally {
      setIsSaving(false);
    }
  };

  const copyOfflineLicense = async () => {
    if (!createdOfflineLicense) return;
    try {
      await navigator.clipboard.writeText(createdOfflineLicense.licenseToken);
      setNotice("Đã sao chép giấy phép offline.");
    } catch {
      setError("Không thể sao chép tự động. Vui lòng chọn và sao chép mã giấy phép.");
    }
  };

  const revokeKey = async (license: LicenseKey) => {
    if (!window.confirm(`Thu hồi key ${license.key_prefix}...? Thiết bị đã kích hoạt sẽ mất quyền truy cập.`)) return;
    setError("");
    setNotice("");
    try {
      const response = await fetchApi(`/api/licensing/keys/${encodeURIComponent(license.id)}/revoke`, {
        method: "POST",
      });
      const result = await response.json();
      if (!response.ok || !result?.success) throw new Error(responseError(result, "Không thể thu hồi key."));
      setNotice(`Đã thu hồi key ${license.key_prefix}.`);
      await loadKeys();
    } catch (revokeError) {
      setError(revokeError instanceof Error ? revokeError.message : "Không thể thu hồi key.");
    }
  };

  const copyKey = async () => {
    if (!createdLicense) return;
    try {
      await navigator.clipboard.writeText(createdLicense.key);
      setNotice("Đã sao chép key vào bộ nhớ tạm.");
    } catch {
      setError("Không thể sao chép tự động. Vui lòng chọn và sao chép key hiển thị bên dưới.");
    }
  };

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Bản quyền ứng dụng</h2>
          <p className="mt-1 text-sm text-slate-500">Tạo, theo dõi và thu hồi key desktop. Key chỉ hiển thị đầy đủ ngay sau khi tạo.</p>
        </div>
        <button type="button" onClick={() => void loadKeys()} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
          <RefreshCw size={16} className={isLoading ? "animate-spin" : ""} /> Làm mới
        </button>
      </header>

      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

      {createdLicense && (
        <div className="rounded-xl border border-teal-200 bg-teal-50 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-teal-950">Key mới — lưu lại trước khi rời trang</p>
              <p className="mt-2 break-all rounded-lg bg-white p-3 font-mono text-sm text-slate-900">{createdLicense.key}</p>
              <p className="mt-2 text-xs text-teal-900">Hết hạn: {formatDate(createdLicense.expiresAt)}</p>
            </div>
            <button type="button" onClick={() => void copyKey()} aria-label="Sao chép key" className="rounded-lg border border-teal-300 bg-white p-2 text-teal-900 hover:bg-teal-100">
              <Copy size={17} />
            </button>
          </div>
        </div>
      )}

      <section className="space-y-4 rounded-xl border border-teal-200 bg-teal-50/50 p-4">
        <div>
          <h3 className="font-bold text-slate-800">Cấp giấy phép offline cho một máy</h3>
          <p className="mt-1 text-sm text-slate-600">
            Nhập Installation ID khách gửi. Giấy phép được ký số và chỉ sử dụng được trên máy đó.
          </p>
        </div>
        <form onSubmit={issueOfflineLicense} className="grid gap-3 md:grid-cols-[2fr_1fr_auto]">
          <label className="text-sm font-medium text-slate-700">
            Installation ID
            <input
              required
              value={targetInstallationId}
              onChange={(event) => setTargetInstallationId(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm"
              placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
            />
          </label>
          <label className="text-sm font-medium text-slate-700">
            Thời hạn (ngày)
            <input
              type="number"
              min="1"
              max="3650"
              value={offlineValidDays}
              onChange={(event) => setOfflineValidDays(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              placeholder="Trống = vĩnh viễn"
            />
          </label>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={isSaving || !targetInstallationId.trim()}
              className="w-full rounded-lg bg-teal-900 px-4 py-2.5 font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {isSaving ? "Đang cấp..." : "Cấp giấy phép"}
            </button>
          </div>
        </form>

        {createdOfflineLicense && (
          <div className="rounded-lg border border-teal-200 bg-white p-3">
            <p className="text-sm font-semibold text-teal-900">Giấy phép đã cấp</p>
            <p className="mt-1 text-xs text-slate-500">
              Máy: {createdOfflineLicense.installationId}
              {" · "}Hết hạn: {formatDate(createdOfflineLicense.expiresAt)}
            </p>
            <textarea
              readOnly
              value={createdOfflineLicense.licenseToken}
              rows={4}
              className="mt-3 w-full break-all rounded-lg border border-slate-300 p-3 font-mono text-xs"
            />
            <button
              type="button"
              onClick={() => void copyOfflineLicense()}
              className="mt-2 inline-flex items-center gap-2 rounded-lg bg-teal-900 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-800"
            >
              <Copy size={15} /> Sao chép giấy phép
            </button>
          </div>
        )}
      </section>

      <form onSubmit={createKey} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-4">
        <label className="text-sm font-medium text-slate-700">
          Tên / đơn vị
          <input value={label} onChange={(event) => setLabel(event.target.value)} maxLength={120} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" placeholder="Ví dụ: Văn phòng Hà Nội" />
        </label>
        <label className="text-sm font-medium text-slate-700">
          Số thiết bị
          <input type="number" min="1" max="100" required value={maxActivations} onChange={(event) => setMaxActivations(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
        </label>
        <label className="text-sm font-medium text-slate-700">
          Thời hạn (ngày)
          <input type="number" min="1" max="3650" value={validDays} onChange={(event) => setValidDays(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" placeholder="Để trống = không thời hạn" />
        </label>
        <div className="flex items-end">
          <button type="submit" disabled={isSaving} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-900 px-4 py-2.5 font-semibold text-white hover:bg-teal-800 disabled:opacity-50">
            <Plus size={17} /> {isSaving ? "Đang tạo..." : "Tạo key"}
          </button>
        </div>
      </form>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Key / đơn vị</th>
              <th className="px-4 py-3">Thiết bị</th>
              <th className="px-4 py-3">Hết hạn</th>
              <th className="px-4 py-3">Trạng thái</th>
              <th className="px-4 py-3">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">Đang tải...</td></tr>
            ) : keys.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">Chưa có key bản quyền.</td></tr>
            ) : keys.map((license) => (
              <tr key={license.id}>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2 font-mono font-semibold text-slate-800"><KeyRound size={15} />{license.key_prefix}…</div>
                  <div className="mt-1 text-xs text-slate-500">{license.label || "Chưa đặt tên"}</div>
                </td>
                <td className="px-4 py-3">{license.activation_count}/{license.max_activations}</td>
                <td className="px-4 py-3">{formatDate(license.expires_at)}</td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${license.status === "active" ? "bg-emerald-100 text-emerald-800" : license.status === "expired" ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"}`}>
                    {license.status === "active" ? "Đang hoạt động" : license.status === "expired" ? "Đã hết hạn" : "Đã thu hồi"}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {license.status === "active" && (
                    <button type="button" onClick={() => void revokeKey(license)} className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50">
                      <ShieldOff size={14} /> Thu hồi
                    </button>
                  )}
                  {license.status === "revoked" && <span className="inline-flex items-center gap-1 text-xs text-slate-400"><Check size={14} /> Đã khóa</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
