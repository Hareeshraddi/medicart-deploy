import { NextRequest } from "next/server";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { handleApiError, ok } from "@/server/services/http";

export async function GET(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { searchParams } = new URL(req.url);
    const idsParam = searchParams.get("ids") ?? "";
    const ids = idsParam.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 4);

    const products = await repos.medicineProducts.findAll({
      filter: (p) => p.publicationStatus === "published",
    });
    const byRefId = new Map(products.map((p) => [p.referenceId, p]));

    const items = [];
    for (const id of ids) {
      const ref = await repos.medicineReferences.findById(id);
      if (!ref) continue;
      const product = byRefId.get(ref.id) ?? null;
      items.push({ reference: ref, product });
    }

    return ok({
      items,
      disclaimer:
        "Factual comparison of sourced reference fields only. Similar medicines are not automatically interchangeable; consult a doctor or pharmacist before any substitution.",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
