import crypto from "crypto";
import type { Order, OrderItem, OrderStatus, Payment, PublicUser } from "@/types/domain";
import { getTodayIST } from "@/lib/utils";
import { repos } from "@/server/repositories";
import { runInTransaction } from "@/server/storage/transaction";
import { HttpError } from "@/server/services/http";
import { logAuditEvent, notifyRoles, pushNotification } from "@/server/services/audit";

export interface PlaceOrderInput {
  user: PublicUser;
  addressId: string;
  paymentMethod: Payment["method"];
  couponCode?: string | null;
  prescriptionId?: string | null;
  idempotencyKey?: string | null;
  items?: Array<{ productId: string; quantity: number }>;
}

export async function placeTransactionalOrder(input: PlaceOrderInput): Promise<{
  order: Order;
  payment: Payment;
}> {
  if (input.idempotencyKey) {
    const existing = await repos.orders.findOne(
      (o) => o.idempotencyKey === input.idempotencyKey && o.userId === input.user.id
    );
    if (existing && existing.paymentId) {
      const payment = await repos.payments.findById(existing.paymentId);
      if (payment) return { order: existing, payment };
    }
  }

  const address = await repos.addresses.findById(input.addressId);
  if (!address || address.userId !== input.user.id) {
    throw new HttpError(400, "INVALID_ADDRESS", "Selected delivery address not found");
  }

  const cart = await repos.carts.findOne((c) => c.userId === input.user.id);
  const requestedItems =
    input.items && input.items.length > 0 ? input.items : cart?.items ?? [];

  if (requestedItems.length === 0) {
    throw new HttpError(400, "EMPTY_CART", "Cannot place an order with an empty cart");
  }

  const settings = await repos.settings.findOne((s) => s.key === "global");
  const today = getTodayIST();

  const txResult = await runInTransaction(
    ["medicine_products", "inventory_batches", "stock_movements", "orders", "payments", "carts"],
    async () => {
      const orderItems: OrderItem[] = [];
      let subtotalPaise = 0;
      let taxPaise = 0;
      let prescriptionRequired = false;

      for (const reqItem of requestedItems) {
        if (!Number.isInteger(reqItem.quantity) || reqItem.quantity < 1 || reqItem.quantity > 50) {
          throw new HttpError(400, "INVALID_QUANTITY", "Quantity must be between 1 and 50");
        }
        const product = await repos.medicineProducts.findById(reqItem.productId);
        if (!product || product.publicationStatus !== "published") {
          throw new HttpError(400, "PRODUCT_UNAVAILABLE", "One or more requested products are not available");
        }

        const availableStock = product.stockQuantity - product.reservedQuantity;
        if (availableStock < reqItem.quantity) {
          throw new HttpError(
            409,
            "INSUFFICIENT_STOCK",
            `Insufficient stock for ${product.displayName}. Available: ${availableStock}`
          );
        }

        // Select earliest non-expired active batch (FEFO)
        const batches = (
          await repos.inventoryBatches.findAll({
            filter: (b) =>
              b.productId === product.id &&
              b.status === "active" &&
              b.expiryDate >= today &&
              b.quantityAvailable - b.quantityReserved >= reqItem.quantity,
            sortBy: "expiryDate",
            sortOrder: "asc",
          })
        );
        const selectedBatch = batches[0];
        if (!selectedBatch) {
          throw new HttpError(
            409,
            "BATCH_UNAVAILABLE",
            `No non-expired inventory batch available for ${product.displayName}`
          );
        }

        // Reserve stock immediately inside transaction
        await repos.medicineProducts.update(product.id, {
          reservedQuantity: product.reservedQuantity + reqItem.quantity,
        });
        await repos.inventoryBatches.update(selectedBatch.id, {
          quantityReserved: selectedBatch.quantityReserved + reqItem.quantity,
        });
        await repos.stockMovements.create({
          productId: product.id,
          batchId: selectedBatch.id,
          type: "order_reserve",
          quantityDelta: -reqItem.quantity,
          previousQuantity: availableStock,
          newQuantity: availableStock - reqItem.quantity,
          reason: `Reserved for checkout by ${input.user.fullName}`,
          referenceType: "order",
          performedBy: input.user.id,
        });

        const lineTotalPaise = product.sellingPricePaise * reqItem.quantity;
        const lineTax = Math.round((lineTotalPaise * product.gstPercent) / 100);
        subtotalPaise += lineTotalPaise;
        taxPaise += lineTax;
        if (product.prescriptionRequired) prescriptionRequired = true;

        orderItems.push({
          productId: product.id,
          referenceId: product.referenceId,
          sku: product.sku,
          name: product.displayName,
          strength: product.strength,
          dosageForm: product.dosageForm,
          imageUrl: product.imageUrl,
          quantity: reqItem.quantity,
          unitPricePaise: product.sellingPricePaise,
          mrpPaise: product.mrpPaise,
          gstPercent: product.gstPercent,
          lineTotalPaise,
          prescriptionRequired: product.prescriptionRequired,
          batchId: selectedBatch.id,
          batchNumber: selectedBatch.batchNumber,
        });
      }

      // Prescription enforcement for Schedule H / Rx products
      let prescriptionStatus: Order["prescriptionStatus"] = "not_required";
      const resolvedRxId: string | null = input.prescriptionId ?? null;
      if (prescriptionRequired) {
        if (!resolvedRxId) {
          throw new HttpError(
            400,
            "PRESCRIPTION_REQUIRED",
            "This order contains prescription-only medicine. Please attach a valid digital or uploaded prescription."
          );
        }
        const rx = await repos.prescriptions.findById(resolvedRxId);
        if (!rx || rx.patientId !== input.user.id) {
          throw new HttpError(400, "INVALID_PRESCRIPTION", "Attached prescription not found for your account");
        }
        prescriptionStatus = rx.status === "approved" ? "approved" : "pending_review";
      }

      // Server-side coupon calculation
      let discountPaise = 0;
      let appliedCoupon: string | null = null;
      const couponNorm = input.couponCode?.trim().toUpperCase();
      if (couponNorm && settings) {
        const coupon = settings.coupons.find(
          (c) => c.active && c.code.toUpperCase() === couponNorm
        );
        if (coupon && subtotalPaise >= coupon.minOrderPaise) {
          discountPaise = Math.min(
            Math.round((subtotalPaise * coupon.discountPercent) / 100),
            coupon.maxDiscountPaise
          );
          appliedCoupon = coupon.code;
        }
      }

      const deliveryThreshold = settings?.freeDeliveryThresholdPaise ?? 49900;
      const deliveryFeePaise =
        subtotalPaise - discountPaise >= deliveryThreshold
          ? 0
          : settings?.deliveryFeePaise ?? 4900;
      const totalPaise = Math.max(0, subtotalPaise - discountPaise + taxPaise + deliveryFeePaise);

      const suffix = crypto.randomBytes(2).toString("hex").toUpperCase();
      const orderNumber = `MC-ORD-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}${suffix}`;
      const invoiceNumber = `INV-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}${suffix}`;

      const initialStatus: OrderStatus =
        prescriptionRequired && prescriptionStatus !== "approved"
          ? "awaiting_rx_review"
          : "confirmed";

      const order = await repos.orders.create({
        orderNumber,
        idempotencyKey: input.idempotencyKey ?? null,
        userId: input.user.id,
        userRole: input.user.primaryRole,
        items: orderItems,
        addressSnapshot: {
          label: address.label,
          recipientName: address.recipientName,
          phone: address.phone,
          line1: address.line1,
          line2: address.line2,
          city: address.city,
          state: address.state,
          pincode: address.pincode,
        },
        subtotalPaise,
        discountPaise,
        taxPaise,
        deliveryFeePaise,
        totalPaise,
        couponCode: appliedCoupon,
        prescriptionRequired,
        prescriptionId: resolvedRxId,
        prescriptionStatus,
        status: initialStatus,
        paymentStatus: input.paymentMethod === "demo_cod" ? "pending" : "paid_demo",
        statusHistory: [
          {
            status: initialStatus,
            note:
              initialStatus === "awaiting_rx_review"
                ? "Order placed and awaiting pharmacist prescription review (Academic Demo)"
                : "Order confirmed (Academic Demo Payment)",
            timestamp: new Date().toISOString(),
            actorId: input.user.id,
          },
        ],
        invoiceNumber,
        isDemoOrder: true,
      });

      const payment = await repos.payments.create({
        orderId: order.id,
        orderNumber: order.orderNumber,
        userId: input.user.id,
        amountPaise: totalPaise,
        currency: "INR",
        method: input.paymentMethod,
        status: input.paymentMethod === "demo_cod" ? "initiated" : "succeeded_demo",
        referenceCode: `DEMO-${input.paymentMethod.toUpperCase().replace("DEMO_", "")}-${Date.now().toString().slice(-6)}`,
        idempotencyKey: input.idempotencyKey ?? null,
        notes: "Simulated demonstration payment. No real funds were collected.",
      });

      const updatedOrder = await repos.orders.update(order.id, { paymentId: payment.id });

      // Clear cart if checkout came from cart
      if (cart) {
        await repos.carts.update(cart.id, { items: [], couponCode: null, prescriptionId: null });
      }

      return { order: updatedOrder, payment };
    }
  );

  await pushNotification({
    userId: input.user.id,
    type: "order",
    title: `Order ${txResult.order.orderNumber} Placed`,
    message:
      txResult.order.status === "awaiting_rx_review"
        ? "Your prescription is queued for pharmacist verification before dispatch."
        : "Your demonstration order is confirmed and stock has been reserved.",
    link: input.user.roles.includes("patient") ? "/patient" : "/customer",
  });

  if (txResult.order.prescriptionRequired) {
    await notifyRoles(["pharmacist"], {
      type: "prescription",
      title: `Rx Verification Needed: ${txResult.order.orderNumber}`,
      message: "An order containing prescription medicines is waiting in the review studio.",
      link: "/pharmacist",
      priority: "high",
    });
  }

  await logAuditEvent({
    actorId: input.user.id,
    actorName: input.user.fullName,
    actorRole: input.user.primaryRole,
    action: "order.create",
    resourceType: "order",
    resourceId: txResult.order.id,
    outcome: "success",
    details: {
      orderNumber: txResult.order.orderNumber,
      totalPaise: txResult.order.totalPaise,
      prescriptionRequired: txResult.order.prescriptionRequired,
    },
  });

  return txResult;
}

