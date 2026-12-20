import type { FieldProvenance, MedicineReference } from "@/types/domain";
import { levenshtein, normalizeQuery } from "@/lib/utils";
import { safeFetchBuffer } from "@/server/security/ssrf";

export interface ProviderQueryResult {
  provider: string;
  status: "ok" | "skipped" | "offline" | "error";
  latencyMs: number;
  message?: string;
  candidates: Partial<MedicineReference>[];
}

function makeProvenance(
  sourceName: string,
  market: "IN" | "US" | "GLOBAL",
  confidence: number,
  sourceUrl?: string
): FieldProvenance {
  return {
    sourceName,
    sourceUrl: sourceUrl ?? null,
    market,
    retrievedAt: new Date().toISOString(),
    confidence,
  };
}

/**
 * Computes fuzzy relevance score (0..100) between normalized query and a MedicineReference.
 */
export function scoreLocalMedicineMatch(
  rawQuery: string,
  ref: MedicineReference
): { score: number; reason: string } {
  const q = normalizeQuery(rawQuery);
  if (!q) return { score: 0, reason: "" };

  // Barcode exact match
  if (ref.barcode && ref.barcode.replace(/\D/g, "") === q.replace(/\D/g, "") && q.replace(/\D/g, "").length >= 8) {
    return { score: 100, reason: "Exact barcode match" };
  }

  const brand = normalizeQuery(ref.brandName);
  const canonical = normalizeQuery(ref.canonicalName);
  const generic = normalizeQuery(ref.genericName);
  const salt = normalizeQuery(ref.saltComposition);
  const mfg = normalizeQuery(ref.manufacturer);
  const strength = normalizeQuery(ref.strength);

  if (brand === q || canonical === q) {
    return { score: 99, reason: "Exact brand name match" };
  }
  if (generic === q) {
    return { score: 95, reason: "Exact generic name match" };
  }
  if (brand.startsWith(q) || canonical.startsWith(q)) {
    return { score: 92, reason: "Brand prefix match" };
  }
  if (generic.startsWith(q) || salt.startsWith(q)) {
    return { score: 86, reason: "Generic / composition prefix match" };
  }

  // Multi-token match (handles "dolo 650", "amoxicillin 500", "micro labs paracetamol")
  const tokens = q.split(" ").filter((t) => t.length >= 2);
  const haystack = `${canonical} ${brand} ${generic} ${salt} ${mfg} ${strength} ${ref.searchKeywords.join(" ")}`.toLowerCase();
  if (tokens.length > 0) {
    const matchedTokens = tokens.filter((t) => haystack.includes(t));
    if (matchedTokens.length === tokens.length) {
      return {
        score: Math.min(90, 74 + tokens.length * 4),
        reason: `Matched all query tokens (${matchedTokens.join(", ")})`,
      };
    }
    if (matchedTokens.length > 0) {
      const ratio = matchedTokens.length / tokens.length;
      if (ratio >= 0.5) {
        return {
          score: Math.round(52 + ratio * 28),
          reason: `Partial match (${matchedTokens.join(", ")})`,
        };
      }
    }
  }

  // Typo-tolerant Levenshtein match against brand/generic/keywords
  const candidates = [
    brand.split(" ")[0] ?? "",
    brand,
    generic.split("+")[0]?.trim() ?? "",
    ...ref.activeIngredients.map((i) => normalizeQuery(i)),
  ].filter(Boolean);

  let bestDist = Infinity;
  let bestTarget = "";
  for (const cand of candidates) {
    const dist = levenshtein(q.slice(0, 24), cand.slice(0, 24));
    if (dist < bestDist) {
      bestDist = dist;
      bestTarget = cand;
    }
  }

  const maxAllowed = q.length <= 4 ? 1 : q.length <= 7 ? 2 : 3;
  if (bestDist <= maxAllowed && bestTarget.length >= 3) {
    return {
      score: Math.max(48, 78 - bestDist * 10),
      reason: `Typo-tolerant match ("${bestTarget}")`,
    };
  }

  return { score: 0, reason: "" };
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 4500): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json", "User-Agent": "MEDICART-Academic/1.0" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function queryRxNormProvider(
  query: string,
  timeoutMs = 4500
): Promise<ProviderQueryResult> {
  const started = Date.now();
  try {
    const url = `https://rxnav.nlm.nih.gov/REST/approximateTerm.json?term=${encodeURIComponent(
      query
    )}&maxEntries=4`;
    const json = (await fetchJsonWithTimeout(url, timeoutMs)) as {
      approximateGroup?: {
        candidate?: Array<{ rxcui?: string; name?: string; score?: string }>;
      };
    };
    const items = json?.approximateGroup?.candidate ?? [];
    const seen = new Set<string>();
    const candidates: Partial<MedicineReference>[] = [];

    for (const item of items) {
      if (!item.rxcui || seen.has(item.rxcui)) continue;
      seen.add(item.rxcui);
      const name = item.name?.trim() || query;
      candidates.push({
        canonicalName: name,
        brandName: name,
        genericName: name,
        rxNormCui: item.rxcui,
        marketPriority: "US",
        description: `Retrieved from NIH RxNorm normalized terminology (RxCUI: ${item.rxcui}). US reference terminology — verify Indian brand, pricing, and prescription classification locally.`,
        fieldProvenance: {
          canonicalName: makeProvenance("NIH RxNorm API", "US", 0.82, `https://rxnav.nlm.nih.gov/REST/rxcui/${item.rxcui}.json`),
          rxNormCui: makeProvenance("NIH RxNorm API", "US", 0.95, `https://rxnav.nlm.nih.gov/REST/rxcui/${item.rxcui}.json`),
        },
        missingFields: ["manufacturer", "packageSize", "prescriptionClass"],
      });
    }

    return {
      provider: "NIH RxNorm",
      status: "ok",
      latencyMs: Date.now() - started,
      candidates,
    };
  } catch (err) {
    return {
      provider: "NIH RxNorm",
      status: "offline",
      latencyMs: Date.now() - started,
      message: (err as Error).name === "AbortError" ? "Timed out" : (err as Error).message,
      candidates: [],
    };
  }
}

