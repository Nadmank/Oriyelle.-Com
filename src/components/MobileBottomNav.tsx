import {Grid2x2, Home, MessageCircle, ShoppingBag} from 'lucide-react';
import type {Language} from '../i18n/translations';

interface MobileBottomNavProps {
  lang: Language;
  activeTab: 'home' | 'catalog' | 'other';
  totalItems: number;
  supportUrl: string;
  onHome: () => void;
  onCategories: () => void;
  onOpenCart: () => void;
}

export function MobileBottomNav({
  lang,
  activeTab,
  totalItems,
  supportUrl,
  onHome,
  onCategories,
  onOpenCart,
}: MobileBottomNavProps) {
  return (
    <nav
      aria-label={lang === 'bn' ? 'মোবাইল নেভিগেশন' : 'Mobile navigation'}
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-gray-200 pb-safe"
    >
      <div className="grid grid-cols-4 h-14 items-center">
        <button
          type="button"
          onClick={onHome}
          className={`flex flex-col items-center justify-center h-full min-h-[44px] gap-0.5 transition-colors ${
            activeTab === 'home'
              ? 'text-[#065F46]'
              : 'text-[#4B5563] active:text-[#111827]'
          }`}
        >
          <Home className="w-5 h-5" strokeWidth={activeTab === 'home' ? 2.2 : 1.8} />
          <span className="text-[10px] font-medium leading-none">
            {lang === 'bn' ? 'হোম' : 'Home'}
          </span>
        </button>

        <button
          type="button"
          onClick={onCategories}
          className={`flex flex-col items-center justify-center h-full min-h-[44px] gap-0.5 transition-colors ${
            activeTab === 'catalog'
              ? 'text-[#065F46]'
              : 'text-[#4B5563] active:text-[#111827]'
          }`}
        >
          <Grid2x2
            className="w-5 h-5"
            strokeWidth={activeTab === 'catalog' ? 2.2 : 1.8}
          />
          <span className="text-[10px] font-medium leading-none">
            {lang === 'bn' ? 'ক্যাটাগরি' : 'Categories'}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenCart}
          className="relative flex flex-col items-center justify-center h-full min-h-[44px] gap-0.5 text-[#4B5563] active:text-[#065F46] transition-colors"
        >
          <span className="relative inline-flex items-center justify-center">
            <ShoppingBag className="w-5 h-5" strokeWidth={1.8} />
            {totalItems > 0 && (
              <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#065F46] text-white text-[9px] font-mono font-semibold flex items-center justify-center tabular-nums">
                {totalItems}
              </span>
            )}
          </span>
          <span className="text-[10px] font-medium leading-none">
            {lang === 'bn' ? 'ব্যাগ' : 'Bag'}
          </span>
        </button>

        <a
          href={supportUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex flex-col items-center justify-center h-full min-h-[44px] gap-0.5 text-[#065F46] active:text-[#064E3B] transition-colors"
        >
          <MessageCircle className="w-5 h-5" strokeWidth={1.9} />
          <span className="text-[10px] font-medium leading-none">
            {lang === 'bn' ? 'সাপোর্ট' : 'Support'}
          </span>
        </a>
      </div>
    </nav>
  );
}
