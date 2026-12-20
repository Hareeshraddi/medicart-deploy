import { NextRequest } from "next/server";
import { z } from "zod";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { handleApiError, ok, parseJsonBody, requireAuth } from "@/server/services/http";

export async function GET(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { user } = await requireAuth(req);
    const addresses = await repos.addresses.findAll({
      filter: (a) => a.userId === user.id,
      sortBy: "createdAt",
      sortOrder: "desc",
    });
    return ok(addresses);
  } catch (err) {
    return handleApiError(err);
  }
}

const addressSchema = z.object({
  label: z.string().min(1).max(40),
  recipientName: z.string().min(2).max(100),
  phone: z.string().min(8).max(20),
  line1: z.string().min(4).max(160),
  line2: z.string().max(160).optional(),
  city: z.string().min(2).max(80),
  state: z.string().min(2).max(80),
  pincode: z.string().regex(/^\d{6}$/, "Enter a valid 6-digit Indian pincode"),
  isDefault: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { user } = await requireAuth(req);
    const body = await parseJsonBody(req, addressSchema);
    const existing = await repos.addresses.findAll({ filter: (a) => a.userId === user.id });
    const makeDefault = body.isDefault || existing.length === 0;
    if (makeDefault) {
      for (const a of existing) {
        if (a.isDefault) await repos.addresses.update(a.id, { isDefault: false });
      }
    }
    const created = await repos.addresses.create({
      userId: user.id,
      label: body.label.trim(),
      recipientName: body.recipientName.trim(),
      phone: body.phone.trim(),
      line1: body.line1.trim(),
      line2: body.line2?.trim(),
      city: body.city.trim(),
      state: body.state.trim(),
      pincode: body.pincode.trim(),
      isDefault: makeDefault,
    });
    return ok(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
