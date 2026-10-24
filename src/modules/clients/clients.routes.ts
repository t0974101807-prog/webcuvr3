import { Router } from "express";
import { auth, getAccountType, requirePermission } from "../../middleware/auth";
import { encodeCursor, decodeCursor } from "../../utils/cursor";
import { SharedDirectoryService } from "../../application/services/sharedDirectory.service";
import { ClientPresenceRegistry, CLIENT_PRESENCE_TTL_MS } from "./clientPresence";

const router = Router();
const canViewClientDirectory = requirePermission("viewAllRecords");
const canManageClients = requirePermission("manageUsers");
const clientPresence = new ClientPresenceRegistry(CLIENT_PRESENCE_TTL_MS);

router.get("/clients/presence", canViewClientDirectory, (_req: any, res: any) => {
  res.set("Cache-Control", "no-store");
  res.json(clientPresence.getCounts());
});

router.post("/clients/presence", auth, (req: any, res: any) => {
  const user = req.user || req.session?.user;
  const accountType = getAccountType(user);
  if (accountType === "INTERNAL") {
    return res.status(403).json({ success: false, error: "Chỉ tài khoản khách hàng hoặc đối tác mới được gửi trạng thái hiện diện." });
  }

  const userId = Number(user?.id);
  if (!clientPresence.touch(userId, accountType)) {
    return res.status(401).json({ success: false, error: "Tài khoản hiện diện không hợp lệ." });
  }

  res.set("Cache-Control", "no-store");
  return res.status(204).end();
});

router.post("/client", canManageClients, (req: any, res: any) => {
  const { name, phone } = req.body;
  try {
    SharedDirectoryService.createClient(name ?? null, phone ?? null);
    res.json({ success: true });
  } catch (error: any) {
    if (error.message.includes('UNIQUE constraint failed')) {
      res.status(400).json({ error: "Số điện thoại / tên đăng nhập đã tồn tại" });
    } else {
      res.status(500).json({ error: error.message });
    }
  }
});

router.get("/clients", canViewClientDirectory, (req: any, res: any) => {
  try {
    const limit = req.query.limit ? Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20)) : null;
    const cursorStr = req.query.cursor as string;

    if (limit !== null) {
      let cursorId: number | string | undefined;
      if (cursorStr) {
        const cursor = decodeCursor(cursorStr);
        if (cursor && cursor.id) {
          cursorId = cursor.id;
        }
      }

      const rows = SharedDirectoryService.listClientsPage(cursorId, limit + 1);
      const hasNextPage = rows.length > limit;
      const returnedRows = hasNextPage ? rows.slice(0, limit) : rows;

      let nextCursor: string | null = null;
      if (hasNextPage && returnedRows.length > 0) {
        nextCursor = encodeCursor({ id: returnedRows[returnedRows.length - 1].id });
      }

      res.json({
        success: true,
        data: returnedRows,
        pagination: {
          limit,
          nextCursor,
          hasNextPage
        }
      });
    } else {
      const clients = SharedDirectoryService.listClients();
      res.json(clients);
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get("/partners", canViewClientDirectory, (req: any, res: any) => {
  try {
    const partners = SharedDirectoryService.listPartners();
    res.json(partners);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
