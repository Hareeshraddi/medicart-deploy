import { NextRequest } from "next/server";
import { z } from "zod";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { generateToken, sha256Hex } from "@/server/security/crypto";
import { checkRateLimit } from "@/server/security/rate-limit";
import { getClientIp } from "@/server/security/session";
import { handleApiError, HttpError, ok, parseJsonBody } from "@/server/services/http";

const forgotSchema = z.object({ email: z.string().email() });

export async function POST(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const ip = getClientIp(req);
    if (!checkRateLimit(`forgot:${ip}`, 10, 60_000).allowed) {
      throw new HttpError(429, "RATE_LIMITED", "Too many requests");
    }
    const { email } = await parseJsonBody(req, forgotSchema);
    const user = await repos.users.findOne(
      (u) => u.email.toLowerCase() === email.trim().toLowerCase()
    );

    if (!user) {
      return ok({
        message: "If an account exists for that email, a local demonstration reset token has been generated.",
        demoResetToken: null,
      });
    }

    const token = generateToken(16);
    await repos.users.update(user.id, {
      resetTokenHash: sha256Hex(token),
      resetTokenExpiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
    });

    const settings = await repos.settings.findOne((s) => s.key === "global");
    return ok({
      message:
        "No external SMTP provider is configured. For academic local demonstration, use the token below within 30 minutes.",
      demoResetToken: settings?.demoMode ? token : null,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
