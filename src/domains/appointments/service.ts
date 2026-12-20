import type { Appointment, DoctorProfile } from "@/types/domain";
import { repos } from "@/server/repositories";
import { HttpError } from "@/server/services/http";

function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

function minutesToTime(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export async function getAvailableSlotsForDoctor(
  doctorProfile: DoctorProfile,
  date: string
): Promise<Array<{ startTime: string; endTime: string; available: boolean }>> {
  if (doctorProfile.leaveDates.includes(date)) return [];

  const parsed = new Date(`${date}T00:00:00+05:30`);
  if (Number.isNaN(parsed.getTime())) return [];
  const dayOfWeek = parsed.getDay();

  const matchingWindows = doctorProfile.availability.filter(
    (w) => w.dayOfWeek === dayOfWeek
  );
  if (matchingWindows.length === 0) return [];

  const existing = await repos.appointments.findAll({
    filter: (a) =>
      a.doctorProfileId === doctorProfile.id &&
      a.date === date &&
      a.status !== "cancelled",
  });

  const slots: Array<{ startTime: string; endTime: string; available: boolean }> = [];
  for (const win of matchingWindows) {
    const start = timeToMinutes(win.startTime);
    const end = timeToMinutes(win.endTime);
    const dur = Math.max(15, win.slotDurationMinutes || 30);
    const bStart = win.breakStart ? timeToMinutes(win.breakStart) : -1;
    const bEnd = win.breakEnd ? timeToMinutes(win.breakEnd) : -1;

    for (let cursor = start; cursor + dur <= end; cursor += dur) {
      if (bStart >= 0 && bEnd > bStart && cursor < bEnd && cursor + dur > bStart) {
        continue;
      }
      const s = minutesToTime(cursor);
      const e = minutesToTime(cursor + dur);
      const booked = existing.some(
        (a) =>
          timeToMinutes(a.startTime) < cursor + dur &&
          timeToMinutes(a.endTime) > cursor
      );
      slots.push({ startTime: s, endTime: e, available: !booked });
    }
  }
  return slots;
}

export async function createAppointmentChecked(params: {
  patientId: string;
  patientName: string;
  doctorProfileId: string;
  date: string;
  startTime: string;
  consultationType: Appointment["consultationType"];
  reason: string;
  followUpOfId?: string | null;
}): Promise<Appointment> {
  const doctor = await repos.doctors.findById(params.doctorProfileId);
  if (!doctor || doctor.verificationStatus !== "approved") {
    throw new HttpError(404, "DOCTOR_UNAVAILABLE", "Approved doctor profile not found");
  }
  if (!doctor.acceptingAppointments) {
    throw new HttpError(409, "NOT_ACCEPTING", "This doctor is not currently accepting bookings");
  }

  const slots = await getAvailableSlotsForDoctor(doctor, params.date);
  const slot = slots.find((s) => s.startTime === params.startTime);
  if (!slot) {
    throw new HttpError(400, "INVALID_SLOT", "Selected time slot is outside the doctor's availability");
  }
  if (!slot.available) {
    throw new HttpError(409, "SLOT_ALREADY_BOOKED", "This time slot is already booked. Please choose another slot.");
  }

  const code = `APT-${new Date().getFullYear()}-${Date.now().toString().slice(-5)}`;
  return repos.appointments.create({
    appointmentCode: code,
    patientId: params.patientId,
    patientName: params.patientName,
    doctorId: doctor.userId,
    doctorProfileId: doctor.id,
    doctorName: doctor.fullName,
    specialization: doctor.specialization,
    date: params.date,
    startTime: slot.startTime,
    endTime: slot.endTime,
    consultationType: params.consultationType,
    reason: params.reason,
    status: "confirmed",
    feePaise: doctor.consultationFeePaise,
    followUpOfId: params.followUpOfId ?? null,
  });
}
