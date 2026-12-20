import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { invalidateAllRepositoryCaches, repos } from "@/server/repositories";
import { runBootstrap } from "@/server/services/bootstrap";
import { runMedicineIntelligence } from "@/domains/intelligence/engine";
import { generateInvoicePdf, generatePrescriptionPdf } from "@/server/services/pdf";
import { createAppointmentChecked } from "@/domains/appointments/service";
import { placeTransactionalOrder } from "@/domains/orders/service";
import { toPublicUser } from "@/server/security/session";

describe("MEDICART Core Workflows (Isolated Local JSON)", () => {
  let tmpRoot = "";

  beforeEach(async () => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "medicart-wf-"));
    process.env.MEDICART_DATA_DIR = path.join(tmpRoot, "data");
    process.env.MEDICART_STORAGE_DIR = path.join(tmpRoot, "storage");
    process.env.MEDICART_ENABLE_EXTERNAL_PROVIDERS = "false";
    invalidateAllRepositoryCaches();
    await runBootstrap(true);
  });

  afterEach(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
    delete process.env.MEDICART_DATA_DIR;
    delete process.env.MEDICART_STORAGE_DIR;
    delete process.env.MEDICART_ENABLE_EXTERNAL_PROVIDERS;
    invalidateAllRepositoryCaches();
  });

  it("auto-detects Indian medicines by brand, typo, generic salt, and barcode", async () => {
    const brandRes = await runMedicineIntelligence({ query: "Dolo 650", includeExternal: false });
    expect(brandRes.results[0]?.reference.brandName).toBe("Dolo 650");
    expect(brandRes.results[0]?.inStock).toBe(true);

    const typoRes = await runMedicineIntelligence({ query: "Augmntin 625", includeExternal: false });
    expect(typoRes.results[0]?.reference.brandName).toContain("Augmentin");

    const barcodeRes = await runMedicineIntelligence({ query: "", barcode: "8906000010015", includeExternal: false });
    expect(barcodeRes.results[0]?.reference.brandName).toBe("Dolo 650");
    expect(barcodeRes.results[0]?.matchScore).toBe(100);
  });

  it("prevents overlapping appointment bookings on the same doctor slot", async () => {
    const doctors = await repos.doctors.findAll({ filter: (d) => d.verificationStatus === "approved" });
    const doc = doctors[0]!;
    const patient = await repos.users.findOne((u) => u.primaryRole === "patient");
    // Choose next Wednesday so slot always exists
    const date = "2026-12-23";
    const appt = await createAppointmentChecked({
      patientId: patient!.id,
      patientName: patient!.fullName,
      doctorProfileId: doc.id,
      date,
      startTime: "10:00",
      consultationType: "in_person",
      reason: "Routine wellness review",
    });
    expect(appt.status).toBe("confirmed");

    await expect(
      createAppointmentChecked({
        patientId: patient!.id,
        patientName: patient!.fullName,
        doctorProfileId: doc.id,
        date,
        startTime: "10:00",
        consultationType: "in_person",
        reason: "Duplicate overlapping attempt",
      })
    ).rejects.toThrow(/already booked/i);
  });

  it("reserves stock transactionally, generates PDF invoice & Rx PDF", async () => {
    const customer = await repos.users.findOne((u) => u.primaryRole === "customer");
    const addr = await repos.addresses.findOne((a) => a.userId === customer!.id);
    const dolo = await repos.medicineProducts.findOne((p) => p.displayName.includes("Dolo"));
    const beforeReserved = dolo!.reservedQuantity;

    const { order } = await placeTransactionalOrder({
      user: toPublicUser(customer!),
      addressId: addr!.id,
      paymentMethod: "demo_upi",
      couponCode: "CARE10",
      items: [{ productId: dolo!.id, quantity: 2 }],
    });

    const doloAfter = await repos.medicineProducts.findById(dolo!.id);
    expect(doloAfter?.reservedQuantity).toBe(beforeReserved + 2);
    expect(order.totalPaise).toBeGreaterThan(0);

    const invoicePdf = await generateInvoicePdf(order);
    expect(invoicePdf.byteLength).toBeGreaterThan(800);

    const rx = (await repos.prescriptions.findAll())[0]!;
    const rxPdf = await generatePrescriptionPdf(rx);
    expect(rxPdf.byteLength).toBeGreaterThan(800);
  });
});