export async function deductOrderStockOnFulfil(
  orderId: string,
  actorId: string
): Promise<Order> {
  return runInTransaction(
    ["medicine_products", "inventory_batches", "stock_movements", "orders"],
    async () => {
      const order = await repos.orders.findById(orderId);
      if (!order) throw new HttpError(404, "NOT_FOUND", "Order not found");
      if (order.prescriptionRequired && order.prescriptionStatus !== "approved") {
        throw new HttpError(
          409,
          "RX_NOT_APPROVED",
          "Cannot fulfil prescription order before pharmacist approval"
        );
      }

      for (const item of order.items) {
        const product = await repos.medicineProducts.findById(item.productId);
        if (!product) continue;
        const newStock = Math.max(0, product.stockQuantity - item.quantity);
        const newReserved = Math.max(0, product.reservedQuantity - item.quantity);
        await repos.medicineProducts.update(product.id, {
          stockQuantity: newStock,
          reservedQuantity: newReserved,
        });
        if (item.batchId) {
          const batch = await repos.inventoryBatches.findById(item.batchId);
          if (batch) {
            const avail = Math.max(0, batch.quantityAvailable - item.quantity);
            await repos.inventoryBatches.update(batch.id, {
              quantityAvailable: avail,
              quantityReserved: Math.max(0, batch.quantityReserved - item.quantity),
              status: avail === 0 ? "depleted" : batch.status,
            });
          }
        }
        await repos.stockMovements.create({
          productId: product.id,
          batchId: item.batchId ?? null,
          type: "order_deduct",
          quantityDelta: -item.quantity,
          previousQuantity: product.stockQuantity,
          newQuantity: newStock,
          reason: `Fulfilled order ${order.orderNumber}`,
          referenceType: "order",
          referenceId: order.id,
          performedBy: actorId,
        });
      }

      return repos.orders.update(order.id, {
        status: "packing",
        statusHistory: [
          ...order.statusHistory,
          {
            status: "packing",
            note: "Stock deducted transactionally and order moved to packing",
            timestamp: new Date().toISOString(),
            actorId,
          },
        ],
      });
    }
  );
}

