import {useEffect} from 'react';
import {Minus, Plus, ShoppingBag, Trash2, X} from 'lucide-react';
import {useCart} from '../context/CartContext';
import {formatBdt} from '../utils/imageUtils';
import type {Language} from '../i18n/translations';
import {
  localizeColor,
  localizeProductName,
  localizeSize,
} from '../i18n/catalogText';
import {CatalogImage} from './CatalogImage';

interface CartDrawerProps {
  lang: Language;
  onProceedToOrder: () => void;
}

export function CartDrawer({lang, onProceedToOrder}: CartDrawerProps) {
  const {
    items,
    isOpen,
    offerSettings,
    offerQualified,
    offerIsManual,
    discountAmount,
    totalItems,
    subtotal,
    closeCart,
    updateQuantity,
    removeItem,
  } = useCart();

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeCart();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, closeCart]);

  if (!isOpen) return null;

  const estimatedTotal = Math.max(0, subtotal - discountAmount);
  const itemsNeeded = Math.max(0, offerSettings.minItems - totalItems);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'bn' ? 'শপিং ব্যাগ' : 'Shopping Bag'}
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[1px] transition-opacity"
        onClick={closeCart}
      />

      {/* Slide-over Panel */}
      <aside className="relative z-10 w-full max-w-md bg-white h-full flex flex-col shadow-2xl border-l border-gray-200">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-gray-200">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#065F46]" strokeWidth={1.8} />
            <h2 className="font-display text-lg font-semibold text-[#111827]">
              {lang === 'bn' ? 'আপনার ব্যাগ' : 'Your Bag'}
            </h2>
            <span className="text-xs font-mono text-[#4B5563] tabular-nums">
              ({totalItems})
            </span>
          </div>

          <button
            type="button"
            onClick={closeCart}
            aria-label={lang === 'bn' ? 'ব্যাগ বন্ধ করুন' : 'Close bag'}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#4B5563] hover:text-[#111827] hover:bg-gray-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cart Items List */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-5">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-3">
              <div className="w-14 h-14 rounded-full bg-[#F3F4F6] flex items-center justify-center text-[#065F46]">
                <ShoppingBag className="w-6 h-6" strokeWidth={1.6} />
              </div>
              <p className="text-base font-semibold text-[#111827]">
                {lang === 'bn' ? 'আপনার ব্যাগ এখন খালি' : 'Your bag is empty'}
              </p>
              <p className="text-sm text-[#4B5563] max-w-xs">
                {lang === 'bn'
                  ? 'পছন্দের পোশাক বা গজ কাপড় বেছে "ব্যাগে যোগ করুন"-এ ক্লিক করুন।'
                  : 'Browse our collection and click Add to Cart to start your order.'}
              </p>
              <button
                type="button"
                onClick={closeCart}
                className="mt-2 px-5 py-2.5 text-sm font-medium text-white bg-[#065F46] hover:bg-[#064E3B] rounded-lg transition-colors"
              >
                {lang === 'bn' ? 'কেনাকাটা শুরু করুন' : 'Continue Shopping'}
              </button>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {items.map((line) => (
                <div
                  key={line.key}
                  className="py-4 first:pt-0 last:pb-0 flex gap-4 items-start"
                >
                  <div className="w-20 h-20 aspect-square rounded-lg overflow-hidden bg-[#F3F4F6] border border-gray-200 shrink-0">
                    <CatalogImage
                      src={line.item.imageUrl}
                      alt={localizeProductName(line.item.name, lang)}
                      fallbackTitle={localizeProductName(line.item.name, lang)}
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-[#111827] leading-snug line-clamp-2">
                        {localizeProductName(line.item.name, lang)}
                      </p>
                      <button
                        type="button"
                        onClick={() => removeItem(line.key)}
                        aria-label={`Remove ${localizeProductName(line.item.name, lang)}`}
                        className="min-w-[36px] min-h-[36px] flex items-center justify-center text-gray-400 hover:text-red-600 transition-colors shrink-0 -mr-1.5 -mt-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <p className="text-xs text-[#4B5563]">
                      {localizeSize(line.selectedSize, lang)} ·{' '}
                      {localizeColor(line.selectedColor, lang)}
                    </p>

                    <div className="flex items-center justify-between pt-1">
                      <div className="inline-flex items-center border border-gray-200 rounded-lg bg-[#F9FAFB]">
                        <button
                          type="button"
                          onClick={() =>
                            updateQuantity(line.key, line.quantity - 1)
                          }
                          aria-label="Decrease quantity"
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#4B5563] hover:text-[#111827]"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-2.5 font-mono text-xs font-semibold tabular-nums">
                          {line.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateQuantity(line.key, line.quantity + 1)
                          }
                          aria-label="Increase quantity"
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#4B5563] hover:text-[#111827]"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <p className="font-mono text-sm font-semibold text-[#111827] tabular-nums">
                        {formatBdt(line.unitPrice * line.quantity)}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        {items.length > 0 && (
          <div className="border-t border-gray-200 bg-[#F9FAFB] px-4 sm:px-6 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4">
            {offerSettings.enabled && (
              <div
                className={`text-xs rounded-lg px-3 py-2 border ${
                  offerQualified
                    ? 'bg-[#ECFDF5] border-[#065F46]/25 text-[#065F46] font-medium'
                    : 'bg-white border-gray-200 text-[#4B5563]'
                }`}
              >
                {offerQualified
                  ? offerIsManual
                    ? lang === 'bn'
                      ? `শীতের বিশেষ অফার প্রযোজ্য (${offerSettings.minItems}+ পণ্য) — ${offerSettings.noteBn || 'সেলার কল করে ছাড় কনফার্ম করবেন।'}`
                      : `Winter offer unlocked (${offerSettings.minItems}+ items) — seller will confirm your discount.`
                    : lang === 'bn'
                      ? `শীতের অফার ছাড় যুক্ত হয়েছে (-${formatBdt(discountAmount)})`
                      : `Winter offer discount applied (-${formatBdt(discountAmount)})`
                  : lang === 'bn'
                    ? `আরও ${itemsNeeded}টি পণ্য যোগ করলেই শীতের বিশেষ অফার পাবেন।`
                    : `Add ${itemsNeeded} more item(s) to unlock the winter offer.`}
              </div>
            )}

            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-[#4B5563]">
                <span>{lang === 'bn' ? 'সাবটোটাল' : 'Subtotal'}</span>
                <span className="font-mono tabular-nums text-[#111827]">
                  {formatBdt(subtotal)}
                </span>
              </div>

              {offerQualified && discountAmount > 0 && (
                <div className="flex justify-between text-[#065F46] font-medium">
                  <span>
                    {lang === 'bn'
                      ? `শীতের অফার ছাড়${offerSettings.mode === 'percent' ? ` (${offerSettings.value}%)` : ''}`
                      : `Winter Offer${offerSettings.mode === 'percent' ? ` (${offerSettings.value}%)` : ''}`}
                  </span>
                  <span className="font-mono tabular-nums">
                    -{formatBdt(discountAmount)}
                  </span>
                </div>
              )}

              <div className="flex justify-between text-xs text-[#4B5563]">
                <span>{lang === 'bn' ? 'ডেলিভারি চার্জ' : 'Delivery'}</span>
                <span>
                  {lang === 'bn'
                    ? 'ঠিকানা অনুযায়ী ৳৪০–৳১০০'
                    : 'Address-based ৳40–৳100'}
                </span>
              </div>

              <div className="pt-2 border-t border-gray-200 flex justify-between text-base font-semibold text-[#111827]">
                <span>{lang === 'bn' ? 'মোট (ডেলিভারি ছাড়া)' : 'Total'}</span>
                <span className="font-mono tabular-nums text-[#065F46]">
                  {formatBdt(estimatedTotal)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onProceedToOrder}
              className="w-full min-h-[48px] py-3.5 px-4 text-sm sm:text-base font-semibold text-white bg-[#065F46] hover:bg-[#064E3B] rounded-lg transition-colors whitespace-nowrap"
            >
              {lang === 'bn' ? 'অর্ডার সম্পন্ন করুন' : 'Proceed to Order'}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
