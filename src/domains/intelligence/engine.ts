import crypto from "crypto";
import type {
  IntelligenceResponse,
  IntelligenceSearchResult,
  MedicineReference,
} from "@/types/domain";
import { normalizeQuery } from "@/lib/utils";
import { repos } from "@/server/repositories";
import { ensureBootstrapped } from "@/server/services/bootstrap";
import {
  queryDailyMedProvider,
  queryOpenFdaProvider,
  queryRxNormProvider,
  scoreLocalMedicineMatch,
} from "@/server/integrations/intelligence-providers";

const CACHE_TTL_MS = 1000 * 60 * 30; // 30 min cache

export interface IntelligenceQueryOptions {
  query: string;
  limit?: number;
  refresh?: boolean;
  includeExternal?: boolean;
  barcode?: string;
}

export async function runMedicineIntelligence(
  options: IntelligenceQueryOptions
): Promise<IntelligenceResponse> {
  await ensureBootstrapped();

  const rawQuery = (options.barcode?.trim() || options.query || "").trim();
  const norm = normalizeQuery(rawQuery);
  const limit = Math.min(Math.max(options.limit ?? 10, 1), 25);
  const retrievedAt = new Date().toISOString();

  const disclaimer =
    "Reference information is sourced from local Indian academic records and optional US/global databases (RxNorm/openFDA/DailyMed). Verify Indian pricing, availability, and prescription rules before dispensing. Does not constitute patient-specific medical advice.";

  if (!norm || norm.length < 2) {
    return {
      query: rawQuery,
      normalizedQuery: norm,
      results: [],
      providerStatus: [],
      cached: false,
      retrievedAt,
      disclaimer,
    };
  }

  const providerStatus: IntelligenceResponse["providerStatus"] = [];
  const settings = await repos.settings.findOne((s) => s.key === "global");
  const allowExternal =
    (options.includeExternal ?? true) &&
    (settings?.enableExternalProviders ?? false) &&
    !options.barcode;

  // 1. Always search local reference library first (fast, offline-capable, Indian market priority!)
  const localStarted = Date.now();
  const allRefs = await repos.medicineReferences.findAll();
  const allProducts = await repos.medicineProducts.findAll({
    filter: (p) => p.publicationStatus === "published",
  });
  const productByRefId = new Map(allProducts.map((p) => [p.referenceId, p]));

  const scoredLocal: IntelligenceSearchResult[] = [];
  for (const ref of allRefs) {
    const { score, reason } = scoreLocalMedicineMatch(rawQuery, ref);
    if (score >= 45) {
      const commercial = productByRefId.get(ref.id) ?? null;
      scoredLocal.push({
        reference: ref,
        matchScore: score,
        matchReason: reason,
        isAmbiguous: false,
        commercialProduct: commercial,
        inStock: Boolean(commercial && commercial.stockQuantity - commercial.reservedQuantity > 0),
        sourcesConsulted: ["MEDICART Local Indian Reference Library"],
      });
    }
  }

  scoredLocal.sort((a, b) => b.matchScore - a.matchScore);
  providerStatus.push({
    provider: "Local Reference Library",
    status: "ok",
    latencyMs: Date.now() - localStarted,
    message: `${scoredLocal.length} local match${scoredLocal.length === 1 ? "" : "es"}`,
  });

  // 2. Check intelligence cache for external enrichment when needed
  const cacheKey = crypto
    .createHash("sha256")
    .update(`intel:${norm}`)
    .digest("hex")
    .slice(0, 24);
  let cachedExternal = false;
  let externalCandidates: Partial<MedicineReference>[] = [];

  if (allowExternal && (scoredLocal.length === 0 || options.refresh)) {
    if (!options.refresh) {
      const cacheHit = await repos.intelligenceCache.findOne(
        (c) => c.cacheKey === cacheKey && new Date(c.expiresAt).getTime() > Date.now()
      );
      if (cacheHit && Array.isArray(cacheHit.payload)) {
        externalCandidates = cacheHit.payload as Partial<MedicineReference>[];
        cachedExternal = true;
        providerStatus.push({
          provider: "Intelligence Cache",
          status: "cache",
          latencyMs: 1,
          message: `${externalCandidates.length} cached record(s)`,
        });
        await repos.intelligenceCache
          .update(cacheHit.id, { hitCount: cacheHit.hitCount + 1 })
          .catch(() => {});
      }
    }

    if (!cachedExternal) {
      const [rxRes, fdaRes, dmRes] = await Promise.all([
        queryRxNormProvider(rawQuery, 4000),
        queryOpenFdaProvider(rawQuery, 4500),
        queryDailyMedProvider(rawQuery, 4500),
      ]);

      for (const r of [rxRes, fdaRes, dmRes]) {
        providerStatus.push({
          provider: r.provider,
          status: r.status,
          latencyMs: r.latencyMs,
          message: r.message ?? `${r.candidates.length} candidate(s)`,
        });
        externalCandidates.push(...r.candidates);
      }

      // Persist retrieved external candidates into cache & reference library (NOT as purchasable products!)
      if (externalCandidates.length > 0) {
        const existingCache = await repos.intelligenceCache.findOne(
          (c) => c.cacheKey === cacheKey
        );
        if (existingCache) {
          await repos.intelligenceCache
            .update(existingCache.id, {
              payload: externalCandidates,
              expiresAt: new Date(Date.now() + CACHE_TTL_MS).toISOString(),
              hitCount: existingCache.hitCount + 1,
              status: "ok",
            })
            .catch(() => {});
        } else {
          await repos.intelligenceCache
            .create({
              cacheKey,
              query: rawQuery,
              normalizedQuery: norm,
              provider: "multi-provider",
              payload: externalCandidates,
              expiresAt: new Date(Date.now() + CACHE_TTL_MS).toISOString(),
              hitCount: 1,
              status: "ok",
            })
            .catch(() => {});
        }
      }
    }
  } else if (!allowExternal) {
    providerStatus.push({
      provider: "External Providers",
      status: "skipped",
      latencyMs: 0,
      message: options.barcode
        ? "Barcode lookup uses local catalogue"
        : "Local matches sufficient or external lookup disabled",
    });
  }

  // Merge external references without duplicating existing local entries
  const existingNames = new Set(
    scoredLocal.map((s) => normalizeQuery(s.reference.brandName))
  );

  const mergedResults: IntelligenceSearchResult[] = [...scoredLocal];
  for (const cand of externalCandidates) {
    const brand = cand.brandName || cand.canonicalName || rawQuery;
    const brandNorm = normalizeQuery(brand);
    if (!brandNorm || existingNames.has(brandNorm)) continue;
    existingNames.add(brandNorm);

    // Save reference into shared library so future offline queries reuse it
    let storedRef = allRefs.find(
      (r) =>
        normalizeQuery(r.canonicalName) === normalizeQuery(cand.canonicalName || brand)
    );
    if (!storedRef) {
      storedRef = await repos.medicineReferences.create({
        canonicalName: cand.canonicalName || brand,
        brandName: brand,
        genericName: cand.genericName || brand,
        manufacturer: cand.manufacturer || "Not specified (external source)",
        activeIngredients: cand.activeIngredients ?? [cand.genericName || brand],
        saltComposition: cand.saltComposition || cand.genericName || "Verify on label",
        strength: cand.strength || "Verify strength",
        dosageForm: cand.dosageForm || "Unspecified",
        packageSize: cand.packageSize || "Not specified",
        categorySlug: "pain-fever",
        barcode: null,
        rxNormCui: cand.rxNormCui ?? null,
        ndcCodes: cand.ndcCodes ?? [],
        description: cand.description || "Retrieved from external medical reference provider.",
        approvedUses: (cand.approvedUses ?? []).filter(Boolean),
        safetyInformation: [],
        sideEffects: (cand.sideEffects ?? []).filter(Boolean),
        contraindications: (cand.contraindications ?? []).filter(Boolean),
        warnings: (cand.warnings ?? []).filter(Boolean),
        storageInstructions: cand.storageInstructions || "Refer to printed packaging.",
        prescriptionClass: cand.prescriptionClass || "Unknown",
        imageUrl: null,
        imageAttribution: null,
        marketPriority: cand.marketPriority || "US",
        isVerifiedReference: false,
        isDemoData: false,
        fieldProvenance: cand.fieldProvenance ?? {},
        missingFields: cand.missingFields ?? ["packageSize", "imageUrl"],
        conflicts: [],
        lastRetrievedAt: retrievedAt,
        searchKeywords: [brandNorm, norm],
      });
    }

    mergedResults.push({
      reference: storedRef,
      matchScore: 68,
      matchReason: `Retrieved via ${Object.values(storedRef.fieldProvenance)[0]?.sourceName ?? "external provider"}`,
      isAmbiguous: true,
      commercialProduct: null,
      inStock: false,
      sourcesConsulted: Object.values(storedRef.fieldProvenance).map((p) => p.sourceName),
    });
  }

  // Flag ambiguity if top two matches are very close in score
  if (mergedResults.length >= 2) {
    const first = mergedResults[0]!;
    const second = mergedResults[1]!;
    if (first.matchScore - second.matchScore <= 8 && first.matchScore < 98) {
      first.isAmbiguous = true;
      second.isAmbiguous = true;
    }
  }

  return {
    query: rawQuery,
    normalizedQuery: norm,
    results: mergedResults.slice(0, limit),
    providerStatus,
    cached: cachedExternal,
    retrievedAt,
    disclaimer,
  };
}

