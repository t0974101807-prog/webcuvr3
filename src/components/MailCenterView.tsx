import React, { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Download, Inbox, Mail, Plus, RefreshCw, Search, Send, Settings2, ShieldCheck, Trash2, Users } from "lucide-react";
import { fetchApi } from "../utils/api";

interface MailAccount {
  id: string;
  name: string;
  email: string;
  mailboxType: "shared" | "individual";
  isSystemDefault: boolean;
  ownerUserId: number | null;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser: string;
  hasSmtpPassword: boolean;
  imapHost: string;
  imapPort: number;
  imapSecure: boolean;
  imapUser: string;
  hasImapPassword: boolean;
  memberIds: number[];
  canManage: boolean;
  canSend: boolean;
  updatedAt: string;
}

interface MailMessage {
  uid: number;
  subject: string;
  from: Array<{ name: string; address: string }>;
  to: string[];
  date: string | null;
  flags: string[];
  size: number;
}

interface MailFolder {
  path: string;
  name: string;
  specialUse: string | null;
}

interface MailUser {
  id: number;
  name: string;
  username: string;
  email: string;
  role: string;
}

interface MailForm {
  name: string;
  email: string;
  mailboxType: "shared" | "individual";
  isSystemDefault: boolean;
  smtpHost: string;
  smtpPort: string;
  smtpSecure: boolean;
  smtpUser: string;
  smtpPassword: string;
  imapHost: string;
  imapPort: string;
  imapSecure: boolean;
  imapUser: string;
  imapPassword: string;
  memberIds: number[];
}

const EMPTY_FORM: MailForm = {
  name: "",
  email: "",
  mailboxType: "individual",
  isSystemDefault: false,
  smtpHost: "",
  smtpPort: "587",
  smtpSecure: false,
  smtpUser: "",
  smtpPassword: "",
  imapHost: "",
  imapPort: "993",
  imapSecure: true,
  imapUser: "",
  imapPassword: "",
  memberIds: [],
};

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetchApi(url, options);
  const result = await response.json() as { success?: boolean; error?: string; data?: T };
  if (!response.ok || !result.success) {
    throw new Error(result.error || `Yêu cầu thất bại (${response.status}).`);
  }
  return result.data as T;
}

function jsonOptions(method: string, value: unknown): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(value),
  };
}

function displayDate(value: string | null): string {
  if (!value) return "Không có ngày";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("vi-VN");
}

