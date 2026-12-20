import { NextRequest } from "next/server";
import { z } from "zod";
import { ROLE_META } from "@/lib/constants";
import type { RoleSlug } from "@/types/domain";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import { hashPassword } from "@/server/security/crypto";
import { checkRateLimit } from "@/server/security/rate-limit";
import {
  attachSessionCookie,
  createSession,
  getClientIp,
  toPublicUser,
} from "@/server/security/session";
import { handleApiError, HttpError, ok, parseJsonBody } from "@/server/services/http";
import { logAuditEvent, notifyRoles, pushNotification } from "@/server/services/audit";

const signUpSchema = z.object({
  fullName: z.string().min(2, "Full name is required").max(100),
  email: z.string().email("Valid email is required").max(140),
  mobile: z.string().min(8, "Valid mobile number is required").max(20),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Z]/, "Password needs an uppercase letter")
    .regex(/[a-z]/, "Password needs a lowercase letter")
    .regex(/\d/, "Password needs a number"),
  role: z.enum(["customer", "patient", "doctor", "pharmacist"]),
  dualCustomerPatient: z.boolean().optional(),
  // Optional Doctor fields
  qualification: z.string().max(120).optional(),
  specialization: z.string().max(120).optional(),
  experienceYears: z.coerce.number().min(0).max(70).optional(),
  registrationNumber: z.string().max(80).optional(),
  medicalCouncil: z.string().max(120).optional(),
  hospitalOrClinic: z.string().max(160).optional(),
  city: z.string().max(80).optional(),
  consultationFeeRupees: z.coerce.number().min(0).max(50000).optional(),
  biography: z.string().max(1000).optional(),
  // Optional Pharmacist council
  registrationCouncil: z.string().max(120).optional(),
});

export async function POST(req: NextRequest) {
  try {
    await ensureBootstrapped();
    const ip = getClientIp(req);
    const limit = checkRateLimit(`signup:${ip}`, 15, 60_000);
    if (!limit.allowed) {
      throw new HttpError(429, "RATE_LIMITED", "Too many registration attempts. Please wait a minute.");
    }

    const body = await parseJsonBody(req, signUpSchema);
    const emailNorm = body.email.trim().toLowerCase();

    const settings = await repos.settings.findOne((s) => s.key === "global");
    if (settings && !settings.allowPublicRegistration) {
      throw new HttpError(403, "REGISTRATION_CLOSED", "Public registration is temporarily disabled.");
    }

    const existing = await repos.users.findOne((u) => u.email.toLowerCase() === emailNorm);
    if (existing) {
      throw new HttpError(409, "EMAIL_EXISTS", "An account with this email already exists.");
    }

    // Enforce safe role assignment — NEVER allow admin or super_admin via public signup
    const roles: RoleSlug[] =
      body.role === "patient" && (body.dualCustomerPatient ?? true)
        ? ["patient", "customer"]
        : body.role === "customer" && body.dualCustomerPatient
          ? ["customer", "patient"]
          : [body.role];

    const user = await repos.users.create({
      email: emailNorm,
      mobile: body.mobile.trim(),
      fullName: body.fullName.trim(),
      passwordHash: hashPassword(body.password),
      roles,
      primaryRole: body.role,
      status: "active",
      emailVerified: false, // Honest: external email provider not configured by default
      mobileVerified: false,
      failedLoginAttempts: 0,
      isDemoAccount: false,
    });

    if (roles.includes("customer")) {
      await repos.customers.create({
        userId: user.id,
        savedSearches: [],
        recentlyViewedProductIds: [],
        marketingOptIn: false,
      });
    }

    if (roles.includes("patient")) {
      await repos.patients.create({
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

    if (body.role === "doctor") {
      await repos.doctors.create({
        userId: user.id,
        fullName: user.fullName,
        qualification: body.qualification?.trim() || "MBBS",
        specialization: body.specialization?.trim() || "General Medicine",
        experienceYears: body.experienceYears ?? 0,
        registrationNumber: body.registrationNumber?.trim() || "PENDING-REVIEW",
        medicalCouncil: body.medicalCouncil?.trim() || "National Medical Commission (NMC)",
        hospitalOrClinic: body.hospitalOrClinic?.trim() || "Independent Practice",
        city: body.city?.trim() || "Bengaluru",
        consultationFeePaise: Math.round((body.consultationFeeRupees ?? 500) * 100),
        languages: ["English"],
        biography: body.biography?.trim() || "",
        supportingDocumentIds: [],
        verificationStatus: "pending",
        availability: [1, 2, 3, 4, 5].map((dayOfWeek) => ({
          dayOfWeek,
          startTime: "10:00",
          endTime: "17:00",
          breakStart: "13:00",
          breakEnd: "14:00",
          slotDurationMinutes: 30,
        })),
        leaveDates: [],
        favoriteReferenceIds: [],
        acceptingAppointments: false,
      });
      await notifyRoles(["admin"], {
        type: "approval",
        title: "New Doctor Registration Pending",
        message: `${user.fullName} (${body.specialization || "General Medicine"}) requested verification.`,
        link: "/admin",
        priority: "high",
      });
    }

    if (body.role === "pharmacist") {
      await repos.pharmacists.create({
        userId: user.id,
        fullName: user.fullName,
        qualification: body.qualification?.trim() || "B.Pharm",
        registrationNumber: body.registrationNumber?.trim() || "PENDING-REVIEW",
        registrationCouncil:
          body.registrationCouncil?.trim() || "Pharmacy Council of India (PCI)",
        experienceYears: body.experienceYears ?? 0,
        supportingDocumentIds: [],
        verificationStatus: "pending",
      });
      await notifyRoles(["admin"], {
        type: "approval",
        title: "New Pharmacist Registration Pending",
        message: `${user.fullName} submitted registration details for approval.`,
        link: "/admin",
        priority: "high",
      });
    }

    await pushNotification({
      userId: user.id,
      type: "auth",
      title: `Welcome to ${ROLE_META[body.role].brandTitle}`,
      message:
        body.role === "doctor" || body.role === "pharmacist"
          ? "Your account is active, and professional access awaits administrator approval."
          : "Your account has been created. Email/SMS verification is labeled as local demonstration mode.",
      link: ROLE_META[body.role].homeRoute,
    });

    const { rawToken } = await createSession({
      userId: user.id,
      rememberMe: false,
      userAgent: req.headers.get("user-agent") ?? undefined,
      ipAddress: ip,
    });

    await logAuditEvent({
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.primaryRole,
      action: "auth.signup",
      resourceType: "user",
      resourceId: user.id,
      outcome: "success",
      ipAddress: ip,
      details: { roles },
    });

    const res = ok(
      {
        user: toPublicUser(user),
        redirectTo: ROLE_META[body.role].homeRoute,
      },
      201
    );
    attachSessionCookie(res, rawToken, false);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
