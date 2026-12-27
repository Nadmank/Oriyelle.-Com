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
      aria-label="Seller Navigation"
      className="fixed bottom-0 left-0 right-0 z-40 md:left-1/2 md:right-auto md:-translate-x-1/2 md:bottom-4 md:w-[390px] bg-white border-t border-[#E5E7EB] md:border md:rounded-2xl md:shadow-xl shadow-[0_-4px_20px_rgba(0,0,0,0.06)] pb-[env(safe-area-inset-bottom)] md:pb-0"
    >
      <div className="grid grid-cols-3 items-center h-[62px] px-2">
        {/* LEFT: Home (হোম) with live red notification badge */}
        <button
          type="button"
          onClick={onGoHome}
          aria-current={activeTab === 'home' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] rounded-xl transition-colors ${
            activeTab === 'home'
              ? 'text-[#059669]'
              : 'text-[#6B7280] hover:text-[#1C1E21]'
          }`}
        >
          <span className="relative inline-flex items-center justify-center">
            <Home
              className="w-[22px] h-[22px]"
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
            {isBn ? 'হোম' : 'হোম'}
          </span>
        </button>

        {/* CENTER: TikTok-style elevated floating Create (+) button */}
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={onCreateItem}
            aria-label={isBn ? 'নতুন পণ্য যোগ করুন' : 'Add New Item'}
            className="w-14 h-14 -mt-5 rounded-full bg-[#1C1E21] hover:bg-[#059669] active:scale-95 text-white shadow-lg ring-4 ring-white flex items-center justify-center transition-all duration-150"
          >
            <Plus className="w-7 h-7" strokeWidth={2.5} />
          </button>
        </div>

        {/* RIGHT: My Shop (আমার শপ) */}
        <button
          type="button"
          onClick={onGoShop}
          aria-current={activeTab === 'shop' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] rounded-xl transition-colors ${
            activeTab === 'shop'
              ? 'text-[#059669]'
              : 'text-[#6B7280] hover:text-[#1C1E21]'
          }`}
        >
          <Store
            className="w-[22px] h-[22px]"
            strokeWidth={activeTab === 'shop' ? 2.4 : 1.9}
          />
          <span className="text-[11px] font-semibold leading-none whitespace-nowrap">
            {isBn ? 'আমার শপ' : 'আমার শপ'}
          </span>
        </button>
      </div>
    </nav>
  );
}
