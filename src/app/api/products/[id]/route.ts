import { NextRequest } from "next/server";
import { z } from "zod";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { handleApiError, HttpError, ok, parseJsonBody, requireRole } from "@/server/services/http";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureBootstrapped();
    const { id } = await context.params;
    const product =
      (await repos.medicineProducts.findById(id)) ??
      (await repos.medicineProducts.findOne((p) => p.slug === id));

    if (product) {
      const reference = await repos.medicineReferences.findById(product.referenceId);
      const related = await repos.medicineProducts.findAll({
        filter: (p) =>
          p.id !== product.id &&
          p.publicationStatus === "published" &&
          p.categorySlug === product.categorySlug,
      });
      return ok({ product, reference, related: related.slice(0, 4) });
    }

    // Fallback: allow opening a reference-only medicine page!
    const reference = await repos.medicineReferences.findById(id);
    if (!reference) {
      throw new HttpError(404, "NOT_FOUND", "Medicine product or reference not found");
    }
    const matchingProduct = await repos.medicineProducts.findOne(
      (p) => p.referenceId === reference.id && p.publicationStatus === "published"
    );
    return ok({ product: matchingProduct, reference, related: [] });
  } catch (err) {
    return handleApiError(err);
  }
}

const patchProductSchema = z.object({
  publicationStatus: z.enum(["draft", "pending_review", "published", "unpublished"]).optional(),
  featured: z.boolean().optional(),
  sellingPriceRupees: z.number().positive().optional(),
  lowStockThreshold: z.number().int().min(1).max(1000).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureBootstrapped();
    await requireRole(req, ["admin"]);
    const { id } = await context.params;
    const body = await parseJsonBody(req, patchProductSchema);
    const existing = await repos.medicineProducts.findById(id);
    if (!existing) throw new HttpError(404, "NOT_FOUND", "Product not found");

    const sellingPricePaise =
      body.sellingPriceRupees !== undefined
        ? Math.round(body.sellingPriceRupees * 100)
        : existing.sellingPricePaise;
    if (sellingPricePaise > existing.mrpPaise) {
      throw new HttpError(400, "PRICE_EXCEEDS_MRP", "Selling price cannot exceed MRP");
    }

    const updated = await repos.medicineProducts.update(id, {
      ...(body.publicationStatus ? { publicationStatus: body.publicationStatus } : {}),
      ...(body.featured !== undefined ? { featured: body.featured } : {}),
      ...(body.lowStockThreshold !== undefined ? { lowStockThreshold: body.lowStockThreshold } : {}),
      sellingPricePaise,
    });
    return ok(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
