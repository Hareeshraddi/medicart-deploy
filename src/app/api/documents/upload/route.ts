import { NextRequest } from "next/server";
import fsp from "fs/promises";
import path from "path";
import { v4 as uuidv4 } from "uuid";
import { ensureDirectories, getStorageSubdir } from "@/server/storage/paths";
import { handleApiError, HttpError, ok, requireAuth } from "@/server/services/http";

const ALLOWED_MIME = new Map<string, string>([
  ["application/pdf", ".pdf"],
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
]);

const MAX_BYTES = 8 * 1024 * 1024; // 8 MB

export async function POST(req: NextRequest) {
  try {
    await requireAuth(req);
    ensureDirectories();

    const form = await req.formData();
    const file = form.get("file");
    const folder = String(form.get("folder") ?? "prescriptions");
    if (!["prescriptions", "records", "credentials"].includes(folder)) {
      throw new HttpError(400, "INVALID_FOLDER", "Unsupported upload folder");
    }
    if (!(file instanceof File)) {
      throw new HttpError(400, "FILE_MISSING", "No file uploaded");
    }
    const ext = ALLOWED_MIME.get(file.type);
    if (!ext) {
      throw new HttpError(
        400,
        "UNSUPPORTED_TYPE",
        "Only PDF, JPG, PNG, and WebP files are allowed."
      );
    }
    if (file.size === 0 || file.size > MAX_BYTES) {
      throw new HttpError(400, "INVALID_SIZE", "File must be between 1 byte and 8 MB.");
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    const storedName = `${uuidv4()}${ext}`;
    const relPath = `${folder}/${storedName}`;
    const fullPath = path.join(getStorageSubdir("private"), folder, storedName);
    await fsp.writeFile(fullPath, bytes);

    return ok(
      {
        storagePath: relPath,
        originalFileName: path.basename(file.name).slice(0, 120),
        mimeType: file.type,
        sizeBytes: file.size,
      },
      201
    );
  } catch (err) {
    return handleApiError(err);
  }
}
