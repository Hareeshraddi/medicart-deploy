import { NextRequest } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/constants";
import { clearSessionCookie, getAuthContext, revokeSessionByToken } from "@/server/security/session";
import { handleApiError, ok } from "@/server/services/http";
import { logAuditEvent } from "@/server/services/audit";

export async function POST(req: NextRequest) {
  try {
    const ctx = await getAuthContext(req);
    const rawToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
    await revokeSessionByToken(rawToken);
    if (ctx) {
      await logAuditEvent({
        actorId: ctx.user.id,
        actorName: ctx.user.fullName,
        actorRole: ctx.user.primaryRole,
        action: "auth.signout",
        resourceType: "session",
        resourceId: ctx.session.id,
        outcome: "success",
      });
    }
    const res = ok({ signedOut: true });
    clearSessionCookie(res);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
