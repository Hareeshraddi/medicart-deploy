import { NextRequest } from "next/server";
import { z } from "zod";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { handleApiError, HttpError, ok, parseJsonBody, requireRole } from "@/server/services/http";
import { logAuditEvent } from "@/server/services/audit";

export async function GET(req: NextRequest) {
  try {
    await ensureBootstrapped();
    await requireRole(req, ["admin", "pharmacist"]);
    const [batches, movements, products, suppliers] = await Promise.all([
      repos.inventoryBatches.findAll({ sortBy: "expiryDate", sortOrder: "asc" }),
      repos.stockMovements.findAll({ sortBy: "createdAt", sortOrder: "desc" }),
      repos.medicineProducts.findAll({ sortBy: "displayName", sortOrder: "asc" }),
      repos.suppliers.findAll(),
    ]);
    return ok({ batches, movements: movements.slice(0, 60), products, suppliers });
  } catch (err) {
    return handleApiError(err);
  }
}

const adjustSchema = z.object({
  productId: z.string().min(1),
  batchNumber: z.string().min(2).max(40),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  quantityDelta: z.number().int().min(-10000).max(10000),
  reason: z.string().min(3).max(200),
  purchasePriceRupees: z.number().nonnegative().optional(),
});

export async function POST(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { user } = await requireRole(req, ["admin", "pharmacist"]);
    const body = await parseJsonBody(req, adjustSchema);

    const product = await repos.medicineProducts.findById(body.productId);
    if (!product) throw new HttpError(404, "NOT_FOUND", "Product not found");

    const nextStock = product.stockQuantity + body.quantityDelta;
    if (nextStock < product.reservedQuantity) {
      throw new HttpError(
        409,
        "NEGATIVE_AVAILABLE_STOCK",
        "Adjustment would reduce stock below currently reserved quantity."
      );
    }

    let batch = await repos.inventoryBatches.findOne(
      (b) => b.productId === product.id && b.batchNumber.toLowerCase() === body.batchNumber.trim().toLowerCase()
    );
    if (batch) {
      const nextAvail = batch.quantityAvailable + body.quantityDelta;
      if (nextAvail < batch.quantityReserved) {
        throw new HttpError(409, "NEGATIVE_BATCH_STOCK", "Batch stock cannot go negative");
      }
      batch = await repos.inventoryBatches.update(batch.id, {
        quantityAvailable: nextAvail,
        status: nextAvail === 0 ? "depleted" : "active",
      });
    } else if (body.quantityDelta > 0) {
      batch = await repos.inventoryBatches.create({
        productId: product.id,
        batchNumber: body.batchNumber.trim().toUpperCase(),
        expiryDate: body.expiryDate,
        quantityReceived: body.quantityDelta,
        quantityAvailable: body.quantityDelta,
        quantityReserved: 0,
        purchasePricePaise:
          body.purchasePriceRupees !== undefined
            ? Math.round(body.purchasePriceRupees * 100)
            : product.purchasePricePaise,
        mrpPaise: product.mrpPaise,
        status: "active",
      });
    } else {
      throw new HttpError(404, "BATCH_NOT_FOUND", "Cannot decrement non-existent batch");
    }

    await repos.medicineProducts.update(product.id, { stockQuantity: nextStock });
    const movement = await repos.stockMovements.create({
      productId: product.id,
      batchId: batch.id,
      type: body.quantityDelta > 0 ? "purchase_in" : "adjustment",
      quantityDelta: body.quantityDelta,
      previousQuantity: product.stockQuantity,
      newQuantity: nextStock,
      reason: body.reason.trim(),
      referenceType: "manual",
      performedBy: user.id,
    });

    await logAuditEvent({
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.primaryRole,
      action: "inventory.adjust",
      resourceType: "medicine_product",
      resourceId: product.id,
      outcome: "success",
      details: { batchNumber: batch.batchNumber, delta: body.quantityDelta, reason: body.reason },
    });

    return ok({ batch, movement, newStock: nextStock }, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
