import { NextRequest } from "next/server";
import { z } from "zod";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { encryptSecret } from "@/server/security/crypto";
import { handleApiError, HttpError, ok, parseJsonBody, requireRole } from "@/server/services/http";
import { logAuditEvent } from "@/server/services/audit";

const patchSettingsSchema = z.object({
  maintenanceMode: z.boolean().optional(),
  enableExternalProviders: z.boolean().optional(),
  allowPublicRegistration: z.boolean().optional(),
  featureFlags: z
    .object({
      mediscanEnabled: z.boolean(),
      assistantEnabled: z.boolean(),
      prescriptionUploadEnabled: z.boolean(),
      demoOnlineConsultationsEnabled: z.boolean(),
      medicineComparisonEnabled: z.boolean(),
      autoImageRetrievalEnabled: z.boolean(),
    })
    .optional(),
  integrationUpdate: z
    .object({
      id: z.string(),
      enabled: z.boolean().optional(),
      priority: z.number().int().min(1).max(20).optional(),
      modelName: z.string().max(80).optional(),
      apiKey: z.string().max(240).optional(),
      clearSecret: z.boolean().optional(),
    })
    .optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { user } = await requireRole(req, ["super_admin"]);
    const body = await parseJsonBody(req, patchSettingsSchema);

    const current = await repos.settings.findOne((s) => s.key === "global");
    if (!current) throw new HttpError(404, "SETTINGS_MISSING", "Application settings not initialized");

    const nextIntegrations = [...current.integrations];
    if (body.integrationUpdate) {
      const idx = nextIntegrations.findIndex((i) => i.id === body.integrationUpdate!.id);
      if (idx >= 0) {
        const existing = nextIntegrations[idx]!;
        nextIntegrations[idx] = {
          ...existing,
          ...(body.integrationUpdate.enabled !== undefined ? { enabled: body.integrationUpdate.enabled } : {}),
          ...(body.integrationUpdate.priority !== undefined ? { priority: body.integrationUpdate.priority } : {}),
          ...(body.integrationUpdate.modelName ? { modelName: body.integrationUpdate.modelName } : {}),
          ...(body.integrationUpdate.apiKey
            ? {
                encryptedSecret: encryptSecret(body.integrationUpdate.apiKey.trim()),
                hasSecret: true,
              }
            : {}),
          ...(body.integrationUpdate.clearSecret
            ? { encryptedSecret: null, hasSecret: false }
            : {}),
        };
      }
    }

    const updated = await repos.settings.update(current.id, {
      ...(body.maintenanceMode !== undefined ? { maintenanceMode: body.maintenanceMode } : {}),
      ...(body.enableExternalProviders !== undefined
        ? { enableExternalProviders: body.enableExternalProviders }
        : {}),
      ...(body.allowPublicRegistration !== undefined
        ? { allowPublicRegistration: body.allowPublicRegistration }
        : {}),
      ...(body.featureFlags ? { featureFlags: body.featureFlags } : {}),
      integrations: nextIntegrations,
    });

    await logAuditEvent({
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.primaryRole,
      action: "settings.update",
      resourceType: "application_settings",
      resourceId: updated.id,
      outcome: "success",
      details: {
        maintenanceMode: updated.maintenanceMode,
        integrationUpdated: body.integrationUpdate?.id ?? null,
      },
    });

    return ok({
      ...updated,
      integrations: updated.integrations.map(({ encryptedSecret: _s, ...rest }) => {
        void _s;
        return rest;
      }),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
