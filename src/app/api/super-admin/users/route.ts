import { NextRequest } from "next/server";
import { z } from "zod";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { hashPassword } from "@/server/security/crypto";
import { toPublicUser } from "@/server/security/session";
import { handleApiError, HttpError, ok, parseJsonBody, requireRole } from "@/server/services/http";
import { logAuditEvent } from "@/server/services/audit";

export async function GET(req: NextRequest) {
  try {
    await ensureBootstrapped();
    await requireRole(req, ["super_admin"]);
    const users = await repos.users.findAll({ sortBy: "createdAt", sortOrder: "desc" });
    return ok(users.map(toPublicUser));
  } catch (err) {
    return handleApiError(err);
  }
}

const createAdminSchema = z.object({
  fullName: z.string().min(2).max(100),
  email: z.string().email(),
  mobile: z.string().min(8).max(20),
  password: z.string().min(8),
  department: z.string().min(2).max(80).default("Operations"),
  employeeCode: z.string().min(2).max(30).default("MC-OPS-NEW"),
});

export async function POST(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { user: actor } = await requireRole(req, ["super_admin"]);
    const body = await parseJsonBody(req, createAdminSchema);
    const emailNorm = body.email.trim().toLowerCase();

    const user = await repos.users.create({
      fullName: body.fullName.trim(),
      email: emailNorm,
      mobile: body.mobile.trim(),
      passwordHash: hashPassword(body.password),
      roles: ["admin"],
      primaryRole: "admin",
      status: "active",
      emailVerified: true,
      mobileVerified: false,
      failedLoginAttempts: 0,
      isDemoAccount: false,
    });
    await repos.administrators.create({
      userId: user.id,
      department: body.department,
      employeeCode: body.employeeCode,
      assignedBy: actor.id,
    });

    await logAuditEvent({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.primaryRole,
      action: "admin.create",
      resourceType: "user",
      resourceId: user.id,
      outcome: "success",
      details: { email: emailNorm, department: body.department },
    });

    return ok(toPublicUser(user), 201);
  } catch (err) {
    return handleApiError(err);
  }
}

const patchUserSchema = z.object({
  userId: z.string().min(1),
  action: z.enum(["suspend", "activate", "revoke_sessions"]),
});

export async function PATCH(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { user: actor } = await requireRole(req, ["super_admin"]);
    const body = await parseJsonBody(req, patchUserSchema);
    const target = await repos.users.findById(body.userId);
    if (!target) throw new HttpError(404, "NOT_FOUND", "User not found");

    if (body.action === "suspend") {
      if (target.roles.includes("super_admin")) {
        const activeSupers = await repos.users.count(
          (u) => u.roles.includes("super_admin") && u.status === "active"
        );
        if (activeSupers <= 1) {
          throw new HttpError(
            409,
            "LAST_SUPER_ADMIN",
            "Cannot suspend the final active Super Administrator."
          );
        }
      }
      await repos.users.update(target.id, { status: "suspended" });
    } else if (body.action === "activate") {
      await repos.users.update(target.id, { status: "active" });
    }

    if (body.action === "suspend" || body.action === "revoke_sessions") {
      const sessions = await repos.sessions.findAll({
        filter: (s) => s.userId === target.id && !s.revokedAt,
      });
      for (const s of sessions) {
        await repos.sessions.update(s.id, { revokedAt: new Date().toISOString() });
      }
    }

    await logAuditEvent({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.primaryRole,
      action: `user.${body.action}`,
      resourceType: "user",
      resourceId: target.id,
      outcome: "success",
      details: { targetEmail: target.email },
    });

    return ok({ ok: true, action: body.action });
  } catch (err) {
    return handleApiError(err);
  }
}
