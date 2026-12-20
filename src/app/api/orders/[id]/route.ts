import { NextRequest } from "next/server";
import { z } from "zod";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { cancelOrderAndReleaseStock, deductOrderStockOnFulfil } from "@/domains/orders/service";
import { hasRole } from "@/server/security/session";
import { handleApiError, HttpError, ok, parseJsonBody, requireAuth } from "@/server/services/http";
import { pushNotification } from "@/server/services/audit";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureBootstrapped();
    const { user } = await requireAuth(req);
    const { id } = await context.params;
    const order = await repos.orders.findById(id);
    if (!order) throw new HttpError(404, "NOT_FOUND", "Order not found");
    if (order.userId !== user.id && !hasRole(user, ["admin", "pharmacist"])) {
      throw new HttpError(403, "FORBIDDEN", "Not authorized to view this order");
    }
    return ok(order);
  } catch (err) {
    return handleApiError(err);
  }
}

const patchOrderSchema = z.object({
  action: z.enum(["cancel", "pack", "dispatch", "deliver", "request_refund"]),
  reason: z.string().max(300).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureBootstrapped();
    const { user } = await requireAuth(req);
    const { id } = await context.params;
    const body = await parseJsonBody(req, patchOrderSchema);
    const order = await repos.orders.findById(id);
    if (!order) throw new HttpError(404, "NOT_FOUND", "Order not found");

    if (body.action === "cancel") {
      if (order.userId !== user.id && !hasRole(user, ["admin"])) {
        throw new HttpError(403, "FORBIDDEN", "Not authorized to cancel this order");
      }
      const cancelled = await cancelOrderAndReleaseStock(
        id,
        user.id,
        body.reason || "Cancelled by user"
      );
      return ok(cancelled);
    }

    if (body.action === "request_refund") {
      if (order.userId !== user.id) {
        throw new HttpError(403, "FORBIDDEN", "Only the order owner can request a refund");
      }
      const updated = await repos.orders.update(id, {
        status: "refund_requested",
        statusHistory: [
          ...order.statusHistory,
          {
            status: "refund_requested",
            note: body.reason || "Demonstration refund requested",
            timestamp: new Date().toISOString(),
            actorId: user.id,
          },
        ],
      });
      return ok(updated);
    }

    if (!hasRole(user, ["pharmacist", "admin"])) {
      throw new HttpError(403, "FORBIDDEN", "Staff authorization required");
    }

    if (body.action === "pack") {
      const packed = await deductOrderStockOnFulfil(id, user.id);
      await pushNotification({
        userId: order.userId,
        type: "order",
        title: `Order ${order.orderNumber} Packing`,
        message: "Verified items are now being packed for dispatch.",
      });
      return ok(packed);
    }

    const statusMap = {
      dispatch: "out_for_delivery" as const,
      deliver: "delivered" as const,
    };
    const nextStatus = statusMap[body.action];
    const updated = await repos.orders.update(id, {
      status: nextStatus,
      statusHistory: [
        ...order.statusHistory,
        {
          status: nextStatus,
          note: body.reason || `Marked ${nextStatus.replace(/_/g, " ")} (Demo)`,
          timestamp: new Date().toISOString(),
          actorId: user.id,
        },
      ],
    });
    await pushNotification({
      userId: order.userId,
      type: "order",
      title: `Order ${order.orderNumber} ${nextStatus === "delivered" ? "Delivered" : "Dispatched"}`,
      message: `Your demonstration order status is now ${nextStatus.replace(/_/g, " ")}.`,
    });
    return ok(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
