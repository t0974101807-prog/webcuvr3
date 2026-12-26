import { Router } from "express";
import { randomUUID } from "node:crypto";
import os from "os";
import fs from "fs";
import { systemLogs } from "../../server";
import db from "../../db/database";
import { handleMockDataReset } from "./mockDataReset";
import { getAdminFirestore } from "../../firebaseAdmin";
import { auth, checkResourceAccess, requireAdmin, requirePermission, requireRoles } from "../../middleware/auth";
import { mapRoleToDb } from "../../utils/role";
import { MemoryMonitor } from "../../services/MemoryMonitor";
import { getLanTopologySnapshot, testLanDeviceConnection } from "../../services/LanTopologyMonitor";
import { lanTopologySettings } from "../../services/LanTopologySettings";
import { isSecretEncryptionReady } from "../../services/secretEncryption";
import { SharedDirectoryService } from "../../application/services/sharedDirectory.service";
import { SystemDataAccess } from "../../system/data-access/SystemDataAccess";
import { buildDashboardMonthlyCashFlow, countRecentTimestampedEvents, getDashboardStatsRecords, isNewDeviceLoginAudit, isOnLocalDay, summarizeDashboardRecords } from "./dashboardStats";
import { hostResourceSampler, resolveSqliteDatabasePath } from "../../services/HostResourceSampler";
import {
  DEFAULT_COMPANY_CULTURE,
  normalizeCompanyCulture,
  toPublicCompanyCulture,
  validateCompanyCultureWorkflow,
  type CompanyCultureData,
  type CompanyCultureRevision,
  type CompanyCultureRevisionChange,
} from "../../utils/companyCulture";
import qaEvaluationRoutes from "./qa.routes";
import {
  getSystemBrandIdentity,
  getSystemBrandTheme,
  getSystemThemePreference,
  putSystemThemePreference,
  putSystemBrandIdentity,
} from "./systemSettingsHandlers";
import { buildSecurityPosture } from "../../services/securityPosture";
import { isFirestoreManualSyncEnabled } from "../../db/firestoreSyncPolicy";
import { canSearchPrivateLegalDocuments, filterGlobalSearchRecords, searchLegacyCases, searchLegacyFiles } from "./globalSearchAccess";
import { requireInternalAuditLogWrite, requireInternalRoleAccess } from "../cases/auditLogAccess";
import { canViewSystemFinance, requireSystemMonitorAccess } from "./systemAccess";
import { getSystemAuditStatus } from "./systemAuditStatus";
import { isValidPrometheusBearerToken, renderPrometheusProcessMetrics } from "./prometheusMetrics";
import mailCenterRoutes from "./mailCenter.routes";
import {
  compareVersions,
  parseGitHubReleases,
  validateDeploymentInput,
  validateFeatureRequestInput,
  validateFeatureRequestUpdate,
  validateGitHubRepository,
  validateReleaseInput,
} from "./releaseManagement";
import { readFileSync } from "node:fs";
import path from "node:path";

const router = Router();
const firestoreDb = getAdminFirestore();
router.use(qaEvaluationRoutes);
router.get("/brand-identity", auth, getSystemBrandIdentity);
router.get("/brand-theme", getSystemBrandTheme);
router.get("/preferences/theme", auth, getSystemThemePreference);
router.put("/preferences/theme", auth, putSystemThemePreference);
router.put("/brand-identity", requireRoles("admin", "director"), putSystemBrandIdentity);
router.use("/mail", mailCenterRoutes);

function loadCompanyCulture() {
  const stored = db.prepare("SELECT value FROM settings WHERE key = ?").get("company_culture") as { value?: string } | undefined;
  return stored?.value
    ? normalizeCompanyCulture(JSON.parse(stored.value), { validateWorkflow: false })
    : normalizeCompanyCulture(DEFAULT_COMPANY_CULTURE, { validateWorkflow: false });
}

function loadCompanyCultureHistory(): CompanyCultureRevision[] {
  const stored = db.prepare("SELECT value FROM settings WHERE key = ?").get("company_culture_history") as { value?: string } | undefined;
  if (!stored?.value) return [];
  const history = JSON.parse(stored.value);
  if (!Array.isArray(history)) throw new Error("Lịch sử bộ văn hóa doanh nghiệp không hợp lệ.");
  return history as CompanyCultureRevision[];
}

function compareCultureItems(
  category: string,
  previous: Array<{ id?: string; code?: string; title?: string }>,
  next: Array<{ id?: string; code?: string; title?: string }>,
): CompanyCultureRevisionChange[] {
  const previousById = new Map(previous.map(item => [item.id || item.code || "", item]));
  const nextById = new Map(next.map(item => [item.id || item.code || "", item]));
  const ids = new Set([...previousById.keys(), ...nextById.keys()]);
  return [...ids].flatMap(id => {
    const before = previousById.get(id);
    const after = nextById.get(id);
    if (JSON.stringify(before) === JSON.stringify(after)) return [];
    return [{
      category,
      code: id,
      label: after?.title || before?.title || id,
      before: before ? JSON.stringify(before) : "",
      after: after ? JSON.stringify(after) : "",
    }];
  });
}

function getCompanyCultureChanges(previous: CompanyCultureData, next: CompanyCultureData): CompanyCultureRevisionChange[] {
  const changes: CompanyCultureRevisionChange[] = [];
  if (previous.title !== next.title) {
    changes.push({ category: "Thông tin chung", code: "title", label: "Tiêu đề", before: previous.title, after: next.title });
  }
  if (previous.subtitle !== next.subtitle) {
    changes.push({ category: "Thông tin chung", code: "subtitle", label: "Thông điệp", before: previous.subtitle, after: next.subtitle });
  }
  changes.push(...compareCultureItems("Nội dung công khai", previous.sections, next.sections));
  changes.push(...compareCultureItems("Giá trị cốt lõi", previous.values, next.values));
  changes.push(...compareCultureItems("Quy chế nội bộ", previous.policies, next.policies));
  changes.push(...compareCultureItems("Biểu mẫu nội bộ", previous.forms, next.forms));
  return changes;
}

let releaseCache: {
  expiresAt: number;
  repository: string;
  releases: ReturnType<typeof parseGitHubReleases>;
} | null = null;

function getReleaseRepository(res: any): string | null {
  try {
    return validateGitHubRepository(process.env.GITHUB_REPOSITORY || "t0974101807-prog/webcuvr3");
  } catch (error) {
    console.error("Release repository configuration is invalid:", error);
    res.status(500).json({ success: false, error: "GitHub release repository is misconfigured." });
    return null;
  }
}

function githubApiHeaders(token: string): Record<string, string> {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": "2022-11-28",
    "Content-Type": "application/json",
  };
}

function validateReleaseMutationResponse(value: unknown, repository: string, expectedTag: string): { id: number; htmlUrl: string } {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("GitHub returned an invalid release response.");
  }
  const release = value as Record<string, unknown>;
  if (!Number.isSafeInteger(release.id) || (release.id as number) <= 0 || release.tag_name !== expectedTag || typeof release.html_url !== "string") {
    throw new Error("GitHub returned an invalid release response.");
  }
  const url = new URL(release.html_url);
  if (
    url.protocol !== "https:"
    || url.hostname !== "github.com"
    || !url.pathname.startsWith(`/${repository}/releases/tag/`)
  ) {
    throw new Error("GitHub returned a release URL outside the configured repository.");
  }
  return { id: release.id as number, htmlUrl: url.toString() };
}

router.get("/releases/latest", async (req, res) => {
  if (process.env.APP_UPDATES_PUBLIC !== "true") {
    return res.status(503).json({ success: false, error: "Public app update checks are not enabled." });
  }

  const currentVersion = typeof req.query.currentVersion === "string" ? req.query.currentVersion : "";
  const platform = typeof req.query.platform === "string" ? req.query.platform : "";
  if (compareVersions(currentVersion, currentVersion) === null) {
    return res.status(400).json({ success: false, error: "Current app version must use semantic version format." });
  }
  if (!["ios", "android", "tauri", "web"].includes(platform)) {
    return res.status(400).json({ success: false, error: "App platform is invalid." });
  }

  const safeRepository = getReleaseRepository(res);
  if (!safeRepository) return;

  let releases: ReturnType<typeof parseGitHubReleases>;
  if (releaseCache?.repository === safeRepository && releaseCache.expiresAt > Date.now()) {
    releases = releaseCache.releases;
  } else {
    try {
      const headers = process.env.GITHUB_TOKEN
        ? githubApiHeaders(process.env.GITHUB_TOKEN)
        : { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };
      const response = await fetch(
        `https://api.github.com/repos/${safeRepository}/releases?per_page=20`,
        { headers, signal: AbortSignal.timeout(8_000) },
      );
      if (!response.ok) {
        console.error("Public GitHub releases request failed:", { status: response.status, repository: safeRepository });
        return res.status(502).json({ success: false, error: "Không thể kiểm tra phiên bản mới. Vui lòng thử lại sau." });
      }
      releases = parseGitHubReleases(await response.json(), safeRepository);
      releaseCache = { repository: safeRepository, releases, expiresAt: Date.now() + 5 * 60 * 1000 };
    } catch (error) {
      console.error("Public GitHub releases request failed:", error);
      return res.status(502).json({ success: false, error: "Không thể kiểm tra phiên bản mới. Vui lòng thử lại sau." });
    }
  }

  const latestRelease = releases.find((release) => !release.draft && !release.prerelease) || null;
  let storeUrl: string | null = null;
  const configuredStoreUrl = platform === "ios"
    ? process.env.IOS_APP_STORE_URL
    : platform === "android"
      ? process.env.ANDROID_PLAY_STORE_URL
      : undefined;
  if (configuredStoreUrl) {
    try {
      const url = new URL(configuredStoreUrl);
      const validStoreHost = platform === "ios"
        ? url.hostname === "apps.apple.com"
        : url.hostname === "play.google.com" && url.searchParams.get("id") === "com.anhduonglaw.app";
      if (url.protocol !== "https:" || !validStoreHost) throw new Error("Store URL does not match the app platform.");
      storeUrl = url.toString();
    } catch (error) {
      console.error("Mobile app store URL is invalid:", { platform, error });
      return res.status(500).json({ success: false, error: "Liên kết cửa hàng ứng dụng chưa được cấu hình đúng." });
    }
  }

  const comparison = latestRelease ? compareVersions(latestRelease.tagName, currentVersion) : null;
  return res.json({
    success: true,
    currentVersion,
    latestRelease,
    updateAvailable: comparison !== null && comparison > 0,
    downloadUrl: latestRelease?.htmlUrl || null,
    storeUrl,
    cachedForSeconds: 300,
  });
});

