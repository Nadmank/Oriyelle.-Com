import {useMemo, useState} from 'react';
import {ArrowLeft, MapPin, Phone, Search, ShoppingBag, Star} from 'lucide-react';
import {
  CLOTHING_CATEGORY_FILTERS,
  KIDS_AGE_FILTERS,
  type ClothingItem,
  type ClothingOrderSelection,
} from '../types';
import {
  TAILOR_DIRECTORY,
  TAILOR_DISCLAIMER_BN,
} from '../config/storeConfig';
import {useCart} from '../context/CartContext';
import {TRANSLATIONS, type Language} from '../i18n/translations';
import {
  localizeCategory,
  localizeKidsAge,
  localizeProductDescription,
  localizeProductName,
  localizeShopName,
  localizeSpecNote,
  localizeTailor,
  localizeTailorDisclaimer,
} from '../i18n/catalogText';
import {
  formatBdt,
  formatDiscountLabel,
  getDiscountPercent,
} from '../utils/imageUtils';
import {matchesCategoryFilter} from '../utils/categoryMatching';
import {CatalogImage} from './CatalogImage';

interface ClothingCatalogProps {
  clothing: ClothingItem[];
  loading: boolean;
  error: string | null;
  lang: Language;
  selectedCategory: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSelectCategory: (category: string) => void;
  onBackHome: () => void;
  onRetry: () => Promise<void>;
  onOrderClothing: (selection: ClothingOrderSelection) => void;
}