export default function MailCenterView({ canManageAccounts }: { canManageAccounts: boolean }) {
  const [activeSection, setActiveSection] = useState<"mailbox" | "accounts" | "bulk" | "monitoring">("mailbox");
  const [accounts, setAccounts] = useState<MailAccount[]>([]);
  const [users, setUsers] = useState<MailUser[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [accountSearch, setAccountSearch] = useState("");
  const [bulkDomain, setBulkDomain] = useState("");
  const [bulkNames, setBulkNames] = useState("");
  const [bulkAddresses, setBulkAddresses] = useState<Array<{ name: string; username: string; email: string }>>([]);
  const [folders, setFolders] = useState<MailFolder[]>([]);
  const [folder, setFolder] = useState("INBOX");
  const [messages, setMessages] = useState<MailMessage[]>([]);
  const [selectedMessage, setSelectedMessage] = useState<{ uid: number; subject: string; from: string; to: string; date: string | null; text: string; attachments: Array<{ filename?: string; contentType: string; size: number }> } | null>(null);
  const [logs, setLogs] = useState<Array<{ id: string; recipients: string; subject: string; status: string; createdAt: string }>>([]);
  const [form, setForm] = useState<MailForm>(EMPTY_FORM);
  const [editingId, setEditingId] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [recipient, setRecipient] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const selectedAccount = useMemo(() => accounts.find((account) => account.id === selectedId) || null, [accounts, selectedId]);
  const filteredAccounts = useMemo(() => {
    const query = accountSearch.trim().toLocaleLowerCase("vi");
    if (!query) return accounts;
    return accounts.filter((account) => `${account.name} ${account.email} ${account.smtpHost} ${account.imapHost}`.toLocaleLowerCase("vi").includes(query));
  }, [accounts, accountSearch]);

  function prepareBulkAddresses() {
    const domain = bulkDomain.trim().replace(/^@/, "").toLocaleLowerCase("en");
    const names = bulkNames.split(/\r?\n/).map((name) => name.trim()).filter(Boolean);
    if (!/^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(domain)) {
      setError("Nhập domain hợp lệ, ví dụ congty.vn.");
      return;
    }
    if (!names.length || names.length > 200) {
      setError("Nhập từ 1 đến 200 tên nhân viên, mỗi dòng một tên.");
      return;
    }
    const usedUsernames = new Set<string>();
    const rows = names.map((name) => {
      const base = name.normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/đ/gi, "d")
        .toLocaleLowerCase("en").replace(/[^a-z0-9]+/g, ".").replace(/^\.+|\.+$/g, "").slice(0, 60) || "nhanvien";
      let username = base;
      let suffix = 2;
      while (usedUsernames.has(username)) username = `${base}.${suffix++}`;
      usedUsernames.add(username);
      return { name, username, email: `${username}@${domain}` };
    });
    setBulkAddresses(rows);
    setError("");
    setNotice(`Đã chuẩn bị ${rows.length} địa chỉ. Chưa có mailbox nào được tạo tại nhà cung cấp.`);
  }

  function downloadBulkCsv() {
    if (!bulkAddresses.length) return;
    const csvEscape = (value: string) => {
      const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const csv = ["Tên nhân viên,Tên đăng nhập,Email", ...bulkAddresses.map((row) =>
      [row.name, row.username, row.email].map(csvEscape).join(","),
    )].join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "danh-sach-chuan-bi-mailbox.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function reloadAccounts(preferredId?: string) {
    const data = await requestJson<MailAccount[]>("/api/system/mail/accounts");
    setAccounts(data);
    const nextId = preferredId && data.some((account) => account.id === preferredId)
      ? preferredId
      : data.some((account) => account.id === selectedId) ? selectedId : data[0]?.id || "";
    setSelectedId(nextId);
  }

  useEffect(() => {
    void reloadAccounts().catch((loadError: unknown) => setError(loadError instanceof Error ? loadError.message : "Không tải được hộp thư."));
  }, []);

  useEffect(() => {
    if (!showForm || !canManageAccounts) return;
    void requestJson<MailUser[]>("/api/system/mail/users")
      .then(setUsers)
      .catch((loadError: unknown) => setError(loadError instanceof Error ? loadError.message : "Không tải được danh sách người dùng."));
  }, [showForm, canManageAccounts]);

  useEffect(() => {
    if (!selectedId) {
      setFolders([]);
      setMessages([]);
      setLogs([]);
      setSelectedMessage(null);
      return;
    }
    let cancelled = false;
    setError("");
    void Promise.all([
      requestJson<MailFolder[]>(`/api/system/mail/accounts/${selectedId}/folders`),
      requestJson<MailMessage[]>(`/api/system/mail/accounts/${selectedId}/messages?folder=${encodeURIComponent(folder)}`),
      requestJson<Array<{ id: string; recipients: string; subject: string; status: string; createdAt: string }>>(`/api/system/mail/accounts/${selectedId}/logs`),
    ]).then(([nextFolders, nextMessages, nextLogs]) => {
      if (cancelled) return;
      setFolders(nextFolders);
      setMessages(nextMessages);
      setLogs(nextLogs);
      setSelectedMessage(null);
    }).catch((loadError: unknown) => {
      if (!cancelled) setError(loadError instanceof Error ? loadError.message : "Không thể kết nối hộp thư.");
    });
    return () => { cancelled = true; };
  }, [selectedId, folder, refreshKey]);

  function beginCreate() {
    setEditingId("");
    setForm({ ...EMPTY_FORM });
    setShowForm(true);
    setActiveSection("accounts");
    setError("");
    setNotice("");
  }

  function beginEdit(account: MailAccount) {
    setActiveSection("accounts");
    setEditingId(account.id);
    setForm({
      name: account.name,
      email: account.email,
      mailboxType: account.mailboxType,
      isSystemDefault: account.isSystemDefault,
      smtpHost: account.smtpHost,
      smtpPort: String(account.smtpPort),
      smtpSecure: account.smtpSecure,
      smtpUser: account.smtpUser,
      smtpPassword: "",
      imapHost: account.imapHost,
      imapPort: String(account.imapPort),
      imapSecure: account.imapSecure,
      imapUser: account.imapUser,
      imapPassword: "",
      memberIds: account.memberIds,
    });
    setShowForm(true);
    setError("");
    setNotice("");
  }

  function updateForm<K extends keyof MailForm>(key: K, value: MailForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function saveAccount(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    const payload = {
      ...form,
      smtpPort: Number(form.smtpPort),
      imapPort: Number(form.imapPort),
      isSystemDefault: form.mailboxType === "shared" && form.isSystemDefault,
      memberIds: form.mailboxType === "shared" ? form.memberIds : [],
    };
    try {
      const saved = await requestJson<MailAccount>(
        editingId ? `/api/system/mail/accounts/${editingId}` : "/api/system/mail/accounts",
        jsonOptions(editingId ? "PUT" : "POST", payload),
      );
      if (saved.mailboxType === "shared" && saved.canManage) {
        await requestJson(`/api/system/mail/accounts/${saved.id}/members`, jsonOptions("PUT", { memberIds: form.memberIds }));
      }
      await reloadAccounts(saved.id);
      setShowForm(false);
      setNotice(editingId ? "Đã cập nhật cấu hình hộp thư." : "Đã thêm hộp thư. Hãy kiểm tra kết nối trước khi sử dụng.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Không lưu được cấu hình.");
    } finally {
      setBusy(false);
    }
  }

  async function testConnection(protocol: "smtp" | "imap") {
    if (!selectedAccount) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetchApi(`/api/system/mail/accounts/${selectedAccount.id}/test`, jsonOptions("POST", { protocol }));
      const result = await response.json() as { success?: boolean; error?: string; message?: string };
      if (!response.ok || !result.success) throw new Error(result.error || "Kiểm tra kết nối thất bại.");
      setNotice(result.message || "Kết nối thành công.");
    } catch (testError) {
      setError(testError instanceof Error ? testError.message : "Không thể kiểm tra kết nối.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteAccount(account: MailAccount) {
    if (!window.confirm(`Xóa cấu hình hộp thư ${account.email}?`)) return;
    setBusy(true);
    setError("");
    try {
      await requestJson(`/api/system/mail/accounts/${account.id}`, { method: "DELETE" });
      await reloadAccounts();
      setNotice("Đã xóa cấu hình hộp thư.");
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Không xóa được hộp thư.");
    } finally {
      setBusy(false);
    }
  }

  async function openMessage(message: MailMessage) {
    if (!selectedAccount) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetchApi(`/api/system/mail/accounts/${selectedAccount.id}/messages/${message.uid}?folder=${encodeURIComponent(folder)}`);
      const result = await response.json() as { success?: boolean; error?: string; data?: typeof selectedMessage };
      if (!response.ok || !result.success || !result.data) throw new Error(result.error || "Không mở được thư.");
      setSelectedMessage(result.data);
    } catch (messageError) {
      setError(messageError instanceof Error ? messageError.message : "Không mở được thư.");
    } finally {
      setBusy(false);
    }
  }

  async function sendMessage(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedAccount) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetchApi(`/api/system/mail/accounts/${selectedAccount.id}/send`, jsonOptions("POST", { to: recipient, subject, text: body }));
      const result = await response.json() as { success?: boolean; error?: string };
      if (!response.ok || !result.success) throw new Error(result.error || "Không gửi được thư.");
      setRecipient("");
      setSubject("");
      setBody("");
      setNotice("Đã gửi email.");
      setRefreshKey((key) => key + 1);
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : "Không gửi được thư.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[var(--color-primary)]">
            <Mail size={24} />
            <h2 className="text-2xl font-bold font-serif">Mail Center</h2>
          </div>
          <p className="mt-1 text-sm text-slate-500">Cấu hình kết nối, quản lý hộp thư và theo dõi hoạt động gửi/nhận email.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => { void reloadAccounts().catch((loadError: unknown) => setError(loadError instanceof Error ? loadError.message : "Không tải được hộp thư.")); setRefreshKey((key) => key + 1); }} disabled={busy} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            <RefreshCw size={16} /> Làm mới
          </button>
          {canManageAccounts && <button type="button" onClick={beginCreate} className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-primary)] px-3 py-2 text-sm font-semibold text-white hover:opacity-90">
            <Plus size={16} /> Thêm / cấu hình hộp thư
          </button>}
        </div>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <button type="button" onClick={() => setActiveSection("mailbox")} className={`rounded-xl border p-4 text-left transition-colors ${activeSection === "mailbox" ? "border-[var(--color-primary)] bg-amber-50/60 shadow-sm" : "border-slate-200 bg-white hover:bg-slate-50"}`}>
          <span className="flex items-center gap-2 font-semibold text-slate-800"><Inbox size={18} className="text-[var(--color-primary)]" /> Hộp thư</span>
          <span className="mt-1 block text-sm text-slate-500">Đọc thư đến và soạn thư gửi đi</span>
        </button>
        <button type="button" onClick={() => setActiveSection("accounts")} className={`rounded-xl border p-4 text-left transition-colors ${activeSection === "accounts" ? "border-[var(--color-primary)] bg-amber-50/60 shadow-sm" : "border-slate-200 bg-white hover:bg-slate-50"}`}>
          <span className="flex items-center gap-2 font-semibold text-slate-800"><Settings2 size={18} className="text-[var(--color-primary)]" /> Tài khoản & cấu hình</span>
          <span className="mt-1 block text-sm text-slate-500">{accounts.length} hộp thư · SMTP, IMAP và phân quyền</span>
        </button>
        {canManageAccounts && <button type="button" onClick={() => setActiveSection("bulk")} className={`rounded-xl border p-4 text-left transition-colors ${activeSection === "bulk" ? "border-[var(--color-primary)] bg-amber-50/60 shadow-sm" : "border-slate-200 bg-white hover:bg-slate-50"}`}>
          <span className="flex items-center gap-2 font-semibold text-slate-800"><Users size={18} className="text-[var(--color-primary)]" /> Tạo email hàng loạt</span>
          <span className="mt-1 block text-sm text-slate-500">Chuẩn bị danh sách địa chỉ nhân viên</span>
        </button>}
        <button type="button" onClick={() => setActiveSection("monitoring")} className={`rounded-xl border p-4 text-left transition-colors ${activeSection === "monitoring" ? "border-[var(--color-primary)] bg-amber-50/60 shadow-sm" : "border-slate-200 bg-white hover:bg-slate-50"}`}>
          <span className="flex items-center gap-2 font-semibold text-slate-800"><ShieldCheck size={18} className="text-[var(--color-primary)]" /> Kiểm tra & nhật ký</span>
          <span className="mt-1 block text-sm text-slate-500">Kiểm tra kết nối và theo dõi trạng thái gửi</span>
        </button>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
        <ShieldCheck className="mt-0.5 shrink-0" size={18} />
        <div>
          <p className="font-semibold">Tạo mailbox qua nhà cung cấp</p>
          <p className="mt-1">Bạn có thể thêm và cấu hình hộp thư đã được cấp. Tạo mailbox mới trực tiếp tại nhà cung cấp cần chọn domain và kết nối API quản trị chính thức; tính năng này chưa được bật vì chưa có nhà cung cấp/domain.</p>
        </div>
      </div>

      {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {notice && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}

      {activeSection === "accounts" && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold text-slate-800">Tài khoản email</h3>
              <p className="mt-1 text-sm text-slate-500">Thêm hộp thư đã được nhà cung cấp tạo, sau đó cấu hình kết nối và quyền sử dụng.</p>
            </div>
            {canManageAccounts && <button type="button" onClick={beginCreate} className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-primary)] px-3 py-2 text-sm font-semibold text-white hover:opacity-90">
              <Plus size={16} /> Thêm hộp thư
            </button>}
          </div>
          <label className="relative block">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={accountSearch} onChange={(event) => setAccountSearch(event.target.value)} placeholder="Tìm theo tên, email hoặc máy chủ..." className="w-full rounded-lg border border-slate-200 py-2.5 pl-9 pr-3 text-sm text-slate-800 outline-none transition focus:border-[var(--color-primary)] focus:ring-2 focus:ring-amber-100" />
          </label>
          {accounts.length ? (
            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {filteredAccounts.map((account) => (
                <div key={account.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <button type="button" onClick={() => { setSelectedId(account.id); setActiveSection("mailbox"); }} className="min-w-0 flex-1 text-left">
                    <span className="block truncate font-semibold text-slate-800">{account.name}</span>
                    <span className="mt-1 block truncate text-sm text-slate-500">{account.email}</span>
                    <span className="mt-2 inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">{account.mailboxType === "shared" ? "Hộp thư chung" : "Hộp thư cá nhân"}{account.isSystemDefault ? " · Mặc định hệ thống" : ""}</span>
                  </button>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500">SMTP {account.hasSmtpPassword ? "đã cấu hình" : "chưa đủ cấu hình"} · IMAP {account.hasImapPassword ? "đã cấu hình" : "chưa đủ cấu hình"}</span>
                    {account.canManage && <button type="button" onClick={() => beginEdit(account)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"><Settings2 size={15} /> Cấu hình</button>}
                  </div>
                </div>
              ))}
              {!filteredAccounts.length && <p className="p-6 text-center text-sm text-slate-500">Không tìm thấy hộp thư phù hợp.</p>}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
              <Mail size={28} className="mx-auto text-slate-400" />
              <p className="mt-3 font-medium text-slate-700">Chưa có hộp thư nào được thêm</p>
              <p className="mt-1 text-sm text-slate-500">Thêm cấu hình cho mailbox đã được tạo tại nhà cung cấp email.</p>
            </div>
          )}
        </section>
      )}

      {canManageAccounts && activeSection === "bulk" && (
        <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
          <div className="flex flex-wrap items-start gap-3">
            <div className="rounded-xl bg-amber-50 p-3 text-[var(--color-primary)]"><Users size={22} /></div>
            <div className="min-w-0 flex-1">
              <h3 className="text-lg font-semibold text-slate-800">Chuẩn bị email nhân viên hàng loạt</h3>
              <p className="mt-1 text-sm text-slate-500">Tạo danh sách địa chỉ theo domain công ty để rà soát và nhập vào cổng quản trị email của nhà cung cấp.</p>
            </div>
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">Nhà cung cấp chưa kết nối</span>
          </div>

          <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-950">
            <p className="font-semibold">Chưa thể tạo mailbox thật từ ứng dụng</p>
            <p className="mt-1">Hiện chưa có domain hoặc API quản trị của Google Workspace, Microsoft 365, Zoho hay nhà cung cấp khác. Khu vực này chỉ chuẩn bị danh sách CSV; không đăng ký Gmail cá nhân và không giả lập kết quả tạo tài khoản.</p>
          </div>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <div className="space-y-4">
              <label className="block text-sm font-medium text-slate-700">Domain doanh nghiệp
                <input value={bulkDomain} onChange={(event) => { setBulkDomain(event.target.value); setBulkAddresses([]); }} placeholder="congty.vn" autoComplete="url" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm" />
              </label>
              <label className="block text-sm font-medium text-slate-700">Danh sách nhân viên
                <textarea value={bulkNames} onChange={(event) => { setBulkNames(event.target.value); setBulkAddresses([]); }} rows={8} maxLength={20000} placeholder={"Nguyễn Minh An\nTrần Thu Hà\nLê Quốc Bảo"} className="mt-1 w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 text-sm" />
                <span className="mt-1 block text-xs font-normal text-slate-500">Mỗi dòng một tên · tối đa 200 người. Tên sẽ được chuẩn hóa thành địa chỉ username@domain.</span>
              </label>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={prepareBulkAddresses} className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-primary)] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90"><Users size={16} /> Tạo bản xem trước</button>
                <button type="button" onClick={() => { setBulkAddresses([]); setBulkNames(""); setBulkDomain(""); setNotice(""); setError(""); }} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50">Xóa biểu mẫu</button>
              </div>
            </div>

            <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-semibold text-slate-800">Bản xem trước</h4>
                  <p className="text-xs text-slate-500">{bulkAddresses.length} địa chỉ đã chuẩn bị · chưa được provision</p>
                </div>
                <button type="button" onClick={downloadBulkCsv} disabled={!bulkAddresses.length} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"><Download size={15} /> Tải CSV</button>
              </div>
              {bulkAddresses.length ? (
                <div className="max-h-[28rem] overflow-auto rounded-lg border border-slate-200 bg-white">
                  <table className="w-full text-left text-sm">
                    <thead className="sticky top-0 bg-slate-100 text-xs uppercase tracking-wide text-slate-500">
                      <tr><th className="px-3 py-2.5">Nhân viên</th><th className="px-3 py-2.5">Địa chỉ email dự kiến</th></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {bulkAddresses.map((row) => <tr key={row.username}><td className="px-3 py-2.5 text-slate-700">{row.name}</td><td className="px-3 py-2.5 font-medium text-slate-800">{row.email}</td></tr>)}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="flex min-h-64 flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white px-6 text-center">
                  <Mail size={28} className="text-slate-300" />
                  <p className="mt-3 text-sm font-medium text-slate-700">Chưa có danh sách xem trước</p>
                  <p className="mt-1 max-w-sm text-xs text-slate-500">Nhập domain và tên nhân viên, sau đó chọn “Tạo bản xem trước”.</p>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {activeSection === "monitoring" && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <div>
            <h3 className="text-lg font-semibold text-slate-800">Kiểm tra và giám sát</h3>
            <p className="mt-1 text-sm text-slate-500">Kiểm tra SMTP/IMAP của hộp thư đang chọn và xem nhật ký gửi gần đây.</p>
          </div>
          {selectedAccount ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 p-4">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-800">{selectedAccount.name}</p>
                  <p className="truncate text-sm text-slate-500">{selectedAccount.email}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => void testConnection("smtp")} disabled={busy || !selectedAccount.canManage} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50">Kiểm tra SMTP</button>
                  <button type="button" onClick={() => void testConnection("imap")} disabled={busy || !selectedAccount.canManage} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50">Kiểm tra IMAP</button>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 p-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">SMTP</p><p className="mt-2 font-medium text-slate-800">{selectedAccount.smtpHost}:{selectedAccount.smtpPort}</p><p className="mt-1 text-sm text-slate-500">{selectedAccount.hasSmtpPassword ? "Thông tin đăng nhập đã lưu mã hóa" : "Cần bổ sung thông tin đăng nhập"}</p></div>
                <div className="rounded-lg border border-slate-200 p-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">IMAP</p><p className="mt-2 font-medium text-slate-800">{selectedAccount.imapHost}:{selectedAccount.imapPort}</p><p className="mt-1 text-sm text-slate-500">{selectedAccount.hasImapPassword ? "Thông tin đăng nhập đã lưu mã hóa" : "Cần bổ sung thông tin đăng nhập"}</p></div>
              </div>
              <section className="rounded-lg border border-slate-200 p-4">
                <h4 className="mb-3 font-semibold text-slate-800">Nhật ký hoạt động gửi</h4>
                <div className="max-h-80 space-y-3 overflow-auto">
                  {logs.length ? logs.map((log) => <div key={log.id} className="border-b border-slate-100 pb-2 text-sm last:border-0"><div className="flex justify-between gap-2"><span className="truncate font-medium text-slate-700">{log.subject}</span><span className={log.status === "sent" ? "text-emerald-700" : "text-red-700"}>{log.status === "sent" ? "Đã gửi" : "Lỗi"}</span></div><p className="truncate text-xs text-slate-500">{log.recipients}</p><p className="text-xs text-slate-400">{displayDate(log.createdAt)}</p></div>) : <p className="text-sm text-slate-500">Chưa có nhật ký gửi cho hộp thư này.</p>}
                </div>
              </section>
            </>
          ) : <p className="rounded-lg bg-slate-50 p-6 text-center text-sm text-slate-500">Thêm hoặc chọn hộp thư để kiểm tra kết nối và xem nhật ký.</p>}
        </section>
      )}

      {showForm && activeSection === "accounts" && (
        <form onSubmit={saveAccount} className="space-y-5 rounded-xl border border-slate-200 bg-slate-50 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-semibold text-slate-800">{editingId ? "Sửa cấu hình hộp thư" : "Thêm hộp thư đã được cấp"}</h3>
            <button type="button" onClick={() => setShowForm(false)} className="text-sm text-slate-500 hover:text-slate-800">Đóng</button>
          </div>
          <p className="text-sm text-slate-600">Bước này liên kết một mailbox đã được tạo tại nhà cung cấp. Ứng dụng chưa thể tự tạo mailbox bên ngoài khi chưa cấu hình API quản trị.</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-sm text-slate-700">Tên hiển thị<input required maxLength={100} value={form.name} onChange={(event) => updateForm("name", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" /></label>
            <label className="text-sm text-slate-700">Địa chỉ email<input required type="email" value={form.email} onChange={(event) => updateForm("email", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" /></label>
            {canManageAccounts && !editingId && (
              <label className="text-sm text-slate-700">Loại hộp thư<select value={form.mailboxType} onChange={(event) => { const mailboxType = event.target.value as MailForm["mailboxType"]; setForm((current) => ({ ...current, mailboxType, isSystemDefault: mailboxType === "shared" && current.isSystemDefault })); }} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"><option value="shared">Hộp thư chung</option><option value="individual">Hộp thư cá nhân</option></select></label>
            )}
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <fieldset className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
              <legend className="px-2 font-semibold text-slate-800">Máy chủ gửi SMTP</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm text-slate-700">Máy chủ<input required value={form.smtpHost} onChange={(event) => updateForm("smtpHost", event.target.value)} placeholder="smtp.example.com" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="text-sm text-slate-700">Cổng<input required type="number" min="1" max="65535" value={form.smtpPort} onChange={(event) => updateForm("smtpPort", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="text-sm text-slate-700">Tên đăng nhập<input required autoComplete="username" value={form.smtpUser} onChange={(event) => updateForm("smtpUser", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="text-sm text-slate-700">{editingId ? "Mật khẩu mới (để trống để giữ nguyên)" : "Mật khẩu"}<input required={!editingId} type="password" autoComplete="new-password" value={form.smtpPassword} onChange={(event) => updateForm("smtpPassword", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={form.smtpSecure} onChange={(event) => updateForm("smtpSecure", event.target.checked)} /> TLS trực tiếp (thường dùng cổng 465; bỏ chọn để dùng STARTTLS)</label>
            </fieldset>

            <fieldset className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
              <legend className="px-2 font-semibold text-slate-800">Máy chủ nhận IMAP</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm text-slate-700">Máy chủ<input required value={form.imapHost} onChange={(event) => updateForm("imapHost", event.target.value)} placeholder="imap.example.com" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="text-sm text-slate-700">Cổng<input required type="number" min="1" max="65535" value={form.imapPort} onChange={(event) => updateForm("imapPort", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="text-sm text-slate-700">Tên đăng nhập<input required autoComplete="username" value={form.imapUser} onChange={(event) => updateForm("imapUser", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="text-sm text-slate-700">{editingId ? "Mật khẩu mới (để trống để giữ nguyên)" : "Mật khẩu"}<input required={!editingId} type="password" autoComplete="new-password" value={form.imapPassword} onChange={(event) => updateForm("imapPassword", event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={form.imapSecure} onChange={(event) => updateForm("imapSecure", event.target.checked)} /> TLS trực tiếp (bỏ chọn để dùng STARTTLS)</label>
            </fieldset>
          </div>

          {form.mailboxType === "shared" && canManageAccounts && (
            <fieldset className="space-y-4 rounded-lg border border-slate-200 bg-white p-4">
              <legend className="px-2 font-semibold text-slate-800">Cấp quyền hộp thư chung</legend>
              <label className="flex items-start gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={form.isSystemDefault} onChange={(event) => updateForm("isSystemDefault", event.target.checked)} />
                <span>Dùng hộp thư này cho email hệ thống (ví dụ mã xác minh và phiếu lương). Chỉ chọn tài khoản công ty đã xác minh.</span>
              </label>
              {users.length ? <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {users.map((mailUser) => (
                  <label key={mailUser.id} className="flex items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" checked={form.memberIds.includes(mailUser.id)} onChange={(event) => updateForm("memberIds", event.target.checked ? [...form.memberIds, mailUser.id] : form.memberIds.filter((id) => id !== mailUser.id))} />
                    <span>{mailUser.name || mailUser.username} <span className="text-slate-400">({mailUser.role})</span></span>
                  </label>
                ))}
              </div> : <p className="text-sm text-slate-500">Chưa tải được danh sách người dùng hoặc chưa có người dùng nội bộ.</p>}
            </fieldset>
          )}

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700">Hủy</button>
            <button type="submit" disabled={busy} className="rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Đang lưu..." : "Lưu cấu hình"}</button>
          </div>
        </form>
      )}

      {activeSection === "mailbox" && !accounts.length && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
          <Inbox size={30} className="mx-auto text-slate-400" />
          <h3 className="mt-3 font-semibold text-slate-800">Chưa có hộp thư được kết nối</h3>
          <p className="mt-1 text-sm text-slate-500">Thêm cấu hình nhà cung cấp để bật gửi và nhận thư.</p>
        </div>
      )}
      {activeSection === "mailbox" && accounts.length > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <label className="min-w-60 flex-1 text-sm text-slate-600">Hộp thư
              <select value={selectedId} onChange={(event) => { setSelectedId(event.target.value); setFolder("INBOX"); }} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-800">
                {accounts.map((account) => <option key={account.id} value={account.id}>{account.name} — {account.email} ({account.mailboxType === "shared" ? "chung" : "cá nhân"})</option>)}
              </select>
            </label>
            {selectedAccount && (
              <div className="flex gap-2 self-end">
                {selectedAccount.canManage && <button type="button" onClick={() => beginEdit(selectedAccount)} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"><Settings2 size={16} /> Cấu hình</button>}
                {selectedAccount.canManage && <button type="button" onClick={() => void deleteAccount(selectedAccount)} disabled={busy} className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-sm text-red-700 hover:bg-red-50"><Trash2 size={16} /> Xóa</button>}
              </div>
            )}
          </div>

          {selectedAccount && (
            <>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void testConnection("smtp")} disabled={busy || !selectedAccount.canManage} className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50">Kiểm tra SMTP</button>
                <button type="button" onClick={() => void testConnection("imap")} disabled={busy || !selectedAccount.canManage} className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50">Kiểm tra IMAP</button>
                <span className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-600"><CheckCircle2 size={15} /> Mật khẩu SMTP/IMAP được ẩn</span>
              </div>

              <div className="grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(320px,0.9fr)]">
                <section className="min-w-0 rounded-xl border border-slate-200">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
                    <h3 className="flex items-center gap-2 font-semibold text-slate-800"><Inbox size={18} /> Hộp thư đến</h3>
                    <select value={folder} onChange={(event) => setFolder(event.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                      {folders.length ? folders.map((item) => <option key={item.path} value={item.path}>{item.name}</option>) : <option value="INBOX">INBOX</option>}
                    </select>
                  </div>
                  <div className="max-h-[34rem] divide-y divide-slate-100 overflow-auto">
                    {messages.length ? messages.map((message) => (
                      <button key={message.uid} type="button" onClick={() => void openMessage(message)} className="block w-full px-4 py-3 text-left hover:bg-amber-50">
                        <div className="flex items-start justify-between gap-3">
                          <span className="truncate font-medium text-slate-800">{message.from[0]?.name || message.from[0]?.address || "Người gửi không rõ"}</span>
                          <span className="shrink-0 text-xs text-slate-400">{displayDate(message.date)}</span>
                        </div>
                        <p className="mt-1 truncate text-sm text-slate-600">{message.subject}</p>
                      </button>
                    )) : <p className="p-6 text-center text-sm text-slate-500">Không có thư trong thư mục này hoặc chưa tải được thư.</p>}
                  </div>
                </section>

                <section className="space-y-5">
                  <form onSubmit={sendMessage} className="space-y-3 rounded-xl border border-slate-200 p-4">
                    <h3 className="flex items-center gap-2 font-semibold text-slate-800"><Send size={18} /> Soạn email</h3>
                    {selectedAccount.canSend ? <>
                      <label className="block text-sm text-slate-700">Người nhận<input required value={recipient} onChange={(event) => setRecipient(event.target.value)} placeholder="ten@example.vn, khac@example.vn" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                      <label className="block text-sm text-slate-700">Tiêu đề<input required maxLength={500} value={subject} onChange={(event) => setSubject(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                      <label className="block text-sm text-slate-700">Nội dung<textarea required maxLength={100000} rows={6} value={body} onChange={(event) => setBody(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                      <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><Send size={15} /> Gửi email</button>
                    </> : <p className="text-sm text-slate-500">Bạn có quyền xem nhưng không được cấp quyền gửi từ hộp thư này.</p>}
                  </form>

                  <section className="rounded-xl border border-slate-200 p-4">
                    <h3 className="mb-3 font-semibold text-slate-800">Nhật ký gửi gần đây</h3>
                    <div className="max-h-48 space-y-3 overflow-auto">
                      {logs.length ? logs.map((log) => <div key={log.id} className="border-b border-slate-100 pb-2 text-sm last:border-0"><div className="flex justify-between gap-2"><span className="truncate font-medium text-slate-700">{log.subject}</span><span className={log.status === "sent" ? "text-emerald-700" : "text-red-700"}>{log.status === "sent" ? "Đã gửi" : "Lỗi"}</span></div><p className="truncate text-xs text-slate-500">{log.recipients}</p><p className="text-xs text-slate-400">{displayDate(log.createdAt)}</p></div>) : <p className="text-sm text-slate-500">Chưa có lịch sử gửi.</p>}
                    </div>
                  </section>
                </section>
              </div>

              {selectedMessage && (
                <section className="rounded-xl border border-slate-200 bg-slate-50 p-5">
                  <div className="flex justify-between gap-3">
                    <h3 className="font-semibold text-slate-800">{selectedMessage.subject}</h3>
                    <button type="button" onClick={() => setSelectedMessage(null)} className="text-sm text-slate-500 hover:text-slate-800">Đóng</button>
                  </div>
                  <p className="mt-2 text-sm text-slate-600">Từ: {selectedMessage.from}</p>
                  <p className="text-sm text-slate-600">Đến: {selectedMessage.to}</p>
                  <p className="text-xs text-slate-400">{displayDate(selectedMessage.date)}</p>
                  <pre className="mt-4 whitespace-pre-wrap break-words border-t border-slate-200 pt-4 font-sans text-sm text-slate-800">{selectedMessage.text || "Không có nội dung văn bản."}</pre>
                  {selectedMessage.attachments.length > 0 && <p className="mt-3 text-xs text-slate-500">Tệp đính kèm: {selectedMessage.attachments.map((file) => file.filename || file.contentType).join(", ")} (xem trước, chưa tải xuống)</p>}
                </section>
              )}
        </>
      )}
        </>
      )}
    </section>
  );
}
