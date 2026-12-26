import os from "node:os";
import path from "node:path";

export function resolveSqliteDatabaseDirectory(
  environment: NodeJS.ProcessEnv = process.env,
  cwd = process.cwd(),
  developmentDirectory = cwd,
  platform = process.platform
): string {
  let defaultDirectory = developmentDirectory;
  if (environment.NODE_ENV === "production") {
    defaultDirectory = platform === "darwin"
      ? path.join(
        environment.HOME || os.homedir(),
        "Library",
        "Application Support",
        "vn.anhduonglaw.desktop",
        "data"
      )
      : "/tmp/data";
  }

  return path.resolve(cwd, environment.SQLITE_DATA_DIR || defaultDirectory);
}

export function resolveSqliteDatabasePath(
  environment: NodeJS.ProcessEnv = process.env,
  cwd = process.cwd(),
  platform = process.platform
): string {
  const configuredPath = environment.SQLITE_DB_PATH
    || path.join(resolveSqliteDatabaseDirectory(environment, cwd, cwd, platform), "lawfirm.db");
  return path.resolve(cwd, configuredPath);
}
