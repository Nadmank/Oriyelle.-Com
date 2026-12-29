import {
  ClipboardList,
  Home,
  Menu,
  Package,
  Wallet,
} from 'lucide-react';
import type {Language} from '../../i18n/translations';

export type SellerMobileTab =
  | 'dashboard'
  | 'products'
  | 'orders'
  | 'earnings'
  | 'more';

interface SellerBottomDockProps {
  activeTab: SellerMobileTab;
  pendingCount: number;
  unreadNotifications: number;
  lang: Language;
  onSelectTab: (tab: SellerMobileTab) => void;
}

export function SellerBottomDock({
  activeTab,
  pendingCount,
  unreadNotifications,
  lang,
  onSelectTab,
}: SellerBottomDockProps) {
  const isBn = lang === 'bn';
  const orderBadge =
    pendingCount <= 0 ? '' : pendingCount >= 10 ? '9+' : String(pendingCount);

  const tabs: Array<{
    id: SellerMobileTab;
    label: string;
    icon: typeof Home;
    badge?: string;
    dot?: boolean;
  }> = [
    {
      id: 'dashboard',
      label: isBn ? 'হোম' : 'Home',
      icon: Home,
    },
    {
      id: 'products',
      label: isBn ? 'পণ্য' : 'Products',
      icon: Package,
    },
    {
      id: 'orders',
      label: isBn ? 'অর্ডার' : 'Orders',
      icon: ClipboardList,
      badge: orderBadge || undefined,
    },
    {
      id: 'earnings',
      label: isBn ? 'আয়' : 'Earnings',
      icon: Wallet,
    },
    {
      id: 'more',
      label: isBn ? 'আরও' : 'More',
      icon: Menu,
      dot: unreadNotifications > 0,
    },
  ];

  return (
    <nav
      aria-label="Oriyelle Merchant Navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E5E7EB] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 items-center h-[60px] px-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 h-full min-h-[44px] transition-colors ${
                active
                  ? 'text-[#171717]'
                  : 'text-[#71717A] hover:text-[#171717]'
              }`}
            >
              {active && (
                <span className="absolute top-0 inset-x-3 h-[2px] bg-[#E05248]" />
              )}
              <span className="relative inline-flex items-center justify-center">
                <Icon className="w-5 h-5" strokeWidth={active ? 2.2 : 1.75} />
                {tab.badge && (
                  <span
                    aria-label={`${pendingCount} pending orders`}
                    className="absolute -top-1.5 -right-2.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#E05248] text-white text-[9px] font-bold font-mono leading-none flex items-center justify-center ring-2 ring-white tabular-nums"
                  >
                    {tab.badge}
                  </span>
                )}
                {!tab.badge && tab.dot && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-[#E05248] ring-2 ring-white"
                  />
                )}
              </span>
              <span
                className={`text-[10px] leading-none whitespace-nowrap ${
                  active ? 'font-bold text-[#171717]' : 'font-medium'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