router.get("/releases", requireRoles("admin", "director"), async (_req, res) => {
  const safeRepository = getReleaseRepository(res);
  if (!safeRepository) return;

  let releases: ReturnType<typeof parseGitHubReleases>;
  if (releaseCache?.repository === safeRepository && releaseCache.expiresAt > Date.now()) {
    releases = releaseCache.releases;
  } else {
    try {
      const headers: Record<string, string> = {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      };
      if (process.env.GITHUB_TOKEN) {
        headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
      }
      const response = await fetch(
        `https://api.github.com/repos/${safeRepository}/releases?per_page=20`,
        { headers, signal: AbortSignal.timeout(8_000) },
      );
      if (!response.ok) {
        console.error("GitHub releases request failed:", { status: response.status, repository: safeRepository });
        return res.status(502).json({
          success: false,
          error: response.status === 404
            ? "GitHub repository or Releases were not found. Verify GITHUB_REPOSITORY; for a private repository, configure a server-side GITHUB_TOKEN with repository read access."
            : `GitHub Releases could not be loaded (HTTP ${response.status}).`,
        });
      }
      releases = parseGitHubReleases(await response.json(), safeRepository);
      releaseCache = { repository: safeRepository, releases, expiresAt: Date.now() + 5 * 60 * 1000 };
    } catch (error) {
      console.error("GitHub releases request failed:", error);
      return res.status(502).json({ success: false, error: "GitHub Releases could not be loaded. Try again later." });
    }
  }

  const packageVersion = JSON.parse(readFileSync(path.resolve(process.cwd(), "package.json"), "utf8")).version;
  const currentVersion = process.env.APP_VERSION || process.env.npm_package_version || packageVersion;
  const latestRelease = releases.find((release) => !release.draft && !release.prerelease) || null;
  const comparison = latestRelease ? compareVersions(latestRelease.tagName, currentVersion) : null;
  return res.json({
    success: true,
    currentVersion,
    latestRelease,
    updateAvailable: comparison !== null && comparison > 0,
    releases,
    releasesUrl: `https://github.com/${safeRepository}/releases`,
    deploymentWorkflowUrl: `https://github.com/${safeRepository}/actions/workflows/deploy-vps.yml`,
    cachedForSeconds: 300,
  });
});

