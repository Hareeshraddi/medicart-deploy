import fs from "fs";
import fsp from "fs/promises";
import path from "path";
import crypto from "crypto";
import { ensureDirectories, getDataRoot, getStorageSubdir } from "./paths";
import { atomicWriteFile } from "./transaction";

export interface BackupManifest {
  backupId: string;
  createdAt: string;
  createdBy: string;
  note?: string;
  fileCount: number;
  totalBytes: number;
  files: Array<{
    relativePath: string;
    sizeBytes: number;
    sha256: string;
  }>;
}

function sha256Buffer(buf: Buffer): string {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

export async function createBackup(
  createdBy = "system",
  note?: string
): Promise<BackupManifest> {
  ensureDirectories();
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupId = `backup-${timestamp}`;
  const backupDir = path.join(getStorageSubdir("backups"), backupId);
  const dataBackupDir = path.join(backupDir, "data");
  await fsp.mkdir(dataBackupDir, { recursive: true });

  const dataRoot = getDataRoot();
  const files: BackupManifest["files"] = [];
  let totalBytes = 0;

  if (fs.existsSync(dataRoot)) {
    const entries = await fsp.readdir(dataRoot, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith(".json")) continue;
      const src = path.join(dataRoot, entry.name);
      const dst = path.join(dataBackupDir, entry.name);
      const buf = await fsp.readFile(src);
      await fsp.writeFile(dst, buf);
      files.push({
        relativePath: `data/${entry.name}`,
        sizeBytes: buf.length,
        sha256: sha256Buffer(buf),
      });
      totalBytes += buf.length;
    }
  }

  const manifest: BackupManifest = {
    backupId,
    createdAt: new Date().toISOString(),
    createdBy,
    note,
    fileCount: files.length,
    totalBytes,
    files,
  };

  await atomicWriteFile(
    path.join(backupDir, "manifest.json"),
    JSON.stringify(manifest, null, 2)
  );
  return manifest;
}

export async function listBackups(): Promise<BackupManifest[]> {
  ensureDirectories();
  const backupsRoot = getStorageSubdir("backups");
  if (!fs.existsSync(backupsRoot)) return [];

  const entries = await fsp.readdir(backupsRoot, { withFileTypes: true });
  const manifests: BackupManifest[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const manifestPath = path.join(backupsRoot, entry.name, "manifest.json");
    if (!fs.existsSync(manifestPath)) continue;
    try {
      const raw = await fsp.readFile(manifestPath, "utf8");
      manifests.push(JSON.parse(raw) as BackupManifest);
    } catch {
      // Skip invalid backup entry
    }
  }
  return manifests.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function restoreBackup(backupId: string): Promise<{
  restoredFiles: number;
  verifiedChecksums: boolean;
}> {
  if (!/^backup-[A-Za-z0-9\-_]+$/.test(backupId)) {
    throw new Error("Invalid backup identifier");
  }
  const backupDir = path.join(getStorageSubdir("backups"), backupId);
  const manifestPath = path.join(backupDir, "manifest.json");
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Backup "${backupId}" not found`);
  }

  const manifest = JSON.parse(
    await fsp.readFile(manifestPath, "utf8")
  ) as BackupManifest;

  // Verify checksums before overwriting anything
  for (const file of manifest.files) {
    const src = path.join(backupDir, file.relativePath);
    if (!fs.existsSync(src)) {
      throw new Error(`Backup file missing: ${file.relativePath}`);
    }
    const buf = await fsp.readFile(src);
    if (sha256Buffer(buf) !== file.sha256) {
      throw new Error(`Checksum mismatch for ${file.relativePath}`);
    }
  }

  // Restore atomically
  ensureDirectories();
  const dataRoot = getDataRoot();
  for (const file of manifest.files) {
    const src = path.join(backupDir, file.relativePath);
    const fileName = path.basename(file.relativePath);
    const dst = path.join(dataRoot, fileName);
    const content = await fsp.readFile(src, "utf8");
    await atomicWriteFile(dst, content);
  }

  return { restoredFiles: manifest.files.length, verifiedChecksums: true };
}
