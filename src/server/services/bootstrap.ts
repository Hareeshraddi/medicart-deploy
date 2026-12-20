import fs from "fs";
import fsp from "fs/promises";
import path from "path";
import crypto from "crypto";
import { MEDICINE_CATEGORIES, ROLE_META } from "@/lib/constants";
import { getTodayIST, slugify } from "@/lib/utils";
import type { RoleSlug } from "@/types/domain";
import { repos } from "@/server/repositories";
import { hashPassword } from "@/server/security/crypto";
import { ensureDirectories } from "@/server/storage/paths";
import { recoverIncompleteTransactions } from "@/server/storage/transaction";
import { generateProductPackSvg, SEED_MEDICINES } from "./seed-data";

export interface DemoAccountCredential {
  role: RoleSlug;
  email: string;
  password: string;
  name: string;
  note: string;
}

export const DEMO_ACCOUNTS: DemoAccountCredential[] = [
  {
    role: "super_admin",
    email: "superadmin@medicart.local",
    password: process.env.MEDICART_BOOTSTRAP_PASSWORD || "MediSuper#2026",
    name: "Dr. Vikram Deshmukh",
    note: "Super Administrator — Control Plane",
  },
  {
    role: "admin",
    email: "admin@medicart.local",
    password: "MediAdmin#2026",
    name: "Ananya Rao",
    note: "Operations Administrator",
  },
  {
    role: "doctor",
    email: "doctor@medicart.local",
    password: "MediDoctor#2026",
    name: "Dr. Kavya Nair",
    note: "Approved General Physician (MBBS, MD)",
  },
  {
    role: "pharmacist",
    email: "pharmacist@medicart.local",
    password: "MediPharma#2026",
    name: "Rohan Kulkarni",
    note: "Approved Senior Pharmacist (B.Pharm)",
  },
  {
    role: "patient",
    email: "patient@medicart.local",
    password: "MediPatient#2026",
    name: "Meera Shetty",
    note: "Patient (MEDICART Care)",
  },
  {
    role: "customer",
    email: "customer@medicart.local",
    password: "MediCustomer#2026",
    name: "Arjun Menon",
    note: "Customer (MEDICART Store)",
  },
];

let bootstrapPromise: Promise<void> | null = null;

async function ensureProductSvgs(): Promise<void> {
  const outDir = path.resolve(process.cwd(), "public", "images", "products");
  await fsp.mkdir(outDir, { recursive: true });
  for (const med of SEED_MEDICINES) {
    const fileName = path.basename(med.imageUrl ?? `${med.seedKey}.svg`);
    const filePath = path.join(outDir, fileName);
    if (!fs.existsSync(filePath)) {
      await fsp.writeFile(filePath, generateProductPackSvg(med), "utf8");
    }
  }
}

export async function ensureBootstrapped(): Promise<void> {
  if (bootstrapPromise) return bootstrapPromise;
  bootstrapPromise = runBootstrap().catch((err) => {
    bootstrapPromise = null;
    throw err;
  });
  return bootstrapPromise;
}

