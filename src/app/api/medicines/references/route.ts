import { NextRequest } from "next/server";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { handleApiError, ok } from "@/server/services/http";

export async function GET(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q") ?? "";
    const refs = await repos.medicineReferences.findAll({
      search: q,
      searchFields: ["canonicalName", "brandName", "genericName", "saltComposition", "manufacturer"],
      sortBy: "brandName",
      sortOrder: "asc",
    });
    return ok(refs);
  } catch (err) {
    return handleApiError(err);
  }
}
