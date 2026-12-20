import { NextRequest } from "next/server";
import { getTodayIST } from "@/lib/utils";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { getAvailableSlotsForDoctor } from "@/domains/appointments/service";
import { handleApiError, HttpError, ok } from "@/server/services/http";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureBootstrapped();
    const { id } = await context.params;
    const doctor = await repos.doctors.findById(id);
    if (!doctor || doctor.verificationStatus !== "approved") {
      throw new HttpError(404, "NOT_FOUND", "Doctor profile not found");
    }
    const { searchParams } = new URL(req.url);
    const date = searchParams.get("date") ?? getTodayIST();
    const slots = await getAvailableSlotsForDoctor(doctor, date);
    return ok({ doctor, date, slots });
  } catch (err) {
    return handleApiError(err);
  }
}
