import {useMemo} from 'react';
import {ArrowLeft, ArrowRight, ChevronRight, LayoutGrid, Tag} from 'lucide-react';
import type {ClothingItem} from '../types';
import type {Language} from '../i18n/translations';
import {localizeCategory} from '../i18n/catalogText';
import {
  CATEGORY_GROUP_FABRIC,
  CATEGORY_GROUP_MEN,
  CATEGORY_GROUP_WINTER,
  CATEGORY_GROUP_WOMEN,
  countItemsForCategory,
  matchesFabricCategory,
  matchesMensCategory,
  matchesWinterCategory,
  matchesWomensCategory,
} from '../utils/categoryMatching';

import catMensImg from '../assets/images/cat_mens_fashion_1798554135208.webp';
import catWomensImg from '../assets/images/cat_womens_fashion_1798554135922.webp';
import catWinterImg from '../assets/images/cat_winter_collection_1798554137697.webp';
import catFabricImg from '../assets/images/cat_fabric_yards_1798554138362.webp';

interface CategoriesPageProps {
  clothing: ClothingItem[];
  loading: boolean;
  lang: Language;
  onBackHome: () => void;
  onSelectCategory: (category: string) => void;
  onViewAllProducts: () => void;
}

interface FeaturedCategoryCard {
  id: string;
  targetCategory: string;
  labelEn: string;
  labelBn: string;
  subtitleEn: string;
  subtitleBn: string;
  imageUrl: string;
}

const FEATURED_CATEGORIES: FeaturedCategoryCard[] = [
  {
    id: 'men',
    targetCategory: CATEGORY_GROUP_MEN,
    labelEn: "Men's Fashion",
    labelBn: 'ছেলেদের ফ্যাশন',
    subtitleEn: 'Shirts, t-shirts, panjabi & everyday wear',
    subtitleBn: 'শার্ট, টি-শার্ট, পাঞ্জাবি ও দৈনন্দিন পোশাক',
    imageUrl: catMensImg,
  },
  {
    id: 'women',
    targetCategory: CATEGORY_GROUP_WOMEN,
    labelEn: "Women's Fashion",
    labelBn: 'মেয়েদের ফ্যাশন',
    subtitleEn: 'Modest wear, dupatta, three-piece & more',
    subtitleBn: 'ওড়না, থ্রি-পিস ও আধুনিক কালেকশন',
    imageUrl: catWomensImg,
  },
  {
    id: 'winter',
    targetCategory: CATEGORY_GROUP_WINTER,
    labelEn: 'Winter Collection',
    labelBn: 'শীতের কালেকশন',
    subtitleEn: 'Warm knits, hoodies, jackets & winter tops',
    subtitleBn: 'সোয়েটার, হুডি, জ্যাকেট ও শীতের পোশাক',
    imageUrl: catWinterImg,
  },
  {
    id: 'fabric',
    targetCategory: CATEGORY_GROUP_FABRIC,
    labelEn: 'Fabric & Yards',
    labelBn: 'ফ্যাব্রিক ও গজ কাপড়',
    subtitleEn: 'Premium cotton, lawn & dress materials',
    subtitleBn: 'মানসম্মত সুতি, লন ও থান কাপড়',
    imageUrl: catFabricImg,
  },
];

function TripleArrow({className = ''}: {className?: string}) {
  return (
    <span className={`inline-flex items-center shrink-0 ${className}`} aria-hidden="true">
      <ChevronRight className="w-3.5 h-3.5 -mr-2" strokeWidth={2.2} />
      <ChevronRight className="w-3.5 h-3.5 -mr-2" strokeWidth={2.2} />
      <ChevronRight className="w-3.5 h-3.5" strokeWidth={2.2} />
    </span>
  );
}

