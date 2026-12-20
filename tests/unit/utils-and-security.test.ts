import { describe, expect, it } from "vitest";
import {
  calculatePasswordStrength,
  formatINR,
  levenshtein,
  normalizeQuery,
} from "@/lib/utils";
import {
  decryptSecret,
  encryptSecret,
  hashPassword,
  redactSensitive,
  verifyPassword,
} from "@/server/security/crypto";
import { validateSafeExternalUrl } from "@/server/security/ssrf";
import { parsePackagingText } from "@/domains/intelligence/engine";

describe("Formatting & Utility helpers", () => {
  it("formats integer paise as INR currency", () => {
    expect(formatINR(3060)).toContain("30.60");
    expect(formatINR(19900, false)).toContain("199");
  });

  it("normalizes medicine queries and computes Levenshtein distance", () => {
    expect(normalizeQuery("  Dolo-650!!  Tablet ")).toBe("dolo-650 tablet");
    expect(levenshtein("dolo", "doloo")).toBe(1);
    expect(levenshtein("paracetamol", "paracetmol")).toBe(1);
  });

  it("evaluates password strength accurately", () => {
    expect(calculatePasswordStrength("abc").label).toBe("Weak");
    expect(calculatePasswordStrength("MediCart#2026").label).toBe("Strong");
  });
});

describe("Security primitives", () => {
  it("hashes and verifies passwords using scrypt with unique salts", () => {
    const h1 = hashPassword("StrongPass#2026");
    const h2 = hashPassword("StrongPass#2026");
    expect(h1).not.toBe(h2);
    expect(verifyPassword("StrongPass#2026", h1)).toBe(true);
    expect(verifyPassword("WrongPass#2026", h1)).toBe(false);
  });

  it("encrypts and decrypts secrets using AES-256-GCM", () => {
    const secret = "AIza-fake-test-key-for-unit-test";
    const enc = encryptSecret(secret);
    expect(enc).not.toContain(secret);
    expect(enc.startsWith("v1:")).toBe(true);
    expect(decryptSecret(enc)).toBe(secret);
  });

  it("redacts sensitive keys in audit payloads", () => {
    const clean = redactSensitive({
      email: "user@example.com",
      password: "secret",
      nested: { apiKey: "abc", token: "xyz", safe: 42 },
    });
    expect(clean.email).toBe("user@example.com");
    expect(clean.password).toBe("[REDACTED]");
    expect(clean.nested.apiKey).toBe("[REDACTED]");
    expect(clean.nested.token).toBe("[REDACTED]");
    expect(clean.nested.safe).toBe(42);
  });

  it("blocks SSRF private, loopback, metadata, and non-HTTP URLs", async () => {
    await expect(validateSafeExternalUrl("http://localhost:3000/api")).rejects.toThrow();
    await expect(validateSafeExternalUrl("http://127.0.0.1/secret")).rejects.toThrow();
    await expect(validateSafeExternalUrl("http://169.254.169.254/latest/meta-data")).rejects.toThrow();
    await expect(validateSafeExternalUrl("http://10.0.0.5/internal")).rejects.toThrow();
    await expect(validateSafeExternalUrl("http://192.168.1.1/admin")).rejects.toThrow();
    await expect(validateSafeExternalUrl("file:///etc/passwd")).rejects.toThrow();
  });
});

describe("Packaging OCR text parser", () => {
  it("extracts medicine name, strength, batch, expiry, and barcode", () => {
    const parsed = parsePackagingText(
      "Dolo 650 Tablet\nParacetamol 650 mg\nMicro Labs Ltd\nB.No: ML-2604A Exp: 04/2028\n8906000010015"
    );
    expect(parsed.extractedName).toContain("Dolo 650");
    expect(parsed.strength?.toLowerCase()).toContain("650 mg");
    expect(parsed.batchNumber).toBe("ML-2604A");
    expect(parsed.expiryDate).toBe("04/2028");
    expect(parsed.barcode).toBe("8906000010015");
    expect(parsed.warnings.some((w) => w.includes("authenticity"))).toBe(true);
  });
});
