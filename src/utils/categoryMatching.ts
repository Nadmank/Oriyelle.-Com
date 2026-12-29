import type {ClothingItem} from '../types';

export const CATEGORY_FILTER_ALL = 'সব';
export const CATEGORY_GROUP_MEN = 'ছেলেদের পোশাক';
export const CATEGORY_GROUP_WOMEN = 'মেয়েদের পোশাক';
export const CATEGORY_GROUP_WINTER = 'শীতের পোশাক';
export const CATEGORY_GROUP_FABRIC = 'থান/গজ কাপড়';

export const matchesMensCategory = (category: string): boolean => {
  const c = category.trim().toLowerCase();
  return (
    c === 'ছেলেদের পোশাক' ||
    c.includes('ছেলেদের') ||
    c.includes("men's") ||
    c.includes('mens ') ||
    c === 'men'
  );
};

export const matchesWomensCategory = (category: string): boolean => {
  const c = category.trim().toLowerCase();
  return (
    c.includes('মেয়েদের') ||
    c.includes('ওড়না') ||
    c.includes('থ্রি-পিস') ||
    c.includes('রেডিমেড') ||
    c.includes("women's") ||
    c.includes('womens ') ||
    c === 'women'
  );
};

export const matchesWinterCategory = (category: string): boolean => {
  const c = category.trim().toLowerCase();
  return c.includes('শীত') || c.includes('winter');
};

export const matchesFabricCategory = (category: string): boolean => {
  const c = category.trim().toLowerCase();
  return c.includes('থান') || c.includes('গজ') || c.includes('fabric');
};

/**
 * Matches a product's raw category string (Bangla or English) against either
 * a curated shelf group or an exact seller/admin category name.
 */
export function matchesCategoryFilter(
  itemCategory: string,
  selectedCategory: string,
): boolean {
  const target = selectedCategory.trim();
  if (!target || target === CATEGORY_FILTER_ALL) return true;
  if (itemCategory.trim().toLowerCase() === target.toLowerCase()) return true;

  if (target === CATEGORY_GROUP_MEN) return matchesMensCategory(itemCategory);
  if (target === CATEGORY_GROUP_WOMEN) return matchesWomensCategory(itemCategory);
  if (target === CATEGORY_GROUP_WINTER) return matchesWinterCategory(itemCategory);
  if (target === CATEGORY_GROUP_FABRIC) return matchesFabricCategory(itemCategory);

  return false;
}

export function countItemsForCategory(
  clothing: ClothingItem[],
  categoryKey: string,
): number {
  const seen = new Set<string>();
  let count = 0;
  for (const item of clothing) {
    if (seen.has(item.id)) continue;
    if (matchesCategoryFilter(item.category || '', categoryKey)) {
      seen.add(item.id);
      count += 1;
    }
  }
  return count;
}
