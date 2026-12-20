import { NextRequest } from "next/server";
import { z } from "zod";
import { runMedicineIntelligence } from "@/domains/intelligence/engine";
import { checkRateLimit } from "@/server/security/rate-limit";
import { getClientIp } from "@/server/security/session";
import { handleApiError, HttpError, ok, parseJsonBody } from "@/server/services/http";

export async function GET(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    if (!checkRateLimit(`intel:${ip}`, 90, 60_000).allowed) {
      throw new HttpError(429, "RATE_LIMITED", "Search rate limit exceeded. Slow down briefly.");
    }
    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q") ?? "";
    const barcode = searchParams.get("barcode") ?? undefined;
    const refresh = searchParams.get("refresh") === "true";
    const external = searchParams.get("external") !== "false";
    const limit = Number(searchParams.get("limit") ?? 10);

    const response = await runMedicineIntelligence({
      query: q,
      barcode,
      refresh,
      includeExternal: external,
      limit: Number.isFinite(limit) ? limit : 10,
    });
    return ok(response);
  } catch (err) {
    return handleApiError(err);
  }
}

const searchBodySchema = z.object({
  query: z.string().max(180).default(""),
  barcode: z.string().max(64).optional(),
  refresh: z.boolean().optional(),
  includeExternal: z.boolean().optional(),
  limit: z.number().min(1).max(25).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    if (!checkRateLimit(`intel:${ip}`, 90, 60_000).allowed) {
      throw new HttpError(429, "RATE_LIMITED", "Search rate limit exceeded.");
    }
    const body = await parseJsonBody(req, searchBodySchema);
    const response = await runMedicineIntelligence(body);
    return ok(response);
  } catch (err) {
    return handleApiError(err);
  }
}
