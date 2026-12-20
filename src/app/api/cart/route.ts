import { NextRequest } from "next/server";
import { z } from "zod";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { handleApiError, ok, parseJsonBody, requireAuth } from "@/server/services/http";

async function hydrateCart(userId: string) {
  let cart = await repos.carts.findOne((c) => c.userId === userId);
  if (!cart) {
    cart = await repos.carts.create({ userId, items: [], couponCode: null, prescriptionId: null });
  }
  const enriched = [];
  let subtotalPaise = 0;
  let taxPaise = 0;
  let prescriptionRequired = false;

  for (const item of cart.items) {
    const product = await repos.medicineProducts.findById(item.productId);
    if (!product || product.publicationStatus !== "published") continue;
    const lineTotal = product.sellingPricePaise * item.quantity;
    subtotalPaise += lineTotal;
    taxPaise += Math.round((lineTotal * product.gstPercent) / 100);
    if (product.prescriptionRequired) prescriptionRequired = true;
    enriched.push({
      productId: product.id,
      quantity: item.quantity,
      lineTotalPaise: lineTotal,
      product,
    });
  }

  return {
    cart,
    items: enriched,
    subtotalPaise,
    taxPaise,
    prescriptionRequired,
  };
}

export async function GET(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { user } = await requireAuth(req);
    return ok(await hydrateCart(user.id));
  } catch (err) {
    return handleApiError(err);
  }
}

const cartMutationSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().min(0).max(50),
});

export async function PUT(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { user } = await requireAuth(req);
    const { productId, quantity } = await parseJsonBody(req, cartMutationSchema);

    let cart = await repos.carts.findOne((c) => c.userId === user.id);
    if (!cart) {
      cart = await repos.carts.create({ userId: user.id, items: [] });
    }

    const items = [...cart.items];
    const idx = items.findIndex((i) => i.productId === productId);
    if (quantity <= 0) {
      if (idx >= 0) items.splice(idx, 1);
    } else {
      if (idx >= 0) {
        items[idx] = { ...items[idx]!, quantity };
      } else {
        items.push({ productId, quantity, addedAt: new Date().toISOString() });
      }
    }

    await repos.carts.update(cart.id, { items });
    return ok(await hydrateCart(user.id));
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { user } = await requireAuth(req);
    const cart = await repos.carts.findOne((c) => c.userId === user.id);
    if (cart) {
      await repos.carts.update(cart.id, { items: [], couponCode: null, prescriptionId: null });
    }
    return ok(await hydrateCart(user.id));
  } catch (err) {
    return handleApiError(err);
  }
}