export async function cancelOrderAndReleaseStock(
  orderId: string,
  actorId: string,
  reason: string
): Promise<Order> {
  return runInTransaction(
    ["medicine_products", "inventory_batches", "stock_movements", "orders"],
    async () => {
      const order = await repos.orders.findById(orderId);
      if (!order) throw new HttpError(404, "NOT_FOUND", "Order not found");
      if (["delivered", "cancelled", "refunded"].includes(order.status)) {
        throw new HttpError(409, "INVALID_TRANSITION", `Cannot cancel order in status "${order.status}"`);
      }

      for (const item of order.items) {
        const product = await repos.medicineProducts.findById(item.productId);
        if (!product) continue;
        const releaseQty = Math.min(product.reservedQuantity, item.quantity);
        if (releaseQty > 0) {
          await repos.medicineProducts.update(product.id, {
            reservedQuantity: product.reservedQuantity - releaseQty,
          });
          if (item.batchId) {
            const batch = await repos.inventoryBatches.findById(item.batchId);
            if (batch) {
              await repos.inventoryBatches.update(batch.id, {
                quantityReserved: Math.max(0, batch.quantityReserved - releaseQty),
              });
            }
          }
          await repos.stockMovements.create({
            productId: product.id,
            batchId: item.batchId ?? null,
            type: "order_release",
            quantityDelta: releaseQty,
            previousQuantity: product.stockQuantity - product.reservedQuantity,
            newQuantity: product.stockQuantity - product.reservedQuantity + releaseQty,
            reason: `Released stock from cancelled order ${order.orderNumber}: ${reason}`,
            referenceType: "order",
            referenceId: order.id,
            performedBy: actorId,
          });
        }
      }

      return repos.orders.update(order.id, {
        status: "cancelled",
        cancellationReason: reason,
        statusHistory: [
          ...order.statusHistory,
          {
            status: "cancelled",
            note: `Cancelled: ${reason}`,
            timestamp: new Date().toISOString(),
            actorId,
          },
        ],
      });
    }
  );
}
