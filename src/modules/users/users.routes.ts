import { Router } from "express";
import { auth, getAccountType, requirePermission } from "../../middleware/auth";
import db from "../../db/database";
import { v4 as uuidv4 } from "uuid";
import { logAction } from "../../utils/logger";
import bcrypt from "bcrypt";
import { validatePassword } from "../../utils/password";
import { mapRoleToDb } from "../../utils/role";
import { enrichUsersWithStaffCode } from "../../utils/staffCode";
import { syncRowToFirestore, deleteFromFirestore } from "../../db/firestore-sync";
import { encodeCursor, decodeCursor } from "../../utils/cursor";
import { normalizeBranchName } from "../../utils/branch";
import { SharedDirectoryService } from "../../application/services/sharedDirectory.service";
import type { UserAccount, Personnel } from "../../domain/shared";
import { generateOneTimePassword } from "../../utils/initialCredentials";
import { AuthService } from "../auth/auth.service";

const router = Router();
const canManageUsers = requirePermission("manageUsers");
function disconnectUserSockets(req: any, userId: number) {
  const sockets = req.app.get("io")?.sockets?.sockets;
  if (!sockets) return;
  for (const socket of sockets.values()) {
    if (Number((socket.request as any).session?.user?.id) === userId) {
      socket.disconnect(true);
    }
  }
}

const canCreateUserAccounts = (req: any, res: any, next: any) => {
  auth(req, res, () => {
    if (getAccountType(req.user || req.session?.user) !== "INTERNAL") {
      return res.status(403).json({ error: "Chỉ tài khoản nội bộ được tạo tài khoản người dùng." });
    }
    const role = mapRoleToDb(req.user?.role || req.session?.user?.role || "");
    const permission = db.prepare("SELECT manageUsers, createUserAccounts FROM role_permissions WHERE role = ?").get(role) as any;
    if (permission?.manageUsers || permission?.createUserAccounts || role === "admin") return next();
    return res.status(403).json({ error: "Bạn không có quyền tạo tài khoản người dùng." });
  });
};

/* EMPLOYEE */
router.post("/employee", canManageUsers, (req: any, res: any) => {
  const { name, position, salary, dependents } = req.body;
  db.prepare(`INSERT INTO employees VALUES (?,?,?,?,?)`).run(
    uuidv4(), name, position, salary, dependents
  );
  logAction(req.session.user, "ADD_EMPLOYEE");
  try {
    const io = req.app.get("io");
    if (io) io.emit("users_updated");
  } catch (e) {}
  res.json({ success: true });
});

