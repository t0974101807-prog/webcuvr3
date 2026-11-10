import type { NextFunction, Request, Response } from "express";
import { createActivityLog } from "../services/activityLog.service";

type ActivityActor = {
  username?: string;
  email?: string;
  name?: string;
};

type ActivityRequest = Request & {
  user?: ActivityActor;
  session?: Request["session"] & { user?: ActivityActor };
};

const excludedModules = new Set(["auth", "telephony"]);
const excludedRouteSegments = new Set([
  "ask",
  "analyze",
  "callback",
  "change-password",
  "consolidate",
  "confirm",
  "deploy",
  "disconnect",
  "execute",
  "formulate",
  "generate",
  "graphql",
  "grpc",
  "health",
  "inbound",
  "login",
  "logout",
  "logout-all",
  "logs",
  "mcp",
  "metrics",
  "mqtt",
  "poll",
  "prepare",
  "query",
  "recall-test",
  "refresh",
  "reset-mock-data",
  "run",
  "search",
  "sync",
  "sync-override",
  "test",
  "trigger-test",
  "verify-device",
  "resend-device-code",
  "webhook",
  "soap",
  "audit-logs",
]);
const updatePostSuffixes = new Set([
  "activate",
  "approve",
  "archive",
  "assign",
  "cancel",
  "complete",
  "decision",
  "deactivate",
  "disable",
  "enable",
  "lock",
  "mark-read",
  "pause",
  "publish",
  "read",
  "reject",
  "revoke",
  "status",
  "toggle",
  "toggle-rule",
  "unassign",
  "unlock",
]);

const moduleLabels: Record<string, string> = {
  "case-assignments": "PHÂN CÔNG HỒ SƠ",
  calls: "CUỘC GỌI",
  cases: "HỒ SƠ VỤ VIỆC",
  clients: "KHÁCH HÀNG",
  cms: "CMS",
  contact: "LIÊN HỆ",
  documents: "TÀI LIỆU",
  "document-registry": "SỔ ĐĂNG KÝ VĂN BẢN",
  finance: "TÀI CHÍNH",
  financial: "TÀI CHÍNH",
  hr: "NHÂN SỰ",
  iot: "IOT",
  legal_documents: "VĂN BẢN PHÁP LÝ",
  meetings: "CUỘC HỌP",
  payment: "THANH TOÁN",
  payroll: "LƯƠNG",
  permissions: "PHÂN QUYỀN",
  system: "HỆ THỐNG",
  users: "NGƯỜI DÙNG",
  webhooks: "WEBHOOKS",
  gateway: "API GATEWAY",
};

function getRoutePaths(req: Request): string[] {
  const routePath = req.route?.path;
  if (typeof routePath === "string") return [routePath];
  if (Array.isArray(routePath)) return routePath.filter((path): path is string => typeof path === "string");
  return [];
}

function getFullRoutePath(originalUrl: string, routePath: string): string | null {
  const requestSegments = originalUrl.split(/[?#]/, 1)[0].split("/").filter(Boolean);
  const routeSegments = routePath.split("/").filter(Boolean);
  if (routeSegments.length > requestSegments.length) return null;

  for (let offset = requestSegments.length - routeSegments.length; offset >= 0; offset--) {
    const matches = routeSegments.every((segment, index) => {
      const requestSegment = requestSegments[offset + index];
      return segment.startsWith(":") || segment === "*" || segment === requestSegment;
    });
    if (matches) {
      return `/${[...requestSegments.slice(0, offset), ...routeSegments].join("/")}`;
    }
  }
  return null;
}

function getActivityDetails(req: Request, routePath: string, fullRoutePath: string) {
  const segments = fullRoutePath.split("/").filter(Boolean);
  if (segments[0] !== "api") return null;

  const moduleSlug = ((segments[1] === "v1" ? segments[2] : segments[1]) ?? "").toLowerCase();
  const routeSegments = routePath.split("/").filter(Boolean).map(segment => segment.toLowerCase());
  const lastRouteSegment = routeSegments.at(-1) ?? "";

  if (
    excludedModules.has(moduleSlug) ||
    routeSegments.some(segment => excludedRouteSegments.has(segment)) ||
    fullRoutePath === "/api/logs"
  ) {
    return null;
  }

  let actionType: "CREATE" | "UPDATE" | "DELETE" | "RESTORE";
  if (lastRouteSegment === "restore") {
    actionType = "RESTORE";
  } else if (req.method === "DELETE") {
    actionType = "DELETE";
  } else if (req.method === "PUT" || req.method === "PATCH") {
    actionType = "UPDATE";
  } else if (req.method === "POST" && updatePostSuffixes.has(lastRouteSegment)) {
    actionType = "UPDATE";
  } else if (req.method === "POST") {
    actionType = "CREATE";
  } else {
    return null;
  }

  const moduleName = moduleLabels[moduleSlug]
    ?? (moduleSlug.replace(/[-_]/g, " ").toLocaleUpperCase("vi-VN") || "HỆ THỐNG");

  return {
    actionType,
    moduleName,
    description: `${actionType} ${fullRoutePath}`,
  };
}

export function activityLogMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    next();
    return;
  }

  let explicitlyFailed = false;
  const originalJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    if (typeof body === "object" && body !== null && "success" in body && body.success === false) {
      explicitlyFailed = true;
    }
    return originalJson(body);
  }) as Response["json"];

  res.once("finish", () => {
    if (res.statusCode < 200 || res.statusCode >= 300 || explicitlyFailed) return;

    const routePath = getRoutePaths(req).find(path => getFullRoutePath(req.originalUrl, path) !== null);
    if (!routePath) return;
    const fullRoutePath = getFullRoutePath(req.originalUrl, routePath);
    if (!fullRoutePath) return;
    const activity = getActivityDetails(req, routePath, fullRoutePath);
    if (!activity) return;

    const actor = req as ActivityRequest;
    const user = actor.user ?? actor.session?.user;
    void createActivityLog({
      username: user?.username || user?.email || user?.name || "anonymous",
      actionType: activity.actionType,
      moduleName: activity.moduleName,
      description: activity.description,
      ipAddress: req.ip || req.socket.remoteAddress || undefined,
    });
  });

  next();
}
