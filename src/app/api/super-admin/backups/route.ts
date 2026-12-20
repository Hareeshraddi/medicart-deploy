import { NextRequest } from "next/server";
import { z } from "zod";
import { invalidateAllRepositoryCaches } from "@/server/repositories";
import { createBackup, listBackups, restoreBackup } from "@/server/storage/backup";
import { handleApiError, ok, parseJsonBody, requireRole } from "@/server/services/http";
import { logAuditEvent } from "@/server/services/audit";

export async function GET(req: NextRequest) {
  try {
    await requireRole(req, ["super_admin"]);
    const backups = await listBackups();
    return ok(backups);
  } catch (err) {
    return handleApiError(err);
  }
}

const backupActionSchema = z.object({
  action: z.enum(["create", "restore"]),
  note: z.string().max(180).optional(),
  backupId: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const { user } = await requireRole(req, ["super_admin"]);
    const body = await parseJsonBody(req, backupActionSchema);

    if (body.action === "create") {
      const manifest = await createBackup(user.email, body.note || "Manual Control Plane backup");
      await logAuditEvent({
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.primaryRole,
        action: "backup.create",
        resourceType: "backup",
        resourceId: manifest.backupId,
        outcome: "success",
        details: { files: manifest.fileCount, bytes: manifest.totalBytes },
      });
      return ok(manifest, 201);
    }

    if (!body.backupId) throw new Error("backupId is required for restore");
    const result = await restoreBackup(body.backupId);
    invalidateAllRepositoryCaches();
    await logAuditEvent({
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.primaryRole,
      action: "backup.restore",
      resourceType: "backup",
      resourceId: body.backupId,
      outcome: "success",
      details: result,
    });
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
