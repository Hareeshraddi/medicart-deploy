import { NextRequest } from "next/server";
import { z } from "zod";
import { runMedicineIntelligence } from "@/domains/intelligence/engine";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { handleApiError, ok, parseJsonBody, requireRole } from "@/server/services/http";
import { pushNotification } from "@/server/services/audit";

const importSchema = z.object({
  sourceType: z.enum(["names", "csv", "json"]).default("names"),
  names: z.array(z.string().min(2).max(120)).min(1).max(30),
});

export async function POST(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { user } = await requireRole(req, ["admin"]);
    const body = await parseJsonBody(req, importSchema);

    const jobCode = `IMP-${new Date().getFullYear()}-${Date.now().toString().slice(-5)}`;
    const seenNormalized = new Set<string>();
    const items = [];
    let succeeded = 0;
    let duplicates = 0;
    let failed = 0;

    for (const rawName of body.names) {
      const cleaned = rawName.trim();
      const key = cleaned.toLowerCase();
      if (seenNormalized.has(key)) {
        duplicates++;
        items.push({
          inputName: cleaned,
          status: "duplicate" as const,
          message: "Duplicate entry inside import batch",
        });
        continue;
      }
      seenNormalized.add(key);

      const intel = await runMedicineIntelligence({ query: cleaned, limit: 1 });
      const top = intel.results[0];
      if (top) {
        succeeded++;
        items.push({
          inputName: cleaned,
          status: "matched" as const,
          referenceId: top.reference.id,
          matchedName: top.reference.canonicalName,
          message: `Matched (${top.matchScore}%): ${top.matchReason}`,
        });
      } else {
        failed++;
        items.push({
          inputName: cleaned,
          status: "failed" as const,
          message: "No reliable reference found from local or configured providers",
        });
      }
    }

    const job = await repos.importJobs.create({
      jobCode,
      createdBy: user.id,
      sourceType: body.sourceType,
      totalItems: body.names.length,
      processedItems: body.names.length,
      succeededItems: succeeded,
      failedItems: failed,
      duplicateItems: duplicates,
      status: "completed",
      items,
      completedAt: new Date().toISOString(),
    });

    await pushNotification({
      userId: user.id,
      type: "import",
      title: `Import Job ${jobCode} Complete`,
      message: `${succeeded} matched · ${duplicates} duplicate · ${failed} unmatched.`,
      link: "/admin",
    });

    return ok(job, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