export function CategoriesPage({
  clothing,
  loading,
  lang,
  onBackHome,
  onSelectCategory,
  onViewAllProducts,
}: CategoriesPageProps) {
  const {featuredWithCounts, extraCategories} = useMemo(() => {
    const featured = FEATURED_CATEGORIES.map((cat) => ({
      ...cat,
      count: countItemsForCategory(clothing, cat.targetCategory),
    }));

    const seenExtra = new Set<string>();
    const extras: Array<{name: string; count: number}> = [];

    for (const item of clothing) {
      const raw = item.category?.trim();
      if (!raw) continue;
      if (
        matchesMensCategory(raw) ||
        matchesWomensCategory(raw) ||
        matchesWinterCategory(raw) ||
        matchesFabricCategory(raw)
      ) {
        continue;
      }
      const key = raw.toLowerCase();
      if (seenExtra.has(key)) continue;
      seenExtra.add(key);
      extras.push({
        name: raw,
        count: countItemsForCategory(clothing, raw),
      });
    }

    return {featuredWithCounts: featured, extraCategories: extras};
  }, [clothing]);

  return (
    <div className="space-y-8 sm:space-y-10">
      {/* Header */}
      <div className="space-y-3 sm:space-y-4">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[#6B7280] hover:text-[#1A1A1A] transition-colors py-1 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          {lang === 'bn' ? 'হোমপেজে ফিরুন' : 'Back to Home'}
        </button>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#71717A]">
              <LayoutGrid className="w-3.5 h-3.5" strokeWidth={1.8} />
              <span>{lang === 'bn' ? 'ক্যাটাগরি ডিরেক্টরি' : 'Browse Store'}</span>
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#111111] tracking-tight">
              {lang === 'bn' ? 'সব ক্যাটাগরি' : 'All Categories'}
            </h1>
            <p className="text-xs sm:text-sm text-[#6B7280]">
              {lang === 'bn'
                ? 'যেকোনো ক্যাটাগরিতে চাপ দিয়ে সেই ক্যাটাগরির সব পণ্য দেখুন।'
                : 'Select any category below to view all matching products.'}
            </p>
          </div>

          <button
            type="button"
            onClick={onViewAllProducts}
            className="self-start sm:self-end min-h-[40px] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white bg-[#111111] hover:bg-[#27272A] rounded-[4px] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <span>{lang === 'bn' ? 'সব পণ্য দেখুন' : 'View All Products'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Editorial Category Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
        {featuredWithCounts.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => onSelectCategory(cat.targetCategory)}
            className="group flex flex-col text-left bg-white border border-[#E5E7EB] hover:border-[#111111] rounded-[6px] overflow-hidden transition-colors cursor-pointer"
          >
            <div className="relative aspect-[3/4] w-full bg-[#EFECE8] overflow-hidden">
              <img
                src={cat.imageUrl}
                alt={lang === 'bn' ? cat.labelBn : cat.labelEn}
                loading="eager"
                decoding="async"
                className="w-full h-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-[1.04]"
              />
            </div>

            <div className="p-3 sm:p-4 flex flex-col flex-1 gap-1.5">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-display text-[14px] sm:text-[16px] font-bold text-[#111111] leading-snug group-hover:text-[#E05344] transition-colors">
                  {lang === 'bn' ? cat.labelBn : cat.labelEn}
                </h2>
                <TripleArrow className="text-[#52525B] group-hover:text-[#E05344] group-hover:translate-x-0.5 transition-all mt-0.5" />
              </div>

              <p className="text-[11px] sm:text-xs text-[#6B7280] leading-snug line-clamp-2 flex-1">
                {lang === 'bn' ? cat.subtitleBn : cat.subtitleEn}
              </p>

              <p className="text-[11px] font-semibold text-[#18181B] pt-1">
                {loading && clothing.length === 0
                  ? lang === 'bn'
                    ? 'লোড হচ্ছে...'
                    : 'Loading...'
                  : lang === 'bn'
                    ? `${cat.count}টি পণ্য · দেখুন`
                    : `${cat.count} ${cat.count === 1 ? 'item' : 'items'} · Explore`}
              </p>
            </div>
          </button>
        ))}
      </div>

      {/* Extra Live Categories (if any added by merchants/admin) */}
      {extraCategories.length > 0 && (
        <section className="space-y-4 pt-2 border-t border-[#EEEEEE]">
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#111111]">
            {lang === 'bn' ? 'অন্যান্য ক্যাটাগরি' : 'More Categories'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {extraCategories.map((extra) => (
              <button
                key={extra.name}
                type="button"
                onClick={() => onSelectCategory(extra.name)}
                className="group flex items-center justify-between gap-3 p-4 bg-[#FAFAFA] hover:bg-white border border-[#E5E7EB] hover:border-[#111111] rounded-[6px] text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-white border border-[#E5E7EB] flex items-center justify-center shrink-0">
                    <Tag className="w-4 h-4 text-[#18181B]" strokeWidth={1.7} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#111111] truncate group-hover:text-[#E05344] transition-colors">
                      {localizeCategory(extra.name, lang)}
                    </p>
                    <p className="text-xs text-[#6B7280]">
                      {lang === 'bn'
                        ? `${extra.count}টি পণ্য`
                        : `${extra.count} ${extra.count === 1 ? 'item' : 'items'}`}
                    </p>
                  </div>
                </div>
                <TripleArrow className="text-[#52525B] group-hover:text-[#E05344] group-hover:translate-x-0.5 transition-all" />
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
