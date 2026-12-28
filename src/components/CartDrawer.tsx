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
      aria-label={lang === 'bn' ? 'শপিং কার্ট' : 'Shopping Cart'}
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[1px] transition-opacity"
        onClick={closeCart}
      />

      {/* Slide-over Panel */}
      <aside className="relative z-10 w-full max-w-md bg-white h-full flex flex-col shadow-2xl border-l border-[#E5E7EB]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#E5E7EB] bg-[#1C1E21] text-white">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#E05248]" strokeWidth={1.8} />
            <h2 className="font-display text-lg font-bold tracking-tight">
              {lang === 'bn' ? 'আপনার কার্ট' : 'Your Cart'}
            </h2>
            <span className="text-xs font-mono text-gray-300 tabular-nums">
              ({totalItems})
            </span>
          </div>

          <button
            type="button"
            onClick={closeCart}
            aria-label={lang === 'bn' ? 'কার্ট বন্ধ করুন' : 'Close cart'}
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-gray-300 hover:text-white rounded-[2px] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cart Items List */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-5">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-3">
              <div className="w-14 h-14 rounded-[2px] bg-[#F3F4F6] flex items-center justify-center text-[#1A1A1A]">
                <ShoppingBag className="w-6 h-6" strokeWidth={1.6} />
              </div>
              <p className="text-base font-bold text-[#1A1A1A]">
                {lang === 'bn' ? 'আপনার কার্ট এখন খালি' : 'Your cart is empty'}
              </p>
              <p className="text-sm text-[#6B7280] max-w-xs">
                {lang === 'bn'
                  ? 'পছন্দের পোশাক বা গজ কাপড় বেছে "কার্টে যোগ করুন"-এ ক্লিক করুন।'
                  : 'Browse our collection and click Add to Cart to start your order.'}
              </p>
              <button
                type="button"
                onClick={closeCart}
                className="mt-2 px-6 py-2.5 min-h-[44px] text-xs font-bold uppercase tracking-wider text-white bg-[#E05248] hover:bg-[#C9433A] rounded-[2px] transition-colors"
              >
                {lang === 'bn' ? 'কেনাকাটা শুরু করুন' : 'Continue Shopping'}
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#E5E7EB]">
              {items.map((line) => (
                <div
                  key={line.key}
                  className="py-4 first:pt-0 last:pb-0 flex gap-4 items-start"
                >
                  <div className="w-20 h-20 aspect-square rounded-none overflow-hidden bg-[#F3F4F6] border border-[#E5E7EB] shrink-0">
                    <CatalogImage
                      src={line.item.imageUrl}
                      alt={localizeProductName(line.item.name, lang, line.item)}
                      fallbackTitle={localizeProductName(line.item.name, lang, line.item)}
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-bold text-[#1A1A1A] leading-snug line-clamp-2">
                        {localizeProductName(line.item.name, lang, line.item)}
                      </p>
                      <button
                        type="button"
                        onClick={() => removeItem(line.key)}
                        aria-label={`Remove ${localizeProductName(line.item.name, lang, line.item)}`}
                        className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#6B7280] hover:text-[#E05248] transition-colors shrink-0 -mr-1.5 -mt-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <p className="text-xs text-[#6B7280]">
                      {localizeSize(line.selectedSize, lang)} ·{' '}
                      {localizeColor(line.selectedColor, lang)}
                    </p>

                    <div className="flex items-center justify-between pt-1">
                      <div className="inline-flex items-center border border-[#E5E7EB] rounded-[2px] bg-[#F3F4F6]">
                        <button
                          type="button"
                          onClick={() =>
                            updateQuantity(line.key, line.quantity - 1)
                          }
                          aria-label="Decrease quantity"
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#6B7280] hover:text-[#1A1A1A]"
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
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#6B7280] hover:text-[#1A1A1A]"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <p className="font-mono text-sm font-bold text-[#1A1A1A] tabular-nums">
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
          <div className="border-t border-[#E5E7EB] bg-[#F3F4F6] px-4 sm:px-6 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4">
            {offerSettings.enabled && (
              <div
                className={`text-xs rounded-[2px] px-3 py-2 border ${
                  offerQualified
                    ? 'bg-white border-[#E05248] text-[#1A1A1A] font-semibold'
                    : 'bg-white border-[#E5E7EB] text-[#6B7280]'
                }`}
              >
                {offerQualified
                  ? offerIsManual
                    ? lang === 'bn'
                      ? `অভিনন্দন! ${offerSettings.minItems}+ পণ্য অর্ডারে ডেলিভারি চার্জ সম্পূর্ণ ফ্রি!`
                      : `Free delivery unlocked on ${offerSettings.minItems}+ items!`
                    : lang === 'bn'
                      ? `শীতের অফার ছাড় যুক্ত হয়েছে (-${formatBdt(discountAmount)})`
                      : `Winter offer discount applied (-${formatBdt(discountAmount)})`
                  : lang === 'bn'
                    ? `আরও ${itemsNeeded}টি পণ্য যোগ করলেই ডেলিভারি চার্জ ফ্রি পাবেন!`
                    : `Add ${itemsNeeded} more item(s) to unlock FREE delivery.`}
              </div>
            )}

            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-[#6B7280]">
                <span>{lang === 'bn' ? 'সাবটোটাল' : 'Subtotal'}</span>
                <span className="font-mono tabular-nums text-[#1A1A1A]">
                  {formatBdt(subtotal)}
                </span>
              </div>

              {offerQualified && discountAmount > 0 && (
                <div className="flex justify-between text-[#E05248] font-semibold">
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

              <div className="flex justify-between text-xs text-[#6B7280]">
                <span>{lang === 'bn' ? 'ডেলিভারি চার্জ' : 'Delivery'}</span>
                {offerQualified && offerIsManual ? (
                  <span className="font-semibold text-[#065F46]">
                    {lang === 'bn' ? 'ফ্রি (৳০)' : 'FREE (৳0)'}
                  </span>
                ) : (
                  <span>
                    {lang === 'bn'
                      ? 'গাজীপুরে দূরত্ব অনুযায়ী ৳৪০–৳১০০'
                      : 'Gazipur-based ৳40–৳100'}
                  </span>
                )}
              </div>

              <div className="pt-2 border-t border-[#E5E7EB] flex justify-between text-base font-bold text-[#1A1A1A]">
                <span>
                  {offerQualified && offerIsManual
                    ? lang === 'bn'
                      ? 'মোট (ফ্রি ডেলিভারি)'
                      : 'Total (Free Delivery)'
                    : lang === 'bn'
                      ? 'মোট (ডেলিভারি ছাড়া)'
                      : 'Total'}
                </span>
                <span className="font-mono tabular-nums text-[#1A1A1A]">
                  {formatBdt(estimatedTotal)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onProceedToOrder}
              className="w-full min-h-[48px] py-3.5 px-4 text-sm font-bold uppercase tracking-wider text-white bg-[#E05248] hover:bg-[#C9433A] rounded-[2px] transition-colors whitespace-nowrap"
            >
              {lang === 'bn' ? 'অর্ডার সম্পন্ন করুন' : 'Proceed to Order'}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
