import { NextRequest, NextResponse } from "next/server";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { generatePrescriptionPdf } from "@/server/services/pdf";
import { hasRole } from "@/server/security/session";
import { handleApiError, HttpError, requireAuth } from "@/server/services/http";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureBootstrapped();
    const { user } = await requireAuth(req);
    const { id } = await context.params;
    const rx = await repos.prescriptions.findById(id);
    if (!rx) throw new HttpError(404, "NOT_FOUND", "Prescription not found");

    const allowed =
      rx.patientId === user.id ||
      rx.doctorId === user.id ||
      hasRole(user, ["pharmacist", "admin"]);
    if (!allowed) throw new HttpError(403, "FORBIDDEN", "Not authorized to access this prescription");

    const pdfBytes = await generatePrescriptionPdf(rx);
    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${rx.prescriptionCode}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
