import type {ClothingItem, OfferSettings} from '../types';
import type {SellerLocationsMap} from '../config/gazipurLocations';

const CACHE_KEY = 'oriyelle_catalog_cache_v1';
const MAX_CACHE_CHARS = 1_500_000;

export interface CatalogCachePayload {
  version: 1;
  savedAt: number;
  clothing: ClothingItem[];
  offerSettings?: OfferSettings;
  sellerLocations?: SellerLocationsMap;
}

export function readCatalogCache(): CatalogCachePayload | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CatalogCachePayload> | null;
    if (
      !parsed ||
      parsed.version !== 1 ||
      !Array.isArray(parsed.clothing) ||
      typeof parsed.savedAt !== 'number'
    ) {
      return null;
    }
    const filteredClothing = parsed.clothing.filter((item) => {
      const name = String(item?.name || '').toLowerCase();
      const id = String(item?.id || '').toLowerCase();
      return !name.includes('esmara') && !id.includes('esmara');
    });
    return {
      version: 1,
      savedAt: parsed.savedAt,
      clothing: filteredClothing,
      offerSettings: parsed.offerSettings,
      sellerLocations: parsed.sellerLocations,
    };
  } catch {
    return null;
  }
}

export function writeCatalogCache(patch: {
  clothing?: ClothingItem[];
  offerSettings?: OfferSettings;
  sellerLocations?: SellerLocationsMap;
}): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    const existing = readCatalogCache();
    const next: CatalogCachePayload = {
      version: 1,
      savedAt: Date.now(),
      clothing: patch.clothing ?? existing?.clothing ?? [],
      offerSettings: patch.offerSettings ?? existing?.offerSettings,
      sellerLocations: patch.sellerLocations ?? existing?.sellerLocations,
    };
    const serialized = JSON.stringify(next);
    if (serialized.length > MAX_CACHE_CHARS) {
      return;
    }
    window.localStorage.setItem(CACHE_KEY, serialized);
  } catch {
    // Ignore storage quota or private-mode errors safely
  }
}
