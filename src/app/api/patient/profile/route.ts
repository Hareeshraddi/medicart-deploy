import { NextRequest } from "next/server";
import { z } from "zod";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { handleApiError, ok, parseJsonBody, requireAuth } from "@/server/services/http";

export async function GET(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { user } = await requireAuth(req);
    let profile = await repos.patients.findOne((p) => p.userId === user.id);
    if (!profile) {
      profile = await repos.patients.create({
        userId: user.id,
        allergies: [],
        chronicConditions: [],
        currentMedications: [],
        emergencyContacts: [],
        consentSettings: {
          shareRecordsWithAssignedDoctors: true,
          shareWithPharmacyForFulfilment: true,
          allowExternalAiExtraction: false,
          updatedAt: new Date().toISOString(),
        },
      });
    }
    return ok(profile);
  } catch (err) {
    return handleApiError(err);
  }
}

const patchSchema = z.object({
  bloodGroup: z.string().max(10).optional().nullable(),
  heightCm: z.coerce.number().min(30).max(250).optional().nullable(),
  weightKg: z.coerce.number().min(1).max(350).optional().nullable(),
  allergies: z
    .array(
      z.object({
        substance: z.string().min(1),
        severity: z.enum(["mild", "moderate", "severe"]),
        reaction: z.string().default(""),
        recordedAt: z.string(),
      })
    )
    .optional(),
  currentMedications: z
    .array(
      z.object({
        medicineName: z.string().min(1),
        referenceId: z.string().optional().nullable(),
        dosage: z.string().min(1),
        frequency: z.string().min(1),
        reminderTimes: z.array(z.string()),
        active: z.boolean(),
        source: z.enum(["clinician", "patient"]),
        notes: z.string().optional(),
      })
    )
    .optional(),
  emergencyContacts: z
    .array(
      z.object({
        name: z.string().min(1),
        relationship: z.string().min(1),
        phone: z.string().min(8),
      })
    )
    .optional(),
  consentSettings: z
    .object({
      shareRecordsWithAssignedDoctors: z.boolean(),
      shareWithPharmacyForFulfilment: z.boolean(),
      allowExternalAiExtraction: z.boolean(),
    })
    .optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { user } = await requireAuth(req);
    const body = await parseJsonBody(req, patchSchema);
    let profile = await repos.patients.findOne((p) => p.userId === user.id);
    if (!profile) {
      profile = await repos.patients.create({
        userId: user.id,
        allergies: [],
        chronicConditions: [],
        currentMedications: [],
        emergencyContacts: [],
        consentSettings: {
          shareRecordsWithAssignedDoctors: true,
          shareWithPharmacyForFulfilment: true,
          allowExternalAiExtraction: false,
          updatedAt: new Date().toISOString(),
        },
      });
    }

    const updated = await repos.patients.update(profile.id, {
      ...(body.bloodGroup !== undefined ? { bloodGroup: body.bloodGroup } : {}),
      ...(body.heightCm !== undefined ? { heightCm: body.heightCm } : {}),
      ...(body.weightKg !== undefined ? { weightKg: body.weightKg } : {}),
      ...(body.allergies ? { allergies: body.allergies } : {}),
      ...(body.currentMedications ? { currentMedications: body.currentMedications } : {}),
      ...(body.emergencyContacts ? { emergencyContacts: body.emergencyContacts } : {}),
      ...(body.consentSettings
        ? {
            consentSettings: {
              ...body.consentSettings,
              updatedAt: new Date().toISOString(),
            },
          }
        : {}),
    });
    return ok(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