/**
 * Extracts structured medicine metadata hints from packaging text or OCR output.
 * Never claims authenticity and never identifies loose pills solely by color/shape.
 */
export function parsePackagingText(rawText: string): {
  extractedName: string | null;
  strength: string | null;
  batchNumber: string | null;
  expiryDate: string | null;
  barcode: string | null;
  manufacturerHint: string | null;
  warnings: string[];
} {
  const text = rawText.replace(/\r/g, "\n").trim();
  const warnings: string[] = [];

  const barcodeMatch = text.match(/\b(\d{8}|\d{12,14})\b/);
  const strengthMatch = text.match(/\b(\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu|%)(?:\s*\/\s*\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu))?)\b/i);
  const batchMatch = text.match(/(?:B\.?\s*No\.?|Batch(?:\s*No\.?)?|Lot)\s*[:\-]?\s*([A-Z0-9\-\/]{4,18})/i);
  const expiryMatch = text.match(/(?:Exp\.?|Expiry|EXP\.?)\s*[:\-]?\s*(\d{2}[\/\-]\d{2,4}|[A-Za-z]{3}[\s\-]?\d{2,4})/i);

  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length >= 3 && !/^(b\.?\s*no|batch|exp|mrp|mfg|m\.?r\.?p)/i.test(l));

  const extractedName = lines[0]?.slice(0, 64) ?? null;
  const mfgLine = lines.find((l) => /(labs|pharma|healthcare|ltd|limited|cipla|sun|alkem|gsk|sanofi|micro|torrent|usv|glenmark|fdc|alembic)/i.test(l)) ?? null;

  if (!strengthMatch) {
    warnings.push("Strength was not confidently detected — please verify against the printed strip or box.");
  }
  if (!expiryMatch) {
    warnings.push("Expiry date could not be read reliably.");
  }
  warnings.push("OCR extraction does not verify medicine authenticity. Always confirm with a pharmacist.");

  return {
    extractedName,
    strength: strengthMatch?.[1]?.trim() ?? null,
    batchNumber: batchMatch?.[1]?.trim() ?? null,
    expiryDate: expiryMatch?.[1]?.trim() ?? null,
    barcode: barcodeMatch?.[1] ?? null,
    manufacturerHint: mfgLine,
    warnings,
  };
}
