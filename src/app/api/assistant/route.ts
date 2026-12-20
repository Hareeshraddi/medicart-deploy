import { NextRequest } from "next/server";
import { z } from "zod";
import { runMedicineIntelligence } from "@/domains/intelligence/engine";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { getAuthContext } from "@/server/security/session";
import { handleApiError, ok, parseJsonBody } from "@/server/services/http";

const assistantSchema = z.object({
  prompt: z.string().min(1).max(500),
});

export async function POST(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const ctx = await getAuthContext(req);
    const body = await parseJsonBody(req, assistantSchema);
    const q = body.prompt.trim();
    const lower = q.toLowerCase();
    const role = ctx?.user.primaryRole ?? "customer";

    // Deterministic non-AI fallback enforcing strict role authorization
    if (lower.includes("order") && ctx) {
      const orders = await repos.orders.findAll({
        filter:
          role === "admin" || role === "pharmacist"
            ? undefined
            : (o) => o.userId === ctx.user.id,
        sortBy: "createdAt",
        sortOrder: "desc",
      });
      return ok({
        mode: "deterministic_local",
        role,
        reply:
          orders.length > 0
            ? `Found ${orders.length} authorized order(s). Latest: ${orders[0]!.orderNumber} (${orders[0]!.status.replace(/_/g, " ")}).`
            : "No orders found under your account yet.",
        suggestions: ["Open Orders", "Search Dolo 650", "Open MediScan"],
      });
    }

    if ((lower.includes("prescription") || lower.includes("rx")) && ctx) {
      const rxs = await repos.prescriptions.findAll({
        filter:
          role === "pharmacist" || role === "admin"
            ? undefined
            : role === "doctor"
              ? (r) => r.doctorId === ctx.user.id
              : (r) => r.patientId === ctx.user.id,
      });
      const pending = rxs.filter((r) => r.status === "pending_review").length;
      return ok({
        mode: "deterministic_local",
        role,
        reply: `You have access to ${rxs.length} prescription record(s), with ${pending} currently pending pharmacist review. Note: AI cannot issue or approve prescriptions.`,
        suggestions: ["Review Prescriptions", "Upload External Rx"],
      });
    }

    if (lower.includes("audit") || lower.includes("backup") || lower.includes("storage")) {
      if (role !== "super_admin") {
        return ok({
          mode: "deterministic_local",
          role,
          reply: "System audit logs and backup controls are restricted to Super Administrators.",
          suggestions: ["Search Medicines"],
        });
      }
      const auditCount = await repos.auditEvents.count();
      return ok({
        mode: "deterministic_local",
        role,
        reply: `Control plane summary: ${auditCount} audit event(s) recorded locally. Open the Storage & Backups tab to create or verify checksummed snapshots.`,
        suggestions: ["Open Control Plane"],
      });
    }

    // Default: run medicine intelligence safely
    const intel = await runMedicineIntelligence({ query: q, limit: 3 });
    if (intel.results.length > 0) {
      const summary = intel.results
        .map((r) => `${r.reference.brandName} (${r.reference.saltComposition}) — ${r.reference.prescriptionClass}`)
        .join("; ");
      return ok({
        mode: "deterministic_local",
        role,
        reply: `Matched ${intel.results.length} medicine reference(s): ${summary}. This is factual reference data only and not medical advice or diagnosis.`,
        matches: intel.results,
        suggestions: ["Compare Matches", "Open MediScan"],
      });
    }

    return ok({
      mode: "deterministic_local",
      role,
      reply: `I am the contextual MEDICART Assistant (local non-AI fallback mode). I searched your authorized scope for "${q}" and found no exact medicine reference match. Try searching a brand/generic like "Dolo 650", "Augmentin", "Allegra", or checking "my orders" / "prescriptions".`,
      suggestions: ["Dolo 650", "Pan-D", "My orders"],
    });
  } catch (err) {
    return handleApiError(err);
  }
}
