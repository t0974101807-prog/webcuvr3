export type SecurityPostureStatus = "pass" | "warn" | "fail";

export type SecurityPostureCheck = {
  id: string;
  title: string;
  status: SecurityPostureStatus;
  detail: string;
};

export type SecurityPostureReport = {
  overall: "healthy" | "attention" | "critical";
  checks: SecurityPostureCheck[];
  generatedAt: string;
};

function isHighEntropySecret(value: string | undefined, minimumLength = 32): boolean {
  const secret = String(value || "").trim();
  if (secret.length < minimumLength) return false;
  if (/^(change|replace|secret|default|test|your[_-])/i.test(secret)) return false;
  const unique = new Set(secret).size;
  return unique >= Math.min(16, Math.ceil(minimumLength / 2));
}

export function buildSecurityPosture(environment: NodeJS.ProcessEnv = process.env): SecurityPostureReport {
  const nodeEnv = String(environment.NODE_ENV || "development");
  const appUrl = String(environment.APP_URL || "").trim();
  const corsOrigin = String(environment.CORS_ORIGIN || "").trim();
  const sessionSecret = String(environment.SESSION_SECRET || "");
  const aiKey = String(environment.AI_SECRETS_ENCRYPTION_KEY || "");
  const turnstileSecret = String(environment.CLOUDFLARE_TURNSTILE_SECRET_KEY || "");
  const turnstileSiteKey = String(environment.CLOUDFLARE_TURNSTILE_SITE_KEY || "");
  const r2Values = [
    environment.CLOUDFLARE_R2_ACCOUNT_ID,
    environment.CLOUDFLARE_R2_ACCESS_KEY_ID,
    environment.CLOUDFLARE_R2_SECRET_ACCESS_KEY,
    environment.CLOUDFLARE_R2_BUCKET,
  ].filter((value) => Boolean(String(value || "").trim())).length;
  const firestoreOutbound = environment.FIRESTORE_OUTBOUND_SYNC === "true";
  const firestoreRealtime = environment.FIRESTORE_REALTIME_SYNC === "true";
  const prometheusTokenFile = String(environment.PROMETHEUS_METRICS_TOKEN_FILE || "").trim();

  const checks: SecurityPostureCheck[] = [
    {
      id: "session-secret",
      title: "Phiên đăng nhập",
      status: isHighEntropySecret(sessionSecret) ? "pass" : "fail",
      detail: isHighEntropySecret(sessionSecret)
        ? "SESSION_SECRET có entropy và độ dài an toàn."
        : "SESSION_SECRET đang thiếu hoặc có dạng mặc định.",
    },
    {
      id: "ai-secret-encryption",
      title: "Mã hóa khóa bí mật",
      status: isHighEntropySecret(aiKey) ? "pass" : "warn",
      detail: isHighEntropySecret(aiKey)
        ? "AI_SECRETS_ENCRYPTION_KEY đã được cấu hình."
        : "Chưa có khóa mã hóa key bí mật; một số tính năng lưu credential có thể bị khóa.",
    },
    {
      id: "transport-origin",
      title: "HTTPS và origin",
      status: appUrl.startsWith("https://") && corsOrigin.length > 0 ? "pass" : nodeEnv === "production" ? "fail" : "warn",
      detail: appUrl.startsWith("https://") && corsOrigin.length > 0
        ? "APP_URL/CORS_ORIGIN đang được giới hạn và origin HTTPS đã cấu hình."
        : "APP_URL hoặc CORS_ORIGIN chưa đủ điều kiện cho môi trường production.",
    },
    {
      id: "turnstile",
      title: "Turnstile form public",
      status: turnstileSecret && turnstileSiteKey ? "pass" : "warn",
      detail: turnstileSecret && turnstileSiteKey
        ? "Secret/Site key Turnstile đã có; server sẽ xác thực token trước ghi form public."
        : "Turnstile chưa bật; form public chỉ được bảo vệ bởi rate-limit và quy trình ứng dụng.",
    },
    {
      id: "r2-storage",
      title: "Cloudflare R2",
      status: r2Values === 0 ? "warn" : r2Values === 4 ? "pass" : "fail",
      detail: r2Values === 0
        ? "R2 chưa cấu hình; hệ thống dùng storage local/NAS."
        : r2Values === 4
          ? "R2 đủ 4 cấu hình cần thiết; file mới có thể lưu private object."
          : "Cấu hình R2 không đầy đủ và backend sẽ báo lỗi thay vì lưu silent sai nơi.",
    },
    {
      id: "firestore-sync",
      title: "Đồng bộ Firestore",
      status: !firestoreOutbound && !firestoreRealtime ? "pass" : "warn",
      detail: !firestoreOutbound && !firestoreRealtime
        ? "Outbound/realtime sync đang tắt; SQLite giữ vai trò authority."
        : "Firestore sync đang bật; cần đối soát dữ liệu và quyền truy cập.",
    },
    {
      id: "prometheus-auth",
      title: "Metrics authentication",
      status: prometheusTokenFile ? "pass" : "warn",
      detail: prometheusTokenFile
        ? "Prometheus metrics có file token riêng."
        : "Chưa chỉ định PROMETHEUS_METRICS_TOKEN_FILE.",
    },
  ];

  const hasFail = checks.some((check) => check.status === "fail");
  const hasWarn = checks.some((check) => check.status === "warn");
  return {
    overall: hasFail ? "critical" : hasWarn ? "attention" : "healthy",
    checks,
    generatedAt: new Date().toISOString(),
  };
}
