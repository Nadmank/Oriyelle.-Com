import {useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  MapPin,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  ShoppingBag,
} from 'lucide-react';
import {
  DELIVERY_AREAS,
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
import {formatBdt} from '../utils/imageUtils';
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
    YARD_OPTIONS.find((y) => y.yards === selectedYards) ?? YARD_OPTIONS[1];

  const unitPrice = useMemo(() => {
    if (isFabric) {
      return Math.round(item.price * selectedYards);
    }
    return item.price;
  }, [isFabric, item.price, selectedYards]);

  const subtotalAmount = unitPrice * quantity;
  const gazipurDelivery = DELIVERY_AREAS[0];
  const sampleTotalWithInsideGazipur = subtotalAmount + gazipurDelivery.charge;
  const advanceAmount = isFabric
    ? Math.round(sampleTotalWithInsideGazipur * 0.25)
    : 0;

  // WhatsApp pre-filled message (generated silently without showing a preview box)
  const whatsappMessage = useMemo(() => {
    const choiceText = isFabric
      ? selectedYardOption.labelBn
      : isKids
        ? `${item.ageRange || selectedSize} (${selectedSize})`
        : `${selectedSize} · ${selectedColor}`;
    const paymentText = isFabric
      ? `২৫% অগ্রিম (আনুমানিক ৳${advanceAmount})`
      : 'COD';
    const qtySuffix = quantity > 1 ? ` × ${quantity}` : '';
    return `অর্ডার: ${item.name}${qtySuffix} | মাপ/গজ: ${choiceText} | পণ্যের দাম: ৳${subtotalAmount} + ডেলিভারি | পেমেন্ট: ${paymentText}`;
  }, [
    isFabric,
    isKids,
    selectedYardOption.labelBn,
    item.ageRange,
    item.name,
    selectedSize,
    selectedColor,
    advanceAmount,
    quantity,
    subtotalAmount,
  ]);

  const cleanPhone = ORDER_PHONE.replace(/[^0-9]/g, '');
  const whatsappPhone = cleanPhone.startsWith('880')
    ? cleanPhone
    : cleanPhone.startsWith('0')
      ? `88${cleanPhone}`
      : `880${cleanPhone}`;
  const localPhone = cleanPhone.startsWith('880')
    ? cleanPhone.slice(2)
    : cleanPhone;

  const whatsappUrl = `https://wa.me/${whatsappPhone}?text=${encodeURIComponent(
    whatsappMessage,
  )}`;
  const telUrl = `tel:${localPhone}`;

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

  return (
    <div className="space-y-8">
      {/* Back to Catalog Breadcrumb */}
      <div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[#52525B] hover:text-[#18181B] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          {lang === 'bn' ? 'সব পোশাক ও কাপড়ে ফিরে যান' : 'Back to Clothing Catalog'}
        </button>
      </div>

      {/* Main 2-Column Product Detail Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: High-Resolution Product Photo + Specs */}
        <div className="lg:col-span-6 space-y-5">
          <div className="aspect-[4/3] bg-white border border-zinc-200 rounded-2xl overflow-hidden">
            <CatalogImage
              src={item.imageUrl}
              alt={item.name}
              category="clothing"
              fallbackTitle={item.name}
              className="w-full h-full object-cover"
            />
          </div>

          {isFabric && (
            <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-2 text-xs sm:text-sm text-[#52525B]">
              <h2 className="text-sm font-semibold text-[#18181B]">
                কাপড়ের বিবরণ ও নোট
              </h2>
              <p>
                <span className="font-semibold text-[#18181B]">
                  {t.widthLabel}:
                </span>{' '}
                {item.widthInfo || '৪৪ ইঞ্চি'}
              </p>
              <p>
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
                  'রঙ পাকা; প্রথম ধোয়ায় ~২% হালকা সঙ্কোচন হতে পারে'}
              </p>
            </div>
          )}

          {isKids && (
            <div className="bg-white border border-zinc-200 rounded-xl p-4 space-y-1 text-xs sm:text-sm">
              <p className="text-[#18181B]">
                <span className="font-semibold">{t.ageRangeLabel}:</span>{' '}
                <span className="font-medium text-[#6D1D3A]">
                  {item.ageRange || item.sizes.join(', ')}
                </span>
              </p>
              <p className="text-[#52525B]">{t.kidsSizeNote}</p>
            </div>
          )}
        </div>

        {/* Right Column: Contiguous Purchase Module */}
        <div className="lg:col-span-6 bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 space-y-6 lg:sticky lg:top-24">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-[#52525B]">{item.category}</span>
              <span aria-hidden="true" className="text-[#52525B]">·</span>
              <span className="font-semibold text-[#6D1D3A]">
                {lang === 'bn' ? 'সেলার শপ:' : 'Seller Shop:'}{' '}
                {item.sellerName}
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#18181B] leading-snug">
              {item.name}
            </h1>
            <p className="text-sm text-[#52525B] leading-relaxed">
              {item.description}
            </p>
          </div>

          {/* Pricing & Availability */}
          <div className="pt-4 border-t border-zinc-100 space-y-1">
            {isFabric ? (
              <>
                <p className="text-xs text-[#52525B] font-mono tabular-nums">
                  প্রতি গজ: {formatBdt(item.price)}
                  {t.perYardSuffix}
                </p>
                <div className="flex items-baseline gap-3">
                  <p className="font-mono text-2xl font-semibold text-[#6D1D3A] tabular-nums">
                    {formatBdt(subtotalAmount)}
                  </p>
                  <span className="text-xs text-[#52525B]">
                    ({selectedYardOption.shortBn} × {quantity})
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
                ? isFabric
                  ? 'স্টকে আছে · ২৫% অগ্রিম পেমেন্ট প্রযোজ্য'
                  : 'স্টকে আছে · ক্যাশ অন ডেলিভারি (COD)'
                : t.outOfStockLabel}
            </p>
          </div>

          {/* Interactive Yardage / Size / Color / Quantity Controls */}
          <div className="space-y-4 pt-2">
            {isFabric ? (
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#18181B]">
                  গজ বাছাই করুন
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {YARD_OPTIONS.map((opt) => {
                    const active = selectedYards === opt.yards;
                    return (
                      <button
                        key={opt.yards}
                        type="button"
                        onClick={() => setSelectedYards(opt.yards)}
                        className={`text-left px-3 py-2 text-xs rounded-lg border transition-colors ${
                          active
                            ? 'bg-[#6D1D3A] text-white border-[#6D1D3A] font-medium'
                            : 'bg-[#FAFAFA] text-[#18181B] border-zinc-200 hover:border-[#6D1D3A]/40'
                        }`}
                      >
                        {opt.labelBn}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#18181B]">
                  {isKids ? 'বয়স ও মাপ বেছে নিন' : 'মাপ বেছে নিন'}
                </label>
                <div className="flex flex-wrap gap-2">
                  {item.sizes.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setSelectedSize(sz)}
                      className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg border transition-colors whitespace-nowrap ${
                        selectedSize === sz
                          ? 'bg-[#6D1D3A] text-white border-[#6D1D3A]'
                          : 'bg-white text-[#18181B] border-zinc-200 hover:border-zinc-400'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {item.colors.length > 0 && (
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#18181B]">
                  রং বেছে নিন
                </label>
                <div className="flex flex-wrap gap-2">
                  {item.colors.map((clr) => (
                    <button
                      key={clr}
                      type="button"
                      onClick={() => setSelectedColor(clr)}
                      className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg border transition-colors whitespace-nowrap ${
                        selectedColor === clr
                          ? 'bg-[#18181B] text-white border-[#18181B]'
                          : 'bg-white text-[#18181B] border-zinc-200 hover:border-zinc-400'
                      }`}
                    >
                      {clr}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-4 pt-1">
              <div className="space-y-1">
                <span className="block text-xs font-semibold text-[#18181B]">
                  পরিমাণ
                </span>
                <div className="inline-flex items-center border border-zinc-200 rounded-lg bg-white">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="px-3 py-2 text-[#52525B] hover:text-[#18181B]"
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
                    className="px-3 py-2 text-[#52525B] hover:text-[#18181B]"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="text-right text-xs text-[#52525B] space-y-0.5">
                <p className="font-medium text-[#18181B]">ডেলিভারি চার্জ</p>
                <p>গাজীপুর ৳৬০ · বাইরে ৳১০০</p>
              </div>
            </div>
          </div>

          {/* Primary Action Stack: Buy Now on Top + WhatsApp & Call Side-by-Side Below */}
          <div className="space-y-2.5 pt-2">
            <button
              type="button"
              disabled={!isAvailable}
              onClick={handleBuyNowClick}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 text-sm sm:text-base font-semibold text-white bg-[#6D1D3A] hover:bg-[#53142B] rounded-xl transition-colors whitespace-nowrap disabled:bg-zinc-200 disabled:text-zinc-500 disabled:cursor-not-allowed"
            >
              <ShoppingBag className="w-4 h-4 shrink-0" />
              {lang === 'bn'
                ? 'Buy Now · এখনই কিনুন'
                : 'Buy Now (Proceed to Checkout)'}
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                WhatsApp-এ অর্ডার করুন
              </a>

              <a
                href={telUrl}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-medium text-[#18181B] bg-white border border-zinc-300 hover:bg-zinc-50 rounded-xl transition-colors whitespace-nowrap"
              >
                <Phone className="w-4 h-4 shrink-0" />
                কল করুন ({localPhone})
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* শুধুমাত্র থান/গজ কাপড় পণ্যের নিচে কাছাকাছি দর্জির ঠিকানা বক্স */}
      {isFabric && (
        <section className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-start gap-2.5">
            <MapPin className="w-5 h-5 text-[#6D1D3A] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="font-display text-lg sm:text-xl font-semibold text-[#18181B]">
                কাছাকাছি দর্জি (ঠিকানা)
              </h2>
              <p className="text-xs text-[#52525B]">{TAILOR_DISCLAIMER_BN}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {TAILOR_DIRECTORY.map((tailor) => (
              <div
                key={tailor.id}
                className="bg-[#FAFAFA] border border-zinc-200 rounded-xl p-4 space-y-1.5 text-xs sm:text-sm"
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
        </section>
      )}
    </div>
  );
}
