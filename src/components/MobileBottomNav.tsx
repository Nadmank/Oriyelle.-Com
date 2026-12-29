import {Grid2x2, Home, ShoppingBag, User} from 'lucide-react';
import type {Language} from '../i18n/translations';

interface MobileBottomNavProps {
  lang: Language;
  activeTab: 'home' | 'catalog' | 'account' | 'other';
  totalItems: number;
  hasReward?: boolean;
  onHome: () => void;
  onCategories: () => void;
  onOpenCart: () => void;
  onAccount: () => void;
}

export function MobileBottomNav({
  lang,
  activeTab,
  totalItems,
  hasReward = false,
  onHome,
  onCategories,
  onOpenCart,
  onAccount,
}: MobileBottomNavProps) {
  return (
    <nav
      aria-label={lang === 'bn' ? 'মোবাইল নেভিগেশন' : 'Mobile navigation'}
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-[#E5E7EB] pb-safe"
    >
      <div className="grid grid-cols-4 h-14 items-center">
        <button
          type="button"
          onClick={onHome}
          className={`relative flex flex-col items-center justify-center h-full min-h-[44px] gap-0.5 transition-colors ${
            activeTab === 'home'
              ? 'text-[#E05248]'
              : 'text-[#6B7280] active:text-[#1A1A1A]'
          }`}
        >
          {activeTab === 'home' && (
            <span className="absolute top-0 inset-x-4 h-[2px] bg-[#E05248]" />
          )}
          <Home className="w-5 h-5" strokeWidth={activeTab === 'home' ? 2.2 : 1.7} />
          <span className="text-[10px] font-semibold tracking-wide leading-none">
            {lang === 'bn' ? 'হোম' : 'Home'}
          </span>
        </button>

        <button
          type="button"
          onClick={onCategories}
          className={`relative flex flex-col items-center justify-center h-full min-h-[44px] gap-0.5 transition-colors ${
            activeTab === 'catalog'
              ? 'text-[#E05248]'
              : 'text-[#6B7280] active:text-[#1A1A1A]'
          }`}
        >
          {activeTab === 'catalog' && (
            <span className="absolute top-0 inset-x-4 h-[2px] bg-[#E05248]" />
          )}
          <Grid2x2
            className="w-5 h-5"
            strokeWidth={activeTab === 'catalog' ? 2.2 : 1.7}
          />
          <span className="text-[10px] font-semibold tracking-wide leading-none">
            {lang === 'bn' ? 'ক্যাটাগরি' : 'Categories'}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenCart}
          className="relative flex flex-col items-center justify-center h-full min-h-[44px] gap-0.5 text-[#6B7280] active:text-[#1A1A1A] transition-colors"
        >
          <span className="relative inline-flex items-center justify-center">
            <ShoppingBag className="w-5 h-5" strokeWidth={1.7} />
            {totalItems > 0 && (
              <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-[2px] bg-[#E05248] text-white text-[9px] font-mono font-semibold flex items-center justify-center tabular-nums">
                {totalItems}
              </span>
            )}
          </span>
          <span className="text-[10px] font-semibold tracking-wide leading-none">
            {lang === 'bn' ? 'কার্ট' : 'Cart'}
          </span>
        </button>

        <button
          type="button"
          onClick={onAccount}
          className={`relative flex flex-col items-center justify-center h-full min-h-[44px] gap-0.5 transition-colors ${
            activeTab === 'account'
              ? 'text-[#E05248]'
              : 'text-[#6B7280] active:text-[#1A1A1A]'
          }`}
        >
          {activeTab === 'account' && (
            <span className="absolute top-0 inset-x-4 h-[2px] bg-[#E05248]" />
          )}
          <span className="relative inline-flex items-center justify-center">
            <User className="w-5 h-5" strokeWidth={activeTab === 'account' ? 2.2 : 1.7} />
            {hasReward && (
              <span
                aria-hidden="true"
                className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-[#E05248]"
              />
            )}
          </span>
          <span className="text-[10px] font-semibold tracking-wide leading-none">
            {lang === 'bn' ? 'অ্যাকাউন্ট' : 'Account'}
          </span>
        </button>
      </div>
    </nav>
  );
}
