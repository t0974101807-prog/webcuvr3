import { createServer as createHttpServer } from "node:http";
import { createServer as createHttpsServer, type ServerOptions as HttpsServerOptions } from "node:https";
import type { Application, RequestHandler } from "express";
import type { Server as SocketIoServer } from "socket.io";

export function attachSharedServerListener(
  app: Application,
  io: SocketIoServer,
  sessionMiddleware: RequestHandler,
  httpsOptions?: HttpsServerOptions,
) {
  const server = httpsOptions
    ? createHttpsServer(httpsOptions, app)
    : createHttpServer(app);
  io.attach(server);
  const engine = io.engine;
  engine.use(sessionMiddleware);
  return { server, engine };
}
