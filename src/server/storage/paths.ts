import path from "path";
import fs from "fs";

export function getDataRoot(): string {
  const override = process.env.MEDICART_DATA_DIR;
  return override ? path.resolve(override) : path.resolve(process.cwd(), "data");
}

export function getStorageRoot(): string {
  const override = process.env.MEDICART_STORAGE_DIR;
  return override ? path.resolve(override) : path.resolve(process.cwd(), "storage");
}

export function getStorageSubdir(
  sub: "private" | "products" | "cache" | "transactions" | "backups" | "exports"
): string {
  return path.join(getStorageRoot(), sub);
}

export function ensureDirectories(): void {
  const dirs = [
    getDataRoot(),
    getStorageRoot(),
    getStorageSubdir("private"),
    path.join(getStorageSubdir("private"), "prescriptions"),
    path.join(getStorageSubdir("private"), "records"),
    path.join(getStorageSubdir("private"), "credentials"),
    path.join(getStorageSubdir("private"), "invoices"),
    getStorageSubdir("products"),
    getStorageSubdir("cache"),
    getStorageSubdir("transactions"),
    getStorageSubdir("backups"),
    getStorageSubdir("exports"),
  ];
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

/**
 * Safely resolves a relative path inside a base directory, throwing if traversal occurs.
 */
export function resolveSafePath(baseDir: string, relativePath: string): string {
  const resolvedBase = path.resolve(baseDir);
  const cleaned = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
  const resolvedTarget = path.resolve(resolvedBase, cleaned);
  if (
    resolvedTarget !== resolvedBase &&
    !resolvedTarget.startsWith(resolvedBase + path.sep)
  ) {
    throw new Error("Path traversal detected");
  }
  return resolvedTarget;
}