export function ClothingCatalog({
  clothing,
  loading,
  error,
  lang,
  selectedCategory,
  searchQuery,
  onSearchChange,
  onSelectCategory,
  onBackHome,
  onRetry,
  onOrderClothing,
}: ClothingCatalogProps) {
  const t = TRANSLATIONS[lang].clothingCatalog;
  const {addToCart} = useCart();
  const [selectedKidsAge, setSelectedKidsAge] = useState<string>('সব বয়স');

  const isYardageTab = selectedCategory === 'থান/গজ কাপড়';
  const isKidsTab = selectedCategory === 'বাচ্চাদের পোশাক';

  const categoryTabs = useMemo(() => {
    const base: string[] = [...CLOTHING_CATEGORY_FILTERS];
    const seen = new Set<string>(base);
    for (const item of clothing) {
      const cat = item.category?.trim();
      if (cat && !seen.has(cat)) {
        seen.add(cat);
        base.push(cat);
      }
    }
    if (selectedCategory && selectedCategory !== 'সব' && !seen.has(selectedCategory)) {
      base.push(selectedCategory);
    }
    return base;
  }, [clothing, selectedCategory]);

  const uniqueClothing = useMemo(() => {
    const seenIds = new Set<string>();
    const seenKeys = new Set<string>();
    const out: ClothingItem[] = [];
    for (const item of clothing) {
      const key = `${item.sellerId || ''}::${item.name.trim().toLowerCase().replace(/\s+/g, ' ')}::${item.imageUrl.trim().toLowerCase()}`;
      if (seenIds.has(item.id) || seenKeys.has(key)) continue;
      seenIds.add(item.id);
      seenKeys.add(key);
      out.push(item);
    }
    return out;
  }, [clothing]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return uniqueClothing.filter((item) => {
      if (!matchesCategoryFilter(item.category || '', selectedCategory)) {
        return false;
      }
      if (isKidsTab && selectedKidsAge !== 'সব বয়স') {
        const matchesAge =
          item.ageRange === selectedKidsAge ||
          item.sizes.some((s) => s.includes(selectedKidsAge));
        if (!matchesAge) return false;
      }
      if (!q) return true;
      const publicShop = item.shopName || item.sellerName;
      return (
        item.name.toLowerCase().includes(q) ||
        localizeProductName(item.name, 'en', item).toLowerCase().includes(q) ||
        localizeProductName(item.name, 'bn', item).toLowerCase().includes(q) ||
        publicShop.toLowerCase().includes(q) ||
        localizeShopName(publicShop, 'en').toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        localizeCategory(item.category, 'en').toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        localizeProductDescription(item.description, item, 'en')
          .toLowerCase()
          .includes(q)
      );
    });
  }, [uniqueClothing, selectedCategory, searchQuery, isKidsTab, selectedKidsAge]);

  const handleOpenProduct = (item: ClothingItem) => {
    const isFabric = item.category === 'থান/গজ কাপড়';
    const subtotal = isFabric ? Math.round(item.price * 2.5) : item.price;
    onOrderClothing({
      item,
      selectedYards: isFabric ? 2.5 : undefined,
      selectedSize: isFabric ? '২.৫ গজ' : item.sizes[0] || 'M',
      selectedColor: item.colors[0] || 'স্ট্যান্ডার্ড',
      quantity: 1,
      calculatedSubtotal: subtotal,
    });
  };

  return (
    <div className="space-y-5 sm:space-y-8">
      {/* Top Back + Header */}
      <div className="space-y-3.5 sm:space-y-4">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[#6B7280] hover:text-[#1A1A1A] transition-colors py-1"
        >
          <ArrowLeft className="w-4 h-4" />
          {lang === 'bn' ? 'হোমপেজে ফিরুন' : 'Back to Home'}
        </button>

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 sm:gap-4">
          <div key={selectedCategory} className="space-y-1 animate-fade-up-fast">
            <h1 className="font-display text-xl sm:text-3xl font-extrabold text-[#1A1A1A] tracking-tight">
              {selectedCategory === 'সব'
                ? lang === 'bn'
                  ? 'সব পোশাক ও কাপড়'
                  : 'All Clothing & Fabrics'
                : localizeCategory(selectedCategory, lang)}
            </h1>
            <p className="text-xs sm:text-sm text-[#6B7280]">
              {filteredItems.length}{' '}
              {lang === 'bn' ? 'টি পণ্য পাওয়া গেছে' : 'items available'}
            </p>
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full pl-9 pr-3 py-2.5 min-h-[44px] text-base sm:text-sm bg-[#F3F4F6] border border-[#E5E7EB] rounded-[2px] focus:bg-white focus:border-[#1C1E21] focus:outline-none"
            />
          </div>
        </div>

        {/* Category Filter Tabs (includes standard + any seller-added categories automatically) */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
          {categoryTabs.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  onSelectCategory(cat);
                  if (cat !== 'বাচ্চাদের পোশাক') {
                    setSelectedKidsAge('সব বয়স');
                  }
                }}
                className={`px-4 py-2 min-h-[40px] text-xs sm:text-sm font-semibold rounded-[2px] border transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#1C1E21] text-white border-[#1C1E21]'
                    : 'bg-white text-[#1A1A1A] border-[#E5E7EB] hover:border-[#1C1E21]'
                }`}
              >
                {localizeCategory(cat, lang)}
              </button>
            );
          })}
        </div>

        {/* Kids Age Filter (only on Kids category) */}
        {isKidsTab && (
          <div className="flex flex-wrap items-center gap-2">
            {KIDS_AGE_FILTERS.map((age) => {
              const active = selectedKidsAge === age;
              return (
                <button
                  key={age}
                  type="button"
                  onClick={() => setSelectedKidsAge(age)}
                  className={`px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded-[2px] border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#E05248] text-white border-[#E05248]'
                      : 'bg-white text-[#6B7280] border-[#E5E7EB] hover:border-[#1C1E21]'
                  }`}
                >
                  {localizeKidsAge(age, lang)}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Product Grid: 2 cols mobile, 4 cols desktop, uniform 1:1 square images */}
      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-6">
          {Array.from({length: 8}).map((_, i) => (
            <div key={i} className="bg-white animate-pulse space-y-2.5">
              <div className="aspect-square bg-[#F3F4F6]" />
              <div className="h-3 bg-gray-200 w-1/3" />
              <div className="h-4 bg-gray-200 w-3/4" />
              <div className="h-9 bg-gray-200 w-full" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="bg-white border border-red-200 rounded-[2px] p-10 text-center space-y-3">
          <p className="text-base font-bold text-[#1A1A1A]">
            {t.loadErrorTitle}
          </p>
          <p className="text-sm text-[#6B7280]">{error}</p>
          <button
            type="button"
            onClick={() => void onRetry()}
            className="px-5 py-2.5 min-h-[44px] text-xs font-bold uppercase tracking-wider text-white bg-[#E05248] hover:bg-[#C9433A] rounded-[2px]"
          >
            {t.retryBtn}
          </button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-white border border-[#E5E7EB] rounded-[2px] p-12 text-center space-y-3">
          <p className="text-base font-bold text-[#1A1A1A]">
            {t.emptyTitle}
          </p>
          <p className="text-sm text-[#6B7280]">{t.emptyBody}</p>
          <button
            type="button"
            onClick={() => {
              onSelectCategory('সব');
              onSearchChange('');
              setSelectedKidsAge('সব বয়স');
            }}
            className="px-5 py-2.5 min-h-[44px] text-xs font-bold uppercase tracking-wider text-[#1A1A1A] bg-white border border-[#1C1E21] hover:bg-[#1C1E21] hover:text-white rounded-[2px] transition-colors"
          >
            {t.resetFilters}
          </button>
        </div>
      ) : (
        <div
          key={`${selectedCategory}-${selectedKidsAge}`}
          className="grid grid-cols-2 lg:grid-cols-4 gap-x-3.5 gap-y-8 sm:gap-6 animate-fade-up-fast"
        >
          {filteredItems.map((item) => {
            const isAvailable = item.availability === 'Available';
            const isFabric = item.category === 'থান/গজ কাপড়';
            const discountPercent = isAvailable
              ? getDiscountPercent(item.price, item.originalPrice)
              : 0;
            return (
              <article key={item.id} className="group flex flex-col bg-white">
                <button
                  type="button"
                  onClick={() => handleOpenProduct(item)}
                  className="relative aspect-square w-full bg-[#F7F5F2] border border-gray-200/80 overflow-hidden text-left block rounded-none cursor-pointer"
                >
                  <CatalogImage
                    src={item.imageUrl}
                    alt={localizeProductName(item.name, lang, item)}
                    fallbackTitle={localizeProductName(item.name, lang, item)}
                    className="w-full h-full object-cover card-img-zoom"
                  />
                  {!isAvailable ? (
                    <span className="absolute top-2.5 left-2.5 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide bg-[#111111] text-white rounded-sm">
                      {t.outOfStockLabel}
                    </span>
                  ) : (
                    discountPercent > 0 && (
                      <span className="absolute top-2.5 left-2.5 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide bg-[#E05344] text-white rounded-sm">
                        {formatDiscountLabel(discountPercent, lang)}
                      </span>
                    )
                  )}
                </button>

                <div className="pt-3 flex flex-col flex-1 gap-2">
                  <div className="flex-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div
                        className="flex items-center gap-0.5 text-amber-400"
                        aria-hidden="true"
                      >
                        {[0, 1, 2, 3, 4].map((s) => (
                          <Star key={s} className="w-3 h-3 fill-current" />
                        ))}
                      </div>
                      <p className="text-[11px] font-medium tracking-wide text-gray-500 truncate">
                        {localizeShopName(item.shopName || item.sellerName, lang)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenProduct(item)}
                      className="text-left w-full cursor-pointer"
                    >
                      <h2 className="text-[13px] sm:text-[15px] font-medium text-[#18181B] leading-snug line-clamp-2 group-hover:text-[#E05344] transition-colors">
                        {localizeProductName(item.name, lang, item)}
                      </h2>
                    </button>
                    {item.specNote && (
                      <p className="text-[11px] sm:text-xs text-[#6B7280] truncate">
                        {localizeSpecNote(item.specNote, lang, item)}
                      </p>
                    )}
                    {isAvailable &&
                      (item.limitedStock || item.sellerSponsoredFreeDelivery) && (
                        <p className="text-[10px] sm:text-[11px] font-semibold flex flex-wrap items-center gap-x-1.5">
                          {item.limitedStock && (
                            <span className="text-[#B45309]">
                              {lang === 'bn' ? 'লিমিটেড স্টক' : 'Limited Stock'}
                            </span>
                          )}
                          {item.limitedStock && item.sellerSponsoredFreeDelivery && (
                            <span className="text-[#D1D5DB]" aria-hidden="true">
                              ·
                            </span>
                          )}
                          {item.sellerSponsoredFreeDelivery && (
                            <span className="text-[#059669]">
                              {lang === 'bn'
                                ? 'ফ্রি ডেলিভারি'
                                : 'Free Delivery'}
                            </span>
                          )}
                        </p>
                      )}
                    <p className="font-mono font-bold text-base text-[#111111] tabular-nums flex flex-wrap items-baseline gap-x-2">
                      <span>
                        {formatBdt(item.price)}
                        {isFabric && (
                          <span className="text-[11px] font-sans font-normal text-gray-500">
                            {t.perYardSuffix}
                          </span>
                        )}
                      </span>
                      {discountPercent > 0 && item.originalPrice && (
                        <span className="text-xs font-normal text-gray-400 line-through tabular-nums">
                          {formatBdt(item.originalPrice)}
                        </span>
                      )}
                    </p>
                  </div>

                  {isAvailable ? (
                    <div className="flex flex-col gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => handleOpenProduct(item)}
                        className="btn-cta-lift w-full min-h-[40px] inline-flex items-center justify-center py-2 px-2.5 text-xs font-semibold uppercase tracking-wider rounded-md bg-[#E05344] hover:bg-[#C94436] text-white transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {lang === 'bn' ? 'অর্ডার করুন' : 'Order Now'}
                      </button>
                      <button
                        type="button"
                        onClick={() => addToCart({item})}
                        className="btn-cta-lift w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 py-2 px-2.5 text-xs font-medium rounded-md bg-[#111111] hover:bg-[#27272A] text-white transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <ShoppingBag className="w-3.5 h-3.5 shrink-0 text-white" />
                        <span>
                          {lang === 'bn' ? 'কার্টে যোগ করুন' : 'Add to Cart'}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="w-full min-h-[40px] inline-flex items-center justify-center py-2 px-3 text-xs font-medium rounded-md border border-gray-200 bg-[#F7F5F2] text-gray-400 cursor-not-allowed whitespace-nowrap mt-1.5"
                    >
                      {t.outOfStockLabel}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Nearby Tailors Directory shown conditionally for Yardage Fabric */}
      {isYardageTab && (
        <section className="bg-white border border-[#E5E7EB] rounded-[2px] p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-2.5">
            <MapPin className="w-5 h-5 text-[#E05248] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#1A1A1A]">
                {lang === 'bn' ? 'কাছাকাছি দর্জি (ঠিকানা)' : 'Nearby Tailors (Directory)'}
              </h2>
              <p className="text-xs text-[#6B7280]">
                {lang === 'bn'
                  ? TAILOR_DISCLAIMER_BN
                  : localizeTailorDisclaimer('en')}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {TAILOR_DIRECTORY.map((rawTailor) => {
              const tailor = localizeTailor(rawTailor, lang);
              const sanitizedPhone = tailor.phone?.replace(/[^0-9+]/g, '') ?? '';
              return (
                <div
                  key={tailor.id}
                  className="bg-[#F3F4F6] border border-[#E5E7EB] rounded-[2px] p-4 space-y-1.5 text-xs sm:text-sm"
                >
                  <p className="font-bold text-[#1A1A1A]">{tailor.name}</p>
                  <p className="text-[#6B7280]">
                    <span className="font-semibold text-[#1A1A1A]">
                      {lang === 'bn' ? 'গলি/মার্কেট:' : 'Location:'}
                    </span>{' '}
                    {tailor.location}
                  </p>
                  <p className="text-[#6B7280]">
                    <span className="font-semibold text-[#1A1A1A]">
                      {lang === 'bn' ? 'কোন কাজে ভালো:' : 'Specialty:'}
                    </span>{' '}
                    {tailor.specialty}
                  </p>
                  <p className="text-[#6B7280]">
                    <span className="font-semibold text-[#1A1A1A]">
                      {lang === 'bn' ? 'আনুমানিক মজুরি:' : 'Est. Fee:'}
                    </span>{' '}
                    <span className="font-mono font-semibold text-[#1A1A1A]">
                      {tailor.wageRange}
                    </span>
                  </p>
                  <div className="pt-1 flex items-center gap-1.5 text-[#6B7280]">
                    <Phone className="w-3.5 h-3.5 text-[#E05248] shrink-0" />
                    <span className="font-semibold text-[#1A1A1A]">
                      {lang === 'bn' ? 'দর্জির নম্বর:' : 'Phone:'}
                    </span>
                    {sanitizedPhone ? (
                      <a
                        href={`tel:${sanitizedPhone}`}
                        className="font-mono font-semibold text-[#E05248] hover:underline"
                      >
                        {tailor.phone}
                      </a>
                    ) : (
                      <span className="text-[#6B7280]">
                        {lang === 'bn' ? 'শীঘ্রই যুক্ত হবে' : 'Coming soon'}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
