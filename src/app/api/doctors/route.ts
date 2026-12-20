import { NextRequest } from "next/server";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { handleApiError, ok } from "@/server/services/http";

export async function GET(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { searchParams } = new URL(req.url);
    const specialization = searchParams.get("specialization") ?? "";
    const q = searchParams.get("q") ?? "";

    const doctors = await repos.doctors.findAll({
      filter: (d) => {
        if (d.verificationStatus !== "approved") return false;
        if (
          specialization &&
          specialization !== "all" &&
          d.specialization.toLowerCase() !== specialization.toLowerCase()
        ) {
          return false;
        }
        return true;
      },
      search: q,
      searchFields: ["fullName", "specialization", "qualification", "hospitalOrClinic", "city"],
      sortBy: "experienceYears",
      sortOrder: "desc",
    });

    const specializations = Array.from(new Set(doctors.map((d) => d.specialization)));
    return ok({ doctors, specializations });
  } catch (err) {
    return handleApiError(err);
  }
}