router.post("/releases", requireRoles("admin", "director"), async (req, res) => {
  const token = process.env.GITHUB_RELEASE_TOKEN;
  if (!token) {
    return res.status(503).json({
      success: false,
      error: "Release creation is not configured. Set a server-side GITHUB_RELEASE_TOKEN with repository contents write permission.",
    });
  }
  const safeRepository = getReleaseRepository(res);
  if (!safeRepository) return;

  let releaseInput;
  try {
    releaseInput = validateReleaseInput(req.body);
  } catch (error) {
    return res.status(400).json({ success: false, error: error instanceof Error ? error.message : "Invalid release data." });
  }

  try {
    const response = await fetch(`https://api.github.com/repos/${safeRepository}/releases`, {
      method: "POST",
      headers: githubApiHeaders(token),
      body: JSON.stringify({
        tag_name: releaseInput.tagName,
        target_commitish: "main",
        name: releaseInput.name,
        body: releaseInput.body,
        draft: releaseInput.draft,
        prerelease: releaseInput.prerelease,
        generate_release_notes: false,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      console.error("GitHub release creation failed:", { status: response.status, repository: safeRepository });
      return res.status(response.status === 422 ? 409 : 502).json({
        success: false,
        error: response.status === 422
          ? "GitHub không thể tạo release. Tag có thể đã tồn tại hoặc dữ liệu không hợp lệ."
          : `GitHub từ chối tạo release (HTTP ${response.status}). Kiểm tra quyền của GITHUB_RELEASE_TOKEN.`,
      });
    }
    const created = validateReleaseMutationResponse(await response.json(), safeRepository, releaseInput.tagName);
    releaseCache = null;
    return res.status(201).json({ success: true, release: { ...created, tagName: releaseInput.tagName, draft: releaseInput.draft } });
  } catch (error) {
    console.error("GitHub release creation failed:", error);
    return res.status(502).json({ success: false, error: "Không thể xác nhận kết quả tạo release từ GitHub. Vui lòng tải lại danh sách trước khi thử lại." });
  }
});

router.put("/releases/:tagName", requireRoles("admin", "director"), async (req, res) => {
  const token = process.env.GITHUB_RELEASE_TOKEN;
  if (!token) {
    return res.status(503).json({
      success: false,
      error: "Release editing is not configured. Set a server-side GITHUB_RELEASE_TOKEN with repository contents write permission.",
    });
  }
  const safeRepository = getReleaseRepository(res);
  if (!safeRepository) return;

  let releaseInput;
  try {
    releaseInput = validateReleaseInput({ ...req.body, tagName: req.params.tagName });
  } catch (error) {
    return res.status(400).json({ success: false, error: error instanceof Error ? error.message : "Invalid release data." });
  }

  try {
    const releaseResponse = await fetch(
      `https://api.github.com/repos/${safeRepository}/releases/tags/${encodeURIComponent(releaseInput.tagName)}`,
      { headers: githubApiHeaders(token), signal: AbortSignal.timeout(10_000) },
    );
    if (releaseResponse.status === 404) {
      return res.status(404).json({ success: false, error: "Không tìm thấy release theo tag này." });
    }
    if (!releaseResponse.ok) {
      console.error("GitHub release lookup for editing failed:", { status: releaseResponse.status, repository: safeRepository });
      return res.status(502).json({ success: false, error: `Không thể tải release để sửa (HTTP ${releaseResponse.status}).` });
    }
    const existing = validateReleaseMutationResponse(await releaseResponse.json(), safeRepository, releaseInput.tagName);
    const updateResponse = await fetch(`https://api.github.com/repos/${safeRepository}/releases/${existing.id}`, {
      method: "PATCH",
      headers: githubApiHeaders(token),
      body: JSON.stringify({
        name: releaseInput.name,
        body: releaseInput.body,
        draft: releaseInput.draft,
        prerelease: releaseInput.prerelease,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!updateResponse.ok) {
      console.error("GitHub release update failed:", { status: updateResponse.status, repository: safeRepository });
      return res.status(502).json({ success: false, error: `GitHub từ chối cập nhật release (HTTP ${updateResponse.status}).` });
    }
    const updated = validateReleaseMutationResponse(await updateResponse.json(), safeRepository, releaseInput.tagName);
    releaseCache = null;
    return res.json({ success: true, release: { ...updated, tagName: releaseInput.tagName, draft: releaseInput.draft } });
  } catch (error) {
    console.error("GitHub release update failed:", error);
    return res.status(502).json({ success: false, error: "Không thể xác nhận kết quả cập nhật release từ GitHub. Vui lòng tải lại danh sách trước khi thử lại." });
  }
});

router.get("/releases/workflow-runs", requireRoles("admin", "director"), async (_req, res) => {
  const token = process.env.GITHUB_ACTIONS_TOKEN;
  if (!token) {
    return res.status(503).json({
      success: false,
      error: "Workflow status is not configured. Set a server-side GITHUB_ACTIONS_TOKEN with Actions read permission.",
    });
  }
  const safeRepository = getReleaseRepository(res);
  if (!safeRepository) return;

  try {
    const response = await fetch(
      `https://api.github.com/repos/${safeRepository}/actions/workflows/deploy-vps.yml/runs?per_page=10`,
      { headers: githubApiHeaders(token), signal: AbortSignal.timeout(10_000) },
    );
    if (!response.ok) {
      console.error("GitHub deployment workflow status failed:", { status: response.status, repository: safeRepository });
      return res.status(502).json({ success: false, error: `Không thể tải trạng thái workflow (HTTP ${response.status}).` });
    }
    const payload = await response.json() as { workflow_runs?: unknown };
    if (!Array.isArray(payload?.workflow_runs) || payload.workflow_runs.length > 10) {
      return res.status(502).json({ success: false, error: "GitHub trả về dữ liệu workflow không hợp lệ." });
    }
    const runs = payload.workflow_runs.map((value: unknown) => {
      if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid workflow run.");
      const run = value as Record<string, unknown>;
      if (
        !Number.isSafeInteger(run.id)
        || typeof run.status !== "string"
        || (run.conclusion !== null && typeof run.conclusion !== "string")
        || typeof run.html_url !== "string"
        || typeof run.created_at !== "string"
        || typeof run.display_title !== "string"
      ) throw new Error("Invalid workflow run.");
      const url = new URL(run.html_url);
      if (url.protocol !== "https:" || url.hostname !== "github.com" || !url.pathname.startsWith(`/${safeRepository}/actions/runs/`)) {
        throw new Error("Workflow run URL is outside the configured repository.");
      }
      return {
        id: run.id,
        status: run.status,
        conclusion: run.conclusion,
        htmlUrl: url.toString(),
        createdAt: run.created_at,
        title: run.display_title.slice(0, 200),
      };
    });
    return res.json({ success: true, runs });
  } catch (error) {
    console.error("GitHub deployment workflow status failed:", error);
    return res.status(502).json({ success: false, error: "GitHub trả về trạng thái workflow không hợp lệ." });
  }
});

router.post("/releases/deploy", requireRoles("admin", "director"), async (req, res) => {
  const token = process.env.GITHUB_ACTIONS_TOKEN;
  if (!token) {
    return res.status(503).json({
      success: false,
      error: "Deployment is not configured. Set a server-side GITHUB_ACTIONS_TOKEN with Actions write permission.",
    });
  }
  const safeRepository = getReleaseRepository(res);
  if (!safeRepository) return;

  let deployment;
  try {
    deployment = validateDeploymentInput(req.body);
  } catch (error) {
    return res.status(400).json({ success: false, error: error instanceof Error ? error.message : "Invalid deployment input." });
  }

  try {
    const response = await fetch(
      `https://api.github.com/repos/${safeRepository}/actions/workflows/deploy-vps.yml/dispatches`,
      {
        method: "POST",
        headers: githubApiHeaders(token),
        body: JSON.stringify({
          ref: "main",
          inputs: { target_environment: deployment.environment, image_digest: deployment.imageDigest },
        }),
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (response.status !== 204) {
      console.error("GitHub deployment workflow dispatch failed:", { status: response.status, repository: safeRepository });
      return res.status(502).json({ success: false, error: `GitHub không khởi chạy workflow (HTTP ${response.status}). Kiểm tra quyền Actions của token.` });
    }
    return res.status(202).json({
      success: true,
      message: "Workflow đã được gửi tới GitHub. Việc cập nhật chỉ hoàn tất sau khi workflow và kiểm tra health thành công.",
      workflowUrl: `https://github.com/${safeRepository}/actions/workflows/deploy-vps.yml`,
    });
  } catch (error) {
    console.error("GitHub deployment workflow dispatch failed:", error);
    return res.status(502).json({ success: false, error: "Không thể xác nhận workflow dispatch. Kiểm tra GitHub Actions trước khi gửi lại." });
  }
});

router.get("/feature-requests", requireRoles("admin", "director"), (_req, res) => {
  try {
    const requests = db.prepare(`
      SELECT id, title, description, priority, status, planned_version AS plannedVersion,
        review_note AS reviewNote, created_by_name AS createdByName, created_at AS createdAt,
        updated_by_name AS updatedByName, updated_at AS updatedAt
      FROM feature_requests
      ORDER BY updated_at DESC
      LIMIT 100
    `).all();
    return res.json({ success: true, requests });
  } catch (error) {
    console.error("GET /system/feature-requests error:", error);
    return res.status(500).json({ success: false, error: "Không thể tải yêu cầu tính năng." });
  }
});

router.post("/feature-requests", requireRoles("admin", "director"), (req: any, res: any) => {
  let input;
  try {
    input = validateFeatureRequestInput(req.body);
  } catch (error) {
    return res.status(400).json({ success: false, error: error instanceof Error ? error.message : "Invalid feature request." });
  }
  const user = req.user || req.session?.user;
  const actorId = Number(user?.id);
  const actorName = String(user?.name || user?.username || `user:${actorId}`).slice(0, 120);
  if (!Number.isSafeInteger(actorId) || actorId <= 0) {
    return res.status(401).json({ success: false, error: "Không thể xác định người tạo yêu cầu." });
  }
  const id = randomUUID();
  const now = new Date().toISOString();
  try {
    db.prepare(`
      INSERT INTO feature_requests (
        id, title, description, priority, status, planned_version, review_note,
        created_by_id, created_by_name, created_at, updated_by_id, updated_by_name, updated_at
      ) VALUES (?, ?, ?, ?, 'proposed', ?, '', ?, ?, ?, ?, ?, ?)
    `).run(id, input.title, input.description, input.priority, input.plannedVersion, actorId, actorName, now, actorId, actorName, now);
    return res.status(201).json({
      success: true,
      request: {
        id, ...input, status: "proposed", reviewNote: "", createdByName: actorName,
        createdAt: now, updatedByName: actorName, updatedAt: now,
      },
    });
  } catch (error) {
    console.error("POST /system/feature-requests error:", error);
    return res.status(500).json({ success: false, error: "Không thể lưu yêu cầu tính năng." });
  }
});

router.patch("/feature-requests/:id", requireRoles("admin", "director"), (req: any, res: any) => {
  let update;
  try {
    update = validateFeatureRequestUpdate(req.body);
  } catch (error) {
    return res.status(400).json({ success: false, error: error instanceof Error ? error.message : "Invalid feature request update." });
  }
  const user = req.user || req.session?.user;
  const actorId = Number(user?.id);
  const actorName = String(user?.name || user?.username || `user:${actorId}`).slice(0, 120);
  if (!Number.isSafeInteger(actorId) || actorId <= 0) {
    return res.status(401).json({ success: false, error: "Không thể xác định người cập nhật yêu cầu." });
  }
  try {
    const result = db.prepare(`
      UPDATE feature_requests SET status = ?, planned_version = ?, review_note = ?,
        updated_by_id = ?, updated_by_name = ?, updated_at = ?
      WHERE id = ?
    `).run(update.status, update.plannedVersion, update.reviewNote, actorId, actorName, new Date().toISOString(), req.params.id);
    if (result.changes === 0) {
      return res.status(404).json({ success: false, error: "Không tìm thấy yêu cầu tính năng." });
    }
    const request = db.prepare(`
      SELECT id, title, description, priority, status, planned_version AS plannedVersion,
        review_note AS reviewNote, created_by_name AS createdByName, created_at AS createdAt,
        updated_by_name AS updatedByName, updated_at AS updatedAt
      FROM feature_requests WHERE id = ?
    `).get(req.params.id);
    return res.json({ success: true, request });
  } catch (error) {
    console.error("PATCH /system/feature-requests/:id error:", error);
    return res.status(500).json({ success: false, error: "Không thể cập nhật yêu cầu tính năng." });
  }
});

router.get("/lan-topology", requireSystemMonitorAccess, async (_req, res) => {
  try {
    const snapshot = await getLanTopologySnapshot(lanTopologySettings.getRuntimeConfig());
    return res.json({ success: true, data: snapshot });
  } catch (error) {
    console.error("GET /system/lan-topology error:", error);
    return res.status(500).json({ success: false, error: "Unable to load LAN topology monitoring." });
  }
});

router.get("/lan-topology/devices", requireAdmin, (_req, res) => {
  try {
    return res.json({
      success: true,
      data: {
        ...lanTopologySettings.listDevices(),
        encryptionReady: isSecretEncryptionReady(),
      },
    });
  } catch (error) {
    console.error("GET /system/lan-topology/devices error:", error);
    return res.status(500).json({ success: false, error: "Unable to load LAN device settings." });
  }
});

router.post("/lan-topology/devices", requireAdmin, async (req, res) => {
  if (!isSecretEncryptionReady()) {
    return res.status(503).json({
      success: false,
      code: "LAN_SECRET_ENCRYPTION_UNAVAILABLE",
      error: "Server-side secret encryption is not configured.",
    });
  }

  let connectionDraft;
  let requestTimeoutMs: number;
  try {
    const currentConfig = lanTopologySettings.getRuntimeConfig();
    requestTimeoutMs = currentConfig.requestTimeoutMs;
    connectionDraft = lanTopologySettings.validateDevice(req.body);
  } catch (error) {
    return res.status(422).json({
      success: false,
      code: "INVALID_LAN_DEVICE",
      error: error instanceof Error ? error.message : "Invalid LAN device configuration.",
    });
  }

  try {
    await testLanDeviceConnection(connectionDraft.device, connectionDraft.community, requestTimeoutMs);
  } catch {
    console.warn("[LanTopology] An administrator's SNMP connection check failed.", {
      host: connectionDraft.device.host,
      port: connectionDraft.device.port,
    });
    return res.status(422).json({
      success: false,
      code: "SNMP_DEVICE_UNREACHABLE",
      error: "Không thể kết nối SNMP. Kiểm tra IP, cổng 161/UDP, community chỉ-đọc và quyền SNMP trên thiết bị.",
    });
  }

  try {
    const device = lanTopologySettings.addDevice(req.body);
    return res.status(201).json({ success: true, data: device });
  } catch (error) {
    console.error("POST /system/lan-topology/devices error:", error);
    return res.status(500).json({ success: false, error: "Unable to save LAN device settings." });
  }
});

router.delete("/lan-topology/devices/:deviceId", requireAdmin, (req, res) => {
  try {
    lanTopologySettings.removeDevice(req.params.deviceId);
    return res.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "Device was not found.") {
      return res.status(404).json({ success: false, code: "LAN_DEVICE_NOT_FOUND", error: message });
    }
    if (message === "Device identifier is invalid.") {
      return res.status(400).json({ success: false, code: "INVALID_LAN_DEVICE_ID", error: message });
    }
    console.error("DELETE /system/lan-topology/devices error:", error);
    return res.status(500).json({ success: false, error: "Unable to remove LAN device settings." });
  }
});

// Store memory alerts realistically based on actual events if any
let activeAlerts: any[] = [];

let baseWafBlocks = 0;
let baseBandwidth = 0;

function getEffectiveSystemUser(req: any) {
  const sessionUser = req.user || req.session?.user;
  if (!sessionUser) return null;
  try {
    let currentUser: any = null;
    if (sessionUser.id) {
      currentUser = db.prepare("SELECT id, username, name, role, account_type, title FROM users WHERE id = ?").get(sessionUser.id) as any;
    }
    if (!currentUser && sessionUser.username) {
      currentUser = db.prepare("SELECT id, username, name, role, account_type, title FROM users WHERE username = ? LIMIT 1").get(sessionUser.username) as any;
    }
    return currentUser ? { ...sessionUser, ...currentUser } : sessionUser;
  } catch (error) {
    return sessionUser;
  }
}

router.get("/dashboard/overview", requireSystemMonitorAccess, (req: any, res: any) => {
  try {
    const currentUser = getEffectiveSystemUser(req);
    const dashboardStatsRecords = getDashboardStatsRecords(SystemDataAccess.getAllRecords());
    const role = mapRoleToDb(currentUser?.role);
    const records = dashboardStatsRecords.filter((record: any) => {
      const recordId = String(record.id || record.systemId || "").trim();
      if (!recordId) return false;
      return checkResourceAccess(currentUser, "record", recordId);
    });
    const clients = SharedDirectoryService.listClients();
    const personnel = SharedDirectoryService.listPersonnel();
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    const formatDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    const financePermissions = db.prepare("SELECT manageFinance FROM role_permissions WHERE role = ?").get(role) as
      | { manageFinance?: number }
      | undefined;
    const financialStats = canViewSystemFinance(currentUser, financePermissions)
      ? (() => {
        const financeTotals = db.prepare(`
          SELECT
            COALESCE(SUM(CASE WHEN type = 'thu' THEN CAST(amount AS REAL) ELSE 0 END), 0) AS totalIncome,
            COALESCE(SUM(CASE WHEN type = 'chi' THEN CAST(amount AS REAL) ELSE 0 END), 0) AS totalExpenses
          FROM finance_transactions
          WHERE status = 'completed' AND type IN ('thu', 'chi')
        `).get() as { totalIncome: number; totalExpenses: number };
        const monthlyFinanceRows = db.prepare(`
          SELECT
            CAST(strftime('%Y', date) AS INTEGER) AS year,
            CAST(strftime('%m', date) AS INTEGER) AS month,
            type,
            SUM(CAST(amount AS REAL)) AS amount
          FROM finance_transactions
          WHERE status = 'completed'
            AND type IN ('thu', 'chi')
            AND date >= ?
            AND date <= ?
            AND strftime('%Y-%m', date) IS NOT NULL
          GROUP BY strftime('%Y-%m', date), type
        `).all(formatDate(monthStart), formatDate(now)) as Array<{ year: number; month: number; type: string; amount: number }>;
        return {
          ...financeTotals,
          monthlyCashFlow: buildDashboardMonthlyCashFlow(monthlyFinanceRows, now),
        };
      })()
      : undefined;

    res.json({
      success: true,
      source: "shared-system-data-access",
      viewer: { id: currentUser?.id ?? null, role },
      records,
      counts: {
        records: records.length,
        recordStats: summarizeDashboardRecords(records),
        clients: clients.length,
        personnel: personnel.length,
        auditLogs: (db.prepare("SELECT COUNT(*) as count FROM audit_logs").get() as { count: number }).count,
        ...(financialStats ? { financialStats } : {}),
      }
    });
  } catch (error: any) {
    console.error("GET /system/dashboard/overview error:", error);
    res.status(500).json({ success: false, error: "Không thể tải dữ liệu Control Center" });
  }
});

router.get("/company-culture/public", (_req, res) => {
  try {
    res.json({ success: true, data: toPublicCompanyCulture(loadCompanyCulture()) });
  } catch (error) {
    console.error("GET /system/company-culture/public error:", error);
    res.status(500).json({ success: false, error: "Không thể tải nội dung văn hóa doanh nghiệp" });
  }
});

router.get("/company-culture/manage", requireRoles("admin", "director"), (_req, res) => {
  try {
    res.json({ success: true, data: loadCompanyCulture(), history: loadCompanyCultureHistory() });
  } catch (error) {
    console.error("GET /system/company-culture/manage error:", error);
    res.status(500).json({ success: false, error: "Không thể tải bộ văn hóa doanh nghiệp" });
  }
});

router.put("/company-culture/manage", requireRoles("admin", "director"), (req: any, res: any) => {
  let culture: CompanyCultureData;
  try {
    culture = normalizeCompanyCulture(req.body);
  } catch (error) {
    return res.status(400).json({
      success: false,
      error: error instanceof Error ? error.message : "Dữ liệu văn hóa doanh nghiệp không hợp lệ.",
    });
  }

  try {
    const previousCulture = loadCompanyCulture();
    try {
      validateCompanyCultureWorkflow(previousCulture, culture);
    } catch (error) {
      return res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : "Luồng phê duyệt văn hóa doanh nghiệp không hợp lệ.",
      });
    }
    const changes = getCompanyCultureChanges(previousCulture, culture);
    const user = req.user || req.session?.user;
    const updatedAt = new Date().toISOString();
    const updatedBy = String(user?.name || user?.username || "");
    let history = loadCompanyCultureHistory();
    if (changes.length > 0) {
      const reason = typeof req.body?.changeReason === "string" ? req.body.changeReason.trim() : "";
      if (!reason || reason.length > 500) {
        return res.status(400).json({ success: false, error: "Cần nhập lý do thay đổi (tối đa 500 ký tự) để lưu lịch sử phiên bản." });
      }
      history = [{
        id: randomUUID(),
        updatedAt,
        updatedBy,
        reason,
        changes,
      }, ...history].slice(0, 20);
    }
    const updatedCulture = { ...culture, updatedAt, updatedBy };
    const persist = db.transaction(() => {
      db.prepare(`
        INSERT INTO settings (key, value) VALUES (?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value
      `).run("company_culture", JSON.stringify(updatedCulture));
      db.prepare(`
        INSERT INTO settings (key, value) VALUES (?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value
      `).run("company_culture_history", JSON.stringify(history));
    });
    persist();
    res.json({ success: true, data: updatedCulture, history });
  } catch (error) {
    console.error("PUT /system/company-culture/manage error:", error);
    return res.status(500).json({ success: false, error: "Không thể lưu bộ văn hóa doanh nghiệp" });
  }
});

router.post("/audit-logs", requireInternalAuditLogWrite, (req: any, res) => {
  const { action, target } = req.body || {};
  if ((action !== undefined && typeof action !== "string") || (target !== undefined && typeof target !== "string")) {
    return res.status(400).json({ success: false, error: "Invalid audit log payload" });
  }

  const logAction = (action || "Thao tác hệ thống").trim();
  const logTarget = (target || "Hệ thống ERP").trim();
  if (!logAction || logAction.length > 200 || !logTarget || logTarget.length > 500) {
    return res.status(400).json({ success: false, error: "Invalid audit log payload" });
  }

  const actor = req.auditLogActor;
  const logUser = actor.name || actor.username || `user:${actor.id}`;
  const timeStr = new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  try {
    db.prepare("INSERT INTO audit_logs (id, user, action, time) VALUES (?, ?, ?, ?)").run(
      Date.now().toString(),
      logUser,
      `${logAction} - ${logTarget}`,
      timeStr,
    );
    return res.json({ success: true, time: timeStr });
  } catch (error) {
    console.error("[AuditLog] Failed to record client-reported event:", error);
    return res.status(500).json({ success: false, error: "Unable to record audit log" });
  }
});

router.get("/security-posture", requireSystemMonitorAccess, (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({ success: true, data: buildSecurityPosture(process.env) });
});

router.get("/status", requireSystemMonitorAccess, (req, res) => {
  let realAuditLogs: any[] = [];
  try {
     const staffUsers = SharedDirectoryService.listPersonnel({
       includeAdmins: true,
       includePartners: true
     });
     const getRealUser = (idx: number, defaultRole = 'staff') => {
       if (staffUsers && staffUsers.length > 0) {
         const u = staffUsers[idx % staffUsers.length];
         return { name: u.name || u.username, role: u.role || defaultRole };
       }
      return { name: "Không xác định", role: defaultRole };
     };

     const logs = db.prepare("SELECT * FROM audit_logs ORDER BY id DESC LIMIT 50").all() as any[];
     if (logs && logs.length > 0) {
        realAuditLogs = logs.map((l: any, i: number) => {
           let userName = l.user;
           let userRole = l.user?.toLowerCase().includes("admin") || l.user?.toLowerCase().includes("giám đốc") ? "admin" : "staff";
          return {
             id: l.id,
             time: l.time || new Date().toLocaleTimeString('vi-VN'),
             user: userName,
             action: l.action || "Thao tác hệ thống",
             target: l.action?.includes("Đăng nhập") || l.action?.includes("Đăng xuất") ? "Hệ thống Web" : "Hồ sơ vụ việc",
             role: userRole,
             status: getSystemAuditStatus(l.action, l.result)
          };
       });
     }
  } catch(e) {}
  
  // Read real counts from DB
  let usersCount = 0;
  let docsCount = 0;
  try {
     const u = db.prepare("SELECT COUNT(*) as count FROM users").get() as { count: number };
     usersCount = u?.count || 0;
     
     const cases = db.prepare("SELECT COUNT(*) as count FROM cases").get() as { count: number };
     const files = db.prepare("SELECT COUNT(*) as count FROM files").get() as { count: number };
     const legalDocs = db.prepare("SELECT COUNT(*) as count FROM legal_documents").get() as { count: number };
     const erpRecords = db.prepare("SELECT COUNT(*) as count FROM erp_records").get() as { count: number };
     docsCount = (cases?.count || 0) + (files?.count || 0) + (legalDocs?.count || 0) + (erpRecords?.count || 0);
  } catch(e) {}

  const dbPath = resolveSqliteDatabasePath();
  const hostResources = hostResourceSampler.sample(dbPath);
  const databaseSizeGB = hostResources.databaseFileBytes === null ? null : hostResources.databaseFileBytes / (1024 ** 3);
  const storageUsedGB = hostResources.diskUsedBytes === null ? null : hostResources.diskUsedBytes / (1024 ** 3);
  const totalDiskGB = hostResources.diskTotalBytes === null ? null : hostResources.diskTotalBytes / (1024 ** 3);
  const freeDiskGB = hostResources.diskFreeBytes === null ? null : hostResources.diskFreeBytes / (1024 ** 3);
  const storageRealUsed = storageUsedGB ?? 0;
  const totalDisk = totalDiskGB ?? 0;
  const hostMemoryUsedMB = hostResources.memoryUsedBytes / (1024 * 1024);
  const hostMemoryTotalMB = hostResources.memoryTotalBytes / (1024 * 1024);
  const processRssMB = process.memoryUsage().rss / (1024 * 1024);

  // Read real data for DB Status
  let dbConnections = 1; // Sqlite uses 1 file connection
  let slowQueries: number | null = null;
  
  // Real active sessions
  let realActiveConnections = 0;
  let realAdminSessions = 0;
  let activeSessionsList: any[] = [];
  try {
     const sessions = db.prepare("SELECT sess FROM sessions WHERE expire > ?").all(new Date().toISOString()) as any[];
     if (sessions && sessions.length > 0) {
        const uniqueUsers = new Map<string, any>();
        sessions.forEach(s => {
           try {
              const sessData = JSON.parse(s.sess);
              if (sessData && sessData.user) {
                 const username = sessData.user.username;
                 if (!uniqueUsers.has(username)) {
                    uniqueUsers.set(username, sessData);
                 }
              }
           } catch(e) {}
        });
        
        realActiveConnections = uniqueUsers.size;
        realAdminSessions = Array.from(uniqueUsers.values()).filter(d => {
          const r = d.user?.role?.toLowerCase();
          return r === 'admin' || r === 'director';
        }).length;
        
        activeSessionsList = Array.from(uniqueUsers.entries()).map(([username, data]) => {
           const u = data.user;
           let loginTime = new Date();
           try {
              if (data.cookie && data.cookie.expires) {
                 loginTime = new Date(new Date(data.cookie.expires).getTime() - 86400000);
              }
           } catch(e) {}
           return {
             ip: "---",
             user: u.username,
             name: u.name || u.username,
             time: loginTime.toISOString()
           };
        });
     }
  } catch(e) {}

  // Real login stats from audit logs today
  let loginsToday = 0;
  let loginsFailedToday = 0;
  let newDevicesToday = 0;
  let chartData = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

  try {
     // Populate chart data based on real logs roughly
        const allLogs = db.prepare("SELECT * FROM audit_logs").all() as any[];
        const todayLogs = allLogs.filter((log) => isOnLocalDay(log.performedAt || log.created_at || log.time));
        loginsToday = todayLogs.filter(l => l.action?.toLowerCase().includes("đăng nhập") && !l.action?.toLowerCase().includes("thất bại") && !l.action?.toLowerCase().includes("sai")).length;
        loginsFailedToday = todayLogs.filter(l => l.action?.toLowerCase().includes("thất bại") || l.action?.toLowerCase().includes("sai")).length;
        newDevicesToday = todayLogs.filter((log) =>
          log.entityType === "authentication"
          && log.action === "Đăng nhập thành công"
          && isNewDeviceLoginAudit(log.details),
        ).length;
     
     // basic mapping to chart data just taking overall count
     if (loginsToday > 0) {
        chartData[11] = loginsToday; 
     }
  } catch(e) {}

  const dbStatus = {
    connections: dbConnections,
    slowQueries: slowQueries,
    status: "Hoạt động"
  };

  const loginStats = {
    success: loginsToday,
    failed: loginsFailedToday,
    newDevices: newDevicesToday,
    chartData: chartData
  };
  
  const overallStats = {
    totalUsers: usersCount,
    totalUsersTodayIncrease: 0, 
    totalDocuments: docsCount,
    totalDocumentsTodayIncrease: 0,
    storageUsed: storageRealUsed.toFixed(4),
    storageTotal: totalDisk,
    bandwidthUsed: hostResources.networkInMbps === null || hostResources.networkOutMbps === null
      ? null
      : (hostResources.networkInMbps + hostResources.networkOutMbps).toFixed(3),
    attacksBlocked: systemLogs.length,
    attacksBlockedIncrease: 0, 
    uptimePercent: null
  };

  // derived metrics for UI
  const suspiciousIPs = activeAlerts.filter(a => a.title.includes("IP đáng ngờ")).length;
  const unauthorizedAccess = activeAlerts.filter(a => a.title.includes("Truy cập trái phép")).length;
  const securityEvents24h = countRecentTimestampedEvents(systemLogs);
  const configuredApiRateLimitMax = Number.parseInt(process.env.API_RATE_LIMIT_MAX || "5000", 10);

  res.json({
    success: true,
    data: {
      uptime: process.uptime(),
      cpuUsage: hostResources.cpuUsagePercent,
      cpuCores: hostResources.cpuCoreCount,
      cpuLoadAverage: hostResources.loadAverage,
      memoryUsage: hostResources.memoryUsedPercent,
      totalMem: Number(hostMemoryTotalMB.toFixed(1)),
      usedMem: Number(hostMemoryUsedMB.toFixed(1)),
      processRss: Number(processRssMB.toFixed(1)),
      freeMem: Number((hostResources.memoryFreeBytes / (1024 * 1024)).toFixed(1)),
      memUnit: "MB",
      platform: os.platform(),
      osRelease: os.release(),
      nodeVersion: process.version,
      diskUsage: hostResources.diskUsedPercent,
      totalDisk: totalDiskGB === null ? null : Number(totalDiskGB.toFixed(2)),
      usedDisk: storageUsedGB === null ? null : Number(storageUsedGB.toFixed(2)),
      freeDisk: freeDiskGB === null ? null : Number(freeDiskGB.toFixed(2)),
      databaseSize: databaseSizeGB === null ? null : Number(databaseSizeGB.toFixed(4)),
      networkIn: hostResources.networkInMbps === null ? null : Number(hostResources.networkInMbps.toFixed(3)),
      networkOut: hostResources.networkOutMbps === null ? null : Number(hostResources.networkOutMbps.toFixed(3)),
      networkSource: hostResources.networkSource,
      sampledAt: hostResources.sampledAt,
      transportSecurity: { https: req.secure === true },
      securityEvents24h,
      apiRateLimitMax: Number.isSafeInteger(configuredApiRateLimitMax) && configuredApiRateLimitMax > 0 ? configuredApiRateLimitMax : null,
      logs: activeAlerts,
      activeConnections: realActiveConnections,
      adminSessions: realAdminSessions,
      activeSessionsList,
      suspiciousSessions: suspiciousIPs,
      suspiciousIPs: suspiciousIPs,
      unauthorizedAccess: unauthorizedAccess,
      status: activeAlerts.length > 0 ? "warning" : "ok",
      wafBlocks: securityEvents24h,
      dbStatus,
      loginStats,
      auditLogs: realAuditLogs,
      overallStats
    }
  });
});

router.get("/prometheus", (req, res) => {
  const tokenFile = process.env.PROMETHEUS_METRICS_TOKEN_FILE;
  if (!tokenFile) {
    return res.status(503).type("text/plain").send("Metrics authentication is not configured.\n");
  }

  let expectedToken: string;
  try {
    expectedToken = fs.readFileSync(tokenFile, "utf8").trim();
  } catch (error) {
    console.error("[SystemMetrics] Unable to read the configured Prometheus token file:", error);
    return res.status(503).type("text/plain").send("Metrics authentication is unavailable.\n");
  }
  if (expectedToken.length < 32) {
    console.error("[SystemMetrics] Prometheus token must contain at least 32 characters.");
    return res.status(503).type("text/plain").send("Metrics authentication is unavailable.\n");
  }
  if (!isValidPrometheusBearerToken(req.get("authorization"), expectedToken)) {
    res.setHeader("WWW-Authenticate", "Bearer");
    return res.status(401).type("text/plain").send("Unauthorized.\n");
  }

  let databaseReady: 0 | 1 = 1;
  try {
    db.prepare("SELECT 1").get();
  } catch (error) {
    console.error("[SystemMetrics] Database readiness query failed during Prometheus scrape:", error);
    databaseReady = 0;
  }
  const body = renderPrometheusProcessMetrics(process.uptime(), process.memoryUsage(), databaseReady);
  res.setHeader("Content-Type", "text/plain; version=0.0.4; charset=utf-8");
  return res.status(200).send(body);
});

router.get("/metrics", requireSystemMonitorAccess, (req, res) => {
  try {
    const requestedLimit = Number.parseInt(String(req.query.limit || "100"), 10);
    const limit = Math.min(500, Math.max(1, Number.isFinite(requestedLimit) ? requestedLimit : 100));
    const metrics = db.prepare("SELECT * FROM system_performance_metrics ORDER BY timestamp DESC LIMIT ?").all(limit);
    const totalCount = (db.prepare("SELECT COUNT(*) as count FROM system_performance_metrics").get() as { count: number }).count;
    res.json({ success: true, data: metrics, totalCount });
  } catch (e: any) {
    res.status(500).json({ success: false, error: String(e) });
  }
});

router.post("/metrics", auth, (req, res) => {
  try {
    const { metric_type, value, details } = req.body || {};
    if (
      metric_type !== "page_load_duration"
      || typeof value !== "number"
      || !Number.isFinite(value)
      || value <= 0
      || value > 60
      || (details !== undefined && (typeof details !== "string" || details.length > 512))
    ) {
      return res.status(400).json({ success: false, error: "Invalid performance metric" });
    }

    db.prepare(`
      INSERT INTO system_performance_metrics (id, metric_type, value, details, timestamp)
      VALUES (?, ?, ?, ?, ?)
    `).run(randomUUID(), metric_type, value, details || "", new Date().toISOString());
    return res.json({ success: true });
  } catch (e: any) {
    console.error("[SystemMetrics] Failed to store performance metric:", e);
    return res.status(500).json({ success: false, error: "Unable to store performance metric" });
  }
});

router.get("/sync-audit", requireInternalRoleAccess("admin", "director", "controller"), async (req, res) => {
  try {
    if (
      !isFirestoreManualSyncEnabled("push")
      && !isFirestoreManualSyncEnabled("pull")
    ) {
      return res.status(409).json({
        success: false,
        error: "Firestore sync is disabled by configuration; sync audit is unavailable.",
      });
    }
    if (!firestoreDb) {
      return res.status(503).json({ success: false, error: "Firestore Admin credentials are not configured." });
    }
    const localCases = db.prepare("SELECT * FROM cases").all() as any[];
    const casesColRef = firestoreDb.collection("cases");
    const casesSnapshot = await casesColRef.get();
    const remoteCasesMap = new Map<string, any>();
    casesSnapshot.forEach(doc => {
      remoteCasesMap.set(doc.id, doc.data());
    });
    
    const localErpRecords = db.prepare("SELECT * FROM erp_records").all() as any[];
    const erpColRef = firestoreDb.collection("erp_records");
    const erpSnapshot = await erpColRef.get();
    const remoteErpMap = new Map<string, any>();
    erpSnapshot.forEach(doc => {
      remoteErpMap.set(doc.id, doc.data());
    });

    const auditItems: any[] = [];
    const processedCaseIds = new Set<string>();
    
    for (const localCase of localCases) {
      const id = String(localCase.id);
      processedCaseIds.add(id);
      const remoteCase = remoteCasesMap.get(id);

      if (!remoteCase) {
        auditItems.push({
          id,
          tableName: "cases",
          title: localCase.name || "Chưa đặt tên",
          type: "Vụ việc",
          status: "local_only",
          localState: localCase,
          remoteState: null,
          lastSyncTime: null,
        });
      } else {
        const isConflict = 
          localCase.name !== remoteCase.name || 
          localCase.client !== remoteCase.client || 
          Number(localCase.fee) !== Number(remoteCase.fee);
        
        auditItems.push({
          id,
          tableName: "cases",
          title: localCase.name || "Chưa đặt tên",
          type: "Vụ việc",
          status: isConflict ? "conflict" : "synced",
          localState: localCase,
          remoteState: remoteCase,
          lastSyncTime: new Date().toISOString(),
        });
      }
    }

    remoteCasesMap.forEach((remoteCase, id) => {
      if (!processedCaseIds.has(id)) {
        auditItems.push({
          id,
          tableName: "cases",
          title: remoteCase.name || "Chưa đặt tên",
          type: "Vụ việc",
          status: "remote_only",
          localState: null,
          remoteState: remoteCase,
          lastSyncTime: null,
        });
      }
    });

    const processedErpIds = new Set<string>();
    for (const localErp of localErpRecords) {
      const id = String(localErp.id);
      processedErpIds.add(id);
      const remoteErp = remoteErpMap.get(id);
      
      let localDataObj: any = null;
      try {
        localDataObj = JSON.parse(localErp.data);
      } catch (e) {}

      if (!remoteErp) {
        auditItems.push({
          id,
          tableName: "erp_records",
          title: localDataObj?.title || `Hồ sơ ${id}`,
          type: "Chi tiết ERP",
          status: "local_only",
          localState: localDataObj,
          remoteState: null,
          lastSyncTime: null,
        });
      } else {
        let remoteDataObj = remoteErp;
        if (typeof remoteErp.data === "string") {
          try {
            remoteDataObj = JSON.parse(remoteErp.data);
          } catch (e) {}
        }
        
        const isConflict = 
          localDataObj?.title !== remoteDataObj?.title ||
          localDataObj?.client !== remoteDataObj?.client ||
          localDataObj?.status !== remoteDataObj?.status ||
          Number(localDataObj?.revenue) !== Number(remoteDataObj?.revenue);

        auditItems.push({
          id,
          tableName: "erp_records",
          title: localDataObj?.title || `Hồ sơ ${id}`,
          type: "Chi tiết ERP",
          status: isConflict ? "conflict" : "synced",
          localState: localDataObj,
          remoteState: remoteDataObj,
          lastSyncTime: new Date().toISOString(),
        });
      }
    }

    remoteErpMap.forEach((remoteErp, id) => {
      if (!processedErpIds.has(id)) {
        let remoteDataObj = remoteErp;
        if (typeof remoteErp.data === "string") {
          try {
            remoteDataObj = JSON.parse(remoteErp.data);
          } catch (e) {}
        }
        auditItems.push({
          id,
          tableName: "erp_records",
          title: remoteDataObj?.title || `Hồ sơ ${id}`,
          type: "Chi tiết ERP",
          status: "remote_only",
          localState: null,
          remoteState: remoteDataObj,
          lastSyncTime: null,
        });
      }
    });

    res.json({ success: true, data: auditItems });
  } catch (error: any) {
    console.error("Error in sync-audit endpoint:", error);
    if (error?.code === 7 || error?.code === "permission-denied" || error?.code === "PERMISSION_DENIED") {
      return res.status(503).json({
        success: false,
        error: "Firestore service account lacks permission to read sync collections.",
      });
    }
    res.status(500).json({ success: false, error: error.message });
  }
});

router.post("/sync-override", requireInternalRoleAccess("admin", "director", "controller"), async (req, res) => {
  try {
    const { id, tableName, direction } = req.body;
    const syncDirection = String(direction);
    
    if (!id || !tableName || !direction) {
      return res.status(400).json({ success: false, error: "Missing required parameters: id, tableName, direction" });
    }
    const recordId = String(id);
    if (!["cases", "erp_records"].includes(String(tableName))) {
      return res.status(400).json({ success: false, error: "Unsupported table name for manual override" });
    }
    if (syncDirection !== "push" && syncDirection !== "pull") {
      return res.status(400).json({ success: false, error: "Invalid direction. Must be 'push' or 'pull'" });
    }
    if (!isFirestoreManualSyncEnabled(syncDirection)) {
      return res.status(409).json({
        success: false,
        error: `Firestore ${syncDirection === "push" ? "outbound" : "inbound"} sync is disabled by configuration.`,
      });
    }
    if (!firestoreDb) {
      return res.status(503).json({ success: false, error: "Firestore Admin credentials are not configured." });
    }

    if (syncDirection === "push") {
      if (tableName === "cases") {
        const localRow = db.prepare("SELECT * FROM cases WHERE id = ?").get(recordId) as any;
        if (!localRow) {
          return res.status(404).json({ success: false, error: "Local record not found" });
        }
        
        const docRef = firestoreDb.collection("cases").doc(String(id));
        await docRef.set({
          id: localRow.id,
          name: localRow.name,
          client: localRow.client,
          fee: Number(localRow.fee)
        });
      } else if (tableName === "erp_records") {
        const localRow = db.prepare("SELECT * FROM erp_records WHERE id = ?").get(recordId) as any;
        if (!localRow) {
          return res.status(404).json({ success: false, error: "Local record not found" });
        }

        let localDataObj: Record<string, unknown>;
        try {
          const parsed = JSON.parse(localRow.data);
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            throw new Error("ERP record data must be a JSON object.");
          }
          localDataObj = parsed;
        } catch {
          return res.status(409).json({ success: false, error: "Local ERP record data is invalid and cannot be synchronized." });
        }

        const docRef = firestoreDb.collection("erp_records").doc(String(id));
        await docRef.set({
          id,
          ...localDataObj
        });
      } else {
        return res.status(400).json({ success: false, error: "Unsupported table name for manual override" });
      }

      try {
        db.prepare(`INSERT INTO audit_logs VALUES (?,?,?,?)`).run(
          Date.now().toString(),
          "Quản trị viên (Hệ thống)",
          `Đã giải quyết xung đột dữ liệu: Ghi đè cục bộ lên đám mây (Push) cho ${tableName} ID ${recordId}`,
          new Date().toLocaleTimeString('vi-VN')
        );
      } catch (e) {}

      return res.json({ success: true, message: "Successfully pushed local state to Firestore cloud." });

    } else if (direction === "pull") {
      const docRef = firestoreDb.collection(String(tableName)).doc(String(id));
      const docSnap = await docRef.get();
      if (!docSnap.exists) {
        return res.status(404).json({ success: false, error: "Remote document not found on Firestore cloud" });
      }

      const remoteData = docSnap.data();
      if (!remoteData) {
        return res.status(404).json({ success: false, error: "Remote document data is unavailable" });
      }

      if (tableName === "cases") {
        db.prepare("INSERT OR REPLACE INTO cases (id, name, client, fee) VALUES (?, ?, ?, ?)")
          .run(recordId, remoteData.name || "", remoteData.client || "", Number(remoteData.fee || 0));
        
        const localErp = db.prepare("SELECT * FROM erp_records WHERE id = ?").get(recordId) as any;
        if (localErp) {
          try {
            const dataObj = JSON.parse(localErp.data);
            dataObj.title = remoteData.name || dataObj.title;
            dataObj.client = remoteData.client || dataObj.client;
            dataObj.revenue = Number(remoteData.fee || 0);
            db.prepare("UPDATE erp_records SET data = ? WHERE id = ?").run(JSON.stringify(dataObj), id);
          } catch (e) {}
        }
      } else if (tableName === "erp_records") {
        const cleanedData = { ...remoteData };
        delete cleanedData.id;
        db.prepare("INSERT OR REPLACE INTO erp_records (id, data) VALUES (?, ?)")
          .run(recordId, JSON.stringify(cleanedData));
      } else {
        return res.status(400).json({ success: false, error: "Unsupported table name for manual override" });
      }

      try {
        db.prepare(`INSERT INTO audit_logs VALUES (?,?,?,?)`).run(
          Date.now().toString(),
          "Quản trị viên (Hệ thống)",
          `Đã giải quyết xung đột dữ liệu: Đồng bộ hóa đám mây xuống cục bộ (Pull) cho ${tableName} ID ${recordId}`,
          new Date().toLocaleTimeString('vi-VN')
        );
      } catch (e) {}

      return res.json({ success: true, message: "Successfully pulled remote cloud state to SQLite local database." });

    }
  } catch (error: any) {
    console.error("Error in sync-override endpoint:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

router.get("/global-search", auth, async (req, res) => {
  try {
    const currentUser = (req as any).user || (req as any).session?.user || null;
    if (!currentUser) {
      return res.status(401).json({ success: false, error: "Authentication required." });
    }

    const queryStr = (req.query.q as string || "").trim();
    if (!queryStr) {
      return res.json({ success: true, results: { clients: [], cases: [], documents: [] } });
    }

    const normalizedQuery = queryStr.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const searchLike = `%${queryStr}%`;
    const isClient = mapRoleToDb(currentUser.role) === "user";

    // 1. Fetch ERP Records (Local SQLite)
    const erpRows = db.prepare("SELECT * FROM erp_records").all() as any[];
    const allErpRecords = erpRows.map(row => {
      try {
        return JSON.parse(row.data);
      } catch (e) {
        return null;
      }
    }).filter(Boolean);

    // Group clients dynamically from all ERP records to support multiple dossiers and counts per client
    const clientMap = new Map<string, {
      name: string;
      idCard: string;
      phone: string;
      taxId: string;
      dossiers: any[];
    }>();

    const scopedErpRecords = filterGlobalSearchRecords(allErpRecords, currentUser);

    scopedErpRecords.forEach(record => {
      const cccd = (record.clientIdCard || record.contractDetails?.customerIdCard || record.contractDetails?.obligorIdCard || "").trim();
      const clientName = (record.client || "").trim();
      const taxId = (record.taxCode || record.taxId || record.contractDetails?.obligorBusinessId || "").trim();
      
      const clientKey = cccd || taxId || clientName;
      if (!clientKey) return;

      if (!clientMap.has(clientKey)) {
        clientMap.set(clientKey, {
          name: clientName,
          idCard: cccd,
          phone: record.clientPhone || "",
          taxId: taxId,
          dossiers: []
        });
      }

      const clientEntry = clientMap.get(clientKey)!;
      if (!clientEntry.dossiers.some(d => d.id === record.id)) {
        clientEntry.dossiers.push({
          id: record.id,
          title: record.title,
          status: record.status,
          category: record.category || record.type,
          revenue: record.revenue || record.feeAmount,
          date: record.date
        });
      }

      if (!clientEntry.idCard && cccd) clientEntry.idCard = cccd;
      if (!clientEntry.taxId && taxId) clientEntry.taxId = taxId;
      if (!clientEntry.phone && record.clientPhone) clientEntry.phone = record.clientPhone;
    });

    // Filter matched clients based on search query (Name, Phone, CCCD, or Tax Code)
    const matchedClients: any[] = [];
    clientMap.forEach((profile) => {
      const nameNorm = profile.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      
      const matchesCccd = profile.idCard.includes(queryStr);
      const matchesTaxId = profile.taxId.includes(queryStr);
      const matchesName = nameNorm.includes(normalizedQuery);
      const matchesPhone = profile.phone.includes(queryStr);

      if (matchesCccd || matchesTaxId || matchesName || matchesPhone) {
        matchedClients.push({
          ...profile,
          totalDossiers: profile.dossiers.length
        });
      }
    });

    // Match Cases (individual case matches)
    const matchedCases: any[] = [];
    scopedErpRecords.forEach(record => {
      const titleNorm = (record.title || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      const idNorm = (record.id || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      const clientNorm = (record.client || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

      const matchesTitle = titleNorm.includes(normalizedQuery);
      const matchesId = idNorm.includes(normalizedQuery) || (record.id && record.id.toLowerCase() === queryStr.toLowerCase());
      const matchesClient = clientNorm.includes(normalizedQuery);
      const matchesCccd = (record.clientIdCard || "").includes(queryStr);

      if (matchesTitle || matchesId || matchesClient || matchesCccd) {
        matchedCases.push({
          id: record.id,
          title: record.title,
          client: record.client,
          clientIdCard: record.clientIdCard,
          status: record.status,
          category: record.category || record.type,
          revenue: record.revenue || record.feeAmount,
          date: record.date,
          mainAssignee: record.mainAssignee
        });
      }
    });

    // Also query standard cases table for backward compatibility
    try {
      const standardCases = searchLegacyCases(searchLike, isClient ? String(currentUser.id) : undefined);

      standardCases.forEach(sc => {
        if (!checkResourceAccess(currentUser, "record", String(sc.id))) return;
        if (!matchedCases.some(mc => mc.id === sc.id)) {
          matchedCases.push({
            id: sc.id,
            title: sc.name,
            client: sc.client,
            clientIdCard: "",
            status: "N/A",
            category: "Tổng hợp",
            revenue: sc.fee,
            date: "N/A",
            mainAssignee: "Chưa phân công"
          });
        }
      });
    } catch (err) {
      console.error("Error querying standard cases table:", err);
    }

    // 2. Match Documents (Legal documents, forms, precedents, judgments)
    const matchedDocs: any[] = [];

    // Search legal_documents
    const mappedRole = mapRoleToDb(currentUser.role);
    const privateDocumentPermission = db.prepare("SELECT manageLegalDocs FROM role_permissions WHERE role = ?").get(mappedRole) as any;
    const canViewPrivateDocuments = canSearchPrivateLegalDocuments(currentUser, privateDocumentPermission);
    if (canViewPrivateDocuments) {
      try {
        const legalDocs = db.prepare(`
          SELECT * FROM legal_documents
          WHERE document_number LIKE ? OR title LIKE ? OR content LIKE ?
          LIMIT 20
        `).all(searchLike, searchLike, searchLike) as any[];

        legalDocs.forEach(ld => {
          matchedDocs.push({
            id: ld.id,
            source: "Văn bản Pháp luật",
            title: ld.title,
            code: ld.document_number,
            description: ld.content ? ld.content.substring(0, 160) + "..." : "",
            type: "Văn bản pháp quy",
            date: ld.issue_date
          });
        });
      } catch (error) {
        console.error("Error querying private legal documents:", error);
      }
    }

    // Search legal_forms
    try {
      const legalForms = db.prepare(`
        SELECT * FROM legal_forms 
        WHERE is_approved = 1 AND (title LIKE ? OR category LIKE ? OR content LIKE ?)
        LIMIT 20
      `).all(searchLike, searchLike, searchLike) as any[];

      legalForms.forEach(lf => {
        matchedDocs.push({
          id: lf.id,
          source: "Biểu mẫu pháp lý",
          title: lf.title,
          code: lf.category,
          description: lf.description || (lf.content ? lf.content.substring(0, 160) + "..." : ""),
          type: "Mẫu hợp đồng / đơn từ",
          date: "N/A"
        });
      });
    } catch (e) {}

    // Search judgments
    try {
      const judgments = db.prepare(`
        SELECT * FROM judgments 
        WHERE is_approved = 1 AND (code LIKE ? OR title LIKE ? OR content LIKE ? OR court LIKE ?)
        LIMIT 20
      `).all(searchLike, searchLike, searchLike, searchLike) as any[];

      judgments.forEach(jg => {
        matchedDocs.push({
          id: jg.id,
          source: "Bản án",
          title: jg.title,
          code: jg.code,
          description: jg.summary || (jg.content ? jg.content.substring(0, 160) + "..." : ""),
          type: "Bản án Tòa án",
          date: jg.date
        });
      });
    } catch (e) {}

    // Search precedents (Án lệ)
    try {
      const precedents = db.prepare(`
        SELECT * FROM precedents 
        WHERE is_approved = 1 AND (code LIKE ? OR title LIKE ? OR summary LIKE ? OR law_issue LIKE ?)
        LIMIT 20
      `).all(searchLike, searchLike, searchLike, searchLike) as any[];

      precedents.forEach(pc => {
        matchedDocs.push({
          id: pc.id,
          source: "Án lệ",
          title: pc.title,
          code: pc.code,
          description: pc.summary || (pc.law_issue ? pc.law_issue.substring(0, 160) + "..." : ""),
          type: "Án lệ Hội đồng Thẩm phán",
          date: pc.approved_date
        });
      });
    } catch (e) {}

    // Search uploaded files table
    try {
      const files = searchLegacyFiles(searchLike, isClient ? String(currentUser.id) : undefined);

      files.forEach(f => {
        if (!checkResourceAccess(currentUser, "record", String(f.case_id))) return;
        matchedDocs.push({
          id: f.id,
          source: "Tài liệu đính kèm vụ việc",
          title: f.filename,
          code: `Vụ việc ${f.case_id}`,
          description: `Tệp đính kèm vụ việc ID ${f.case_id}`,
          type: "Tệp đính kèm",
          date: "N/A"
        });
      });
    } catch (e) {}

    res.json({
      success: true,
      results: {
        clients: matchedClients,
        cases: matchedCases,
        documents: matchedDocs
      }
    });

  } catch (error: any) {
    console.error("Error in /api/system/global-search:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/* ========================================================================= */
/* PERSISTENT REAL-TIME GMAIL BATCH ACCOUNTS                                 */
/* ========================================================================= */

// Retrieve all accounts
router.get("/gmail-accounts", requirePermission("manageUsers"), (req, res) => {
  try {
    const rows = db.prepare("SELECT * FROM gmail_accounts ORDER BY created_at DESC").all() as any[];
    res.json({
      success: true,
      data: rows.map(r => ({
        email: r.email,
        hasPassword: Boolean(r.pass),
        recovery: r.recovery,
        proxy: r.proxy,
        phone: r.phone,
        status: r.status,
        createdAt: r.created_at
      }))
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Create / Supplement a new account (Thêm mới, bổ sung)
router.post("/gmail-accounts", requirePermission("manageUsers"), async (req, res) => {
  try {
    const { email, pass, recovery, proxy, phone, status, createdAt } = req.body;
    if (!email) {
      return res.status(400).json({ success: false, error: "Email is required" });
    }
    const created = createdAt || new Date().toISOString().slice(0, 16).replace("T", " ");
    db.prepare(`
      INSERT OR REPLACE INTO gmail_accounts (email, pass, recovery, proxy, phone, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(email, pass || "", recovery || "", proxy || "", phone || "", status || "Active", created);

    // Sync to Firestore immediately
    try {
      const { syncRowToFirestore } = await import("../../db/firestore-sync");
      await syncRowToFirestore("gmail_accounts", email);
    } catch (syncErr) {
      console.error("Firestore sync error:", syncErr);
    }

    res.json({
      success: true,
      message: "Account created successfully",
      data: { email, hasPassword: Boolean(pass), recovery, proxy, phone, status, createdAt: created }
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Update an account (Chỉnh sửa)
router.put("/gmail-accounts/:email", requirePermission("manageUsers"), async (req, res) => {
  try {
    const { email } = req.params;
    const { pass, recovery, proxy, phone, status } = req.body;
    const existing = db.prepare("SELECT * FROM gmail_accounts WHERE email = ?").get(email);
    if (!existing) {
      return res.status(404).json({ success: false, error: "Account not found" });
    }
    db.prepare(`
      UPDATE gmail_accounts
      SET pass = ?, recovery = ?, proxy = ?, phone = ?, status = ?
      WHERE email = ?
    `).run(pass, recovery, proxy, phone, status, email);

    // Sync to Firestore immediately
    try {
      const { syncRowToFirestore } = await import("../../db/firestore-sync");
      await syncRowToFirestore("gmail_accounts", email);
    } catch (syncErr) {
      console.error("Firestore sync error:", syncErr);
    }

    res.json({
      success: true,
      message: "Account updated successfully"
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Delete an account (Xóa)
router.delete("/gmail-accounts/:email", requirePermission("manageUsers"), async (req, res) => {
  try {
    const { email } = req.params;
    db.prepare("DELETE FROM gmail_accounts WHERE email = ?").run(email);

    // Sync to Firestore immediately
    try {
      const { deleteFromFirestore } = await import("../../db/firestore-sync");
      await deleteFromFirestore("gmail_accounts", email);
    } catch (syncErr) {
      console.error("Firestore delete sync error:", syncErr);
    }

    res.json({
      success: true,
      message: "Account deleted successfully"
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/system/memory - Authenticated real-time diagnostic memory telemetry
router.get("/memory", requireSystemMonitorAccess, (req: any, res: any) => {
  try {
    const current = MemoryMonitor.getMetrics();
    
    // Fetch count of historical memory alerts/OOM events
    let oomCount = 0;
    let crashCount = 0;
    let abnormalShutdownCount = 0;
    
    try {
      const events = db.prepare("SELECT * FROM system_performance_metrics WHERE metric_type = 'system_event'").all() as any[];
      events.forEach(e => {
        try {
          const details = JSON.parse(e.details);
          if (details.eventType === "OOM_KILLED") oomCount++;
          else if (details.eventType === "PROCESS_CRASH") crashCount++;
          else if (details.eventType === "ABNORMAL_SHUTDOWN") abnormalShutdownCount++;
        } catch (err) {}
      });
    } catch (err) {}

    const lastState = MemoryMonitor.getSavedStates();

    res.json({
      success: true,
      status: current.status,
      node: {
        rss: current.rss,
        heapUsed: current.heapUsed,
        heapTotal: current.heapTotal,
        external: current.external,
        arrayBuffers: current.arrayBuffers
      },
      container: {
        memoryCurrent: current.memoryCurrent,
        memoryLimit: current.memoryLimit,
        memoryPercent: current.memoryPercent,
        memorySource: current.memorySource
      },
      system: {
        total: os.totalmem(),
        free: os.freemem(),
        used: Math.max(0, os.totalmem() - os.freemem()),
        usedPercent: os.totalmem() > 0 ? ((os.totalmem() - os.freemem()) / os.totalmem()) * 100 : 0
      },
      process: {
        pid: current.pid,
        uptime: current.uptime,
        leakSuspected: MemoryMonitor.isLeakSuspected(),
        restartLoopDetected: MemoryMonitor.isRestartLoopDetected()
      },
      workload: {
        activeRequests: current.activeRequests,
        activeConnections: current.activeConnections,
        queueSize: current.queueSize,
        aiJobs: current.aiJobs,
        pdfJobs: current.pdfJobs,
        ocrJobs: current.ocrJobs
      },
      stats: {
        oomCount,
        crashCount,
        abnormalShutdownCount
      },
      lastState: lastState.slice(-100), // Get last 100 ring-buffer entries
      possibleCause: MemoryMonitor.isLeakSuspected() ? "MEMORY_LEAK_SUSPECTED" : "NORMAL"
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/system/memory/events - Cursor Paginated history of event notifications
router.get("/memory/events", requireSystemMonitorAccess, (req: any, res: any) => {
  try {
    const limit = parseInt(req.query.limit as string || "10", 10);
    const cursor = req.query.cursor as string; // Pagination cursor (timestamp)

    let query = "SELECT * FROM system_performance_metrics WHERE metric_type = 'system_event'";
    const params: any[] = [];

    if (cursor) {
      query += " AND timestamp < ?";
      params.push(cursor);
    }

    query += " ORDER BY timestamp DESC LIMIT ?";
    params.push(limit + 1);

    const rows = db.prepare(query).all(params) as any[];
    const hasNextPage = rows.length > limit;
    const items = hasNextPage ? rows.slice(0, limit) : rows;

    const formatted = items.map(r => {
      let parsed = {};
      try {
        parsed = JSON.parse(r.details);
      } catch (e) {}
      return {
        id: r.id,
        metricType: r.metric_type,
        value: r.value,
        timestamp: r.timestamp,
        details: parsed
      };
    });

    const nextCursor = hasNextPage && items.length > 0 ? items[items.length - 1].timestamp : null;

    res.json({
      success: true,
      data: formatted,
      nextCursor
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Endpoint to reset and clear all simulated / mock data
router.post("/reset-mock-data", requirePermission("manageUsers"), handleMockDataReset);

export default router;
