import {useMemo, useState} from 'react';
import {ArrowLeft, MapPin, Phone, Search, ShoppingBag} from 'lucide-react';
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
import {formatBdt} from '../utils/imageUtils';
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

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return clothing.filter((item) => {
      if (selectedCategory !== 'সব' && item.category !== selectedCategory) {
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
        localizeProductName(item.name, 'en').toLowerCase().includes(q) ||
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
  }, [clothing, selectedCategory, searchQuery, isKidsTab, selectedKidsAge]);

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
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[#4B5563] hover:text-[#111827] transition-colors py-1"
        >
          <ArrowLeft className="w-4 h-4" />
          {lang === 'bn' ? 'হোমপেজে ফিরুন' : 'Back to Home'}
        </button>

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 sm:gap-4">
          <div className="space-y-1">
            <h1 className="font-display text-xl sm:text-3xl font-semibold text-[#111827]">
              {selectedCategory === 'সব'
                ? lang === 'bn'
                  ? 'সব পোশাক ও কাপড়'
                  : 'All Clothing & Fabrics'
                : localizeCategory(selectedCategory, lang)}
            </h1>
            <p className="text-xs sm:text-sm text-[#4B5563]">
              {filteredItems.length}{' '}
              {lang === 'bn' ? 'টি পণ্য পাওয়া গেছে' : 'items available'}
            </p>
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-[#4B5563] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full pl-9 pr-3 py-2.5 min-h-[44px] text-base sm:text-sm bg-white border border-gray-200 rounded-lg focus:border-[#065F46] focus:outline-none"
            />
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
          {CLOTHING_CATEGORY_FILTERS.map((cat) => {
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
                className={`px-3.5 py-2 min-h-[40px] text-xs sm:text-sm font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#065F46] text-white border-[#065F46]'
                    : 'bg-white text-[#4B5563] border-gray-200 hover:text-[#111827] hover:border-gray-300'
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
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#111827] text-white border-[#111827]'
                      : 'bg-white text-[#4B5563] border-gray-200 hover:border-gray-400'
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
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-6">
          {Array.from({length: 8}).map((_, i) => (
            <div
              key={i}
              className="bg-white border border-gray-200 rounded-xl overflow-hidden animate-pulse"
            >
              <div className="aspect-square bg-gray-200" />
              <div className="p-2.5 sm:p-4 space-y-2.5">
                <div className="h-4 bg-gray-200 rounded w-3/4" />
                <div className="h-4 bg-gray-200 rounded w-1/3" />
                <div className="h-9 bg-gray-200 rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="bg-white border border-red-200 rounded-xl p-10 text-center space-y-3">
          <p className="text-base font-semibold text-[#111827]">
            {t.loadErrorTitle}
          </p>
          <p className="text-sm text-[#4B5563]">{error}</p>
          <button
            type="button"
            onClick={() => void onRetry()}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#065F46] hover:bg-[#064E3B] rounded-lg"
          >
            {t.retryBtn}
          </button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-xl p-12 text-center space-y-3">
          <p className="text-base font-semibold text-[#111827]">
            {t.emptyTitle}
          </p>
          <p className="text-sm text-[#4B5563]">{t.emptyBody}</p>
          <button
            type="button"
            onClick={() => {
              onSelectCategory('সব');
              onSearchChange('');
              setSelectedKidsAge('সব বয়স');
            }}
            className="px-4 py-2 text-xs sm:text-sm font-medium text-[#065F46] bg-[#ECFDF5] border border-[#065F46]/25 rounded-lg"
          >
            {t.resetFilters}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-6">
          {filteredItems.map((item) => {
            const isAvailable = item.availability === 'Available';
            const isFabric = item.category === 'থান/গজ কাপড়';
            return (
              <article
                key={item.id}
                className="group flex flex-col bg-white border border-gray-200 rounded-xl overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
              >
                <button
                  type="button"
                  onClick={() => handleOpenProduct(item)}
                  className="relative aspect-square w-full bg-[#F3F4F6] overflow-hidden text-left block"
                >
                  <CatalogImage
                    src={item.imageUrl}
                    alt={localizeProductName(item.name, lang)}
                    fallbackTitle={localizeProductName(item.name, lang)}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  {!isAvailable && (
                    <span className="absolute top-2.5 left-2.5 px-2 py-0.5 text-[10px] font-medium bg-[#111827]/90 text-white rounded-sm">
                      {t.outOfStockLabel}
                    </span>
                  )}
                </button>

                <div className="p-2.5 sm:p-4 flex flex-col flex-1 gap-2 sm:gap-2.5">
                  <div className="flex-1 space-y-1">
                    <p className="text-[11px] text-[#4B5563] truncate">
                      {localizeShopName(item.shopName || item.sellerName, lang)}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleOpenProduct(item)}
                      className="text-left w-full"
                    >
                      <h2 className="text-[13px] sm:text-[15px] font-semibold text-[#111827] leading-snug line-clamp-2 group-hover:text-[#065F46] transition-colors">
                        {localizeProductName(item.name, lang)}
                      </h2>
                    </button>
                    {item.specNote && (
                      <p className="text-[11px] sm:text-xs text-[#4B5563] truncate">
                        {localizeSpecNote(item.specNote, lang)}
                      </p>
                    )}
                    <p className="font-mono text-sm sm:text-[15px] font-semibold text-[#065F46] tabular-nums">
                      {formatBdt(item.price)}
                      {isFabric && (
                        <span className="text-[11px] font-sans font-normal text-[#4B5563]">
                          {t.perYardSuffix}
                        </span>
                      )}
                    </p>
                  </div>

                  {isAvailable ? (
                    <div className="flex flex-col gap-1.5 sm:gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenProduct(item)}
                        className="w-full min-h-[40px] inline-flex items-center justify-center py-2 px-2.5 sm:px-3 text-xs sm:text-sm font-semibold rounded-lg bg-[#065F46] hover:bg-[#064E3B] text-white transition-colors whitespace-nowrap"
                      >
                        {lang === 'bn' ? 'এখনই কিনুন' : 'Buy Now'}
                      </button>
                      <button
                        type="button"
                        onClick={() => addToCart({item})}
                        className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 py-2 px-2 sm:px-3 text-[11px] sm:text-sm font-medium rounded-lg border border-[#065F46] text-[#065F46] bg-white hover:bg-[#ECFDF5] transition-colors whitespace-nowrap"
                      >
                        <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {lang === 'bn' ? 'ব্যাগে যোগ করুন' : 'Add to Cart'}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="w-full min-h-[40px] inline-flex items-center justify-center py-2 px-3 text-xs sm:text-sm font-medium rounded-lg border border-gray-200 bg-gray-100 text-gray-400 cursor-not-allowed whitespace-nowrap"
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
        <section className="bg-white border border-gray-200 rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex items-start gap-2.5">
            <MapPin className="w-5 h-5 text-[#065F46] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="font-display text-lg sm:text-xl font-semibold text-[#111827]">
                {lang === 'bn' ? 'কাছাকাছি দর্জি (ঠিকানা)' : 'Nearby Tailors (Directory)'}
              </h2>
              <p className="text-xs text-[#4B5563]">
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
                  className="bg-[#F9FAFB] border border-gray-200 rounded-xl p-4 space-y-1.5 text-xs sm:text-sm"
                >
                  <p className="font-semibold text-[#111827]">{tailor.name}</p>
                  <p className="text-[#4B5563]">
                    <span className="font-medium text-[#111827]">
                      {lang === 'bn' ? 'গলি/মার্কেট:' : 'Location:'}
                    </span>{' '}
                    {tailor.location}
                  </p>
                  <p className="text-[#4B5563]">
                    <span className="font-medium text-[#111827]">
                      {lang === 'bn' ? 'কোন কাজে ভালো:' : 'Specialty:'}
                    </span>{' '}
                    {tailor.specialty}
                  </p>
                  <p className="text-[#4B5563]">
                    <span className="font-medium text-[#111827]">
                      {lang === 'bn' ? 'আনুমানিক মজুরি:' : 'Est. Fee:'}
                    </span>{' '}
                    <span className="font-mono font-medium text-[#065F46]">
                      {tailor.wageRange}
                    </span>
                  </p>
                  <div className="pt-1 flex items-center gap-1.5 text-[#4B5563]">
                    <Phone className="w-3.5 h-3.5 text-[#065F46] shrink-0" />
                    <span className="font-medium text-[#111827]">
                      {lang === 'bn' ? 'দর্জির নম্বর:' : 'Phone:'}
                    </span>
                    {sanitizedPhone ? (
                      <a
                        href={`tel:${sanitizedPhone}`}
                        className="font-mono font-semibold text-[#065F46] hover:underline"
                      >
                        {tailor.phone}
                      </a>
                    ) : (
                      <span className="text-[#4B5563]">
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
