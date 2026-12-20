import type { RoleSlug } from "@/types/domain";

export const APP_NAME = "MEDICART";
export const APP_TAGLINE = "Intelligent Healthcare Commerce & Clinical Management";
export const DEFAULT_TIMEZONE = "Asia/Kolkata";
export const SESSION_COOKIE_NAME = "medicart_session";
export const SESSION_TTL_HOURS = 24;
export const SESSION_REMEMBER_DAYS = 14;

export const PUBLIC_REGISTRATION_ROLES: RoleSlug[] = [
  "customer",
  "patient",
  "doctor",
  "pharmacist",
];

export const ROLE_META: Record<
  RoleSlug,
  {
    label: string;
    brandTitle: string;
    homeRoute: string;
    description: string;
    permissions: string[];
  }
> = {
  customer: {
    label: "Customer",
    brandTitle: "MEDICART STORE",
    homeRoute: "/customer",
    description: "Consumer healthcare storefront, intelligent medicine search, orders, and MediScan.",
    permissions: [
      "medicines:read",
      "intelligence:query",
      "mediscan:use",
      "cart:manage",
      "orders:own",
      "prescriptions:upload_own",
      "support:own",
    ],
  },
  patient: {
    label: "Patient",
    brandTitle: "MEDICART CARE",
    homeRoute: "/patient",
    description: "Timeline-first personal healthcare companion, appointments, prescriptions, and cabinet.",
    permissions: [
      "medicines:read",
      "intelligence:query",
      "mediscan:use",
      "appointments:own",
      "prescriptions:own",
      "records:own",
      "cart:manage",
      "orders:own",
      "reminders:own",
      "consent:own",
      "support:own",
    ],
  },
  doctor: {
    label: "Doctor",
    brandTitle: "MEDICART CLINICAL",
    homeRoute: "/doctor",
    description: "Multi-panel clinical consultation workspace and digital prescription editor.",
    permissions: [
      "medicines:read",
      "intelligence:query",
      "mediscan:use",
      "appointments:doctor",
      "consultations:manage",
      "prescriptions:issue",
      "patients:assigned_read",
      "availability:manage",
      "analytics:doctor",
    ],
  },
  pharmacist: {
    label: "Pharmacist",
    brandTitle: "MEDICART PHARMACY",
    homeRoute: "/pharmacist",
    description: "Document-first prescription review studio, batch verification, and fulfilment.",
    permissions: [
      "medicines:read",
      "intelligence:query",
      "mediscan:use",
      "prescriptions:review",
      "orders:fulfil",
      "inventory:read",
      "inventory:adjust_with_confirm",
      "catalogue:request",
      "analytics:pharmacist",
    ],
  },
  admin: {
    label: "Administrator",
    brandTitle: "MEDICART OPERATIONS",
    homeRoute: "/admin",
    description: "Enterprise catalogue, automated importer, inventory, orders, and professional approvals.",
    permissions: [
      "medicines:read",
      "medicines:manage",
      "intelligence:query",
      "intelligence:import",
      "mediscan:use",
      "inventory:manage",
      "orders:manage",
      "users:read",
      "professionals:approve",
      "appointments:monitor",
      "support:manage",
      "reports:read",
      "analytics:admin",
    ],
  },
  super_admin: {
    label: "Super Administrator",
    brandTitle: "MEDICART CONTROL",
    homeRoute: "/super-admin",
    description: "Technical control plane for IAM, security, audit logs, providers, storage, and backups.",
    permissions: [
      "medicines:read",
      "intelligence:query",
      "intelligence:configure",
      "mediscan:use",
      "admins:manage",
      "roles:manage",
      "users:manage",
      "sessions:revoke",
      "audit:read",
      "settings:manage",
      "integrations:manage",
      "storage:manage",
      "backups:manage",
      "analytics:system",
    ],
  },
};

export const MEDICINE_CATEGORIES = [
  { slug: "pain-fever", name: "Pain & Fever", description: "Analgesics, antipyretics, and relief essentials." },
  { slug: "antibiotics", name: "Antibiotics & Rx", description: "Prescription-only antimicrobial medicines." },
  { slug: "digestive-care", name: "Digestive Care", description: "Antacids, PPIs, probiotics, and gut health." },
  { slug: "allergy-respiratory", name: "Allergy & Respiratory", description: "Antihistamines, decongestants, and relief." },
  { slug: "cardiac-metabolic", name: "Cardiac & Metabolic", description: "Long-term cardiovascular and diabetes care." },
  { slug: "vitamins-supplements", name: "Vitamins & Minerals", description: "Daily nutrition, calcium, D3, and recovery." },
  { slug: "dermatology", name: "Dermatology", description: "Topical soothing, antifungal, and skin care." },
  { slug: "hydration-first-aid", name: "Hydration & First Aid", description: "ORS, antiseptics, bandages, and acute care." },
] as const;

export const INDIAN_MEDICAL_COUNCILS = [
  "National Medical Commission (NMC)",
  "Karnataka Medical Council",
  "Maharashtra Medical Council",
  "Delhi Medical Council",
  "Tamil Nadu Medical Council",
  "Telangana State Medical Council",
  "Kerala State Medical Council",
  "Gujarat Medical Council",
  "West Bengal Medical Council",
] as const;

export const INDIAN_PHARMACY_COUNCILS = [
  "Pharmacy Council of India (PCI)",
  "Karnataka State Pharmacy Council",
  "Maharashtra State Pharmacy Council",
  "Delhi Pharmacy Council",
  "Tamil Nadu Pharmacy Council",
  "Telangana State Pharmacy Council",
  "Kerala State Pharmacy Council",
  "Gujarat State Pharmacy Council",
] as const;

export const ACADEMIC_DISCLAIMER =
  "Academic Demonstration Notice: MEDICART runs locally with file-based JSON storage and synthetic demonstration data. It is not a certified medical device, does not replace professional clinical judgment, and does not process real payments.";
