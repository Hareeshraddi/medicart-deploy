import { NextRequest } from "next/server";
import { z } from "zod";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { handleApiError, HttpError, ok, parseJsonBody, requireRole } from "@/server/services/http";
import { logAuditEvent, pushNotification } from "@/server/services/audit";

export async function GET(req: NextRequest) {
  try {
    await ensureBootstrapped();
    await requireRole(req, ["admin"]);
    const [doctors, pharmacists] = await Promise.all([
      repos.doctors.findAll({ sortBy: "createdAt", sortOrder: "desc" }),
      repos.pharmacists.findAll({ sortBy: "createdAt", sortOrder: "desc" }),
    ]);
    return ok({ doctors, pharmacists });
  } catch (err) {
    return handleApiError(err);
  }
}

const decisionSchema = z.object({
  type: z.enum(["doctor", "pharmacist"]),
  profileId: z.string().min(1),
  status: z.enum(["under_review", "clarification_required", "approved", "rejected", "suspended"]),
  notes: z.string().max(500).default(""),
});

export async function POST(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { user } = await requireRole(req, ["admin"]);
    const body = await parseJsonBody(req, decisionSchema);

    if (body.type === "doctor") {
      const profile = await repos.doctors.findById(body.profileId);
      if (!profile) throw new HttpError(404, "NOT_FOUND", "Doctor profile not found");
      const updated = await repos.doctors.update(profile.id, {
        verificationStatus: body.status,
        verificationNotes: body.notes,
        verifiedBy: user.id,
        verifiedAt: new Date().toISOString(),
        acceptingAppointments: body.status === "approved",
      });
      await pushNotification({
        userId: profile.userId,
        type: "approval",
        title: `Professional Status: ${body.status.replace(/_/g, " ").toUpperCase()}`,
        message: body.notes || `Your doctor profile has been marked ${body.status.replace(/_/g, " ")}.`,
        link: "/doctor",
        priority: "high",
      });
      await logAuditEvent({
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.primaryRole,
        action: `professional.doctor_${body.status}`,
        resourceType: "doctor_profile",
        resourceId: profile.id,
        outcome: "success",
        details: { notes: body.notes },
      });
      return ok(updated);
    }

    const profile = await repos.pharmacists.findById(body.profileId);
    if (!profile) throw new HttpError(404, "NOT_FOUND", "Pharmacist profile not found");
    const updated = await repos.pharmacists.update(profile.id, {
      verificationStatus: body.status,
      verificationNotes: body.notes,
      verifiedBy: user.id,
      verifiedAt: new Date().toISOString(),
    });
    await pushNotification({
      userId: profile.userId,
      type: "approval",
      title: `Pharmacist Status: ${body.status.replace(/_/g, " ").toUpperCase()}`,
      message: body.notes || `Your pharmacist profile has been marked ${body.status.replace(/_/g, " ")}.`,
      link: "/pharmacist",
      priority: "high",
    });
    await logAuditEvent({
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.primaryRole,
      action: `professional.pharmacist_${body.status}`,
      resourceType: "pharmacist_profile",
      resourceId: profile.id,
      outcome: "success",
      details: { notes: body.notes },
    });
    return ok(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
