import { closeSync, openSync, unlinkSync, writeSync } from "node:fs";
import net from "node:net";
import dgram from "node:dgram";
import { join, resolve } from "node:path";

const allowedPorts = new Set([3000, 3001, 5173]);
const allowedHosts = new Set(["127.0.0.1", "localhost", "::1"]);
const availablePorts = [3000, 3001, 5173];
const reservedTcpPorts = new Map();
const reservedUdpPorts = new Map();
const lockDirectory = process.env.TEST_PORT_LOCK_DIR
  ? resolve(process.env.TEST_PORT_LOCK_DIR)
  : undefined;
const originalListen = net.Server.prototype.listen;
const originalBind = dgram.Socket.prototype.bind;

function reservePort(reservations, requestedPort, socket, protocol) {
  const candidates = requestedPort === 0 ? availablePorts : [requestedPort];
  for (const port of candidates) {
    const owner = reservations.get(port);
    if (owner) {
      if (owner.socket === socket) return { port, release: () => {} };
      continue;
    }

    let lockPath;
    let lockDescriptor;
    if (lockDirectory) {
      lockPath = join(lockDirectory, `${protocol.toLowerCase()}-${port}.lock`);
      try {
        lockDescriptor = openSync(lockPath, "wx", 0o600);
        writeSync(lockDescriptor, `${process.pid}\n`);
      } catch (error) {
        if (error?.code === "EEXIST") continue;
        throw error;
      }
    }

    const reservation = { socket, lockPath, lockDescriptor };
    reservations.set(port, reservation);
    const release = () => {
      if (reservations.get(port) !== reservation) return;
      reservations.delete(port);
      socket.off("close", release);
      socket.off("error", release);
      if (lockDescriptor !== undefined) {
        closeSync(lockDescriptor);
        unlinkSync(lockPath);
      }
    };
    socket.once("close", release);
    socket.once("error", release);
    return { port, release };
  }

  if (requestedPort !== 0) {
    throw new Error(`Approved ${protocol} port ${requestedPort} is already reserved by another test listener.`);
  }
  throw new Error(`All approved ${protocol} test listener ports are already in use.`);
}

net.Server.prototype.listen = function (...args) {
  const first = args[0];
  let port;
  let host;
  if (typeof first === "number") {
    port = first;
    host = typeof args[1] === "string" ? args[1] : undefined;
  } else if (first && typeof first === "object" && "port" in first) {
    port = first.port;
    host = first.host;
  }

  if (port === undefined) return originalListen.apply(this, args);
  if (port !== 0 && !allowedPorts.has(port)) {
    throw new Error(`Test port ${port} is outside the approved listener allowlist.`);
  }
  if (host !== undefined && !allowedHosts.has(host)) {
    throw new Error(`Test listener host ${host} is outside the approved loopback allowlist.`);
  }

  const reservation = reservePort(reservedTcpPorts, port, this, "TCP");
  port = reservation.port;
  if (typeof first === "number") {
    args[0] = port;
    if (host === undefined) args.splice(1, 0, "127.0.0.1");
  } else {
    args[0] = { ...first, port, host: host ?? "127.0.0.1" };
  }

  try {
    return originalListen.apply(this, args);
  } catch (error) {
    reservation.release();
    throw error;
  }
};

dgram.Socket.prototype.bind = function (...args) {
  const first = args[0];
  let port = 0;
  let address;
  if (typeof first === "number") {
    port = first;
    address = typeof args[1] === "string" ? args[1] : undefined;
  } else if (first && typeof first === "object") {
    port = first.port ?? 0;
    address = first.address;
  }

  if (port !== 0 && !allowedPorts.has(port)) {
    throw new Error(`UDP listener port ${port} is outside the approved listener allowlist.`);
  }
  if (address !== undefined && !allowedHosts.has(address)) {
    throw new Error(`UDP listener host ${address} is outside the approved loopback allowlist.`);
  }
  const reservation = reservePort(reservedUdpPorts, port, this, "UDP");
  port = reservation.port;

  if (typeof first === "number") {
    args[0] = port;
    if (typeof args[1] === "string") args[1] = address ?? "127.0.0.1";
    else args.splice(1, 0, address ?? "127.0.0.1");
  } else if (first && typeof first === "object") {
    args[0] = { ...first, port, address: address ?? "127.0.0.1" };
  } else if (typeof first === "function") {
    args[0] = port;
    args.splice(1, 0, address ?? "127.0.0.1");
  } else {
    args[0] = port;
    if (typeof args[1] === "function") args.splice(1, 0, address ?? "127.0.0.1");
    else args[1] = address ?? "127.0.0.1";
  }

  try {
    return originalBind.apply(this, args);
  } catch (error) {
    reservation.release();
    throw error;
  }
};
