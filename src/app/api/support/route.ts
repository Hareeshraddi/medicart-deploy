import { NextRequest } from "next/server";
import { z } from "zod";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { hasRole } from "@/server/security/session";
import { handleApiError, ok, parseJsonBody, requireAuth } from "@/server/services/http";
import { notifyRoles } from "@/server/services/audit";

export async function GET(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { user } = await requireAuth(req);
    const isAdmin = hasRole(user, ["admin", "super_admin"]);
    const tickets = await repos.supportTickets.findAll({
      filter: isAdmin ? undefined : (t) => t.userId === user.id,
      sortBy: "createdAt",
      sortOrder: "desc",
    });
    return ok(tickets);
  } catch (err) {
    return handleApiError(err);
  }
}

const ticketSchema = z.object({
  subject: z.string().min(3).max(160),
  category: z.enum(["order", "prescription", "medicine_request", "appointment", "technical", "other"]),
  message: z.string().min(5).max(2000),
});

export async function POST(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { user } = await requireAuth(req);
    const body = await parseJsonBody(req, ticketSchema);
    const ticket = await repos.supportTickets.create({
      ticketNumber: `SUP-${Date.now().toString().slice(-6)}`,
      userId: user.id,
      userName: user.fullName,
      userRole: user.primaryRole,
      subject: body.subject.trim(),
      category: body.category,
      message: body.message.trim(),
      status: "open",
      priority: body.category === "prescription" ? "high" : "normal",
      responses: [],
    });

    await notifyRoles(["admin"], {
      type: body.category === "medicine_request" ? "availability" : "system",
      title: `New Ticket: ${ticket.ticketNumber}`,
      message: `${user.fullName} — ${ticket.subject}`,
      link: "/admin",
    });

    return ok(ticket, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