export async function runBootstrap(forceSeedDemo = true): Promise<void> {
  ensureDirectories();
  await recoverIncompleteTransactions();
  await ensureProductSvgs();

  // 1. Roles & Permissions (idempotent)
  const existingRoles = await repos.roles.count();
  if (existingRoles === 0) {
    const seenPerms = new Set<string>();
    for (const [slug, meta] of Object.entries(ROLE_META) as Array<
      [RoleSlug, (typeof ROLE_META)[RoleSlug]]
    >) {
      await repos.roles.create({
        slug,
        name: meta.label,
        description: meta.description,
        permissions: meta.permissions,
        homeRoute: meta.homeRoute,
        isSystem: true,
      });
      for (const perm of meta.permissions) {
        if (!seenPerms.has(perm)) {
          seenPerms.add(perm);
          const [mod = "core"] = perm.split(":");
          await repos.permissions.create({
            key: perm,
            module: mod,
            description: `Allows ${perm.replace(":", " → ")} operations`,
          });
        }
      }
    }
  }

  // 2. Application settings (idempotent)
  const existingSettings = await repos.settings.findOne((s) => s.key === "global");
  if (!existingSettings) {
    await repos.settings.create({
      key: "global",
      platformName: "MEDICART",
      demoMode: process.env.MEDICART_DEMO_MODE !== "false",
      maintenanceMode: false,
      allowPublicRegistration: true,
      enableExternalProviders: process.env.MEDICART_ENABLE_EXTERNAL_PROVIDERS !== "false",
      defaultTimezone: "Asia/Kolkata",
      defaultCurrency: "INR",
      deliveryFeePaise: 4900,
      freeDeliveryThresholdPaise: 49900,
      featureFlags: {
        mediscanEnabled: true,
        assistantEnabled: true,
        prescriptionUploadEnabled: true,
        demoOnlineConsultationsEnabled: true,
        medicineComparisonEnabled: true,
        autoImageRetrievalEnabled: true,
      },
      integrations: [
        {
          id: "local-in-ref",
          name: "MEDICART Local Indian Reference Library",
          category: "medicine_provider",
          enabled: true,
          priority: 1,
          timeoutMs: 1000,
          hasSecret: false,
          lastTestStatus: "ok",
          lastTestedAt: new Date().toISOString(),
          requestCount: 0,
          failureCount: 0,
        },
        {
          id: "rxnorm",
          name: "NIH RxNorm API",
          category: "medicine_provider",
          enabled: true,
          priority: 2,
          timeoutMs: 5000,
          endpointUrl: "https://rxnav.nlm.nih.gov/REST",
          hasSecret: false,
          lastTestStatus: "untested",
          requestCount: 0,
          failureCount: 0,
        },
        {
          id: "openfda",
          name: "openFDA Drug Label API",
          category: "medicine_provider",
          enabled: true,
          priority: 3,
          timeoutMs: 5000,
          endpointUrl: "https://api.fda.gov/drug/label.json",
          hasSecret: false,
          lastTestStatus: "untested",
          requestCount: 0,
          failureCount: 0,
        },
        {
          id: "dailymed",
          name: "NLM DailyMed API",
          category: "medicine_provider",
          enabled: true,
          priority: 4,
          timeoutMs: 5000,
          endpointUrl: "https://dailymed.nlm.nih.gov/dailymed/services/v2",
          hasSecret: false,
          lastTestStatus: "untested",
          requestCount: 0,
          failureCount: 0,
        },
        {
          id: "pubchem",
          name: "NCBI PubChem PUG-REST",
          category: "medicine_provider",
          enabled: true,
          priority: 5,
          timeoutMs: 5000,
          endpointUrl: "https://pubchem.ncbi.nlm.nih.gov/rest/pug",
          hasSecret: false,
          lastTestStatus: "untested",
          requestCount: 0,
          failureCount: 0,
        },
        {
          id: "gemini",
          name: "Google Gemini API (Optional)",
          category: "ai",
          enabled: Boolean(process.env.GEMINI_API_KEY),
          priority: 6,
          timeoutMs: 12000,
          modelName: "gemini-2.0-flash",
          endpointUrl: "https://generativelanguage.googleapis.com/v1beta",
          hasSecret: Boolean(process.env.GEMINI_API_KEY),
          lastTestStatus: "untested",
          requestCount: 0,
          failureCount: 0,
        },
        {
          id: "wikimedia-images",
          name: "Wikimedia Commons Safe Image Adapter",
          category: "image_provider",
          enabled: true,
          priority: 1,
          timeoutMs: 5000,
          endpointUrl: "https://commons.wikimedia.org/w/api.php",
          hasSecret: false,
          lastTestStatus: "untested",
          requestCount: 0,
          failureCount: 0,
        },
      ],
      coupons: [
        {
          code: "CARE10",
          description: "10% off eligible wellness orders above ₹299",
          discountPercent: 10,
          maxDiscountPaise: 15000,
          minOrderPaise: 29900,
          active: true,
        },
        {
          code: "FIRST15",
          description: "15% welcome discount (Academic Demo)",
          discountPercent: 15,
          maxDiscountPaise: 20000,
          minOrderPaise: 19900,
          active: true,
        },
      ],
    });
  }

  // 3. Categories
  if ((await repos.categories.count()) === 0) {
    for (let i = 0; i < MEDICINE_CATEGORIES.length; i++) {
      const cat = MEDICINE_CATEGORIES[i];
      if (!cat) continue;
      await repos.categories.create({
        slug: cat.slug,
        name: cat.name,
        description: cat.description,
        displayOrder: i + 1,
        parentSlug: null,
      });
    }
  }

  // 4. Manufacturers & Suppliers
  let defaultSupplierId: string | null = null;
  if ((await repos.suppliers.count()) === 0) {
    const s1 = await repos.suppliers.create({
      name: "Deccan Healthcare Distributors Pvt Ltd",
      contactPerson: "Suresh Hegde",
      email: "supply@deccandist.local",
      phone: "+91 80 4123 9001",
      city: "Bengaluru",
      gstNumber: "29AAACD1234F1Z5",
      drugLicenseNumber: "KA-BNG-20B-100942",
      status: "active",
    });
    await repos.suppliers.create({
      name: "Western MedLine Logistics",
      contactPerson: "Priya Deshpande",
      email: "orders@westernmedline.local",
      phone: "+91 20 6621 4410",
      city: "Pune",
      gstNumber: "27AAACW5678K1Z2",
      drugLicenseNumber: "MH-PUN-21B-883421",
      status: "active",
    });
    defaultSupplierId = s1.id;
  } else {
    defaultSupplierId = (await repos.suppliers.findAll())[0]?.id ?? null;
  }

  if ((await repos.manufacturers.count()) === 0) {
    const uniqueMfg = Array.from(new Set(SEED_MEDICINES.map((m) => m.manufacturer)));
    for (const mfg of uniqueMfg) {
      await repos.manufacturers.create({
        name: mfg,
        country: "India",
        description: `Synthetic manufacturer catalogue entry for ${mfg}.`,
      });
    }
  }

  if (!forceSeedDemo) return;

  // 5. Demo Users & Profiles (never overwrite existing records!)
  if ((await repos.users.count()) === 0) {
    const userMap = new Map<RoleSlug, string>();
    for (const cred of DEMO_ACCOUNTS) {
      const roles: RoleSlug[] =
        cred.role === "patient" ? ["patient", "customer"] : [cred.role];
      const user = await repos.users.create({
        email: cred.email,
        mobile:
          cred.role === "super_admin"
            ? "+91 98450 00001"
            : cred.role === "admin"
              ? "+91 98450 00002"
              : cred.role === "doctor"
                ? "+91 98450 00003"
                : cred.role === "pharmacist"
                  ? "+91 98450 00004"
                  : cred.role === "patient"
                    ? "+91 98450 00005"
                    : "+91 98450 00006",
        fullName: cred.name,
        passwordHash: hashPassword(cred.password),
        roles,
        primaryRole: cred.role,
        status: "active",
        emailVerified: true,
        mobileVerified: true,
        failedLoginAttempts: 0,
        isDemoAccount: true,
      });
      userMap.set(cred.role, user.id);
    }

    const adminId = userMap.get("admin")!;
    const superAdminId = userMap.get("super_admin")!;
    const doctorUserId = userMap.get("doctor")!;
    const pharmacistUserId = userMap.get("pharmacist")!;
    const patientUserId = userMap.get("patient")!;
    const customerUserId = userMap.get("customer")!;

    await repos.administrators.create({
      userId: adminId,
      department: "Pharmacy Operations",
      employeeCode: "MC-OPS-001",
      assignedBy: superAdminId,
      notes: "Seeded academic demonstration administrator.",
    });

    const doc1 = await repos.doctors.create({
      userId: doctorUserId,
      fullName: "Dr. Kavya Nair",
      qualification: "MBBS, MD (Internal Medicine)",
      specialization: "General Medicine",
      experienceYears: 9,
      registrationNumber: "KMC-SYN-48210",
      medicalCouncil: "Karnataka Medical Council",
      hospitalOrClinic: "MEDICART Clinic, Indiranagar",
      city: "Bengaluru",
      consultationFeePaise: 60000,
      languages: ["English", "Kannada", "Hindi", "Malayalam"],
      biography:
        "Synthetic demonstration clinician focusing on adult preventive care, acute fever evaluation, and chronic metabolic follow-ups.",
      supportingDocumentIds: [],
      verificationStatus: "approved",
      verificationNotes: "Verified synthetic academic profile.",
      verifiedBy: adminId,
      verifiedAt: new Date().toISOString(),
      availability: [1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
        dayOfWeek,
        startTime: "09:30",
        endTime: "17:30",
        breakStart: "13:00",
        breakEnd: "14:00",
        slotDurationMinutes: 30,
      })),
      leaveDates: [],
      favoriteReferenceIds: [],
      acceptingAppointments: true,
    });

    // Additional synthetic doctors for rich directory
    const extraDocUsers = [
      {
        name: "Dr. Siddharth Verma",
        email: "siddharth.verma@medicart.local",
        mobile: "+91 98450 00013",
        spec: "Cardiology",
        qual: "MBBS, MD, DM (Cardiology)",
        exp: 14,
        reg: "KMC-SYN-31904",
        clinic: "Hearthstone Heart Centre (Demo)",
        fee: 95000,
        status: "approved" as const,
      },
      {
        name: "Dr. Anjali Joshi",
        email: "anjali.joshi@medicart.local",
        mobile: "+91 98450 00014",
        spec: "Dermatology",
        qual: "MBBS, MD (Dermatology)",
        exp: 7,
        reg: "MMC-SYN-60218",
        clinic: "ClearSkin Outpatient Studio (Demo)",
        fee: 70000,
        status: "approved" as const,
      },
      {
        name: "Dr. Karthik Subramanian",
        email: "karthik.pending@medicart.local",
        mobile: "+91 98450 00015",
        spec: "Pediatrics",
        qual: "MBBS, DCH",
        exp: 5,
        reg: "TNMC-SYN-77412",
        clinic: "BrightSteps Child Clinic (Demo)",
        fee: 55000,
        status: "pending" as const, // Shows up in Admin Professional Approvals queue!
      },
    ];

    for (const d of extraDocUsers) {
      const u = await repos.users.create({
        email: d.email,
        mobile: d.mobile,
        fullName: d.name,
        passwordHash: hashPassword("MediDoctor#2026"),
        roles: ["doctor"],
        primaryRole: "doctor",
        status: "active",
        emailVerified: true,
        mobileVerified: false,
        failedLoginAttempts: 0,
        isDemoAccount: true,
      });
      await repos.doctors.create({
        userId: u.id,
        fullName: d.name,
        qualification: d.qual,
        specialization: d.spec,
        experienceYears: d.exp,
        registrationNumber: d.reg,
        medicalCouncil: "Karnataka Medical Council",
        hospitalOrClinic: d.clinic,
        city: "Bengaluru",
        consultationFeePaise: d.fee,
        languages: ["English", "Hindi"],
        biography: `Synthetic demonstration specialist in ${d.spec}.`,
        supportingDocumentIds: [],
        verificationStatus: d.status,
        verifiedBy: d.status === "approved" ? adminId : null,
        verifiedAt: d.status === "approved" ? new Date().toISOString() : null,
        availability: [1, 2, 3, 4, 5].map((dayOfWeek) => ({
          dayOfWeek,
          startTime: "10:00",
          endTime: "16:30",
          breakStart: "13:00",
          breakEnd: "13:30",
          slotDurationMinutes: 30,
        })),
        leaveDates: [],
        favoriteReferenceIds: [],
        acceptingAppointments: d.status === "approved",
      });
    }

    await repos.pharmacists.create({
      userId: pharmacistUserId,
      fullName: "Rohan Kulkarni",
      qualification: "B.Pharm, M.Pharm (Clinical Pharmacy)",
      registrationNumber: "KSPC-SYN-19402",
      registrationCouncil: "Karnataka State Pharmacy Council",
      experienceYears: 8,
      supportingDocumentIds: [],
      verificationStatus: "approved",
      verificationNotes: "Verified synthetic academic pharmacist.",
      verifiedBy: adminId,
      verifiedAt: new Date().toISOString(),
    });

    await repos.patients.create({
      userId: patientUserId,
      dateOfBirth: "1994-06-18",
      gender: "female",
      bloodGroup: "O+",
      heightCm: 164,
      weightKg: 58,
      allergies: [
        {
          substance: "Sulfa antibiotics (synthetic note)",
          severity: "moderate",
          reaction: "Mild skin rash reported in 2021",
          recordedAt: "2024-02-10",
        },
      ],
      chronicConditions: ["Seasonal allergic rhinitis"],
      currentMedications: [
        {
          medicineName: "Allegra 120 mg Tablet",
          dosage: "1 tablet",
          frequency: "Once daily as advised",
          reminderTimes: ["09:00"],
          active: true,
          source: "clinician",
          notes: "Only during peak pollen season",
        },
      ],
      emergencyContacts: [
        {
          name: "Prakash Shetty",
          relationship: "Brother",
          phone: "+91 98450 99881",
        },
      ],
      consentSettings: {
        shareRecordsWithAssignedDoctors: true,
        shareWithPharmacyForFulfilment: true,
        allowExternalAiExtraction: false,
        updatedAt: new Date().toISOString(),
      },
    });

    await repos.customers.create({
      userId: patientUserId,
      savedSearches: ["Dolo 650", "Electral ORS"],
      recentlyViewedProductIds: [],
      marketingOptIn: false,
    });

    await repos.customers.create({
      userId: customerUserId,
      savedSearches: ["Shelcal 500", "Volini"],
      recentlyViewedProductIds: [],
      marketingOptIn: true,
    });

    const customerAddr = await repos.addresses.create({
      userId: customerUserId,
      label: "Home",
      recipientName: "Arjun Menon",
      phone: "+91 98450 00006",
      line1: "42, 12th Main Road, HAL 2nd Stage",
      line2: "Indiranagar",
      city: "Bengaluru",
      state: "Karnataka",
      pincode: "560038",
      isDefault: true,
    });

    await repos.addresses.create({
      userId: patientUserId,
      label: "Residence",
      recipientName: "Meera Shetty",
      phone: "+91 98450 00005",
      line1: "18, Palm Grove Residency, Koramangala",
      city: "Bengaluru",
      state: "Karnataka",
      pincode: "560034",
      isDefault: true,
    });

    // 6. Seed Medicine References, Commercial Products & Inventory Batches
    const seededProducts: Array<{ seedKey: string; productId: string; refId: string }> = [];
    for (const med of SEED_MEDICINES) {
      const ref = await repos.medicineReferences.create({
        canonicalName: med.canonicalName,
        brandName: med.brandName,
        genericName: med.genericName,
        manufacturer: med.manufacturer,
        marketingCompany: med.marketingCompany,
        activeIngredients: med.activeIngredients,
        saltComposition: med.saltComposition,
        strength: med.strength,
        dosageForm: med.dosageForm,
        packageSize: med.packageSize,
        categorySlug: med.categorySlug,
        barcode: med.barcode,
        rxNormCui: med.rxNormCui,
        ndcCodes: med.ndcCodes,
        description: med.description,
        approvedUses: med.approvedUses,
        safetyInformation: med.safetyInformation,
        sideEffects: med.sideEffects,
        contraindications: med.contraindications,
        warnings: med.warnings,
        storageInstructions: med.storageInstructions,
        prescriptionClass: med.prescriptionClass,
        imageUrl: med.imageUrl,
        imageAttribution: med.imageAttribution,
        marketPriority: med.marketPriority,
        isVerifiedReference: med.isVerifiedReference,
        isDemoData: med.isDemoData,
        fieldProvenance: med.fieldProvenance,
        missingFields: med.missingFields,
        conflicts: med.conflicts,
        lastRetrievedAt: med.lastRetrievedAt,
        searchKeywords: med.searchKeywords,
      });

      if (med.publishProduct) {
        const product = await repos.medicineProducts.create({
          referenceId: ref.id,
          sku: `MC-${med.seedKey.toUpperCase().replace(/[^A-Z0-9]/g, "-")}`,
          slug: slugify(med.canonicalName),
          displayName: med.canonicalName,
          categorySlug: med.categorySlug,
          manufacturerName: med.manufacturer,
          supplierId: defaultSupplierId,
          mrpPaise: med.mrpPaise,
          sellingPricePaise: med.sellingPricePaise,
          purchasePricePaise: med.purchasePricePaise,
          gstPercent: med.gstPercent,
          stockQuantity: med.initialStock,
          reservedQuantity: 0,
          lowStockThreshold: 20,
          prescriptionRequired: med.prescriptionClass !== "OTC",
          prescriptionClass: med.prescriptionClass,
          publicationStatus: "published",
          featured: med.featured,
          imageUrl: med.imageUrl,
          shortDescription: `${med.saltComposition} · ${med.packageSize}`,
          packageSize: med.packageSize,
          dosageForm: med.dosageForm,
          strength: med.strength,
          saltComposition: med.saltComposition,
          isDemoProduct: true,
        });

        const batch = await repos.inventoryBatches.create({
          productId: product.id,
          batchNumber: med.batchNumber,
          supplierId: defaultSupplierId,
          manufacturedDate: "2026-01-15",
          expiryDate: med.expiryDate,
          quantityReceived: med.initialStock,
          quantityAvailable: med.initialStock,
          quantityReserved: 0,
          purchasePricePaise: med.purchasePricePaise,
          mrpPaise: med.mrpPaise,
          status: "active",
        });

        await repos.stockMovements.create({
          productId: product.id,
          batchId: batch.id,
          type: "purchase_in",
          quantityDelta: med.initialStock,
          previousQuantity: 0,
          newQuantity: med.initialStock,
          reason: "Initial synthetic catalogue stock",
          referenceType: "purchase",
          referenceId: batch.id,
          performedBy: adminId,
        });

        seededProducts.push({ seedKey: med.seedKey, productId: product.id, refId: ref.id });
      }
    }

    // 7. Seed sample appointment, digital prescription, order, notifications
    const today = getTodayIST();
    const appt = await repos.appointments.create({
      appointmentCode: "APT-2026-1001",
      patientId: patientUserId,
      patientName: "Meera Shetty",
      doctorId: doctorUserId,
      doctorProfileId: doc1.id,
      doctorName: doc1.fullName,
      specialization: doc1.specialization,
      date: today,
      startTime: "10:30",
      endTime: "11:00",
      consultationType: "in_person",
      reason: "Seasonal allergy review and intermittent mild fever",
      status: "confirmed",
      feePaise: doc1.consultationFeePaise,
      followUpOfId: null,
    });

    const allegraRef = await repos.medicineReferences.findOne((m) =>
      m.brandName.includes("Allegra")
    );
    const doloRef = await repos.medicineReferences.findOne((m) =>
      m.brandName.includes("Dolo")
    );

    const rxHash = crypto
      .createHash("sha256")
      .update(`RX-2026-9001:${patientUserId}:${doctorUserId}`)
      .digest("hex")
      .slice(0, 16)
      .toUpperCase();

    await repos.prescriptions.create({
      prescriptionCode: "RX-2026-9001",
      source: "digital",
      appointmentId: appt.id,
      doctorId: doctorUserId,
      doctorName: doc1.fullName,
      doctorRegistrationNumber: doc1.registrationNumber,
      patientId: patientUserId,
      patientName: "Meera Shetty",
      issuedDate: today,
      validUntil: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      status: "pending_review",
      medicines: [
        {
          referenceId: allegraRef?.id ?? null,
          medicineName: "Allegra 120 mg Tablet",
          saltComposition: "Fexofenadine Hydrochloride (120 mg)",
          strength: "120 mg",
          dosageForm: "Film-Coated Tablet",
          manufacturer: "Sanofi India Ltd",
          imageUrl: allegraRef?.imageUrl ?? null,
          dosage: "1 tablet",
          frequency: "Once daily before dinner",
          duration: "10 days",
          instructions: "Swallow with water. Avoid fruit juices around dose time.",
          quantity: 1,
        },
        {
          referenceId: doloRef?.id ?? null,
          medicineName: "Dolo 650 Tablet",
          saltComposition: "Paracetamol (650 mg)",
          strength: "650 mg",
          dosageForm: "Tablet",
          manufacturer: "Micro Labs Ltd",
          imageUrl: doloRef?.imageUrl ?? null,
          dosage: "1 tablet",
          frequency: "SOS if fever > 100°F (min 6h gap)",
          duration: "3 days",
          instructions: "Take after food. Do not exceed 4 tablets in 24 hours.",
          quantity: 1,
        },
      ],
      generalAdvice: "Adequate hydration, warm saline gargles, and return if fever persists beyond 48 hours.",
      followUpDate: new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10),
      verificationHash: rxHash,
      locked: true,
    });

    // Seed one completed OTC demo order for customer
    const doloProd = seededProducts.find((p) => p.seedKey === "dolo-650");
    const orsProd = seededProducts.find((p) => p.seedKey === "electral-ors");
    if (doloProd && orsProd) {
      const p1 = await repos.medicineProducts.findById(doloProd.productId);
      const p2 = await repos.medicineProducts.findById(orsProd.productId);
      if (p1 && p2) {
        const sub = p1.sellingPricePaise * 2 + p2.sellingPricePaise * 3;
        const tax = Math.round(sub * 0.1);
        const total = sub + tax;
        const ord = await repos.orders.create({
          orderNumber: "MC-ORD-2026-1001",
          userId: customerUserId,
          userRole: "customer",
          items: [
            {
              productId: p1.id,
              referenceId: p1.referenceId,
              sku: p1.sku,
              name: p1.displayName,
              strength: p1.strength,
              dosageForm: p1.dosageForm,
              imageUrl: p1.imageUrl,
              quantity: 2,
              unitPricePaise: p1.sellingPricePaise,
              mrpPaise: p1.mrpPaise,
              gstPercent: p1.gstPercent,
              lineTotalPaise: p1.sellingPricePaise * 2,
              prescriptionRequired: false,
            },
            {
              productId: p2.id,
              referenceId: p2.referenceId,
              sku: p2.sku,
              name: p2.displayName,
              strength: p2.strength,
              dosageForm: p2.dosageForm,
              imageUrl: p2.imageUrl,
              quantity: 3,
              unitPricePaise: p2.sellingPricePaise,
              mrpPaise: p2.mrpPaise,
              gstPercent: p2.gstPercent,
              lineTotalPaise: p2.sellingPricePaise * 3,
              prescriptionRequired: false,
            },
          ],
          addressSnapshot: {
            label: customerAddr.label,
            recipientName: customerAddr.recipientName,
            phone: customerAddr.phone,
            line1: customerAddr.line1,
            line2: customerAddr.line2,
            city: customerAddr.city,
            state: customerAddr.state,
            pincode: customerAddr.pincode,
          },
          subtotalPaise: sub,
          discountPaise: 0,
          taxPaise: tax,
          deliveryFeePaise: 0,
          totalPaise: total,
          prescriptionRequired: false,
          prescriptionStatus: "not_required",
          status: "delivered",
          paymentStatus: "paid_demo",
          statusHistory: [
            {
              status: "confirmed",
              note: "Demonstration order confirmed",
              timestamp: new Date(Date.now() - 86400000 * 3).toISOString(),
              actorId: customerUserId,
            },
            {
              status: "delivered",
              note: "Marked delivered (Academic Demo)",
              timestamp: new Date(Date.now() - 86400000).toISOString(),
              actorId: adminId,
            },
          ],
          invoiceNumber: "INV-2026-1001",
          isDemoOrder: true,
        });

        await repos.payments.create({
          orderId: ord.id,
          orderNumber: ord.orderNumber,
          userId: customerUserId,
          amountPaise: total,
          currency: "INR",
          method: "demo_upi",
          status: "succeeded_demo",
          referenceCode: "DEMO-UPI-20261001",
          notes: "Synthetic demonstration payment (no real transaction).",
        });
      }
    }

    // Seed welcome notifications
    await repos.notifications.create({
      userId: patientUserId,
      type: "appointment",
      title: "Upcoming Consultation Confirmed",
      message: `Your visit with Dr. Kavya Nair is confirmed for ${today} at 10:30 AM IST.`,
      link: "/patient",
      read: false,
      priority: "normal",
    });
    await repos.notifications.create({
      userId: pharmacistUserId,
      type: "prescription",
      title: "Prescription Awaiting Review",
      message: "RX-2026-9001 issued by Dr. Kavya Nair is ready in your review queue.",
      link: "/pharmacist",
      read: false,
      priority: "high",
    });
    await repos.notifications.create({
      userId: adminId,
      type: "approval",
      title: "Pending Doctor Verification",
      message: "Dr. Karthik Subramanian (Pediatrics) submitted credentials for review.",
      link: "/admin",
      read: false,
      priority: "normal",
    });
    await repos.notifications.create({
      userId: adminId,
      type: "inventory",
      title: "Low Stock Alert: Montair-LC",
      message: "Montair-LC Tablet has 14 units remaining (threshold: 20).",
      link: "/admin",
      read: false,
      priority: "high",
    });
    await repos.auditEvents.create({
      actorId: superAdminId,
      actorName: "Dr. Vikram Deshmukh",
      actorRole: "super_admin",
      action: "system.bootstrap",
      resourceType: "platform",
      outcome: "success",
      details: {
        message: "Initial MEDICART local JSON persistence and synthetic demo records initialized.",
        seedMedicines: SEED_MEDICINES.length,
      },
    });
  }
}
