import path from "node:path";

export function resolveSqliteDatabaseDirectory(
  environment: NodeJS.ProcessEnv = process.env,
  cwd = process.cwd(),
  developmentDirectory = cwd
): string {
  const defaultDirectory = environment.NODE_ENV === "production" ? "/tmp/data" : developmentDirectory;
  return path.resolve(cwd, environment.SQLITE_DATA_DIR || defaultDirectory);
}

export function resolveSqliteDatabasePath(
  environment: NodeJS.ProcessEnv = process.env,
  cwd = process.cwd()
): string {
  const configuredPath = environment.SQLITE_DB_PATH
    || path.join(resolveSqliteDatabaseDirectory(environment, cwd), "lawfirm.db");
  return path.resolve(cwd, configuredPath);
}
