import type { AuditEvent, Notification, RoleSlug } from "@/types/domain";
import { repos } from "@/server/repositories";
import { redactSensitive } from "@/server/security/crypto";

export async function logAuditEvent(params: {
  actorId?: string | null;
  actorName?: string | null;
  actorRole?: RoleSlug | "system" | "anonymous";
  action: string;
  resourceType: string;
  resourceId?: string | null;
  outcome: AuditEvent["outcome"];
  ipAddress?: string;
  details?: Record<string, unknown>;
}): Promise<AuditEvent> {
  return repos.auditEvents.create({
    actorId: params.actorId ?? null,
    actorName: params.actorName ?? null,
    actorRole: params.actorRole ?? "system",
    action: params.action,
    resourceType: params.resourceType,
    resourceId: params.resourceId ?? null,
    outcome: params.outcome,
    ipAddress: params.ipAddress,
    details: redactSensitive(params.details ?? {}),
  });
}

export async function pushNotification(params: {
  userId: string;
  type: Notification["type"];
  title: string;
  message: string;
  link?: string | null;
  priority?: Notification["priority"];
}): Promise<Notification> {
  return repos.notifications.create({
    userId: params.userId,
    type: params.type,
    title: params.title,
    message: params.message,
    link: params.link ?? null,
    read: false,
    readAt: null,
    priority: params.priority ?? "normal",
  });
}

export async function notifyRoles(
  roles: RoleSlug[],
  params: Omit<Parameters<typeof pushNotification>[0], "userId">
): Promise<void> {
  const users = await repos.users.findAll({
    filter: (u) => u.status === "active" && u.roles.some((r) => roles.includes(r)),
  });
  for (const user of users) {
    await pushNotification({ ...params, userId: user.id }).catch(() => {});
  }
}
