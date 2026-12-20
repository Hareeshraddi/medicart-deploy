import { NextRequest } from "next/server";
import { z } from "zod";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { hasRole } from "@/server/security/session";
import { handleApiError, HttpError, ok, parseJsonBody, requireAuth } from "@/server/services/http";
import { pushNotification } from "@/server/services/audit";

const patchSchema = z.object({
  status: z.enum(["confirmed", "in_progress", "completed", "cancelled", "rescheduled"]),
  cancellationReason: z.string().max(300).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureBootstrapped();
    const { user } = await requireAuth(req);
    const { id } = await context.params;
    const body = await parseJsonBody(req, patchSchema);
    const appt = await repos.appointments.findById(id);
    if (!appt) throw new HttpError(404, "NOT_FOUND", "Appointment not found");

    const allowed =
      appt.patientId === user.id ||
      appt.doctorId === user.id ||
      hasRole(user, ["admin"]);
    if (!allowed) throw new HttpError(403, "FORBIDDEN", "Not authorized to modify this appointment");

    const updated = await repos.appointments.update(id, {
      status: body.status,
      ...(body.cancellationReason ? { cancellationReason: body.cancellationReason } : {}),
      ...(body.date ? { date: body.date } : {}),
      ...(body.startTime ? { startTime: body.startTime } : {}),
    });

    await pushNotification({
      userId: appt.patientId === user.id ? appt.doctorId : appt.patientId,
      type: "appointment",
      title: `Appointment ${appt.appointmentCode} Updated`,
      message: `Status changed to ${body.status.replace(/_/g, " ")}.`,
    });

    return ok(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
