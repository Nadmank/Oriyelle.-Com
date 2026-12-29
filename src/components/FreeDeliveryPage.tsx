import {useMemo, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Gift,
  Search,
  ShoppingBag,
  Truck,
  X,
} from 'lucide-react';
import type {ClothingItem, ClothingOrderSelection} from '../types';
import type {Language} from '../i18n/translations';
import {
  localizeCategory,
  localizeProductName,
} from '../i18n/catalogText';
import {useCart} from '../context/CartContext';
import {useCustomer} from '../context/CustomerContext';
import {
  formatBdt,
  formatDiscountLabel,
  getDiscountPercent,
} from '../utils/imageUtils';
import {CatalogImage} from './CatalogImage';

interface FreeDeliveryPageProps {
  clothing: ClothingItem[];
  loading: boolean;
  lang: Language;
  onBackHome: () => void;
  onOpenProduct: (selection: ClothingOrderSelection) => void;
  onOpenReferFriend: () => void;
}

type SortKey = 'newest' | 'price-asc' | 'price-desc';

export function FreeDeliveryPage({
  clothing,
  loading,
  lang,
  onBackHome,
  onOpenProduct,
  onOpenReferFriend,
}: FreeDeliveryPageProps) {
  const {addToCart} = useCart();
  const {customer, summary} = useCustomer();

  const [queryText, setQueryText] = useState('');
  const [selectedCat, setSelectedCat] = useState('ALL');
  const [sortBy, setSortBy] = useState<SortKey>('newest');

  const eligibleProducts = useMemo(() => {
    return clothing.filter(
      (item) =>
        item.publicationStatus !== 'archived' &&
        item.availability === 'Available',
    );
  }, [clothing]);

  const categories = useMemo(() => {
    const unique = Array.from(
      new Set(eligibleProducts.map((i) => i.category).filter(Boolean)),
    );
    return unique;
  }, [eligibleProducts]);

  const filteredProducts = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const list = eligibleProducts.filter((item) => {
      if (selectedCat !== 'ALL' && item.category !== selectedCat) return false;
      if (!q) return true;
      const localized = localizeProductName(item.name, lang, item).toLowerCase();
      return (
        localized.includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.shopName || item.sellerName || '').toLowerCase().includes(q)
      );
    });

    if (sortBy === 'price-asc') {
      return [...list].sort((a, b) => a.price - b.price);
    }
    if (sortBy === 'price-desc') {
      return [...list].sort((a, b) => b.price - a.price);
    }
    return [...list].sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
    );
  }, [eligibleProducts, selectedCat, queryText, sortBy, lang]);

  const handleOpenItem = (item: ClothingItem) => {
    const isFabric = item.category === 'থান/গজ কাপড়';
    const defaultUnitPrice = isFabric ? Math.round(item.price * 2.5) : item.price;
    onOpenProduct({
      item,
      selectedYards: isFabric ? 2.5 : undefined,
      selectedSize: isFabric ? '২.৫ গজ' : item.sizes[0] || 'M',
      selectedColor: item.colors[0] || 'স্ট্যান্ডার্ড',
      quantity: 1,
      calculatedSubtotal: defaultUnitPrice,
    });
  };

  return (
    <div className="bg-white min-h-[70vh] pb-16">
      {/* Warm Editorial Hero */}
      <section className="bg-[#F7F3EC] border-b border-[#E6DDD0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#555555] hover:text-[#171717] mb-5 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{lang === 'bn' ? 'হোমপেজে ফিরুন' : 'Back to Home'}</span>
          </button>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-2.5 max-w-2xl">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#E05248]">
                <Truck className="w-3.5 h-3.5" />
                <span>
                  {lang === 'bn'
                    ? 'সব যোগ্য পণ্যে ফ্রি ডেলিভারি সুবিধা'
                    : 'ALL ELIGIBLE PRODUCTS'}
                </span>
              </p>
              <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-semibold tracking-[0.02em] text-[#222222] leading-[1.1] uppercase">
                {lang === 'bn'
                  ? 'বেশি কিনুন। কম পেমেন্ট করুন।'
                  : 'SHOP MORE. PAY LESS.'}
              </h1>
              <p className="text-sm sm:text-base text-[#555555] leading-relaxed">
                {lang === 'bn'
                  ? 'ফ্রি ডেলিভারি সুবিধাসহ আপনার পছন্দের সব পণ্য একসাথে দেখুন। প্রথম অর্ডারে স্বয়ংক্রিয়ভাবে ফ্রি ডেলিভারি, আর বন্ধুকে রেফার করলে আবারও ফ্রি!'
                  : 'Discover your favourite products with FREE DELIVERY benefits. No minimum order value — apply one reward per order.'}
              </p>
            </div>

            {/* Live Account Benefit Status */}
            <div className="bg-white border border-[#E6DDD0] p-4 sm:min-w-[260px] space-y-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#777777]">
                {lang === 'bn' ? 'আপনার বর্তমান সুবিধা' : 'YOUR BENEFIT STATUS'}
              </p>
              {customer && summary ? (
                <>
                  <p className="font-mono text-lg font-bold text-[#171717] tabular-nums">
                    {summary.totalAvailableFreeDeliveries}{' '}
                    <span className="font-sans text-xs font-medium text-[#555555]">
                      {lang === 'bn'
                        ? 'টি ফ্রি ডেলিভারি পাওয়া যাচ্ছে'
                        : summary.totalAvailableFreeDeliveries === 1
                          ? 'Free Delivery Available'
                          : 'Free Deliveries Available'}
                    </span>
                  </p>
                  <button
                    type="button"
                    onClick={onOpenReferFriend}
                    className="text-xs font-semibold text-[#E05248] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>
                      {lang === 'bn'
                        ? 'আরও পেতে বন্ধুকে রেফার করুন'
                        : 'Refer a friend to earn more'}
                    </span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </>
              ) : (
                <>
                  <p className="text-xs sm:text-[13px] font-semibold text-[#222222]">
                    {lang === 'bn'
                      ? 'লগইন করলেই ১ম অর্ডারে ফ্রি ডেলিভারি!'
                      : 'Sign in to claim your 1st Order Free Delivery!'}
                  </p>
                  <button
                    type="button"
                    onClick={onOpenReferFriend}
                    className="text-xs font-semibold text-[#E05248] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>
                      {lang === 'bn' ? 'লগইন / অ্যাকাউন্ট খুলুন' : 'Login / Register'}
                    </span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Filters & Search */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 space-y-5">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#777777] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder={
                lang === 'bn'
                  ? 'পণ্য বা ক্যাটাগরি খুঁজুন...'
                  : 'Search eligible products...'
              }
              className="w-full min-h-[44px] pl-10 pr-9 py-2 text-sm border border-[#DCDCDC] bg-white focus:outline-none focus:border-[#171717]"
            />
            {queryText && (
              <button
                type="button"
                onClick={() => setQueryText('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#777777] hover:text-[#171717] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            aria-label={lang === 'bn' ? 'সাজান' : 'Sort products'}
            className="min-h-[44px] px-3.5 py-2 text-sm border border-[#DCDCDC] bg-white text-[#222222] focus:outline-none focus:border-[#171717]"
          >
            <option value="newest">
              {lang === 'bn' ? 'সর্বশেষ যুক্ত' : 'Newest First'}
            </option>
            <option value="price-asc">
              {lang === 'bn' ? 'কম দাম আগে' : 'Price: Low to High'}
            </option>
            <option value="price-desc">
              {lang === 'bn' ? 'বেশি দাম আগে' : 'Price: High to Low'}
            </option>
          </select>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            onClick={() => setSelectedCat('ALL')}
            className={`shrink-0 px-3.5 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
              selectedCat === 'ALL'
                ? 'bg-[#171717] text-white border-[#171717]'
                : 'bg-white text-[#555555] border-[#DCDCDC] hover:border-[#171717]'
            }`}
          >
            {lang === 'bn'
              ? `সব (${eligibleProducts.length})`
              : `All (${eligibleProducts.length})`}
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCat(cat)}
              className={`shrink-0 px-3.5 py-1.5 text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                selectedCat === cat
                  ? 'bg-[#171717] text-white border-[#171717]'
                  : 'bg-white text-[#555555] border-[#DCDCDC] hover:border-[#171717]'
              }`}
            >
              {localizeCategory(cat, lang)}
            </button>
          ))}
        </div>

        {/* Product Grid */}
        {loading && eligibleProducts.length === 0 ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-3.5 gap-y-8 sm:gap-6 pt-2">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <div key={i} className="animate-pulse space-y-3">
                <div className="aspect-[4/5] bg-[#F3F4F6]" />
                <div className="h-3.5 bg-gray-200 w-3/4" />
                <div className="h-3.5 bg-gray-200 w-1/3" />
              </div>
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="py-16 text-center space-y-3 border border-[#EEEEEE] bg-[#FAFAFA]">
            <p className="text-sm text-[#555555]">
              {lang === 'bn'
                ? 'এই ফিল্টারে কোনো পণ্য পাওয়া যায়নি।'
                : 'No products match your filter right now.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setQueryText('');
                setSelectedCat('ALL');
              }}
              className="min-h-[40px] px-5 py-2 text-xs font-semibold uppercase tracking-wider bg-[#171717] text-white cursor-pointer"
            >
              {lang === 'bn' ? 'ফিল্টার রিসেট করুন' : 'Reset Filters'}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-3.5 gap-y-8 sm:gap-6 pt-2">
            {filteredProducts.map((item) => {
              const isFabric = item.category === 'থান/গজ কাপড়';
              const localizedName = localizeProductName(item.name, lang, item);
              const discountPct = getDiscountPercent(
                item.price,
                item.originalPrice,
              );
              return (
                <article key={item.id} className="group flex flex-col bg-white">
                  <button
                    type="button"
                    onClick={() => handleOpenItem(item)}
                    className="relative aspect-[4/5] w-full overflow-hidden bg-[#F8F8F8] text-left cursor-pointer"
                  >
                    <CatalogImage
                      src={item.imageUrl}
                      alt={localizedName}
                      fallbackTitle={localizedName}
                      className="w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                    />
                    <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.06em] bg-[#171717] text-white">
                      <Truck className="w-3 h-3 shrink-0" />
                      <span>
                        {lang === 'bn' ? 'ফ্রি ডেলিভারি' : 'FREE DELIVERY'}
                      </span>
                    </span>
                    {discountPct > 0 && (
                      <span className="absolute bottom-2.5 left-2.5 px-2 py-0.5 text-[10px] font-semibold bg-[#E05248] text-white">
                        {formatDiscountLabel(discountPct, lang)}
                      </span>
                    )}
                  </button>

                  <div className="pt-3 flex flex-col flex-1 gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenItem(item)}
                      className="text-left flex-1 cursor-pointer"
                    >
                      <h2 className="text-[13px] sm:text-[14px] font-medium text-[#222222] leading-snug line-clamp-2 group-hover:text-[#E05248] transition-colors">
                        {localizedName}
                      </h2>
                    </button>
                    <p className="font-mono text-[13px] sm:text-[14px] font-semibold text-[#171717] tabular-nums flex items-baseline gap-2">
                      <span>
                        {formatBdt(item.price)}
                        {isFabric && (
                          <span className="font-sans text-[11px] font-normal text-[#777777]">
                            {lang === 'bn' ? '/গজ' : '/yd'}
                          </span>
                        )}
                      </span>
                      {discountPct > 0 && item.originalPrice && (
                        <span className="text-xs font-normal text-[#777777] line-through">
                          {formatBdt(item.originalPrice)}
                        </span>
                      )}
                    </p>
                    <button
                      type="button"
                      onClick={() => addToCart({item})}
                      className="w-full min-h-[40px] px-3 py-2 text-[11px] sm:text-xs font-semibold uppercase tracking-[0.06em] border border-[#D4D4D4] text-[#171717] hover:bg-[#171717] hover:text-white hover:border-[#171717] transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {lang === 'bn' ? 'কার্টে যোগ করুন' : 'Add to Cart'}
                      </span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Bottom Repeatable Referral Prompt */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14">
        <div className="bg-[#F7F3EC] border border-[#E6DDD0] p-6 sm:p-10 text-center space-y-3">
          <div className="mx-auto w-11 h-11 rounded-full bg-white border border-[#E6DDD0] flex items-center justify-center text-[#E05248]">
            <Gift className="w-5 h-5" />
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-semibold tracking-[0.03em] text-[#222222] uppercase">
            {lang === 'bn'
              ? 'আরেকটি ফ্রি ডেলিভারি চান?'
              : 'WANT ANOTHER FREE DELIVERY?'}
          </h2>
          <p className="text-xs sm:text-sm text-[#555555] max-w-xl mx-auto leading-relaxed">
            {lang === 'bn'
              ? 'বন্ধুকে Oriyelle-এ আমন্ত্রণ জানান। আপনার বন্ধু তার প্রথম অর্ডার সম্পন্ন করলে দুজনেই একটি করে ফ্রি ডেলিভারি রিওয়ার্ড পাবেন!'
              : 'Invite your friend to shop at Oriyelle. When your friend completes their first eligible order, you BOTH receive one FREE DELIVERY reward!'}
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={onOpenReferFriend}
              className="min-h-[44px] px-7 py-3 bg-[#171717] hover:bg-[#333333] text-white text-xs font-semibold uppercase tracking-[0.09em] inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <span>
                {lang === 'bn' ? 'বন্ধুকে রেফার করুন' : 'REFER A FRIEND'}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
