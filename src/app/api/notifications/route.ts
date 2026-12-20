import { NextRequest } from "next/server";
import { z } from "zod";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { handleApiError, ok, parseJsonBody, requireAuth } from "@/server/services/http";

export async function GET(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { user } = await requireAuth(req);
    const items = await repos.notifications.findAll({
      filter: (n) => n.userId === user.id,
      sortBy: "createdAt",
      sortOrder: "desc",
    });
    return ok({
      notifications: items.slice(0, 60),
      unreadCount: items.filter((n) => !n.read).length,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const markSchema = z.object({
  id: z.string().optional(),
  markAll: z.boolean().optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { user } = await requireAuth(req);
    const body = await parseJsonBody(req, markSchema);
    const now = new Date().toISOString();

    if (body.markAll) {
      const unread = await repos.notifications.findAll({
        filter: (n) => n.userId === user.id && !n.read,
      });
      for (const n of unread) {
        await repos.notifications.update(n.id, { read: true, readAt: now });
      }
      return ok({ updated: unread.length });
    }

    if (body.id) {
      const item = await repos.notifications.findById(body.id);
      if (item && item.userId === user.id) {
        await repos.notifications.update(item.id, { read: true, readAt: now });
      }
    }
    return ok({ updated: 1 });
  } catch (err) {
    return handleApiError(err);
  }
}
