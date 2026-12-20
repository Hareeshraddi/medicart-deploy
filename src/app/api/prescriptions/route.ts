import { NextRequest } from "next/server";
import crypto from "crypto";
import { z } from "zod";
import { getTodayIST } from "@/lib/utils";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { hasRole } from "@/server/security/session";
import {
  handleApiError,
  HttpError,
  ok,
  parseJsonBody,
  requireAuth,
} from "@/server/services/http";
import { logAuditEvent, notifyRoles, pushNotification } from "@/server/services/audit";

export async function GET(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { user } = await requireAuth(req);
    const isPharmacist = hasRole(user, ["pharmacist"]);
    const isDoctor = hasRole(user, ["doctor"]);
    const isAdmin = hasRole(user, ["admin"]);

    const list = await repos.prescriptions.findAll({
      filter: (rx) => {
        if (isPharmacist || isAdmin) return true;
        if (isDoctor && rx.doctorId === user.id) return true;
        return rx.patientId === user.id;
      },
      sortBy: "createdAt",
      sortOrder: "desc",
    });
    return ok(list);
  } catch (err) {
    return handleApiError(err);
  }
}

const createDigitalRxSchema = z.object({
  source: z.literal("digital"),
  appointmentId: z.string().optional().nullable(),
  consultationId: z.string().optional().nullable(),
  patientId: z.string().min(1),
  medicines: z
    .array(
      z.object({
        referenceId: z.string().optional().nullable(),
        medicineName: z.string().min(1),
        saltComposition: z.string().default("Verify label"),
        strength: z.string().default(""),
        dosageForm: z.string().default("Tablet"),
        manufacturer: z.string().optional(),
        imageUrl: z.string().optional().nullable(),
        dosage: z.string().min(1, "Dosage required"),
        frequency: z.string().min(1, "Frequency required"),
        duration: z.string().min(1, "Duration required"),
        instructions: z.string().default(""),
        quantity: z.number().int().min(1).max(30).optional(),
      })
    )
    .min(1, "Add at least one medicine"),
  generalAdvice: z.string().max(1000).optional(),
  followUpDate: z.string().optional().nullable(),
});

const createUploadedRxSchema = z.object({
  source: z.literal("uploaded"),
  doctorName: z.string().min(2).max(120).default("External Clinician"),
  documentStoragePath: z.string().min(1),
  originalFileName: z.string().min(1),
  mimeType: z.string().min(1),
  extractedData: z.record(z.unknown()).optional().nullable(),
});

const createRxSchema = z.discriminatedUnion("source", [
  createDigitalRxSchema,
  createUploadedRxSchema,
]);

export async function POST(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const { user } = await requireAuth(req);
    const body = await parseJsonBody(req, createRxSchema);
    const today = getTodayIST();
    const validUntil = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    const code = `RX-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}${crypto
      .randomBytes(1)
      .toString("hex")
      .toUpperCase()}`;

    if (body.source === "digital") {
      if (!hasRole(user, ["doctor"])) {
        throw new HttpError(403, "FORBIDDEN", "Only approved doctors may issue digital prescriptions");
      }
      const docProfile = await repos.doctors.findOne((d) => d.userId === user.id);
      if (!docProfile || docProfile.verificationStatus !== "approved") {
        throw new HttpError(403, "APPROVAL_REQUIRED", "Doctor approval required before issuing prescriptions");
      }
      const patient = await repos.users.findById(body.patientId);
      if (!patient) throw new HttpError(404, "PATIENT_NOT_FOUND", "Selected patient not found");

      const hash = crypto
        .createHash("sha256")
        .update(`${code}:${patient.id}:${user.id}:${JSON.stringify(body.medicines)}`)
        .digest("hex")
        .slice(0, 16)
        .toUpperCase();

      const rx = await repos.prescriptions.create({
        prescriptionCode: code,
        source: "digital",
        appointmentId: body.appointmentId ?? null,
        consultationId: body.consultationId ?? null,
        doctorId: user.id,
        doctorName: docProfile.fullName,
        doctorRegistrationNumber: docProfile.registrationNumber,
        patientId: patient.id,
        patientName: patient.fullName,
        issuedDate: today,
        validUntil,
        status: "issued",
        medicines: body.medicines,
        generalAdvice: body.generalAdvice,
        followUpDate: body.followUpDate ?? null,
        verificationHash: hash,
        locked: true,
      });

      await pushNotification({
        userId: patient.id,
        type: "prescription",
        title: `New Digital Prescription (${rx.prescriptionCode})`,
        message: `${docProfile.fullName} issued a prescription with ${rx.medicines.length} medicine(s).`,
        link: "/patient",
        priority: "high",
      });
      await notifyRoles(["pharmacist"], {
        type: "prescription",
        title: `New Digital Rx: ${rx.prescriptionCode}`,
        message: `Issued for ${patient.fullName} by ${docProfile.fullName}.`,
        link: "/pharmacist",
      });
      await logAuditEvent({
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.primaryRole,
        action: "prescription.issue",
        resourceType: "prescription",
        resourceId: rx.id,
        outcome: "success",
        details: { code: rx.prescriptionCode, patientId: patient.id, count: rx.medicines.length },
      });
      return ok(rx, 201);
    }

    // Uploaded external prescription by patient or customer
    const hash = crypto
      .createHash("sha256")
      .update(`${code}:${user.id}:${body.documentStoragePath}`)
      .digest("hex")
      .slice(0, 16)
      .toUpperCase();

    const rx = await repos.prescriptions.create({
      prescriptionCode: code,
      source: "uploaded",
      doctorId: null,
      doctorName: body.doctorName,
      patientId: user.id,
      patientName: user.fullName,
      issuedDate: today,
      validUntil,
      status: "pending_review",
      medicines: [],
      documentStoragePath: body.documentStoragePath,
      originalFileName: body.originalFileName,
      mimeType: body.mimeType,
      extractedData: body.extractedData ?? null,
      verificationHash: hash,
      locked: true,
    });

    await notifyRoles(["pharmacist"], {
      type: "prescription",
      title: `Uploaded Rx Awaiting Review (${rx.prescriptionCode})`,
      message: `${user.fullName} uploaded a prescription for verification.`,
      link: "/pharmacist",
      priority: "high",
    });

    return ok(rx, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
