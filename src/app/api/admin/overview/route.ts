import { NextRequest } from "next/server";
import { getTodayIST } from "@/lib/utils";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { handleApiError, ok, requireRole } from "@/server/services/http";

export async function GET(req: NextRequest) {
  try {
    await ensureBootstrapped();
    await requireRole(req, ["admin"]);

    const [
      products,
      references,
      batches,
      orders,
      appointments,
      doctors,
      pharmacists,
      tickets,
      importJobs,
      suppliers,
    ] = await Promise.all([
      repos.medicineProducts.findAll(),
      repos.medicineReferences.findAll(),
      repos.inventoryBatches.findAll(),
      repos.orders.findAll(),
      repos.appointments.findAll(),
      repos.doctors.findAll(),
      repos.pharmacists.findAll(),
      repos.supportTickets.findAll(),
      repos.importJobs.findAll({ sortBy: "createdAt", sortOrder: "desc" }),
      repos.suppliers.findAll(),
    ]);

    const today = getTodayIST();
    const soonDate = new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10);

    const validOrders = orders.filter((o) => !["cancelled", "refunded"].includes(o.status));
    const totalSalesPaise = validOrders.reduce((sum, o) => sum + o.totalPaise, 0);
    const lowStockProducts = products.filter(
      (p) => p.stockQuantity - p.reservedQuantity <= p.lowStockThreshold
    );
    const expiringBatches = batches.filter(
      (b) => b.quantityAvailable > 0 && b.expiryDate <= soonDate
    );
    const expiredBatches = batches.filter(
      (b) => b.quantityAvailable > 0 && b.expiryDate < today
    );
    const pendingDoctors = doctors.filter((d) =>
      ["pending", "under_review", "clarification_required"].includes(d.verificationStatus)
    );
    const pendingPharmacists = pharmacists.filter((p) =>
      ["pending", "under_review", "clarification_required"].includes(p.verificationStatus)
    );

    // Revenue by category computed from real stored orders
    const catTotals = new Map<string, number>();
    const prodById = new Map(products.map((p) => [p.id, p]));
    for (const order of validOrders) {
      for (const item of order.items) {
        const prod = prodById.get(item.productId);
        const slug = prod?.categorySlug ?? "other";
        catTotals.set(slug, (catTotals.get(slug) ?? 0) + item.lineTotalPaise);
      }
    }

    return ok({
      metrics: {
        totalSalesPaise,
        totalOrders: orders.length,
        publishedProducts: products.filter((p) => p.publicationStatus === "published").length,
        totalReferences: references.length,
        lowStockCount: lowStockProducts.length,
        expiringSoonCount: expiringBatches.length,
        expiredCount: expiredBatches.length,
        pendingApprovals: pendingDoctors.length + pendingPharmacists.length,
        totalAppointments: appointments.length,
        openTickets: tickets.filter((t) => t.status === "open" || t.status === "in_progress").length,
      },
      categoryRevenue: Array.from(catTotals.entries()).map(([category, paise]) => ({
        category,
        rupees: Math.round(paise / 100),
      })),
      lowStockProducts,
      expiringBatches,
      pendingDoctors,
      pendingPharmacists,
      recentOrders: orders.slice(0, 12),
      recentImports: importJobs.slice(0, 8),
      suppliers,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
