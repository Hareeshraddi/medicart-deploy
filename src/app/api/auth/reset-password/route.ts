import { NextRequest } from "next/server";
import { z } from "zod";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { hashPassword, sha256Hex } from "@/server/security/crypto";
import { handleApiError, HttpError, ok, parseJsonBody } from "@/server/services/http";
import { logAuditEvent } from "@/server/services/audit";

const resetSchema = z.object({
  email: z.string().email(),
  token: z.string().min(8),
  newPassword: z
    .string()
    .min(8)
    .regex(/[A-Z]/, "Password needs an uppercase letter")
    .regex(/[a-z]/, "Password needs a lowercase letter")
    .regex(/\d/, "Password needs a number"),
});

export async function POST(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { email, token, newPassword } = await parseJsonBody(req, resetSchema);
    const user = await repos.users.findOne(
      (u) => u.email.toLowerCase() === email.trim().toLowerCase()
    );
    if (!user || !user.resetTokenHash || !user.resetTokenExpiresAt) {
      throw new HttpError(400, "INVALID_TOKEN", "Invalid or expired password reset token");
    }
    if (new Date(user.resetTokenExpiresAt).getTime() <= Date.now()) {
      throw new HttpError(400, "EXPIRED_TOKEN", "Password reset token has expired");
    }
    if (sha256Hex(token.trim()) !== user.resetTokenHash) {
      throw new HttpError(400, "INVALID_TOKEN", "Invalid password reset token");
    }

    await repos.users.update(user.id, {
      passwordHash: hashPassword(newPassword),
      resetTokenHash: null,
      resetTokenExpiresAt: null,
      failedLoginAttempts: 0,
      lockedUntil: null,
    });

    // Revoke active sessions for security
    const activeSessions = await repos.sessions.findAll({
      filter: (s) => s.userId === user.id && !s.revokedAt,
    });
    for (const s of activeSessions) {
      await repos.sessions.update(s.id, { revokedAt: new Date().toISOString() });
    }

    await logAuditEvent({
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.primaryRole,
      action: "auth.password_reset",
      resourceType: "user",
      resourceId: user.id,
      outcome: "success",
    });

    return ok({ reset: true, message: "Password updated successfully. Please sign in again." });
  } catch (err) {
    return handleApiError(err);
  }
}