router.get("/employees", auth, (req: any, res: any) => {
  try {
    const limit = req.query.limit ? Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20)) : null;
    const cursorStr = req.query.cursor as string;

    if (limit !== null) {
      const params: any = {};
      let query = `SELECT * FROM employees`;

      if (cursorStr) {
        const cursor = decodeCursor(cursorStr);
        if (cursor && cursor.id) {
          query += ` WHERE id < :cursorId`;
          params.cursorId = cursor.id;
        }
      }

      query += ` ORDER BY id DESC LIMIT :limitPlusOne`;
      params.limitPlusOne = limit + 1;

      const rows = db.prepare(query).all(params) as any[];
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
      const employees = db.prepare(`SELECT * FROM employees ORDER BY id DESC`).all();
      res.json(employees);
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/* USERS */
router.get("/users/employees", auth, (req: any, res: any) => {
  try {
    if (getAccountType(req.user || req.session?.user) !== "INTERNAL") {
      return res.status(403).json({ error: "internal account required" });
    }
    const employees = SharedDirectoryService.listPersonnel({
      branch: typeof req.query.branch as string === "string" ? req.query.branch as string : undefined
    });
    res.json(employees);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get("/users/admins", canManageUsers, (req: any, res: any) => {
  try {
    res.json(SharedDirectoryService.listAdmins());
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get("/users", canManageUsers, (req: any, res: any) => {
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

      const rows = SharedDirectoryService.listAccountsPage(cursorId, limit + 1);
      const hasNextPage = rows.length > limit;
      const returnedRows = hasNextPage ? rows.slice(0, limit) : rows;

      let nextCursor: string | null = null;
      if (hasNextPage && returnedRows.length > 0) {
        nextCursor = encodeCursor({ id: returnedRows[returnedRows.length - 1].id });
      }

      const enriched = enrichUsersWithStaffCode(returnedRows).map((user: any) => ({
        ...user,
        branch: normalizeBranchName(user.branch)
      }));

      res.json({
        success: true,
        data: enriched,
        pagination: {
          limit,
          nextCursor,
          hasNextPage
        }
      });
    } else {
      const users = SharedDirectoryService.listAccounts();
      const enriched = enrichUsersWithStaffCode(users).map((user: any) => ({
        ...user,
        branch: normalizeBranchName(user.branch)
      }));
      res.json(enriched);
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get("/users/:id", auth, (req: any, res: any) => {
  try {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ error: "Invalid user id" });
    }

    const currentUser = req.user || req.session?.user;
    const mappedRole = mapRoleToDb(currentUser?.role);
    const permission = db.prepare("SELECT manageUsers FROM role_permissions WHERE role = ?").get(mappedRole) as { manageUsers?: number } | undefined;
    const canManage = getAccountType(currentUser) === "INTERNAL"
      && (Boolean(permission?.manageUsers) || mappedRole === "admin");
    if (!canManage && String(currentUser?.id) !== String(userId)) {
      return res.status(403).json({ error: "permission denied" });
    }

    const user = SharedDirectoryService.listAccounts().find((item: any) => Number(item.id) === userId);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    const enriched = enrichUsersWithStaffCode([user]).map((item: any) => ({
      ...item,
      branch: normalizeBranchName(item.branch)
    }))[0];

    res.json(enriched);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post("/users/bulk-add", canManageUsers, async (req: any, res: any) => {
  try {
    const users = req.body?.users;
    if (!Array.isArray(users) || users.length === 0) {
      return res.status(400).json({ error: "Dữ liệu nạp vào phải là một mảng không rỗng" });
    }

    const insert = db.prepare(`
      INSERT INTO users (username, password, name, role, title, staff_code, branch, salary, practice_areas, account_type)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertMany = db.transaction((items: any[]) => {
      const insertedIds: number[] = [];
      for (const item of items) {
        const username = String(item?.username || '').trim();
        const name = String(item?.name || '').trim();
        const role = String(item?.role || 'user').trim();
        if (!username || !name || username.toLowerCase() === 'admin' || role.toLowerCase() === 'admin') {
          throw new Error("Không được nạp tài khoản admin vào danh bạ nhân sự");
        }
        const password = typeof item?.password === "string" ? item.password : "";
        const passwordError = validatePassword(password);
        if (passwordError) {
          throw new Error(`Mật khẩu cho tài khoản ${username}: ${passwordError}`);
        }
        const result = insert.run(
          username,
          bcrypt.hashSync(password, 12),
          name,
          role,
          item?.title || '',
          item?.staff_code || '',
          item?.branch || '',
          item?.salary || '0',
          item?.practice_areas || '',
          item?.account_type || 'INTERNAL'
        );
        insertedIds.push(Number(result.lastInsertRowid));
      }
      return insertedIds;
    });

    const insertedIds = insertMany(users);
    await Promise.all(insertedIds.map((id) => syncRowToFirestore("users", id)));
    try {
      const io = req.app.get("io");
      if (io) io.emit("users_updated");
    } catch (e) {}
    res.json({ success: true, inserted: insertedIds.length, ids: insertedIds });
  } catch (error: any) {
    res.status(400).json({ error: error.message || "Lỗi xử lý nạp dữ liệu hàng loạt" });
  }
});

router.post("/users", canCreateUserAccounts, async (req: any, res: any) => {
  try {
    const data = { ...(req.body || {}) };
    const currentRole = mapRoleToDb(req.user?.role || req.session?.user?.role || "");
    const currentPermission = db.prepare("SELECT manageUsers, createUserAccounts FROM role_permissions WHERE role = ?").get(currentRole) as any;
    const createOnly = Boolean(currentPermission?.createUserAccounts) && !currentPermission?.manageUsers && currentRole !== "admin";

    const requestedUsername = String(data.username || '').trim().toLowerCase();
    const requestedRole = mapRoleToDb(data.role || "user");
    if (requestedUsername === 'admin' || requestedRole === 'admin') {
      return res.status(403).json({ error: "Tài khoản Admin tối cao chỉ được hệ thống khôi phục tự động, không thể tạo thủ công." });
    }
    if (createOnly) {
      const allowedRoles = new Set(['user', 'lawyer', 'specialist', 'legal_associate', 'traineeLawyer', 'intern', 'consultant']);
      if (!allowedRoles.has(requestedRole)) {
        return res.status(403).json({ error: "Hành chính nhân sự chỉ được tạo tài khoản nhân viên theo danh sách cho phép." });
      }
      if (!data.password) {
        return res.status(400).json({ error: "Vui lòng đặt mật khẩu cho tài khoản mới." });
      }
      data.account_type = 'INTERNAL';
      delete data.salary;
      delete data.bonus;
      delete data.rolePermissions;
    }
    
    if (data.password) {
      const passwordError = validatePassword(data.password);
      if (passwordError) {
        return res.status(400).json({ error: passwordError });
      }
    }

    if (!data.account_type) {
      const r = (data.role || "").toLowerCase().trim();
      if (r === 'client' || r === 'customer' || r === 'khách hàng' || r === 'khach hang') {
        data.account_type = 'CUSTOMER';
      } else if (r === 'partner' || r === 'đối tác' || r === 'doi tac') {
        data.account_type = 'PARTNER';
      } else {
        data.account_type = 'INTERNAL';
      }
    }

    const fields = ['username', 'password', 'name', 'role', 'title', 'staff_code', 'branch', 'start_date', 'contract_type', 'contract_sign_date', 'salary', 'bonus', 'avatar', 'phone', 'email', 'dob', 'gender', 'address', 'case_id', 'manager_id', 'practice_areas', 'account_type'];
    let keys: string[] = [];
    let values: string[] = [];
    let params: any[] = [];
    
    for (const field of fields) {
      if (data[field] !== undefined) {
        keys.push(field);
        values.push('?');
        let val = data[field];
        if (field === 'password' && val) {
          val = bcrypt.hashSync(val.toString(), 12);
        }
        params.push(val);
      }
    }
    
    let lastId: number | null = null;
    if (keys.length > 0) {
      const query = `INSERT INTO users (${keys.join(', ')}) VALUES (${values.join(', ')})`;
      const result = db.prepare(query).run(...params);
      lastId = Number(result.lastInsertRowid);
    }
    
    if (lastId) {
      await syncRowToFirestore("users", lastId);
    }

    try {
      const io = req.app.get("io");
      if (io) io.emit("users_updated");
    } catch (e) {}
    res.json({ success: true });
  } catch (error: any) {
    console.error('Error inserting user:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

router.put("/users/:id", auth, async (req: any, res: any) => {
  try {
    const userId = req.params.id;
    const currentUser = req.user || req.session?.user;

    if (!currentUser) return res.status(401).json({ error: "login required" });

    // Check permissions
    const mappedRole = mapRoleToDb(currentUser.role);
    const currentUserPerms = db.prepare(`SELECT manageUsers FROM role_permissions WHERE role=?`).get(mappedRole) as any;
    const isInternal = getAccountType(currentUser) === "INTERNAL";
    const canManage = isInternal && (currentUserPerms?.manageUsers || mappedRole === 'admin');
    if (!canManage && currentUser.id.toString() !== userId) {
       return res.status(403).json({ error: "permission denied" });
    }

    // Protect system admin from critical changes
    const targetUser = db.prepare(`SELECT username, role, account_type FROM users WHERE id=?`).get(userId) as any;
    const data = req.body;
    const roleChanged = data.role !== undefined && data.role !== targetUser?.role;
    const accountTypeChanged = data.account_type !== undefined
      && String(data.account_type).toUpperCase() !== String(targetUser?.account_type || "").toUpperCase();
    const authorizationChanged = roleChanged || accountTypeChanged;

    if (targetUser && (targetUser.username === 'admin' || targetUser.role === 'admin')) {
      if (currentUser.id.toString() !== userId) {
        return res.status(403).json({ error: "Chỉ tài khoản Admin tối cao mới được tự cập nhật thông tin bảo mật của chính tài khoản này" });
      }
      if (data.username !== undefined && data.username !== 'admin') {
        return res.status(403).json({ error: "Cannot change system administrator username" });
      }
      if (data.role !== undefined && data.role !== 'admin') {
        return res.status(403).json({ error: "Cannot change system administrator role" });
      }
      if (data.account_type !== undefined && data.account_type !== 'INTERNAL') {
        return res.status(403).json({ error: "Cannot change system administrator account type" });
      }
    }

    // Non-admins can't change their role or sensitive financial/contract fields
    if (!canManage) {
      const currentProfile = db.prepare("SELECT username, name, phone, account_type, case_id, manager_id, practice_areas, role, salary, bonus, staff_code, branch, start_date, contract_type, contract_sign_date FROM users WHERE id = ?").get(userId) as any;
      const protectedFields = ['username', 'name', 'phone', 'account_type', 'case_id', 'manager_id', 'practice_areas', 'role', 'salary', 'bonus', 'staff_code', 'branch', 'start_date', 'contract_type', 'contract_sign_date'];
      const changedProtectedField = protectedFields.find((field) =>
        data[field] !== undefined && String(data[field] ?? '') !== String(currentProfile?.[field] ?? '')
      );
      if (changedProtectedField) {
        return res.status(403).json({ error: `Only authorized account managers may change ${changedProtectedField}` });
      }
      for (const field of ['username', 'password', 'account_type', 'case_id', 'manager_id', 'practice_areas']) {
        delete data[field];
      }
      delete data.role;
      delete data.salary;
      delete data.bonus;
      delete data.staff_code;
      delete data.branch;
      delete data.start_date;
      delete data.contract_type;
      delete data.contract_sign_date;
    }

    if (data.password) {
      const passwordError = validatePassword(data.password);
      if (passwordError) {
        return res.status(400).json({ error: passwordError });
      }
    }

    if (data.role && !data.account_type) {
      const r = (data.role || "").toLowerCase().trim();
      if (r === 'client' || r === 'customer' || r === 'khách hàng' || r === 'khach hang') {
        data.account_type = 'CUSTOMER';
      } else if (r === 'partner' || r === 'đối tác' || r === 'doi tac') {
        data.account_type = 'PARTNER';
      } else {
        data.account_type = 'INTERNAL';
      }
    }

    const fields = ['username', 'password', 'name', 'role', 'title', 'staff_code', 'branch', 'start_date', 'contract_type', 'contract_sign_date', 'salary', 'bonus', 'avatar', 'phone', 'email', 'dob', 'gender', 'address', 'case_id', 'manager_id', 'practice_areas', 'account_type'];
    let updates: string[] = [];
    let params: any[] = [];
    
    for (const field of fields) {
      if (data[field] !== undefined) {
        // If updating password to empty, we skip or hash the new one
        if (field === 'password') {
          if (!data[field]) continue; // If empty string passed, don't update password
          updates.push(`${field}=?`);
          params.push(bcrypt.hashSync(data[field].toString(), 12));
        } else {
          updates.push(`${field}=?`);
          params.push(data[field]);
        }
      }
    }
    
    if (updates.length > 0) {
      const query = `UPDATE users SET ${updates.join(", ")} WHERE id=?`;
      params.push(userId);
      db.transaction(() => {
        db.prepare(query).run(...params);
        if (authorizationChanged) AuthService.revokeLoginSession(Number(userId));
      }).immediate();
    }

    if (authorizationChanged) disconnectUserSockets(req, Number(userId));
    
    await syncRowToFirestore("users", userId);
    
    try {
      const io = req.app.get("io");
      if (io) io.emit("users_updated");
    } catch (e) {}

    res.json({ success: true });
  } catch (error: any) {
    console.error('Error updating user:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

router.post("/users/:id/reset_account", auth, async (req: any, res: any) => {
  try {
    const userId = req.params.id;
    const currentUser = req.session?.user;

    if (!currentUser) return res.status(401).json({ error: "login required" });
    if (getAccountType(currentUser) !== "INTERNAL") {
      return res.status(403).json({ error: "Chỉ tài khoản nội bộ được đặt lại tài khoản người dùng." });
    }

    // Check permissions
    const mappedRole = mapRoleToDb(currentUser.role);
    const currentUserPerms = db.prepare(`SELECT manageUsers FROM role_permissions WHERE role=?`).get(mappedRole) as any;
    const canManage = currentUserPerms?.manageUsers || mappedRole === 'admin';
    if (!canManage) {
       return res.status(403).json({ error: "permission denied" });
    }

    const targetUser = db.prepare('SELECT username, role FROM users WHERE id = ?').get(userId) as any;
    if (!targetUser) {
      return res.status(404).json({ error: "User not found" });
    }
    if (targetUser?.username === 'admin' || mapRoleToDb(targetUser?.role) === 'admin') {
      return res.status(403).json({ error: "Không thể reset cưỡng bức tài khoản Admin tối cao; hãy đổi mật khẩu sau khi đăng nhập." });
    }
    const temporaryPassword = generateOneTimePassword();
    const hashedPassword = bcrypt.hashSync(temporaryPassword, 12);

    db.transaction(() => {
      db.prepare('UPDATE users SET password = ?, password_reset_required = 1, known_devices = ? WHERE id = ?').run(hashedPassword, '[]', userId);
      db.prepare('DELETE FROM account_login_sessions WHERE user_id = ?').run(userId);
    })();
    await syncRowToFirestore("users", userId);

    try {
      const io = req.app.get("io");
      if (io) io.emit("users_updated");
    } catch (e) {}
    disconnectUserSockets(req, Number(userId));

    res.set("Cache-Control", "no-store");
    res.json({ success: true, temporaryPassword });
  } catch (error: any) {
    console.error('Error resetting user account:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

router.delete("/users/me", auth, async (req: any, res: any) => {
  const userId = Number(req.user?.id || req.session?.user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return res.status(401).json({ success: false, error: "Phiên đăng nhập không hợp lệ." });
  }

  const target = db.prepare("SELECT role, username FROM users WHERE id=?").get(userId) as { role?: string; username?: string } | undefined;
  if (!target) {
    return res.status(404).json({ success: false, error: "Không tìm thấy tài khoản." });
  }

  try {
    db.transaction(() => {
      db.prepare("DELETE FROM account_login_sessions WHERE user_id=?").run(userId);
      db.prepare("DELETE FROM monthly_payrolls WHERE user_id=?").run(userId);
      db.prepare("DELETE FROM evaluations WHERE user_id=?").run(userId);
      db.prepare("DELETE FROM users WHERE id=?").run(userId);
    })();
    await deleteFromFirestore("users", userId);
  } catch (error: any) {
    console.error("[AccountDeletion] Failed to delete self account:", error);
    return res.status(500).json({ success: false, error: "Không thể xóa tài khoản ngay lúc này. Vui lòng thử lại." });
  }

  disconnectUserSockets(req, userId);
  try {
    const io = req.app.get("io");
    if (io) io.emit("users_updated");
  } catch {}

  if (req.session?.destroy) {
    req.session.destroy(() => {});
  }
  res.set("Cache-Control", "no-store");
  return res.json({ success: true, message: "Tài khoản và dữ liệu cá nhân đã được xóa." });
});

router.delete("/users/:id", canManageUsers, async (req: any, res: any) => {
  const userId = req.params.id;
  const targetUser = db.prepare(`SELECT role, username FROM users WHERE id=?`).get(userId) as any;
  const targetMapped = mapRoleToDb(targetUser?.role);
  if (targetUser && (targetUser.role === 'admin' || targetUser.username === 'admin' || targetUser.role === 'director' || targetMapped === 'director' || targetMapped === 'deputyDirector')) {
    return res.status(403).json({ error: "Cannot delete administrator, director, or deputy director accounts" });
  }
  db.transaction(() => {
    db.prepare(`DELETE FROM monthly_payrolls WHERE user_id=?`).run(userId);
    db.prepare(`DELETE FROM evaluations WHERE user_id=?`).run(userId);
    db.prepare(`DELETE FROM account_login_sessions WHERE user_id=?`).run(userId);
    db.prepare(`DELETE FROM users WHERE id=?`).run(userId);
  })();
  disconnectUserSockets(req, Number(userId));

  await deleteFromFirestore("users", userId);

  try {
    const io = req.app.get("io");
    if (io) io.emit("users_updated");
  } catch (e) {}

  res.json({ success: true });
});

export default router;