export async function queryOpenFdaProvider(
  query: string,
  timeoutMs = 5000
): Promise<ProviderQueryResult> {
  const started = Date.now();
  try {
    const clean = query.replace(/["'\\]/g, "").trim();
    const url = `https://api.fda.gov/drug/label.json?search=(openfda.brand_name:${encodeURIComponent(
      `"${clean}"`
    )}+OR+openfda.generic_name:${encodeURIComponent(`"${clean}"`)})&limit=3`;
    const json = (await fetchJsonWithTimeout(url, timeoutMs)) as {
      results?: Array<{
        openfda?: {
          brand_name?: string[];
          generic_name?: string[];
          manufacturer_name?: string[];
          substance_name?: string[];
          route?: string[];
          product_type?: string[];
          product_ndc?: string[];
          rxcui?: string[];
        };
        indications_and_usage?: string[];
        warnings?: string[];
        adverse_reactions?: string[];
        contraindications?: string[];
        storage_and_handling?: string[];
      }>;
    };

    const results = json?.results ?? [];
    const candidates: Partial<MedicineReference>[] = results.map((r) => {
      const brand = r.openfda?.brand_name?.[0] ?? query;
      const generic = r.openfda?.generic_name?.[0] ?? brand;
      const mfg = r.openfda?.manufacturer_name?.[0] ?? "Not specified";
      const ingredients = r.openfda?.substance_name ?? [generic];
      const descSource = r.indications_and_usage?.[0]?.slice(0, 420) ?? "";
      return {
        canonicalName: brand,
        brandName: brand,
        genericName: generic,
        manufacturer: mfg,
        activeIngredients: ingredients,
        saltComposition: ingredients.join(" + "),
        dosageForm: r.openfda?.route?.[0] ?? "Unspecified",
        ndcCodes: r.openfda?.product_ndc ?? [],
        rxNormCui: r.openfda?.rxcui?.[0] ?? null,
        marketPriority: "US",
        prescriptionClass: "Unknown", // Never treat US label status as authoritative for India!
        description: descSource
          ? `${descSource}${descSource.length >= 420 ? "…" : ""}`
          : "US FDA drug label entry retrieved. Verify Indian market classification and pricing locally.",
        approvedUses: r.indications_and_usage ? [r.indications_and_usage[0]?.slice(0, 260) ?? ""] : [],
        warnings: r.warnings ? [r.warnings[0]?.slice(0, 260) ?? ""] : [],
        sideEffects: r.adverse_reactions ? [r.adverse_reactions[0]?.slice(0, 260) ?? ""] : [],
        contraindications: r.contraindications ? [r.contraindications[0]?.slice(0, 260) ?? ""] : [],
        storageInstructions: r.storage_and_handling?.[0]?.slice(0, 200) ?? "Check manufacturer label.",
        fieldProvenance: {
          brandName: makeProvenance("openFDA Drug Label", "US", 0.88, "https://open.fda.gov/apis/drug/label/"),
          warnings: makeProvenance("openFDA Drug Label", "US", 0.88, "https://open.fda.gov/apis/drug/label/"),
          prescriptionClass: makeProvenance("Unmapped for India (US source only)", "US", 0.2),
        },
        missingFields: ["packageSize", "indianPrescriptionClass"],
      };
    });

    return {
      provider: "openFDA",
      status: "ok",
      latencyMs: Date.now() - started,
      candidates,
    };
  } catch (err) {
    return {
      provider: "openFDA",
      status: "offline",
      latencyMs: Date.now() - started,
      message: (err as Error).name === "AbortError" ? "Timed out" : (err as Error).message,
      candidates: [],
    };
  }
}

export async function queryDailyMedProvider(
  query: string,
  timeoutMs = 5000
): Promise<ProviderQueryResult> {
  const started = Date.now();
  try {
    const url = `https://dailymed.nlm.nih.gov/dailymed/services/v2/spls.json?drug_name=${encodeURIComponent(
      query
    )}&pagesize=3`;
    const json = (await fetchJsonWithTimeout(url, timeoutMs)) as {
      data?: Array<{ setid?: string; title?: string; published_date?: string }>;
    };
    const candidates: Partial<MedicineReference>[] = (json?.data ?? []).map((item) => ({
      canonicalName: item.title?.slice(0, 90) ?? query,
      brandName: item.title?.split("[")[0]?.trim() ?? query,
      genericName: query,
      marketPriority: "US",
      description: `NLM DailyMed Structured Product Label (${item.published_date ?? "date unavailable"}). Verify local Indian formulation before dispensing.`,
      fieldProvenance: {
        canonicalName: makeProvenance(
          "NLM DailyMed",
          "US",
          0.84,
          item.setid ? `https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=${item.setid}` : "https://dailymed.nlm.nih.gov/"
        ),
      },
      missingFields: ["strength", "packageSize", "prescriptionClass"],
    }));
    return {
      provider: "DailyMed",
      status: "ok",
      latencyMs: Date.now() - started,
      candidates,
    };
  } catch (err) {
    return {
      provider: "DailyMed",
      status: "offline",
      latencyMs: Date.now() - started,
      message: (err as Error).name === "AbortError" ? "Timed out" : (err as Error).message,
      candidates: [],
    };
  }
}

export async function queryPubChemIngredient(
  ingredient: string,
  timeoutMs = 4500
): Promise<{ formula?: string; molecularWeight?: string; cid?: number; sourceUrl?: string } | null> {
  try {
    const url = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(
      ingredient
    )}/property/MolecularFormula,MolecularWeight/JSON`;
    const json = (await fetchJsonWithTimeout(url, timeoutMs)) as {
      PropertyTable?: {
        Properties?: Array<{ CID?: number; MolecularFormula?: string; MolecularWeight?: string }>;
      };
    };
    const prop = json?.PropertyTable?.Properties?.[0];
    if (!prop?.CID) return null;
    return {
      cid: prop.CID,
      formula: prop.MolecularFormula,
      molecularWeight: prop.MolecularWeight,
      sourceUrl: `https://pubchem.ncbi.nlm.nih.gov/compound/${prop.CID}`,
    };
  } catch {
    return null;
  }
}

/**
 * Safely attempts to validate & download a permitted external image URL with SSRF protection.
 */
export async function validateAndFetchSafeImage(
  imageUrl: string,
  timeoutMs = 6000
): Promise<{ buffer: Buffer; mimeType: string; finalUrl: string }> {
  const { buffer, contentType, finalUrl } = await safeFetchBuffer(imageUrl, {
    timeoutMs,
    maxBytes: 4 * 1024 * 1024,
    allowedContentTypes: ["image/jpeg", "image/png", "image/webp"],
    maxRedirects: 3,
  });
  if (buffer.length < 128) {
    throw new Error("Downloaded image is too small to be valid");
  }
  return { buffer, mimeType: contentType, finalUrl };
}
