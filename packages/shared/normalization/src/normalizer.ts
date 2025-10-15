import type { CatalogEntry, Category, NormalizationInput, NormalizationResult } from "./types";
import {
  buildAliasStructures,
  loadCatalog,
  ratio,
  type AliasEntry,
  type CatalogStructures
} from "./catalog";
import { extractCandidateSegments, canonicalize, inferCategory } from "./utils";
import { parseCapacityFromText } from "./capacity";
import { normaliseColor } from "./color";
import { buildNormalizedKey } from "./normalizedKey";

const RATIO_THRESHOLD = 0.82;
const CATEGORY_ORDER: Category[] = ["iphone", "ipad", "mac", "watch", "airpods"];

export class NormalizationEngine {
  readonly catalog: CatalogStructures;

  constructor(structures: CatalogStructures) {
    this.catalog = structures;
  }

  static fromRawCatalog(raw: unknown): NormalizationEngine {
    const entries = loadCatalog(raw);
    const structures = buildAliasStructures(entries);
    return new NormalizationEngine(structures);
  }

  normalize(input: NormalizationInput): NormalizationResult {
    const textParts: string[] = [input.title];
    if (input.body) {
      textParts.push(input.body);
    }
    const combinedText = textParts.filter(Boolean).join(" ").trim();

    let category: Category | null =
      input.categoryHint ?? inferCategory(combinedText, input.categoryHint ?? null);

    let entry: CatalogEntry | null =
      this.findByProductHint(input.productHint, category) ??
      (combinedText ? this.chooseProductEntry(combinedText, category) : null);

    if (entry) {
      category = entry.category;
    }

    const capacityHint = input.capacityHintGb ?? null;
    let capacityGb = capacityHint;
    if (capacityGb == null && combinedText) {
      capacityGb = parseCapacityFromText(combinedText);
    }

    let capacityLabel: string | null = null;
    if (entry && typeof capacityGb === "number") {
      const direct = entry.capacityLookup.get(capacityGb);
      if (direct) {
        capacityLabel = direct;
      } else {
        const near =
          entry.capacityLookup.get(capacityGb - 1) ?? entry.capacityLookup.get(capacityGb + 1);
        if (near) {
          capacityLabel = near;
        }
      }
    }

    const color = normaliseColor(entry, input.colorHint ?? null, combinedText);

    const normalizedKey = buildNormalizedKey({
      category,
      productName: entry?.product ?? null,
      capacityGb,
      chip: input.chip ?? null,
      ramGb: input.ramGb ?? null,
      ssdGb: input.ssdGb ?? null,
      year: input.year ?? null
    });

    return {
      matched: Boolean(entry),
      category,
      productName: entry?.product ?? input.productHint ?? null,
      modelNumber: entry?.modelNumber ?? input.modelNumberHint ?? null,
      capacityGb: capacityGb ?? null,
      capacityLabel,
      color,
      normalizedKey
    };
  }

  private findByProductHint(hint?: string | null, categoryHint?: Category | null): CatalogEntry | null {
    if (!hint) {
      return null;
    }
    const normalized = canonicalize(hint);
    if (!normalized) {
      return null;
    }
    const candidates = this.catalog.aliasIndex.get(normalized);
    if (candidates && candidates.length) {
      if (categoryHint) {
        const match = candidates.find((item) => item.category === categoryHint);
        if (match) {
          return match;
        }
      }
      return candidates[0];
    }
    for (const entry of this.catalog.entries) {
      if (entry.productNorm === normalized) {
        if (!categoryHint || entry.category === categoryHint) {
          return entry;
        }
      }
    }
    return null;
  }

  private chooseProductEntry(text: string, categoryHint: Category | null): CatalogEntry | null {
    const segments = extractCandidateSegments(text);
    const normalizedSegments = segments
      .map((segment) => [segment, canonicalize(segment)] as const)
      .filter(([, norm]) => Boolean(norm));
    if (!normalizedSegments.length) {
      return null;
    }

    const order: Array<Category | null> = [];
    if (categoryHint) {
      order.push(categoryHint);
    }
    for (const cat of CATEGORY_ORDER) {
      if (!order.includes(cat)) {
        order.push(cat);
      }
    }
    order.push(null);

    let bestEntry: CatalogEntry | null = null;
    let bestScore = 0;

    const evaluate = (aliases: AliasEntry[], preferredCategory: Category | null) => {
      for (const alias of aliases) {
        for (let index = 0; index < normalizedSegments.length; index += 1) {
          const [segmentOriginal, segmentNorm] = normalizedSegments[index];
          if (!segmentNorm) {
            continue;
          }
          let scoreRatio = 0;
          if (segmentNorm.includes(alias.alias)) {
            scoreRatio = 1;
          } else {
            scoreRatio = ratio(segmentNorm, alias.alias);
            if (scoreRatio < RATIO_THRESHOLD) {
              continue;
            }
          }
          let score = scoreRatio * 100 + alias.length;
          if (categoryHint && alias.entry.category === categoryHint) {
            score += 15;
          }
          if (preferredCategory && alias.entry.category === preferredCategory) {
            score += 5;
          }
          if (index === 0) {
            score += 2;
          }
          if (score > bestScore) {
            bestScore = score;
            bestEntry = alias.entry;
          }
          break;
        }
        if (bestScore > 0 && bestEntry) {
          // Short-circuit if we have a strong match.
          if (bestScore >= 185) {
            return;
          }
        }
      }
    };

    for (const category of order) {
      if (category) {
        const aliases = this.catalog.byCategory.get(category);
        if (!aliases || !aliases.length) {
          continue;
        }
        evaluate(aliases, category);
        if (bestEntry) {
          break;
        }
      } else {
        evaluate(this.catalog.all, null);
        if (bestEntry) {
          break;
        }
      }
    }

    if (bestEntry) {
      return bestEntry;
    }

    // Fallback: direct product_norm inclusion
    const primaryNorm = normalizedSegments[0][1];
    if (!primaryNorm) {
      return null;
    }
    const candidateList: Array<{ length: number; entry: CatalogEntry }> = [];
    const candidateCategories: Array<Category | null> = [];
    if (categoryHint) {
      candidateCategories.push(categoryHint);
    }
    candidateCategories.push(null);

    for (const cat of candidateCategories) {
      for (const entry of this.catalog.entries) {
        if (cat && entry.category !== cat) {
          continue;
        }
        if (entry.productNorm && primaryNorm.includes(entry.productNorm)) {
          candidateList.push({ length: entry.productNorm.length, entry });
        }
      }
      if (candidateList.length > 0) {
        break;
      }
    }

    if (!candidateList.length) {
      return null;
    }

    candidateList.sort((a, b) => b.length - a.length);
    return candidateList[0].entry;
  }
}
