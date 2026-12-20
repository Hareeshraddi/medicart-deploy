import { NextRequest, NextResponse } from "next/server";
import fsp from "fs/promises";
import fs from "fs";
import path from "path";
import { getStorageSubdir, resolveSafePath } from "@/server/storage/paths";
import { repos } from "@/server/repositories";
import { hasRole } from "@/server/security/session";
import { handleApiError, HttpError, requireAuth } from "@/server/services/http";

export async function GET(req: NextRequest) {
  try {
    const { user } = await requireAuth(req);
    const { searchParams } = new URL(req.url);
    const relPath = searchParams.get("path") ?? "";
    if (!relPath) throw new HttpError(400, "MISSING_PATH", "Document path required");

    const fullPath = resolveSafePath(getStorageSubdir("private"), relPath);
    if (!fs.existsSync(fullPath)) throw new HttpError(404, "NOT_FOUND", "Document not found");

    // Verify ownership/role authorization via prescription or medical record lookup
    const isStaff = hasRole(user, ["pharmacist", "admin", "doctor"]);
    if (!isStaff) {
      const rx = await repos.prescriptions.findOne(
        (r) => r.documentStoragePath === relPath && r.patientId === user.id
      );
      const rec = await repos.medicalRecords.findOne(
        (m) => m.documentStoragePath === relPath && m.patientId === user.id
      );
      if (!rx && !rec) {
        throw new HttpError(403, "FORBIDDEN", "Not authorized to access this private document");
      }
    }

    const buf = await fsp.readFile(fullPath);
    const ext = path.extname(fullPath).toLowerCase();
    const mimeMap: Record<string, string> = {
      ".pdf": "application/pdf",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".png": "image/png",
      ".webp": "image/webp",
    };

    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": mimeMap[ext] ?? "application/octet-stream",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
