import { NextRequest, NextResponse } from "next/server";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { generateInvoicePdf } from "@/server/services/pdf";
import { hasRole } from "@/server/security/session";
import { handleApiError, HttpError, requireAuth } from "@/server/services/http";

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
      throw new HttpError(403, "FORBIDDEN", "Not authorized to download this invoice");
    }

    const pdfBytes = await generateInvoicePdf(order);
    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${order.invoiceNumber ?? order.orderNumber}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
