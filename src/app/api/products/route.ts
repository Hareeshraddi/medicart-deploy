import { NextRequest } from "next/server";
import { z } from "zod";
import { slugify } from "@/lib/utils";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { getAuthContext, hasRole } from "@/server/security/session";
import { handleApiError, HttpError, ok, parseJsonBody, requireRole } from "@/server/services/http";
import { logAuditEvent } from "@/server/services/audit";

export async function GET(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const ctx = await getAuthContext(req);
    const isStaff = ctx && hasRole(ctx.user, ["admin", "super_admin", "pharmacist"]);
    const { searchParams } = new URL(req.url);
    const category = searchParams.get("category");
    const search = searchParams.get("q") ?? "";
    const featured = searchParams.get("featured") === "true";
    const includeUnpublished = searchParams.get("all") === "true" && isStaff;

    const products = await repos.medicineProducts.findAll({
      filter: (p) => {
        if (!includeUnpublished && p.publicationStatus !== "published") return false;
        if (category && category !== "all" && p.categorySlug !== category) return false;
        if (featured && !p.featured) return false;
        return true;
      },
      search,
      searchFields: ["displayName", "saltComposition", "manufacturerName", "sku"],
      sortBy: "displayName",
      sortOrder: "asc",
    });

    const categories = await repos.categories.findAll({ sortBy: "displayOrder", sortOrder: "asc" });
    return ok({ products, categories });
  } catch (err) {
    return handleApiError(err);
  }
}

const createProductSchema = z.object({
  referenceId: z.string().min(1),
  mrpRupees: z.number().positive(),
  sellingPriceRupees: z.number().positive(),
  purchasePriceRupees: z.number().nonnegative(),
  gstPercent: z.number().min(0).max(28).default(12),
  initialStock: z.number().int().min(0).max(100000),
  batchNumber: z.string().min(2).max(40),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  supplierId: z.string().optional().nullable(),
  featured: z.boolean().optional(),
  publishNow: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { user } = await requireRole(req, ["admin"]);
    const body = await parseJsonBody(req, createProductSchema);

    const ref = await repos.medicineReferences.findById(body.referenceId);
    if (!ref) {
      throw new HttpError(404, "REFERENCE_NOT_FOUND", "Medicine reference not found");
    }

    const mrpPaise = Math.round(body.mrpRupees * 100);
    const sellingPricePaise = Math.round(body.sellingPriceRupees * 100);
    const purchasePricePaise = Math.round(body.purchasePriceRupees * 100);

    if (sellingPricePaise > mrpPaise) {
      throw new HttpError(400, "PRICE_EXCEEDS_MRP", "Selling price cannot exceed MRP");
    }

    const skuBase = `MC-${ref.brandName.toUpperCase().replace(/[^A-Z0-9]+/g, "-").slice(0, 18)}-${Date.now().toString().slice(-4)}`;
    const slug = `${slugify(ref.canonicalName)}-${Date.now().toString().slice(-4)}`;

    const product = await repos.medicineProducts.create({
      referenceId: ref.id,
      sku: skuBase,
      slug,
      displayName: ref.canonicalName,
      categorySlug: ref.categorySlug,
      manufacturerName: ref.manufacturer,
      supplierId: body.supplierId ?? null,
      mrpPaise,
      sellingPricePaise,
      purchasePricePaise,
      gstPercent: body.gstPercent,
      stockQuantity: body.initialStock,
      reservedQuantity: 0,
      lowStockThreshold: 20,
      prescriptionRequired: ref.prescriptionClass !== "OTC",
      prescriptionClass: ref.prescriptionClass,
      publicationStatus: body.publishNow ? "published" : "draft",
      featured: Boolean(body.featured),
      imageUrl: ref.imageUrl,
      shortDescription: `${ref.saltComposition} · ${ref.packageSize}`,
      packageSize: ref.packageSize,
      dosageForm: ref.dosageForm,
      strength: ref.strength,
      saltComposition: ref.saltComposition,
      isDemoProduct: false,
    });

    if (body.initialStock > 0) {
      const batch = await repos.inventoryBatches.create({
        productId: product.id,
        batchNumber: body.batchNumber.trim().toUpperCase(),
        supplierId: body.supplierId ?? null,
        expiryDate: body.expiryDate,
        quantityReceived: body.initialStock,
        quantityAvailable: body.initialStock,
        quantityReserved: 0,
        purchasePricePaise,
        mrpPaise,
        status: "active",
      });
      await repos.stockMovements.create({
        productId: product.id,
        batchId: batch.id,
        type: "purchase_in",
        quantityDelta: body.initialStock,
        previousQuantity: 0,
        newQuantity: body.initialStock,
        reason: "Initial batch configured via Admin Catalogue Publisher",
        referenceType: "purchase",
        referenceId: batch.id,
        performedBy: user.id,
      });
    }

    await logAuditEvent({
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.primaryRole,
      action: "product.create",
      resourceType: "medicine_product",
      resourceId: product.id,
      outcome: "success",
      details: { sku: product.sku, status: product.publicationStatus },
    });

    return ok(product, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
