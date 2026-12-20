import { NextRequest } from "next/server";
import { z } from "zod";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { createAppointmentChecked } from "@/domains/appointments/service";
import { hasRole } from "@/server/security/session";
import { handleApiError, ok, parseJsonBody, requireAuth } from "@/server/services/http";
import { pushNotification } from "@/server/services/audit";

export async function GET(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { user } = await requireAuth(req);
    const isAdmin = hasRole(user, ["admin"]);
    const isDoctor = hasRole(user, ["doctor"]);

    const appointments = await repos.appointments.findAll({
      filter: (a) => {
        if (isAdmin) return true;
        if (isDoctor && a.doctorId === user.id) return true;
        return a.patientId === user.id;
      },
      sortBy: "date",
      sortOrder: "asc",
    });

    return ok(appointments);
  } catch (err) {
    return handleApiError(err);
  }
}

const bookSchema = z.object({
  doctorProfileId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  consultationType: z.enum(["in_person", "demo_online"]).default("in_person"),
  reason: z.string().min(3, "Please provide a brief visit reason").max(400),
});

export async function POST(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { user } = await requireAuth(req);
    const body = await parseJsonBody(req, bookSchema);

    const appt = await createAppointmentChecked({
      patientId: user.id,
      patientName: user.fullName,
      doctorProfileId: body.doctorProfileId,
      date: body.date,
      startTime: body.startTime,
      consultationType: body.consultationType,
      reason: body.reason.trim(),
    });

    await pushNotification({
      userId: user.id,
      type: "appointment",
      title: `Appointment Confirmed (${appt.appointmentCode})`,
      message: `${appt.doctorName} on ${appt.date} at ${appt.startTime} IST.`,
      link: user.roles.includes("patient") ? "/patient" : "/customer",
    });
    await pushNotification({
      userId: appt.doctorId,
      type: "appointment",
      title: `New Booking: ${user.fullName}`,
      message: `${appt.date} at ${appt.startTime} IST · ${appt.reason}`,
      link: "/doctor",
    });

    return ok(appt, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
