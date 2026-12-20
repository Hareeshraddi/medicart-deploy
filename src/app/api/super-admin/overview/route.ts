import { NextRequest } from "next/server";
import fsp from "fs/promises";
import path from "path";
import fs from "fs";
import { repos, validateAllRepositories } from "@/server/repositories";
import { getDataRoot, getStorageRoot } from "@/server/storage/paths";
import { listBackups } from "@/server/storage/backup";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { handleApiError, ok, requireRole } from "@/server/services/http";

async function dirSizeBytes(dir: string): Promise<{ bytes: number; files: number }> {
  if (!fs.existsSync(dir)) return { bytes: 0, files: 0 };
  let bytes = 0;
  let files = 0;
  const entries = await fsp.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = await dirSizeBytes(full);
      bytes += sub.bytes;
      files += sub.files;
    } else {
      const st = await fsp.stat(full);
      bytes += st.size;
      files++;
    }
  }
  return { bytes, files };
}

export async function GET(req: NextRequest) {
  try {
    await ensureBootstrapped();
    await requireRole(req, ["super_admin"]);

    const [users, sessions, audits, cacheEntries, settings, backups, integrity, dataUsage, storageUsage] =
      await Promise.all([
        repos.users.findAll(),
        repos.sessions.findAll({ filter: (s) => !s.revokedAt && new Date(s.expiresAt).getTime() > Date.now() }),
        repos.auditEvents.findAll({ sortBy: "createdAt", sortOrder: "desc" }),
        repos.intelligenceCache.findAll(),
        repos.settings.findOne((s) => s.key === "global"),
        listBackups(),
        validateAllRepositories(),
        dirSizeBytes(getDataRoot()),
        dirSizeBytes(getStorageRoot()),
      ]);

    const roleCounts: Record<string, number> = {};
    for (const u of users) {
      roleCounts[u.primaryRole] = (roleCounts[u.primaryRole] ?? 0) + 1;
    }

    return ok({
      system: {
        nodeVersion: process.version,
        platform: process.platform,
        uptimeSeconds: Math.floor(process.uptime()),
        persistenceMode: "Local Atomic JSON (No SQL)",
        dataUsage,
        storageUsage,
        totalCollections: integrity.length,
        healthyCollections: integrity.filter((i) => i.valid).length,
      },
      roleDistribution: Object.entries(roleCounts).map(([role, count]) => ({ role, count })),
      activeSessions: sessions.length,
      totalUsers: users.length,
      cacheCount: cacheEntries.length,
      backupCount: backups.length,
      auditCount: audits.length,
      recentAudits: audits.slice(0, 40),
      integrity,
      settings: settings
        ? {
            ...settings,
            integrations: settings.integrations.map(({ encryptedSecret: _s, ...rest }) => {
              void _s;
              return rest;
            }),
          }
        : null,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
