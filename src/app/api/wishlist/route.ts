import { NextRequest } from "next/server";
import { z } from "zod";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { handleApiError, ok, parseJsonBody, requireAuth } from "@/server/services/http";

export async function GET(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { user } = await requireAuth(req);
    const wl = await repos.wishlists.findOne((w) => w.userId === user.id);
    const ids = wl?.productIds ?? [];
    const products = [];
    for (const id of ids) {
      const p = await repos.medicineProducts.findById(id);
      if (p) products.push(p);
    }
    return ok({ productIds: ids, products });
  } catch (err) {
    return handleApiError(err);
  }
}

const toggleSchema = z.object({ productId: z.string().min(1) });

export async function POST(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { user } = await requireAuth(req);
    const { productId } = await parseJsonBody(req, toggleSchema);
    let wl = await repos.wishlists.findOne((w) => w.userId === user.id);
    if (!wl) {
      wl = await repos.wishlists.create({ userId: user.id, productIds: [productId] });
      return ok({ saved: true, productIds: wl.productIds });
    }
    const exists = wl.productIds.includes(productId);
    const next = exists
      ? wl.productIds.filter((id) => id !== productId)
      : [...wl.productIds, productId];
    await repos.wishlists.update(wl.id, { productIds: next });
    return ok({ saved: !exists, productIds: next });
  } catch (err) {
    return handleApiError(err);
  }
}
