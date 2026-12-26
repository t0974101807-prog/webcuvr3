import { Router } from "express";
import { randomUUID } from "node:crypto";
import rateLimit from "express-rate-limit";
import { requireRoles } from "../../middleware/auth";
import { logAction } from "../../utils/logger";
import { hashInstallationId, signDesktopLicense, verifyDesktopLicense } from "./license-signature";
import {
  activateLicenseKey,
  createLicenseKey,
  getLicenseStatus,
  issueLicenseToken,
  LicenseError,
  listLicenseKeys,
  revokeLicenseKey,
  startLicenseTrial,
} from "./licensing.service";

const router = Router();
const activationRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
});
const trialRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
});

function sendLicenseError(error: unknown, res: any): void {
  if (error instanceof LicenseError) {
    res.status(error.status).json({ success: false, code: error.code, error: error.message });
    return;
  }
  console.error("[Licensing] Request failed:", error);
  res.status(500).json({ success: false, error: "Không thể xử lý yêu cầu bản quyền." });
}

function sendStatus(installationId: unknown, status: ReturnType<typeof getLicenseStatus>, res: any): void {
  const licenseToken = status.activated ? issueLicenseToken(installationId) : undefined;
  res.set("Cache-Control", "no-store");
  res.json({ success: true, ...status, ...(licenseToken ? { licenseToken } : {}) });
}

router.get("/status", (req, res) => {
  try {
    const installationId = String(req.query.installationId || "");
    const signedLicense = verifyDesktopLicense(
      req.get("x-app-license-token"),
      installationId,
    );

    if (signedLicense) {
      res.set("Cache-Control", "no-store");
      res.json({
        success: true,
        activated: true,
        kind: "license",
        startsAt: new Date(signedLicense.issuedAt).toISOString(),
        endsAt: signedLicense.expiresAt === null
          ? undefined
          : new Date(signedLicense.expiresAt).toISOString(),
        trialAvailable: false,
        trialExpired: false,
        licenseToken: req.get("x-app-license-token"),
      });
      return;
    }

    sendStatus(installationId, getLicenseStatus(installationId), res);
  } catch (error) {
    sendLicenseError(error, res);
  }
});

router.post("/trial", trialRateLimit, (req, res) => {
  try {
    const installationId = req.body?.installationId;
    sendStatus(installationId, startLicenseTrial(installationId), res);
  } catch (error) {
    sendLicenseError(error, res);
  }
});

router.post("/activate", activationRateLimit, (req, res) => {
  try {
    const installationId = String(req.body?.installationId || "");
    const signedLicense = verifyDesktopLicense(
      req.body?.licenseToken,
      installationId,
    );

    if (signedLicense) {
      res.set("Cache-Control", "no-store");
      res.json({
        success: true,
        activated: true,
        kind: "license",
        startsAt: new Date(signedLicense.issuedAt).toISOString(),
        endsAt: signedLicense.expiresAt === null
          ? undefined
          : new Date(signedLicense.expiresAt).toISOString(),
        trialAvailable: false,
        trialExpired: false,
        licenseToken: req.body.licenseToken,
      });
      return;
    }

    sendStatus(
      installationId,
      activateLicenseKey(req.body?.key, installationId),
      res,
    );
  } catch (error) {
    sendLicenseError(error, res);
  }
});


// Cấp giấy phép Ed25519 gắn với một Installation ID, sử dụng offline.
router.post("/licenses/issue", requireRoles("admin", "director"), (req: any, res) => {
  try {
    const installationId = req.body?.installationId;
    const validDays = req.body?.validDays;

    if (
      typeof installationId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(installationId)
    ) {
      res.status(400).json({ success: false, error: "Mã cài đặt không hợp lệ." });
      return;
    }

    if (
      validDays !== undefined &&
      validDays !== null &&
      (!Number.isInteger(validDays) || validDays < 1 || validDays > 3650)
    ) {
      res.status(400).json({ success: false, error: "Thời hạn phải từ 1 đến 3650 ngày, hoặc để trống nếu cấp không thời hạn." });
      return;
    }

    const now = Date.now();
    const expiresAt = validDays == null ? null : now + validDays * 24 * 60 * 60 * 1000;

    const licenseToken = signDesktopLicense({
      typ: "anhduong-desktop-license",
      licenseId: randomUUID(),
      installationHash: hashInstallationId(installationId),
      issuedAt: now,
      expiresAt,
    });

    logAction(req.session?.user || req.user, "ISSUE_OFFLINE_LICENSE");

    res.status(201).json({
      success: true,
      licenseToken,
      expiresAt: expiresAt === null ? null : new Date(expiresAt).toISOString(),
      installationId,
    });
  } catch (error) {
    sendLicenseError(error, res);
  }
});

router.get("/keys", requireRoles("admin", "director"), (_req, res) => {
  try {
    res.set("Cache-Control", "no-store");
    res.json({ success: true, keys: listLicenseKeys() });
  } catch (error) {
    sendLicenseError(error, res);
  }
});

router.post("/keys", requireRoles("admin", "director"), (req: any, res) => {
  try {
    const createdBy = Number(req.user?.id ?? req.session?.user?.id);
    const created = createLicenseKey(req.body || {}, createdBy);
    logAction(req.session?.user || req.user, "CREATE_LICENSE_KEY");
    res.status(201).json({ success: true, license: created });
  } catch (error) {
    sendLicenseError(error, res);
  }
});

router.post("/keys/:id/revoke", requireRoles("admin", "director"), (req: any, res) => {
  try {
    if (!revokeLicenseKey(String(req.params.id || ""))) {
      res.status(404).json({ success: false, error: "Không tìm thấy key đang hoạt động." });
      return;
    }
    logAction(req.session?.user || req.user, "REVOKE_LICENSE_KEY");
    res.json({ success: true });
  } catch (error) {
    sendLicenseError(error, res);
  }
});

export default router;
