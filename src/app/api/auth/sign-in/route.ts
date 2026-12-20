import { NextRequest } from "next/server";
import { z } from "zod";
import { ROLE_META } from "@/lib/constants";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { verifyPassword } from "@/server/security/crypto";
import { checkRateLimit } from "@/server/security/rate-limit";
import {
  attachSessionCookie,
  createSession,
  getClientIp,
  toPublicUser,
} from "@/server/security/session";
import { handleApiError, HttpError, ok, parseJsonBody } from "@/server/services/http";
import { logAuditEvent } from "@/server/services/audit";

const signInSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
  rememberMe: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const ip = getClientIp(req);
    const rate = checkRateLimit(`signin:${ip}`, 25, 60_000);
    if (!rate.allowed) {
      throw new HttpError(429, "RATE_LIMITED", "Too many sign-in attempts. Please wait a minute.");
    }

    const body = await parseJsonBody(req, signInSchema);
    const emailNorm = body.email.trim().toLowerCase();
    const user = await repos.users.findOne((u) => u.email.toLowerCase() === emailNorm);

    if (!user) {
      await logAuditEvent({
        actorRole: "anonymous",
        action: "auth.signin_failed",
        resourceType: "user",
        outcome: "failure",
        ipAddress: ip,
        details: { email: emailNorm, reason: "user_not_found" },
      });
      throw new HttpError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
    }

    if (user.status === "suspended") {
      throw new HttpError(403, "ACCOUNT_SUSPENDED", "This account has been suspended by an administrator.");
    }

    if (user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now()) {
      throw new HttpError(423, "ACCOUNT_LOCKED", "Account temporarily locked due to repeated failed attempts.");
    }

    const valid = verifyPassword(body.password, user.passwordHash);
    if (!valid) {
      const attempts = user.failedLoginAttempts + 1;
      await repos.users.update(user.id, {
        failedLoginAttempts: attempts,
        lockedUntil:
          attempts >= 6 ? new Date(Date.now() + 10 * 60_000).toISOString() : null,
      });
      await logAuditEvent({
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.primaryRole,
        action: "auth.signin_failed",
        resourceType: "user",
        resourceId: user.id,
        outcome: "failure",
        ipAddress: ip,
        details: { attempts },
      });
      throw new HttpError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
    }

    await repos.users.update(user.id, {
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: new Date().toISOString(),
    });

    const rememberMe = Boolean(body.rememberMe);
    const { rawToken } = await createSession({
      userId: user.id,
      rememberMe,
      userAgent: req.headers.get("user-agent") ?? undefined,
      ipAddress: ip,
    });

    await logAuditEvent({
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.primaryRole,
      action: "auth.signin",
      resourceType: "session",
      outcome: "success",
      ipAddress: ip,
      details: { rememberMe },
    });

    const res = ok({
      user: toPublicUser(user),
      redirectTo: ROLE_META[user.primaryRole].homeRoute,
    });
    attachSessionCookie(res, rawToken, rememberMe);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
