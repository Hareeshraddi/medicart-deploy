import { NextRequest } from "next/server";
import { z } from "zod";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { handleApiError, HttpError, ok, parseJsonBody, requireApprovedDoctor } from "@/server/services/http";

export async function GET(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { user } = await requireApprovedDoctor(req);
    const items = await repos.consultations.findAll({
      filter: (c) => c.doctorId === user.id,
      sortBy: "createdAt",
      sortOrder: "desc",
    });
    return ok(items);
  } catch (err) {
    return handleApiError(err);
  }
}

const consultationSchema = z.object({
  appointmentId: z.string().min(1),
  chiefComplaint: z.string().min(2).max(400),
  clinicalNotes: z.string().min(2).max(4000),
  observations: z.string().max(2000).default(""),
  vitals: z
    .object({
      bloodPressure: z.string().max(30).optional(),
      pulseBpm: z.coerce.number().min(20).max(260).optional(),
      temperatureC: z.coerce.number().min(30).max(45).optional(),
      spo2Percent: z.coerce.number().min(50).max(100).optional(),
    })
    .optional(),
  followUpDate: z.string().optional().nullable(),
  followUpInstructions: z.string().max(500).optional(),
  status: z.enum(["draft", "completed"]).default("completed"),
});

export async function POST(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { user } = await requireApprovedDoctor(req);
    const body = await parseJsonBody(req, consultationSchema);

    const appt = await repos.appointments.findById(body.appointmentId);
    if (!appt || appt.doctorId !== user.id) {
      throw new HttpError(404, "NOT_FOUND", "Appointment not assigned to you");
    }

    const existing = await repos.consultations.findOne(
      (c) => c.appointmentId === appt.id
    );
    const saved = existing
      ? await repos.consultations.update(existing.id, {
          chiefComplaint: body.chiefComplaint,
          clinicalNotes: body.clinicalNotes,
          observations: body.observations,
          vitals: body.vitals,
          followUpDate: body.followUpDate ?? null,
          followUpInstructions: body.followUpInstructions,
          status: body.status,
        })
      : await repos.consultations.create({
          appointmentId: appt.id,
          doctorId: user.id,
          patientId: appt.patientId,
          chiefComplaint: body.chiefComplaint,
          clinicalNotes: body.clinicalNotes,
          observations: body.observations,
          vitals: body.vitals,
          followUpDate: body.followUpDate ?? null,
          followUpInstructions: body.followUpInstructions,
          status: body.status,
        });

    if (body.status === "completed") {
      await repos.appointments.update(appt.id, { status: "completed" });
    }
    return ok(saved, existing ? 200 : 201);
  } catch (err) {
    return handleApiError(err);
  }
}
