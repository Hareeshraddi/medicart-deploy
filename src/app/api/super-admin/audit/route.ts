import { NextRequest } from "next/server";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { handleApiError, ok, requireRole } from "@/server/services/http";

export async function GET(req: NextRequest) {
  try {
    await ensureBootstrapped();
    await requireRole(req, ["super_admin"]);
    const { searchParams } = new URL(req.url);
    const action = searchParams.get("action") ?? "";
    const outcome = searchParams.get("outcome") ?? "";
    const items = await repos.auditEvents.findAll({
      filter: (a) => {
        if (action && !a.action.toLowerCase().includes(action.toLowerCase())) return false;
        if (outcome && outcome !== "all" && a.outcome !== outcome) return false;
        return true;
      },
      sortBy: "createdAt",
      sortOrder: "desc",
    });
    return ok(items.slice(0, 200));
  } catch (err) {
    return handleApiError(err);
  }
}
