import { Router } from "express";
import { paymentController } from "./payment.controller";
import { auth, requirePermission, requireResourceAccess } from "../../middleware/auth";
import { isPaymentSimulationEnabled } from "./payment.simulation";

const router = Router();
const canManageFinance = requirePermission("manageFinance");

// Public route for scanning Case QR Code
router.get("/public/case-qr/:token", (req, res) => paymentController.getPublicCaseQr(req, res));

// Banking Gateway Webhook Receiver (unprotected or signature protected for bank webhooks)
router.post("/bank-webhook", (req, res) => paymentController.receiveBankWebhook(req, res));

// Protected API routes
router.get("/case/:caseId", auth, requireResourceAccess("record", "caseId"), (req, res) => paymentController.getCasePayment(req, res));
router.post("/schedule", canManageFinance, (req, res) => paymentController.createOrUpdateSchedule(req, res));
router.get("/simulation-status", canManageFinance, (_req, res) => {
  res.json({ success: true, enabled: isPaymentSimulationEnabled(), isSimulation: true });
});
router.post("/simulate-transfer", canManageFinance, (req, res) => paymentController.simulateTransfer(req, res));
router.get("/receipts", canManageFinance, (req, res) => paymentController.getReceipts(req, res));
router.get("/financial-dashboard", canManageFinance, (req, res) => paymentController.getFinancialDashboard(req, res));

export default router;
