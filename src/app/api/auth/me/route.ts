import { NextRequest } from "next/server";
import { repos } from "@/server/repositories";
import { getAuthContext } from "@/server/security/session";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { handleApiError, ok } from "@/server/services/http";

export async function GET(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const ctx = await getAuthContext(req);
    if (!ctx) {
      return ok({ authenticated: false, user: null });
    }

    const [doctorProfile, pharmacistProfile, patientProfile, unreadCount] =
      await Promise.all([
        ctx.user.roles.includes("doctor")
          ? repos.doctors.findOne((d) => d.userId === ctx.user.id)
          : Promise.resolve(null),
        ctx.user.roles.includes("pharmacist")
          ? repos.pharmacists.findOne((p) => p.userId === ctx.user.id)
          : Promise.resolve(null),
        ctx.user.roles.includes("patient")
          ? repos.patients.findOne((p) => p.userId === ctx.user.id)
          : Promise.resolve(null),
        repos.notifications.count((n) => n.userId === ctx.user.id && !n.read),
      ]);

    return ok({
      authenticated: true,
      user: ctx.user,
      doctorProfile,
      pharmacistProfile,
      patientProfile,
      unreadNotifications: unreadCount,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
