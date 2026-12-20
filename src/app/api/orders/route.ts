import { NextRequest } from "next/server";
import { z } from "zod";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { placeTransactionalOrder } from "@/domains/orders/service";
import { hasRole } from "@/server/security/session";
import { handleApiError, ok, parseJsonBody, requireAuth } from "@/server/services/http";

export async function GET(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { user } = await requireAuth(req);
    const isOps = hasRole(user, ["admin", "pharmacist", "super_admin"]);
    const orders = await repos.orders.findAll({
      filter: isOps ? undefined : (o) => o.userId === user.id,
      sortBy: "createdAt",
      sortOrder: "desc",
    });
    return ok(orders);
  } catch (err) {
    return handleApiError(err);
  }
}

const createOrderSchema = z.object({
  addressId: z.string().min(1),
  paymentMethod: z.enum(["demo_upi", "demo_card", "demo_netbanking", "demo_cod"]),
  couponCode: z.string().max(30).optional().nullable(),
  prescriptionId: z.string().optional().nullable(),
  idempotencyKey: z.string().max(80).optional().nullable(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().int().min(1).max(50),
      })
    )
    .optional(),
});

export async function POST(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { user } = await requireAuth(req);
    const body = await parseJsonBody(req, createOrderSchema);
    const result = await placeTransactionalOrder({ user, ...body });
    return ok(result, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
