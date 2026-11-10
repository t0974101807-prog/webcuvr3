import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";

export type LocalTlsCertificates = {
  caCertificatePath: string;
  certificatePath: string;
  keyPath: string;
  created: boolean;
};

export function ensureLocalTlsCertificates(projectRoot = process.cwd()): LocalTlsCertificates {
  const dataDirectory = path.join(projectRoot, ".local-data");
  const caKeyPath = path.join(dataDirectory, "localhost-ca-key.pem");
  const caCertificatePath = path.join(dataDirectory, "localhost-ca.pem");
  const keyPath = path.join(dataDirectory, "localhost-key.pem");
  const certificatePath = path.join(dataDirectory, "localhost.pem");
  const extensionPath = path.join(dataDirectory, "localhost-extensions.cnf");
  const requestPath = path.join(dataDirectory, "localhost.csr");
  const serialPath = path.join(dataDirectory, "localhost-ca.srl");
  const certificateFiles = [caKeyPath, caCertificatePath, keyPath, certificatePath];
  const existingFiles = certificateFiles.filter(existsSync);

  if (existingFiles.length === certificateFiles.length) {
    return { caCertificatePath, certificatePath, keyPath, created: false };
  }
  if (existingFiles.length > 0) {
    throw new Error(
      `Local HTTPS certificate files are incomplete in ${dataDirectory}. Preserve them and restore all four localhost certificate/key files before starting the app.`,
    );
  }

  mkdirSync(dataDirectory, { recursive: true, mode: 0o700 });
  chmodSync(dataDirectory, 0o700);
  writeFileSync(extensionPath, [
    "[server_cert]",
    "basicConstraints=critical,CA:FALSE",
    "keyUsage=critical,digitalSignature,keyEncipherment",
    "extendedKeyUsage=serverAuth",
    "subjectAltName=DNS:localhost,IP:127.0.0.1,IP:::1",
    "subjectKeyIdentifier=hash",
    "authorityKeyIdentifier=keyid,issuer",
    "",
  ].join("\n"), { encoding: "utf8", mode: 0o600 });

  execFileSync("openssl", ["genrsa", "-out", caKeyPath, "3072"], { stdio: "ignore" });
  execFileSync("openssl", [
    "req", "-x509", "-new", "-key", caKeyPath, "-sha256", "-days", "3650",
    "-out", caCertificatePath, "-subj", "/CN=Law Firm Local Development CA",
    "-addext", "basicConstraints=critical,CA:TRUE",
    "-addext", "keyUsage=critical,keyCertSign,cRLSign",
    "-addext", "subjectKeyIdentifier=hash",
  ], { stdio: "ignore" });
  execFileSync("openssl", ["genrsa", "-out", keyPath, "2048"], { stdio: "ignore" });
  execFileSync("openssl", [
    "req", "-new", "-key", keyPath, "-out", requestPath, "-subj", "/CN=localhost",
  ], { stdio: "ignore" });
  execFileSync("openssl", [
    "x509", "-req", "-in", requestPath, "-CA", caCertificatePath, "-CAkey", caKeyPath,
    "-CAcreateserial", "-out", certificatePath, "-days", "825", "-sha256",
    "-extfile", extensionPath, "-extensions", "server_cert",
  ], { stdio: "ignore" });

  chmodSync(caKeyPath, 0o600);
  chmodSync(keyPath, 0o600);
  unlinkSync(extensionPath);
  unlinkSync(requestPath);
  if (existsSync(serialPath)) unlinkSync(serialPath);

  return { caCertificatePath, certificatePath, keyPath, created: true };
}
