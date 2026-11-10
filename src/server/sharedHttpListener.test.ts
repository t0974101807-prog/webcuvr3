import assert from "node:assert/strict";
import { createServer, type Server as HttpServer } from "node:http";
import express from "express";
import session from "express-session";
import { Server as SocketIoServer } from "socket.io";
import { io as createSocketClient } from "socket.io-client";
import { after, test } from "node:test";
import { attachSharedServerListener } from "./sharedHttpListener";

const app = express();
const sessionMiddleware = session({
  secret: "shared-development-session-secret-for-test",
  resave: false,
  saveUninitialized: false,
});
type TestUser = { id: number; username: string };
app.use(express.json());
app.use(sessionMiddleware);
app.post("/login", (req, res) => {
  const testSession = req.session as typeof req.session & { user?: TestUser };
  testSession.user = { id: 1, username: "admin" };
  req.session.save((error) => {
    if (error) return res.status(500).end();
    return res.status(200).json({ success: true });
  });
});
app.get("/me", (req, res) => {
  const testSession = req.session as typeof req.session & { user?: TestUser };
  res.json({ user: testSession.user || null });
});

const primaryServer = createServer(app);
const io = new SocketIoServer(primaryServer);
const primaryEngine = io.engine;
primaryEngine.use(sessionMiddleware);
const { server: aliasServer, engine: aliasEngine } = attachSharedServerListener(app, io, sessionMiddleware);
io.on("connection", (socket) => {
  socket.emit("session-user", (socket.request as typeof socket.request & { session?: { user?: unknown } }).session?.user || null);
});

function listen(server: HttpServer): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.off("error", reject);
      const address = server.address();
      if (!address || typeof address === "string") {
        reject(new Error("Test HTTP listener did not bind a TCP port."));
        return;
      }
      resolve(address.port);
    });
  });
}

async function closeServer(server: HttpServer): Promise<void> {
  if (!server.listening) return;
  await new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
}

const primaryPort = await listen(primaryServer);
const aliasPort = await listen(aliasServer);

after(async () => {
  await new Promise<void>((resolve) => io.close(() => resolve()));
  primaryEngine.close();
  aliasEngine.close();
  await closeServer(primaryServer);
});

test("a login session is shared by HTTP and Socket.IO in both listener directions", async () => {
  for (const [sourcePort, targetPort] of [
    [primaryPort, aliasPort],
    [aliasPort, primaryPort],
  ]) {
    const login = await fetch(`http://127.0.0.1:${sourcePort}/login`, { method: "POST" });
    assert.equal(login.status, 200);
    const cookie = login.headers.get("set-cookie")?.split(";")[0];
    assert.ok(cookie);

    const currentUser = await fetch(`http://127.0.0.1:${targetPort}/me`, {
      headers: { Cookie: cookie },
    });
    assert.deepEqual(await currentUser.json(), {
      user: { id: 1, username: "admin" },
    });

    const socket = createSocketClient(`http://127.0.0.1:${targetPort}`, {
      transports: ["websocket"],
      extraHeaders: { Cookie: cookie },
      reconnection: false,
      timeout: 3000,
    });
    try {
      const socketUser = await new Promise<unknown>((resolve, reject) => {
        socket.once("session-user", resolve);
        socket.once("connect_error", reject);
      });
      assert.deepEqual(socketUser, { id: 1, username: "admin" });
    } finally {
      socket.close();
    }
  }
});
