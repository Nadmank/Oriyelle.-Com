import {useState} from 'react';
import type {Language} from '../../i18n/translations';
import type {SellerSession} from '../../types';
import {
  clearSellerSession,
  loadSellerSession,
  saveSellerSession,
} from '../../services/sellerPortalService';
import {SellerAuthView} from './SellerAuthView';
import {SellerDashboardView} from './SellerDashboardView';

export function SellerPortal() {
  const [session, setSession] = useState<SellerSession | null>(() =>
    loadSellerSession(),
  );
  const [lang, setLang] = useState<Language>('bn');

  const handleToggleLang = () => {
    setLang((prev) => (prev === 'bn' ? 'en' : 'bn'));
  };

  const handleAuthenticated = (nextSession: SellerSession) => {
    saveSellerSession(nextSession);
    setSession(nextSession);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleLogout = () => {
    clearSellerSession();
    setSession(null);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  if (!session) {
    return (
      <SellerAuthView
        lang={lang}
        onToggleLang={handleToggleLang}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <SellerDashboardView
      seller={session}
      lang={lang}
      onToggleLang={handleToggleLang}
      onLogout={handleLogout}
    />
  );
}
