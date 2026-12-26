import fs from "node:fs";
import path from "node:path";

const source = path.resolve("dist");
const target = path.resolve(".desktop-runtime/bundle/dist");

if (!fs.existsSync(source)) {
  throw new Error("Không tìm thấy thư mục dist");
}

fs.rmSync(target, { recursive: true, force: true });
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.cpSync(source, target, { recursive: true });

fs.copyFileSync(
  path.join(source, "server.cjs"),
  path.resolve(".desktop-runtime/bundle/server.cjs")
);
fs.copyFileSync(
  path.resolve("package.json"),
  path.resolve(".desktop-runtime/bundle/package.json")
);

console.log("Đã đồng bộ dist, server.cjs và package.json.");
