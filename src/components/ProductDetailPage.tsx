import {useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  MapPin,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  ShoppingBag,
  ShoppingCart,
} from 'lucide-react';
import {
  ORDER_PHONE,
  YARD_OPTIONS,
  type ClothingItem,
  type ClothingOrderSelection,
} from '../types';
import {
  TAILOR_DIRECTORY,
  TAILOR_DISCLAIMER_BN,
} from '../config/storeConfig';
import {TRANSLATIONS, type Language} from '../i18n/translations';
import {
  localizeCategory,
  localizeColor,
  localizeFabricMeta,
  localizeKidsAge,
  localizeProductDescription,
  localizeProductName,
  localizeShopName,
  localizeSize,
  localizeTailor,
  localizeTailorDisclaimer,
} from '../i18n/catalogText';
import {formatBdt} from '../utils/imageUtils';
import {useCart} from '../context/CartContext';
import {CatalogImage} from './CatalogImage';

interface ProductDetailPageProps {
  item: ClothingItem;
  initialSelection?: Partial<ClothingOrderSelection> | null;
  lang: Language;
  onBack: () => void;
  onBuyNow: (selection: ClothingOrderSelection) => void;
}

export function ProductDetailPage({
  item,
  initialSelection,
  lang,
  onBack,
  onBuyNow,
}: ProductDetailPageProps) {
  const t = TRANSLATIONS[lang].clothingCatalog;
  const {addToCart} = useCart();
  const isAvailable = item.availability === 'Available';
  const isFabric = item.category === 'থান/গজ কাপড়';
  const isKids = item.category === 'বাচ্চাদের পোশাক';

  const [selectedYards, setSelectedYards] = useState<number>(
    initialSelection?.selectedYards ?? 2.5,
  );
  const [selectedSize, setSelectedSize] = useState<string>(
    initialSelection?.selectedSize ?? item.sizes[0] ?? 'M',
  );
  const [selectedColor, setSelectedColor] = useState<string>(
    initialSelection?.selectedColor ?? item.colors[0] ?? 'স্ট্যান্ডার্ড',
  );
  const [quantity, setQuantity] = useState<number>(
    initialSelection?.quantity ?? 1,
  );

  useEffect(() => {
    setSelectedYards(initialSelection?.selectedYards ?? 2.5);
    setSelectedSize(initialSelection?.selectedSize ?? item.sizes[0] ?? 'M');
    setSelectedColor(
      initialSelection?.selectedColor ?? item.colors[0] ?? 'স্ট্যান্ডার্ড',
    );
    setQuantity(initialSelection?.quantity ?? 1);
  }, [item.id, initialSelection, item.sizes, item.colors]);

  const selectedYardOption =
    YARD_OPTIONS.find((y) => y.yards === selectedYards) ?? YARD_OPTIONS[2];

  const unitPrice = useMemo(() => {
    if (isFabric) {
      return Math.round(item.price * selectedYards);
    }
    return item.price;
  }, [isFabric, item.price, selectedYards]);

  const subtotalAmount = unitPrice * quantity;

  // WhatsApp pre-filled message (generated silently without showing a preview box)
  const whatsappMessage = useMemo(() => {
    const choiceText = isFabric
      ? selectedYardOption.labelBn
      : isKids
        ? `${item.ageRange || selectedSize} (${selectedSize})`
        : `${selectedSize} · ${selectedColor}`;
    const qtySuffix = quantity > 1 ? ` × ${quantity}` : '';
    return `অর্ডার (Oriyelle.com): ${item.name}${qtySuffix} | মাপ/গজ: ${choiceText} | পণ্যের দাম: ৳${subtotalAmount} + ডেলিভারি | পেমেন্ট: ১০০% ক্যাশ অন ডেলিভারি (COD)`;
  }, [
    isFabric,
    isKids,
    selectedYardOption.labelBn,
    item.ageRange,
    item.name,
    selectedSize,
    selectedColor,
    quantity,
    subtotalAmount,
  ]);

  const cleanPhone = ORDER_PHONE.replace(/[^0-9]/g, '');
  const whatsappPhone = cleanPhone.startsWith('880')
    ? cleanPhone
    : cleanPhone.startsWith('0')
      ? `88${cleanPhone}`
      : `880${cleanPhone}`;
  const whatsappUrl = `https://wa.me/${whatsappPhone}?text=${encodeURIComponent(
    whatsappMessage,
  )}`;

  const handleBuyNowClick = () => {
    if (!isAvailable) return;
    onBuyNow({
      item,
      selectedYards: isFabric ? selectedYards : undefined,
      selectedYardLabel: isFabric ? selectedYardOption.labelBn : undefined,
      selectedSize: isFabric ? selectedYardOption.shortBn : selectedSize,
      selectedColor,
      selectedAgeRange: isKids ? item.ageRange || selectedSize : undefined,
      quantity,
      calculatedSubtotal: subtotalAmount,
    });
  };

  const handleAddToCartClick = () => {
    if (!isAvailable) return;
    addToCart({
      item,
      quantity,
      selectedSize: isFabric ? selectedYardOption.shortBn : selectedSize,
      selectedColor,
      selectedYards: isFabric ? selectedYards : undefined,
      unitPriceOverride: unitPrice,
    });
  };

  return (
    <div className="space-y-5 sm:space-y-8">
      {/* Back to Catalog Breadcrumb */}
      <div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[#52525B] hover:text-[#18181B] transition-colors py-1"
        >
          <ArrowLeft className="w-4 h-4" />
          {lang === 'bn' ? 'সব পোশাক ও কাপড়ে ফিরে যান' : 'Back to Clothing Catalog'}
        </button>
      </div>

      {/* Main 2-Column Product Detail Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-8 items-start">
        {/* Left Column: High-Resolution Product Photo + Specs */}
        <div className="lg:col-span-6 space-y-4 sm:space-y-5">
          <div className="aspect-[4/3] bg-white border border-zinc-200 rounded-2xl overflow-hidden">
            <CatalogImage
              src={item.imageUrl}
              alt={localizeProductName(item.name, lang)}
              category="clothing"
              fallbackTitle={localizeProductName(item.name, lang)}
              className="w-full h-full object-cover"
            />
          </div>

          {isFabric && (
            <div className="bg-white border border-zinc-200 rounded-xl p-4 sm:p-5 space-y-2 text-xs sm:text-sm text-[#52525B]">
              <h2 className="text-sm font-semibold text-[#18181B]">
                {lang === 'bn' ? 'কাপড়ের বিবরণ ও নোট' : 'Fabric Details & Notes'}
              </h2>
              <p>
                <span className="font-semibold text-[#18181B]">
                  {t.widthLabel}:
                </span>{' '}
                {localizeFabricMeta(item.widthInfo, 'width', lang)}
              </p>
              <p>
                <span className="font-semibold text-[#18181B]">
                  {t.fabricTypeLabel}:
                </span>{' '}
                {localizeFabricMeta(item.fabricType, 'fabric', lang)}
              </p>
              <p>
                <span className="font-semibold text-[#18181B]">
                  {t.shrinkageNoteLabel}:
                </span>{' '}
                {localizeFabricMeta(item.shrinkageNote, 'shrinkage', lang)}
              </p>
            </div>
          )}

          {isKids && (
            <div className="bg-white border border-zinc-200 rounded-xl p-4 space-y-1 text-xs sm:text-sm">
              <p className="text-[#18181B]">
                <span className="font-semibold">{t.ageRangeLabel}:</span>{' '}
                <span className="font-medium text-[#065F46]">
                  {item.ageRange
                    ? localizeKidsAge(item.ageRange, lang)
                    : item.sizes.map((s) => localizeSize(s, lang)).join(', ')}
                </span>
              </p>
              <p className="text-[#52525B]">{t.kidsSizeNote}</p>
            </div>
          )}
        </div>

        {/* Right Column: Contiguous Purchase Module */}
        <div className="lg:col-span-6 bg-white border border-zinc-200 rounded-2xl p-4 sm:p-8 space-y-5 sm:space-y-6 lg:sticky lg:top-24">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-[#52525B]">
                {localizeCategory(item.category, lang)}
              </span>
              <span aria-hidden="true" className="text-[#52525B]">·</span>
              <span className="font-semibold text-[#065F46]">
                {lang === 'bn' ? 'সেলার শপ:' : 'Seller Shop:'}{' '}
                {localizeShopName(item.shopName || item.sellerName, lang)}
              </span>
            </div>
            <h1 className="font-display text-xl sm:text-3xl font-semibold text-[#18181B] leading-snug">
              {localizeProductName(item.name, lang)}
            </h1>
            <p className="text-sm text-[#52525B] leading-relaxed">
              {localizeProductDescription(item.description, item, lang)}
            </p>
          </div>

          {/* Pricing & Availability */}
          <div className="pt-4 border-t border-zinc-100 space-y-1">
            {isFabric ? (
              <>
                <p className="text-xs text-[#52525B] font-mono tabular-nums">
                  {lang === 'bn' ? 'প্রতি গজ:' : 'Per yard:'}{' '}
                  {formatBdt(item.price)}
                  {t.perYardSuffix}
                </p>
                <div className="flex items-baseline gap-3">
                  <p className="font-mono text-2xl font-semibold text-[#065F46] tabular-nums">
                    {formatBdt(subtotalAmount)}
                  </p>
                  <span className="text-xs text-[#52525B]">
                    (
                    {lang === 'bn'
                      ? selectedYardOption.shortBn
                      : `${selectedYardOption.yards} ${
                          selectedYardOption.yards === 1 ? 'yd' : 'yds'
                        }`}{' '}
                    × {quantity})
                  </span>
                </div>
              </>
            ) : (
              <div className="flex items-baseline gap-3">
                <p className="font-mono text-2xl font-semibold text-[#18181B] tabular-nums">
                  {formatBdt(subtotalAmount)}
                </p>
                {quantity > 1 && (
                  <span className="text-xs text-[#52525B] font-mono tabular-nums">
                    ({quantity} × {formatBdt(unitPrice)})
                  </span>
                )}
              </div>
            )}

            <p
              className={`text-xs font-medium ${
                isAvailable ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {isAvailable
                ? lang === 'bn'
                  ? 'স্টকে আছে · সম্পূর্ণ ক্যাশ অন ডেলিভারি (COD)'
                  : 'In Stock · 100% Cash on Delivery (COD)'
                : t.outOfStockLabel}
            </p>
          </div>

          {/* Interactive Yardage / Size / Color / Quantity Controls */}
          <div className="space-y-4 pt-2">
            {isFabric ? (
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#18181B]">
                  {lang === 'bn' ? 'গজ বাছাই করুন' : 'Select Yardage'}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {YARD_OPTIONS.map((opt) => {
                    const active = selectedYards === opt.yards;
                    return (
                      <button
                        key={opt.yards}
                        type="button"
                        onClick={() => setSelectedYards(opt.yards)}
                        className={`text-left px-3 py-2.5 min-h-[44px] text-xs rounded-lg border transition-colors ${
                          active
                            ? 'bg-[#065F46] text-white border-[#065F46] font-medium'
                            : 'bg-[#FAFAFA] text-[#18181B] border-zinc-200 hover:border-[#065F46]/40'
                        }`}
                      >
                        {lang === 'bn' ? opt.labelBn : opt.labelEn}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#18181B]">
                  {isKids
                    ? lang === 'bn'
                      ? 'বয়স ও মাপ বেছে নিন'
                      : 'Select Age & Size'
                    : lang === 'bn'
                      ? 'মাপ বেছে নিন'
                      : 'Select Size'}
                </label>
                <div className="flex flex-wrap gap-2">
                  {item.sizes.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setSelectedSize(sz)}
                      className={`px-3.5 py-2 min-h-[44px] min-w-[44px] text-xs sm:text-sm font-medium rounded-lg border transition-colors whitespace-nowrap ${
                        selectedSize === sz
                          ? 'bg-[#065F46] text-white border-[#065F46]'
                          : 'bg-white text-[#18181B] border-zinc-200 hover:border-zinc-400'
                      }`}
                    >
                      {localizeSize(sz, lang)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {item.colors.length > 0 && (
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#18181B]">
                  {lang === 'bn' ? 'রং বেছে নিন' : 'Select Color'}
                </label>
                <div className="flex flex-wrap gap-2">
                  {item.colors.map((clr) => (
                    <button
                      key={clr}
                      type="button"
                      onClick={() => setSelectedColor(clr)}
                      className={`px-3.5 py-2 min-h-[44px] text-xs sm:text-sm font-medium rounded-lg border transition-colors whitespace-nowrap ${
                        selectedColor === clr
                          ? 'bg-[#18181B] text-white border-[#18181B]'
                          : 'bg-white text-[#18181B] border-zinc-200 hover:border-zinc-400'
                      }`}
                    >
                      {localizeColor(clr, lang)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-4 pt-1">
              <div className="space-y-1">
                <span className="block text-xs font-semibold text-[#18181B]">
                  {lang === 'bn' ? 'পরিমাণ' : 'Quantity'}
                </span>
                <div className="inline-flex items-center border border-zinc-200 rounded-lg bg-white">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#52525B] hover:text-[#18181B]"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="px-4 font-mono text-sm font-semibold tabular-nums">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(10, q + 1))}
                    aria-label="Increase quantity"
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#52525B] hover:text-[#18181B]"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="text-right text-xs text-[#52525B] space-y-0.5">
                <p className="font-medium text-[#18181B]">
                  {lang === 'bn' ? 'ডেলিভারি চার্জ' : 'Delivery Charge'}
                </p>
                <p>
                  {lang === 'bn'
                    ? 'ঠিকানা ও দূরত্ব অনুযায়ী ৳৪০–৳১০০'
                    : 'Address/distance based ৳40–৳100'}
                </p>
              </div>
            </div>
          </div>

          {/* Primary Action Stack: Buy Now, Add to Cart, and Order on WhatsApp */}
          <div className="flex flex-col gap-2.5 pt-2">
            <button
              type="button"
              disabled={!isAvailable}
              onClick={handleBuyNowClick}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3.5 text-sm sm:text-base font-semibold text-white bg-[#065F46] hover:bg-[#064E3B] rounded-xl transition-colors whitespace-nowrap disabled:bg-zinc-200 disabled:text-zinc-500 disabled:cursor-not-allowed"
            >
              <ShoppingBag className="w-4 h-4 shrink-0" />
              {lang === 'bn' ? 'এখনই কিনুন' : 'Buy Now'}
            </button>

            <button
              type="button"
              disabled={!isAvailable}
              onClick={handleAddToCartClick}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-[#065F46] bg-white border border-[#065F46] hover:bg-emerald-50 rounded-xl transition-colors whitespace-nowrap disabled:bg-zinc-100 disabled:border-zinc-200 disabled:text-zinc-400 disabled:cursor-not-allowed"
            >
              <ShoppingCart className="w-4 h-4 shrink-0" />
              {lang === 'bn' ? 'কার্টে যোগ করুন' : 'Add to Cart'}
            </button>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              {lang === 'bn' ? 'WhatsApp-এ অর্ডার করুন' : 'Order on WhatsApp'}
            </a>
          </div>
        </div>
      </div>

      {/* শুধুমাত্র থান/গজ কাপড় পণ্যের নিচে কাছাকাছি দর্জির ঠিকানা বক্স */}
      {isFabric && (
        <section className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex items-start gap-2.5">
            <MapPin className="w-5 h-5 text-[#065F46] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="font-display text-lg sm:text-xl font-semibold text-[#18181B]">
                {lang === 'bn' ? 'কাছাকাছি দর্জি (ঠিকানা)' : 'Nearby Tailors (Directory)'}
              </h2>
              <p className="text-xs text-[#52525B]">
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
                  className="bg-[#FAFAFA] border border-zinc-200 rounded-xl p-4 space-y-1.5 text-xs sm:text-sm"
                >
                  <p className="font-semibold text-[#18181B]">{tailor.name}</p>
                  <p className="text-[#52525B]">
                    <span className="font-medium text-[#18181B]">
                      {lang === 'bn' ? 'গলি/মার্কেট:' : 'Location:'}
                    </span>{' '}
                    {tailor.location}
                  </p>
                  <p className="text-[#52525B]">
                    <span className="font-medium text-[#18181B]">
                      {lang === 'bn' ? 'কোন কাজে ভালো:' : 'Specialty:'}
                    </span>{' '}
                    {tailor.specialty}
                  </p>
                  <p className="text-[#52525B]">
                    <span className="font-medium text-[#18181B]">
                      {lang === 'bn' ? 'আনুমানিক মজুরি:' : 'Est. Fee:'}
                    </span>{' '}
                    <span className="font-mono font-medium text-[#065F46]">
                      {tailor.wageRange}
                    </span>
                  </p>
                  <div className="pt-1 flex items-center gap-1.5 text-[#52525B]">
                    <Phone className="w-3.5 h-3.5 text-[#065F46] shrink-0" />
                    <span className="font-medium text-[#18181B]">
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
                      <span className="text-[#52525B]">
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
