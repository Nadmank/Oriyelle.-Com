import {Home, Plus, Store} from 'lucide-react';
import type {Language} from '../../i18n/translations';

export type SellerDockTab = 'home' | 'shop';

interface SellerBottomDockProps {
  activeTab: SellerDockTab;
  pendingCount: number;
  lang: Language;
  onGoHome: () => void;
  onCreateItem: () => void;
  onGoShop: () => void;
}

export function SellerBottomDock({
  activeTab,
  pendingCount,
  lang,
  onGoHome,
  onCreateItem,
  onGoShop,
}: SellerBottomDockProps) {
  const isBn = lang === 'bn';
  const badgeText =
    pendingCount <= 0 ? '' : pendingCount >= 10 ? '9+' : String(pendingCount);

  return (
    <nav
      aria-label="Oriyelle Merchant Navigation"
      className="fixed bottom-0 left-0 right-0 z-40 md:left-1/2 md:right-auto md:-translate-x-1/2 md:bottom-4 md:w-[390px] bg-white border-t border-[#E2E8F0] md:border md:rounded-xl md:shadow-lg shadow-[0_-2px_16px_rgba(15,23,42,0.06)] pb-[env(safe-area-inset-bottom)] md:pb-0"
    >
      <div className="grid grid-cols-3 items-center h-[60px] px-2">
        {/* LEFT: Home with live pending badge */}
        <button
          type="button"
          onClick={onGoHome}
          aria-current={activeTab === 'home' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[46px] rounded-lg transition-colors ${
            activeTab === 'home'
              ? 'text-[#0F172A]'
              : 'text-[#64748B] hover:text-[#0F172A]'
          }`}
        >
          <span className="relative inline-flex items-center justify-center">
            <Home
              className="w-[21px] h-[21px]"
              strokeWidth={activeTab === 'home' ? 2.4 : 1.9}
            />
            {badgeText && (
              <span
                aria-label={`${pendingCount} pending orders`}
                className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-bold font-mono leading-none flex items-center justify-center ring-2 ring-white tabular-nums"
              >
                {badgeText}
              </span>
            )}
          </span>
          <span className="text-[11px] font-semibold leading-none whitespace-nowrap">
            {isBn ? 'হোম' : 'Home'}
          </span>
        </button>

        {/* CENTER: Elevated Forest Emerald Add Product (+) button */}
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={onCreateItem}
            aria-label={isBn ? 'নতুন পণ্য যোগ করুন' : 'Add Product'}
            className="w-12 h-12 -mt-4 rounded-xl bg-[#059669] hover:bg-[#047857] active:scale-95 text-white shadow-md ring-4 ring-white flex items-center justify-center transition-all duration-150"
          >
            <Plus className="w-6 h-6" strokeWidth={2.5} />
          </button>
        </div>

        {/* RIGHT: My Shop */}
        <button
          type="button"
          onClick={onGoShop}
          aria-current={activeTab === 'shop' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[46px] rounded-lg transition-colors ${
            activeTab === 'shop'
              ? 'text-[#0F172A]'
              : 'text-[#64748B] hover:text-[#0F172A]'
          }`}
        >
          <Store
            className="w-[21px] h-[21px]"
            strokeWidth={activeTab === 'shop' ? 2.4 : 1.9}
          />
          <span className="text-[11px] font-semibold leading-none whitespace-nowrap">
            {isBn ? 'আমার শপ' : 'My Shop'}
          </span>
        </button>
      </div>
    </nav>
  );
}
