import { Router } from "express";
import db from "../../db/database";
import { auth, requirePermission } from "../../middleware/auth";

const router = Router();

router.get("/stats", auth, requirePermission("deleteRecords"), (_req, res) => {
  try {
    const count = db.prepare("SELECT COUNT(*) AS count FROM recycle_bin").get() as { count: number };
    const size = db.prepare("SELECT COALESCE(SUM(LENGTH(CAST(data AS BLOB))), 0) AS bytes FROM recycle_bin").get() as { bytes: number };
    const oldest = db.prepare("SELECT deleted_at FROM recycle_bin ORDER BY deleted_at ASC LIMIT 1").get() as { deleted_at: string } | undefined;
    const newest = db.prepare("SELECT deleted_at FROM recycle_bin ORDER BY deleted_at DESC LIMIT 1").get() as { deleted_at: string } | undefined;

    res.json({
      success: true,
      stats: {
        total_items: count.count,
        total_size_bytes: size.bytes,
        oldest_delete: oldest?.deleted_at ?? null,
        newest_delete: newest?.deleted_at ?? null
      }
    });
  } catch (error) {
    console.error("[TrashRoutes] Failed to read trash statistics:", error);
    res.status(500).json({ success: false, error: "Không thể tải thống kê thùng rác." });
  }
});

export default router;
