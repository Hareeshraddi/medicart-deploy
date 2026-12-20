import { NextRequest } from "next/server";
import { z } from "zod";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import {
  handleApiError,
  HttpError,
  ok,
  parseJsonBody,
  requireApprovedPharmacist,
} from "@/server/services/http";
import { logAuditEvent, pushNotification } from "@/server/services/audit";

const reviewSchema = z.object({
  decision: z.enum(["approved", "rejected", "clarification_required"]),
  reason: z.string().min(3, "Review reason is required").max(500),
  reviewNotes: z.string().max(2000).default(""),
  orderId: z.string().optional().nullable(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureBootstrapped();
    const { user } = await requireApprovedPharmacist(req);
    const { id } = await context.params;
    const body = await parseJsonBody(req, reviewSchema);

    const rx = await repos.prescriptions.findById(id);
    if (!rx) throw new HttpError(404, "NOT_FOUND", "Prescription not found");

    const products = await repos.medicineProducts.findAll();
    const matchedProducts = rx.medicines.map((med) => {
      const prod = products.find(
        (p) =>
          (med.referenceId && p.referenceId === med.referenceId) ||
          p.displayName.toLowerCase().includes(med.medicineName.toLowerCase().split(" ")[0] ?? "")
      );
      return {
        medicineName: med.medicineName,
        productId: prod?.id ?? null,
        availableQuantity: prod ? Math.max(0, prod.stockQuantity - prod.reservedQuantity) : 0,
        status: prod
          ? prod.stockQuantity - prod.reservedQuantity > 0
            ? ("matched" as const)
            : ("unavailable" as const)
          : ("unavailable" as const),
      };
    });

    const review = await repos.prescriptionReviews.create({
      prescriptionId: rx.id,
      orderId: body.orderId ?? null,
      pharmacistId: user.id,
      pharmacistName: user.fullName,
      decision: body.decision,
      reason: body.reason.trim(),
      reviewNotes: body.reviewNotes.trim(),
      matchedProducts,
      reviewedAt: new Date().toISOString(),
    });

    await repos.prescriptions.update(rx.id, { status: body.decision });

    // Sync any linked orders waiting on this prescription
    const linkedOrders = await repos.orders.findAll({
      filter: (o) => o.prescriptionId === rx.id || (body.orderId ? o.id === body.orderId : false),
    });
    for (const ord of linkedOrders) {
      await repos.orders.update(ord.id, {
        prescriptionStatus:
          body.decision === "approved"
            ? "approved"
            : body.decision === "rejected"
              ? "rejected"
              : "pending_review",
        ...(body.decision === "approved" && ord.status === "awaiting_rx_review"
          ? {
              status: "confirmed",
              statusHistory: [
                ...ord.statusHistory,
                {
                  status: "confirmed",
                  note: `Prescription ${rx.prescriptionCode} approved by ${user.fullName}`,
                  timestamp: new Date().toISOString(),
                  actorId: user.id,
                },
              ],
            }
          : {}),
      });
    }

    await pushNotification({
      userId: rx.patientId,
      type: "prescription",
      title: `Prescription ${rx.prescriptionCode}: ${body.decision.replace(/_/g, " ")}`,
      message: `${user.fullName} reviewed your prescription. Reason: ${body.reason}`,
      link: "/patient",
      priority: "high",
    });

    await logAuditEvent({
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.primaryRole,
      action: `prescription.${body.decision}`,
      resourceType: "prescription",
      resourceId: rx.id,
      outcome: "success",
      details: { code: rx.prescriptionCode, reason: body.reason },
    });

    return ok({ review, status: body.decision }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
