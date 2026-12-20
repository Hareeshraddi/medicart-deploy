import { NextRequest } from "next/server";
import { z } from "zod";
import { parsePackagingText, runMedicineIntelligence } from "@/domains/intelligence/engine";
import { handleApiError, ok, parseJsonBody } from "@/server/services/http";

const scanSchema = z.object({
  packagingText: z.string().max(4000).optional(),
  barcode: z.string().max(64).optional(),
  fileName: z.string().max(200).optional(),
  isLoosePillQuery: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await parseJsonBody(req, scanSchema);

    if (body.isLoosePillQuery) {
      return ok({
        blocked: true,
        reason:
          "Safety policy: MEDICART never identifies unknown loose pills solely from colour, shape, or appearance. Please scan the original blister strip, box, or barcode, or consult a pharmacist.",
        parsed: null,
        intelligence: null,
      });
    }

    const combinedText = [body.packagingText ?? "", body.fileName ?? ""].join("\n").trim();
    const parsed = parsePackagingText(combinedText);
    const resolvedBarcode = body.barcode?.trim() || parsed.barcode || undefined;
    const querySeed =
      resolvedBarcode ||
      (parsed.extractedName && parsed.strength
        ? `${parsed.extractedName} ${parsed.strength}`
        : parsed.extractedName || body.packagingText?.trim() || "");

    const intelligence = querySeed
      ? await runMedicineIntelligence({
          query: querySeed,
          barcode: resolvedBarcode,
          limit: 6,
        })
      : null;

    return ok({
      blocked: false,
      parsed: {
        ...parsed,
        barcode: resolvedBarcode ?? null,
      },
      intelligence,
      authenticityDisclaimer:
        "A barcode or packaging scan does not verify medicine authenticity. Always confirm with a licensed pharmacist.",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
