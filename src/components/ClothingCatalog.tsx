import {useMemo, useState} from 'react';
import {AlertCircle, MapPin, Search} from 'lucide-react';
import {
  KIDS_AGE_FILTERS,
  YARD_OPTIONS,
  type ClothingItem,
  type ClothingOrderSelection,
} from '../types';
import {TAILOR_DIRECTORY, TAILOR_DISCLAIMER_BN} from '../config/storeConfig';
import {TRANSLATIONS, type Language} from '../i18n/translations';
import {formatBdt} from '../utils/imageUtils';
import {CatalogImage} from './CatalogImage';

const HERO_IMAGE_URL = '/src/assets/images/hero_oriyelle_fashion_1797877412073.jpg';

interface ClothingCatalogProps {
  clothing: ClothingItem[];
  loading: boolean;
  error: string | null;
  lang: Language;
  selectedCategory: string;
  onSelectCategory: (category: string) => void;
  onRetry: () => void;
  onOrderClothing: (selection: ClothingOrderSelection) => void;
}

export function ClothingCatalog({
  clothing,
  loading,
  error,
  lang,
  selectedCategory,
  onSelectCategory,
  onRetry,
  onOrderClothing,
}: ClothingCatalogProps) {
  const t = TRANSLATIONS[lang].clothingCatalog;

  const [selectedAgeGroup, setSelectedAgeGroup] = useState<string>('সব বয়স');
  const [searchQuery, setSearchQuery] = useState('');

  // Per-card interactive selections: yards (for থান/গজ কাপড়) and size (for রেডিমেড/পোশাক)
  const [selectedYardsById, setSelectedYardsById] = useState<
    Record<string, number>
  >({});
  const [selectedSizeById, setSelectedSizeById] = useState<
    Record<string, string>
  >({});

  const isYardageView = selectedCategory === 'থান/গজ কাপড়';
  const isKidsView = selectedCategory === 'বাচ্চাদের পোশাক';
  const showEditorialHero =
    selectedCategory === 'সব' && !searchQuery.trim();

  const displayedClothing = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = clothing.filter((item) => {
      if (selectedCategory !== 'সব' && item.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.sellerName.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });

    // বাচ্চাদের পোশাক: বয়স বাছাই করলেই মিল থাকা পণ্য ওপরে দেখাবে
    if (isKidsView && selectedAgeGroup !== 'সব বয়স') {
      return [...filtered].sort((a, b) => {
        const aMatches =
          a.ageRange === selectedAgeGroup || a.sizes.includes(selectedAgeGroup);
        const bMatches =
          b.ageRange === selectedAgeGroup || b.sizes.includes(selectedAgeGroup);
        if (aMatches === bMatches) return 0;
        return aMatches ? -1 : 1;
      });
    }

    return filtered;
  }, [clothing, searchQuery, selectedCategory, isKidsView, selectedAgeGroup]);

  const resetFilters = () => {
    onSelectCategory('সব');
    setSelectedAgeGroup('সব বয়স');
    setSearchQuery('');
  };

  const scrollToCollection = () => {
    const el = document.getElementById('catalog-grid');
    el?.scrollIntoView({behavior: 'smooth', block: 'start'});
  };

  const handleOrderClick = (item: ClothingItem) => {
    const isFabric = item.category === 'থান/গজ কাপড়';
    const isKids = item.category === 'বাচ্চাদের পোশাক';

    if (isFabric) {
      const yards = selectedYardsById[item.id] ?? 2.5;
      const yardMeta =
        YARD_OPTIONS.find((y) => y.yards === yards) ?? YARD_OPTIONS[1];
      const total = Math.round(item.price * yards);
      onOrderClothing({
        item,
        selectedYards: yards,
        selectedYardLabel: yardMeta.labelBn,
        selectedColor: item.colors[0] || 'স্ট্যান্ডার্ড',
        calculatedSubtotal: total,
      });
      return;
    }

    const chosenSize =
      selectedSizeById[item.id] ??
      (isKids && selectedAgeGroup !== 'সব বয়স'
        ? selectedAgeGroup
        : item.sizes[0] || 'M');

    onOrderClothing({
      item,
      selectedSize: chosenSize,
      selectedColor: item.colors[0] || 'স্ট্যান্ডার্ড',
      selectedAgeRange: isKids ? item.ageRange || chosenSize : undefined,
      quantity: 1,
      calculatedSubtotal: item.price,
    });
  };

  const activeHeading =
    selectedCategory === 'সব' ? t.sectionTitle : selectedCategory;

  return (
    <div className="space-y-12">
      {/* Section 1: Editorial Hero (shown on home "সব" view for curated 10–12 item collection) */}
      {showEditorialHero && (
        <section className="bg-white border border-zinc-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-6 p-7 sm:p-10 lg:p-12 flex flex-col justify-center space-y-5">
            <p className="text-xs font-medium text-[#6D1D3A]">
              {t.heroKicker}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-semibold text-[#18181B] leading-[1.15] tracking-tight text-balance">
              {t.heroHeadline}
            </h1>
            <p className="text-sm sm:text-base text-[#52525B] leading-relaxed max-w-lg">
              {t.heroSubcopy}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={scrollToCollection}
                className="px-5 py-2.5 text-sm font-medium text-white bg-[#6D1D3A] hover:bg-[#53142B] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {t.heroPrimaryCta}
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectCategory('থান/গজ কাপড়');
                  setSelectedAgeGroup('সব বয়স');
                }}
                className="px-5 py-2.5 text-sm font-medium text-[#18181B] bg-white border border-zinc-300 hover:bg-zinc-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {t.heroSecondaryCta}
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 bg-zinc-100 min-h-[260px] sm:min-h-[340px] lg:min-h-full overflow-hidden">
            <CatalogImage
              src={HERO_IMAGE_URL}
              alt={
                lang === 'bn'
                  ? 'Oriyelle.com বাছাইকৃত পোশাক ও থান কাপড়ের সংগ্রহ'
                  : 'Oriyelle.com curated clothing and cotton yardage fabrics'
              }
              category="clothing"
              fallbackTitle="Oriyelle.com"
              className="w-full h-full object-cover"
            />
          </div>
        </section>
      )}

      {/* Section 2: Curated Collection Header, Search & Balanced 3-Column Grid */}
      <section id="catalog-grid" className="space-y-6 scroll-mt-24">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-zinc-200">
          <div className="space-y-1.5 max-w-2xl">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#18181B] tracking-tight">
              {activeHeading}
            </h2>
            <p className="text-xs sm:text-sm text-[#52525B]">
              {t.paymentBanner}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="relative min-w-[230px] sm:min-w-[260px]">
              <Search className="w-4 h-4 text-[#52525B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-zinc-200 rounded-lg focus:border-[#6D1D3A] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* শুধুমাত্র বাচ্চাদের পোশাক বাছাই করলে বয়স ফিল্টার দেখাবে */}
        {isKidsView && (
          <div className="bg-white border border-zinc-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[#18181B] mr-1">
                বয়স অনুযায়ী দেখুন:
              </span>
              {KIDS_AGE_FILTERS.map((age) => (
                <button
                  key={age}
                  type="button"
                  onClick={() => setSelectedAgeGroup(age)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    selectedAgeGroup === age
                      ? 'bg-[#6D1D3A] text-white'
                      : 'bg-[#FAFAFA] border border-zinc-200 text-[#52525B] hover:text-[#18181B]'
                  }`}
                >
                  {age}
                </button>
              ))}
            </div>
            <p className="text-xs text-[#6D1D3A] font-medium">
              {t.kidsSizeNote}
            </p>
          </div>
        )}

        {/* Product Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7 lg:gap-8">
            {Array.from({length: 6}).map((_, idx) => (
              <div
                key={idx}
                className="bg-white border border-zinc-200 rounded-xl overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-zinc-100" />
                <div className="p-5 space-y-3">
                  <div className="h-3 w-1/2 bg-zinc-100 rounded" />
                  <div className="h-5 w-3/4 bg-zinc-200 rounded" />
                  <div className="h-4 w-full bg-zinc-100 rounded" />
                  <div className="h-9 w-full bg-zinc-200 rounded-lg pt-2" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="bg-white border border-red-200 rounded-xl p-8 text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-red-600 mx-auto" />
            <h3 className="text-base font-semibold text-[#18181B]">
              {t.loadErrorTitle}
            </h3>
            <p className="text-sm text-[#52525B] max-w-md mx-auto">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="px-4 py-2 text-sm font-medium text-white bg-[#6D1D3A] hover:bg-[#53142B] rounded-lg transition-colors"
            >
              {t.retryBtn}
            </button>
          </div>
        ) : displayedClothing.length === 0 ? (
          <div className="bg-white border border-zinc-200 rounded-xl p-10 text-center space-y-3">
            <h3 className="text-base font-semibold text-[#18181B]">
              {clothing.length === 0
                ? lang === 'bn'
                  ? 'এখনো কোনো পণ্য যোগ করা হয়নি'
                  : 'No products listed yet'
                : t.emptyTitle}
            </h3>
            <p className="text-sm text-[#52525B]">
              {clothing.length === 0
                ? lang === 'bn'
                  ? 'খুব শীঘ্রই নতুন বাছাইকৃত পোশাক ও কাপড় যুক্ত করা হবে।'
                  : 'Freshly curated clothing & fabrics will appear here soon.'
                : t.emptyBody}
            </p>
            {clothing.length > 0 && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-4 py-2 text-xs font-medium text-[#6D1D3A] border border-[#6D1D3A]/30 hover:bg-[#6D1D3A]/5 rounded-lg transition-colors"
              >
                {t.resetFilters}
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7 lg:gap-8">
            {displayedClothing.map((item) => {
              const isAvailable = item.availability === 'Available';
              const isFabric = item.category === 'থান/গজ কাপড়';
              const isKids = item.category === 'বাচ্চাদের পোশাক';

              const activeYards = selectedYardsById[item.id] ?? 2.5;
              const yardCalculatedTotal = Math.round(item.price * activeYards);
              const activeSize =
                selectedSizeById[item.id] ?? item.sizes[0] ?? 'M';

              const isAgeMatched =
                isKidsView &&
                selectedAgeGroup !== 'সব বয়স' &&
                (item.ageRange === selectedAgeGroup ||
                  item.sizes.includes(selectedAgeGroup));

              return (
                <article
                  key={item.id}
                  className={`bg-white border rounded-xl overflow-hidden flex flex-col transition-transform duration-150 hover:-translate-y-0.5 hover:shadow-sm ${
                    isAgeMatched ? 'border-[#6D1D3A]/50' : 'border-zinc-200'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleOrderClick(item)}
                    className="aspect-[4/3] w-full bg-zinc-100 overflow-hidden text-left block cursor-pointer"
                  >
                    <CatalogImage
                      src={item.imageUrl}
                      alt={item.name}
                      category="clothing"
                      fallbackTitle={item.name}
                      className="w-full h-full object-cover transition-transform duration-200 hover:scale-[1.02]"
                    />
                  </button>

                  <div className="p-5 flex-1 flex flex-col">
                    <div className="flex items-center gap-2 text-xs text-[#52525B] mb-1.5 min-w-0">
                      <span className="truncate">{item.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-[#6D1D3A] truncate shrink-0">
                        {lang === 'bn' ? 'শপ:' : 'Shop:'} {item.sellerName}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleOrderClick(item)}
                      className="text-left mb-1.5 group"
                    >
                      <h3 className="text-base font-semibold text-[#18181B] leading-snug group-hover:text-[#6D1D3A] transition-colors">
                        {item.name}
                      </h3>
                    </button>

                    <p className="text-sm text-[#52525B] line-clamp-2 mb-4">
                      {item.description}
                    </p>

                    {/* ক্যাটাগরি অনুযায়ী নির্ধারিত তথ্য */}
                    {isFabric ? (
                      <div className="space-y-3 mb-4 flex-1">
                        <div className="bg-[#FAFAFA] rounded-lg p-3 space-y-1 text-xs text-[#52525B]">
                          <p>
                            <span className="font-semibold text-[#18181B]">
                              {t.widthLabel}:
                            </span>{' '}
                            {item.widthInfo || '৪৪ ইঞ্চি'}
                            <span aria-hidden="true"> · </span>
                            <span className="font-semibold text-[#18181B]">
                              {t.fabricTypeLabel}:
                            </span>{' '}
                            {item.fabricType || '১০০% সুতি লন'}
                          </p>
                          <p>
                            <span className="font-semibold text-[#18181B]">
                              {t.shrinkageNoteLabel}:
                            </span>{' '}
                            {item.shrinkageNote ||
                              'রঙ পাকা; প্রথম ধোয়ায় ~২% সঙ্কোচন হতে পারে'}
                          </p>
                        </div>

                        <div className="space-y-1.5">
                          <p className="text-xs font-semibold text-[#18181B]">
                            গজ বাছাই করুন:
                          </p>
                          <div className="grid grid-cols-1 gap-1.5">
                            {YARD_OPTIONS.map((opt) => {
                              const selected = activeYards === opt.yards;
                              return (
                                <button
                                  key={opt.yards}
                                  type="button"
                                  onClick={() =>
                                    setSelectedYardsById((prev) => ({
                                      ...prev,
                                      [item.id]: opt.yards,
                                    }))
                                  }
                                  className={`text-left px-2.5 py-1.5 text-xs rounded-lg border transition-colors ${
                                    selected
                                      ? 'bg-[#6D1D3A] text-white border-[#6D1D3A] font-medium'
                                      : 'bg-white text-[#18181B] border-zinc-200 hover:border-[#6D1D3A]/40'
                                  }`}
                                >
                                  {opt.labelBn}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    ) : isKids ? (
                      <div className="space-y-2.5 mb-4 flex-1">
                        <p className="text-xs text-[#52525B]">
                          <span className="font-medium text-[#18181B]">
                            {t.ageRangeLabel}:
                          </span>{' '}
                          <span className="font-medium text-[#6D1D3A]">
                            {item.ageRange || item.sizes.join(', ')}
                          </span>
                          {isAgeMatched && (
                            <span className="ml-1.5 text-[11px] font-semibold text-emerald-700">
                              · বাছাইকৃত বয়সের সাথে মিল
                            </span>
                          )}
                        </p>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.sizes.map((sz) => (
                            <button
                              key={sz}
                              type="button"
                              onClick={() =>
                                setSelectedSizeById((prev) => ({
                                  ...prev,
                                  [item.id]: sz,
                                }))
                              }
                              className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                                activeSize === sz
                                  ? 'bg-[#6D1D3A] text-white border-[#6D1D3A]'
                                  : 'bg-white text-[#52525B] border-zinc-200 hover:border-zinc-300'
                              }`}
                            >
                              {sz}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2.5 mb-4 flex-1">
                        <p className="text-xs text-[#52525B]">
                          {t.colorsPrefix}:{' '}
                          <span className="text-[#18181B]">
                            {item.colors.join(', ')}
                          </span>
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs text-[#52525B] mr-1">
                            {t.sizesPrefix}:
                          </span>
                          {item.sizes.map((sz) => (
                            <button
                              key={sz}
                              type="button"
                              onClick={() =>
                                setSelectedSizeById((prev) => ({
                                  ...prev,
                                  [item.id]: sz,
                                }))
                              }
                              className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                                activeSize === sz
                                  ? 'bg-[#6D1D3A] text-white border-[#6D1D3A]'
                                  : 'bg-white text-[#52525B] border-zinc-200 hover:border-zinc-300'
                              }`}
                            >
                              {sz}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Footer Price + Order Button */}
                    <div className="pt-4 border-t border-zinc-100 flex items-center justify-between gap-3">
                      <div>
                        {isFabric ? (
                          <>
                            <p className="text-xs text-[#52525B] font-mono tabular-nums">
                              {formatBdt(item.price)}
                              {t.perYardSuffix}
                            </p>
                            <p className="font-mono text-base font-semibold text-[#6D1D3A] tabular-nums">
                              মোট: {formatBdt(yardCalculatedTotal)}
                            </p>
                          </>
                        ) : (
                          <>
                            <p className="font-mono text-base font-semibold text-[#18181B] tabular-nums">
                              {formatBdt(item.price)}
                            </p>
                            <p
                              className={`text-[11px] font-medium ${
                                isAvailable
                                  ? 'text-emerald-700'
                                  : 'text-amber-700'
                              }`}
                            >
                              {isAvailable
                                ? `${t.availableLabel} · COD`
                                : t.outOfStockLabel}
                            </p>
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={!isAvailable}
                        onClick={() => handleOrderClick(item)}
                        className="px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 bg-[#6D1D3A] text-white hover:bg-[#53142B] disabled:bg-zinc-200 disabled:text-zinc-500 disabled:cursor-not-allowed"
                      >
                        {t.orderBtn}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* শুধুমাত্র থান/গজ কাপড় বাছাই করলে নিচে "কাছাকাছি দর্জি (ঠিকানা)" বক্স দেখাবে */}
        {isYardageView && (
          <div className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-start gap-2.5">
              <MapPin className="w-5 h-5 text-[#6D1D3A] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="font-display text-lg sm:text-xl font-semibold text-[#18181B]">
                  কাছাকাছি দর্জি (ঠিকানা)
                </h3>
                <p className="text-xs text-[#52525B]">{TAILOR_DISCLAIMER_BN}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {TAILOR_DIRECTORY.map((tailor) => (
                <div
                  key={tailor.id}
                  className="bg-[#FAFAFA] rounded-xl p-4 space-y-1.5 text-xs sm:text-sm"
                >
                  <p className="font-semibold text-[#18181B]">{tailor.name}</p>
                  <p className="text-[#52525B]">
                    <span className="font-medium text-[#18181B]">
                      গলি/মার্কেট:
                    </span>{' '}
                    {tailor.location}
                  </p>
                  <p className="text-[#52525B]">
                    <span className="font-medium text-[#18181B]">
                      কোন কাজে ভালো:
                    </span>{' '}
                    {tailor.specialty}
                  </p>
                  <p className="text-[#52525B]">
                    <span className="font-medium text-[#18181B]">
                      আনুমানিক মজুরি:
                    </span>{' '}
                    <span className="font-mono font-medium text-[#6D1D3A]">
                      {tailor.wageRange}
                    </span>
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Section 3: Compact 3-Column Trust & Delivery Strip */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-10 pt-8 border-t border-zinc-200">
        <div className="space-y-1.5">
          <h3 className="text-sm font-semibold text-[#18181B]">
            {t.trustCodTitle}
          </h3>
          <p className="text-xs sm:text-sm text-[#52525B] leading-relaxed">
            {t.trustCodBody}
          </p>
        </div>
        <div className="space-y-1.5">
          <h3 className="text-sm font-semibold text-[#18181B]">
            {t.trustYardageTitle}
          </h3>
          <p className="text-xs sm:text-sm text-[#52525B] leading-relaxed">
            {t.trustYardageBody}
          </p>
        </div>
        <div className="space-y-1.5">
          <h3 className="text-sm font-semibold text-[#18181B]">
            {t.trustDeliveryTitle}
          </h3>
          <p className="text-xs sm:text-sm text-[#52525B] leading-relaxed">
            {t.trustDeliveryBody}
          </p>
        </div>
      </section>
    </div>
  );
}
