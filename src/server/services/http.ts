import { NextResponse, type NextRequest } from "next/server";
import type { z } from "zod";
import type { PublicUser, RoleSlug, Session } from "@/types/domain";
import { RepositoryError } from "@/server/storage/file-repository";
import { getAuthContext, hasRole, verifyCsrfOrigin } from "@/server/security/session";
import { repos } from "@/server/repositories";

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export function ok<T>(data: T, status = 200): NextResponse {
  return NextResponse.json({ ok: true, data }, { status });
}

export function fail(
  status: number,
  code: string,
  message: string,
  details?: unknown
): NextResponse {
  return NextResponse.json({ ok: false, error: { code, message, details } }, { status });
}

export function handleApiError(err: unknown): NextResponse {
  if (err instanceof HttpError) {
    return fail(err.status, err.code, err.message, err.details);
  }
  if (err instanceof RepositoryError) {
    const statusMap: Record<RepositoryError["code"], number> = {
      NOT_FOUND: 404,
      UNIQUE_VIOLATION: 409,
      VERSION_CONFLICT: 409,
      VALIDATION_ERROR: 400,
      RELATION_ERROR: 400,
      CORRUPT_FILE: 500,
    };
    return fail(statusMap[err.code], err.code, err.message);
  }
  console.error("[MEDICART API Error]", err);
  return fail(
    500,
    "INTERNAL_ERROR",
    err instanceof Error ? err.message : "An unexpected server error occurred"
  );
}

export async function parseJsonBody<T>(
  req: NextRequest,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>
): Promise<T> {
  if (!verifyCsrfOrigin(req)) {
    throw new HttpError(403, "CSRF_BLOCKED", "Cross-origin state-changing request rejected");
  }
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new HttpError(400, "INVALID_JSON", "Request body must be valid JSON");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new HttpError(
      400,
      "VALIDATION_FAILED",
      parsed.error.issues[0]?.message ?? "Validation failed",
      parsed.error.issues
    );
  }
  return parsed.data;
}

export async function requireAuth(req: NextRequest): Promise<{
  user: PublicUser;
  session: Session;
}> {
  const ctx = await getAuthContext(req);
  if (!ctx) {
    throw new HttpError(401, "UNAUTHORIZED", "Authentication required");
  }
  return ctx;
}

export async function requireRole(
  req: NextRequest,
  allowedRoles: RoleSlug[]
): Promise<{ user: PublicUser; session: Session }> {
  const ctx = await requireAuth(req);
  if (!hasRole(ctx.user, allowedRoles)) {
    throw new HttpError(
      403,
      "FORBIDDEN",
      "You do not have permission to access this resource"
    );
  }
  return ctx;
}

export async function requireApprovedDoctor(
  req: NextRequest
): Promise<{ user: PublicUser; session: Session; doctorProfileId: string }> {
  const ctx = await requireRole(req, ["doctor"]);
  const profile = await repos.doctors.findOne((d) => d.userId === ctx.user.id);
  if (!profile) {
    throw new HttpError(403, "PROFILE_MISSING", "Doctor profile not found");
  }
  if (profile.verificationStatus !== "approved") {
    throw new HttpError(
      403,
      "APPROVAL_REQUIRED",
      `Doctor account is currently "${profile.verificationStatus}". Administrator approval is required.`
    );
  }
  return { ...ctx, doctorProfileId: profile.id };
}

export async function requireApprovedPharmacist(
  req: NextRequest
): Promise<{ user: PublicUser; session: Session; pharmacistProfileId: string }> {
  const ctx = await requireRole(req, ["pharmacist"]);
  const profile = await repos.pharmacists.findOne((p) => p.userId === ctx.user.id);
  if (!profile) {
    throw new HttpError(403, "PROFILE_MISSING", "Pharmacist profile not found");
  }
  if (profile.verificationStatus !== "approved") {
    throw new HttpError(
      403,
      "APPROVAL_REQUIRED",
      `Pharmacist account is currently "${profile.verificationStatus}". Administrator approval is required.`
    );
  }
  return { ...ctx, pharmacistProfileId: profile.id };
}
