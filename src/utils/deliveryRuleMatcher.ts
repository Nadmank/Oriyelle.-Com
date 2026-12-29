import type {DeliveryZoneConfig} from '../types';

export const DEFAULT_FALLBACK_DELIVERY_CHARGE = 60;

export interface ResolvedAddressDelivery {
  charge: number;
  matchedRule: DeliveryZoneConfig | null;
  matchedKeyword: string | null;
  labelBn: string;
  labelEn: string;
  etaBn?: string;
  etaEn?: string;
  isFallback: boolean;
}

/**
 * Normalizes Bengali and English address text so free-text area, road, and lane
 * matching stays tolerant of spacing, punctuation, casing, and Bengali Nukta variants.
 */
export function normalizeLocationText(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/\u09DF/g, '\u09AF\u09BC') // য় -> য + ়
    .replace(/\u09DC/g, '\u09A1\u09BC') // ড় -> ড + ়
    .replace(/\u09DD/g, '\u09A2\u09BC') // ঢ় -> ঢ + ়
    .replace(/[\u0964,;/|\\()[\]{}]+/g, ' ')
    .replace(/[.\-_:#]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripDistanceHints(text: string): string {
  return text
    .replace(/\([^)]*\)/g, ' ')
    .replace(/—.*$/g, ' ')
    .trim();
}

/**
 * Splits a rule's free-text keywords (or legacy label) into matchable phrases.
 */
export function extractRuleKeywords(rule: DeliveryZoneConfig): string[] {
  const candidates: string[] = [];

  if (typeof rule.keywords === 'string' && rule.keywords.trim()) {
    candidates.push(...rule.keywords.split(/[,،;/|\n]+/));
  }

  if (typeof rule.labelBn === 'string' && rule.labelBn.trim()) {
    const cleanedBn = stripDistanceHints(rule.labelBn);
    candidates.push(cleanedBn);
    candidates.push(...cleanedBn.split(/[,،;/|\n]+/));
  }

  if (typeof rule.labelEn === 'string' && rule.labelEn.trim()) {
    const cleanedEn = stripDistanceHints(rule.labelEn);
    candidates.push(cleanedEn);
    candidates.push(...cleanedEn.split(/[,،;/|\n]+/));
  }

  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of candidates) {
    const norm = normalizeLocationText(part);
    if (!norm || norm.length < 2) continue;
    if (seen.has(norm)) continue;
    seen.add(norm);
    out.push(norm);
  }
  return out;
}

/**
 * Matches a customer's free-text address against admin-configured area/road/lane rules.
 * The longest matching phrase wins so a specific lane/road rule overrides a broader area rule.
 */
export function resolveDeliveryChargeByAddress(input: {
  address: string;
  rules?: DeliveryZoneConfig[];
  defaultCharge?: number;
}): ResolvedAddressDelivery {
  const fallbackCharge = Math.max(
    0,
    Math.round(
      typeof input.defaultCharge === 'number' &&
        Number.isFinite(input.defaultCharge)
        ? input.defaultCharge
        : DEFAULT_FALLBACK_DELIVERY_CHARGE,
    ),
  );

  const normalizedAddress = normalizeLocationText(input.address);
  const rules = Array.isArray(input.rules) ? input.rules : [];

  if (!normalizedAddress || rules.length === 0) {
    return {
      charge: fallbackCharge,
      matchedRule: null,
      matchedKeyword: null,
      labelBn: 'সাধারণ ডেলিভারি চার্জ',
      labelEn: 'Standard Delivery Charge',
      isFallback: true,
    };
  }

  let bestRule: DeliveryZoneConfig | null = null;
  let bestKeyword: string | null = null;

  for (const rule of rules) {
    if (!rule || rule.active === false) continue;
    const keywords = extractRuleKeywords(rule);
    for (const kw of keywords) {
      if (!normalizedAddress.includes(kw)) continue;
      if (!bestKeyword || kw.length > bestKeyword.length) {
        bestRule = rule;
        bestKeyword = kw;
      }
    }
  }

  if (!bestRule) {
    return {
      charge: fallbackCharge,
      matchedRule: null,
      matchedKeyword: null,
      labelBn: 'সাধারণ ডেলিভারি চার্জ',
      labelEn: 'Standard Delivery Charge',
      isFallback: true,
    };
  }

  const ruleCharge = Math.max(0, Math.round(Number(bestRule.charge) || 0));
  return {
    charge: ruleCharge,
    matchedRule: bestRule,
    matchedKeyword: bestKeyword,
    labelBn: bestRule.labelBn || bestKeyword || 'নির্ধারিত এলাকা',
    labelEn: bestRule.labelEn || bestRule.labelBn || bestKeyword || 'Matched area',
    etaBn: bestRule.etaBn || undefined,
    etaEn: bestRule.etaEn || undefined,
    isFallback: false,
  };
}
