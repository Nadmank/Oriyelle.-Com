import React, {useState} from 'react';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Languages,
  Loader2,
  Lock,
  MapPin,
  Phone,
  Store,
  User,
} from 'lucide-react';
import type {Language} from '../../i18n/translations';
import type {SellerProfile} from '../../types';
import {OFFICIAL_LOGO_URL} from '../../config/storeConfig';
import {
  DEFAULT_DISTRICT_ID,
  DEFAULT_THANA_ID,
  DEFAULT_UNION_ID,
  DELIVERY_DISTRICTS,
  formatLocationLabel,
  resolveGazipurLocation,
} from '../../config/gazipurLocations';
import {sellerLoginApi, sellerRegisterApi} from '../../services/sellerApi';
import {isValidBdPhone, normalizeBdPhone, toEnglishDigits} from '../../utils/phoneValidation';
import {SellerPWAInstallButton} from './SellerPWAInstallButton';

interface SellerAuthViewProps {
  mode: 'login' | 'register';
  lang: Language;
  onToggleLang: () => void;
  onSwitchMode: (mode: 'login' | 'register') => void;
  onAuthenticated: (seller: SellerProfile) => void;
}

export function SellerAuthView({
  mode,
  lang,
  onToggleLang,
  onSwitchMode,
  onAuthenticated,
}: SellerAuthViewProps) {
  const isBn = lang === 'bn';

  // Login state
  const [loginPhone, setLoginPhone] = useState('');
  const [loginSecret, setLoginSecret] = useState('');
  const [showLoginSecret, setShowLoginSecret] = useState(false);

  // Registration state (5 required fields)
  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [pickupAddress, setPickupAddress] = useState('');
  const [thanaId, setThanaId] = useState(DEFAULT_THANA_ID);
  const [unionId, setUnionId] = useState(DEFAULT_UNION_ID);
  const [regPin, setRegPin] = useState('');
  const [showRegPin, setShowRegPin] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  const district = DELIVERY_DISTRICTS[0];
  const selectedThana =
    district.thanas.find((t) => t.id === thanaId) ?? district.thanas[0];
  const selectedUnion =
    selectedThana.unions.find((u) => u.id === unionId) ??
    selectedThana.unions[0];

  const handleThanaChange = (nextThanaId: string) => {
    setThanaId(nextThanaId);
    const matched = district.thanas.find((t) => t.id === nextThanaId);
    if (matched && matched.unions[0]) {
      setUnionId(matched.unions[0].id);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setErrorCode(null);

    const normalized = normalizeBdPhone(loginPhone);
    if (!isValidBdPhone(normalized)) {
      setErrorCode('INVALID_PHONE');
      setError(
        isBn
          ? 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (01XXXXXXXXX)।'
          : 'Enter a valid 11-digit mobile number (01XXXXXXXXX).',
      );
      return;
    }

    const secret = toEnglishDigits(loginSecret.trim());
    if (!secret) {
      setErrorCode('MISSING_PASSWORD');
      setError(
        isBn
          ? 'আপনার ৪ ডিজিটের PIN অথবা পাসওয়ার্ড লিখুন।'
          : 'Enter your 4-digit PIN or password.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const seller = await sellerLoginApi({
        phone: normalized,
        password: secret,
      });
      onAuthenticated(seller);
    } catch (err) {
      const typedErr = err as Error & {code?: string; status?: number};
      setErrorCode(typedErr.code || null);
      if (typedErr.code === 'ACCOUNT_NOT_FOUND' || typedErr.status === 404) {
        setError(
          isBn
            ? 'এই নম্বরে কোনো সেলার অ্যাকাউন্ট নেই। প্রথমে নতুন সেলার অ্যাকাউন্ট তৈরি করুন।'
            : 'No seller account found with this number. Please create a new account first.',
        );
      } else if (typedErr.code === 'INVALID_CREDENTIALS') {
        setError(
          isBn
            ? 'আপনার PIN বা পাসওয়ার্ড ভুল হয়েছে। আবার সঠিকটি দিয়ে চেষ্টা করুন।'
            : 'Your PIN or password is incorrect. Please try again.',
        );
      } else if (typedErr.code === 'ACCOUNT_SUSPENDED') {
        setError(
          isBn
            ? 'আপনার সেলার অ্যাকাউন্ট সাময়িকভাবে স্থগিত করা হয়েছে। সাপোর্টে যোগাযোগ করুন।'
            : 'Your seller account is temporarily suspended. Please contact support.',
        );
      } else {
        setError(
          err instanceof Error
            ? err.message
            : isBn
              ? 'লগইন করা যায়নি। আবার চেষ্টা করুন।'
              : 'Could not log in. Please try again.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!shopName.trim()) {
      setError(isBn ? 'শপের নাম লিখুন।' : 'Please enter your shop name.');
      return;
    }
    if (!ownerName.trim()) {
      setError(isBn ? 'মালিকের নাম লিখুন।' : 'Please enter the owner name.');
      return;
    }
    const normalized = normalizeBdPhone(regPhone);
    if (!isValidBdPhone(normalized)) {
      setError(
        isBn
          ? 'সঠিক ১১ ডিজিটের WhatsApp মোবাইল নম্বর দিন (01XXXXXXXXX)।'
          : 'Enter a valid 11-digit WhatsApp mobile number (01XXXXXXXXX).',
      );
      return;
    }
    if (!pickupAddress.trim()) {
      setError(
        isBn
          ? 'শপ পিকআপ লোকেশন (দোকানের ঠিকানা/বাজার) লিখুন।'
          : 'Enter your shop pickup location.',
      );
      return;
    }
    const cleanPin = toEnglishDigits(regPin.trim());
    if (!/^\d{4}$/.test(cleanPin)) {
      setError(
        isBn
          ? 'ঠিক ৪ ডিজিটের সংখ্যার PIN দিন (যেমন: 1234)।'
          : 'Enter an exact 4-digit numeric PIN.',
      );
      return;
    }

    const selection = {
      districtId: DEFAULT_DISTRICT_ID,
      thanaId: selectedThana.id,
      unionId: selectedUnion.id,
    };
    const resolved = resolveGazipurLocation(selection);
    const fullPickupLabel = `${pickupAddress.trim()}, ${formatLocationLabel(selection, 'en')}`;

    setSubmitting(true);
    try {
      const seller = await sellerRegisterApi({
        shopName: shopName.trim(),
        ownerName: ownerName.trim(),
        phone: normalized,
        pickupLocationLabel: fullPickupLabel,
        pickupCoords: resolved.union.coords,
        pickupLocationSelection: selection,
        password: cleanPin,
      });
      onAuthenticated(seller);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isBn
            ? 'রেজিস্ট্রেশন ব্যর্থ হয়েছে। আবার চেষ্টা করুন।'
            : 'Registration failed. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F1F5F9] text-[#0F172A] flex flex-col">
      {/* Compact Deep Slate Navy Enterprise App Bar */}
      <header className="sticky top-0 z-30 bg-[#0F172A] text-white border-b border-[#1E293B]">
        <div className="max-w-4xl mx-auto px-4 h-[52px] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {mode === 'register' && (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  onSwitchMode('login');
                }}
                aria-label={isBn ? 'লগইনে ফিরুন' : 'Back to Log In'}
                className="min-w-[36px] min-h-[36px] -ml-1.5 rounded-lg text-slate-200 hover:text-white hover:bg-[#1E293B] flex items-center justify-center transition-colors shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <img
              src={OFFICIAL_LOGO_URL}
              alt="Oriyelle.com"
              referrerPolicy="no-referrer"
              className="w-7 h-7 rounded-md object-cover bg-white shrink-0"
            />
            <span className="text-sm font-bold tracking-tight text-white truncate whitespace-nowrap">
              Oriyelle Merchant
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-1 min-h-[32px] px-2.5 rounded-lg bg-[#1E293B] border border-slate-700 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Languages className="w-3.5 h-3.5" />
            <span>{isBn ? 'EN | বাং' : 'BN | EN'}</span>
          </button>
        </div>
      </header>

      {/* Centered Enterprise Login / Registration Surface */}
      <main className="flex-1 w-full max-w-[420px] mx-auto px-4 py-6 sm:py-10 flex flex-col justify-center">
        {/* Clean Brand Mark */}
        <div className="text-center mb-5 space-y-2">
          <img
            src={OFFICIAL_LOGO_URL}
            alt="Oriyelle.com"
            referrerPolicy="no-referrer"
            className="w-14 h-14 rounded-xl object-cover mx-auto border border-[#E2E8F0] bg-white shadow-sm"
          />
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">
              Oriyelle Merchant
            </h1>
            <p className="text-xs text-[#64748B] mt-0.5">
              {mode === 'login'
                ? isBn
                  ? 'আপনার শপ পরিচালনা করতে লগইন করুন'
                  : 'Sign in to manage your shop'
                : isBn
                  ? 'নতুন মার্চেন্ট অ্যাকাউন্ট তৈরি করুন'
                  : 'Create your merchant account'}
            </p>
          </div>
        </div>

        {/* Crisp White Enterprise Card */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-sm p-5 space-y-4">
          {error && (
            <div
              role="alert"
              className="text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3.5 py-2.5 leading-relaxed space-y-2"
            >
              <p>{error}</p>
              {mode === 'login' && errorCode === 'ACCOUNT_NOT_FOUND' && (
                <button
                  type="button"
                  onClick={() => {
                    const normalized = normalizeBdPhone(loginPhone);
                    if (isValidBdPhone(normalized)) {
                      setRegPhone(normalized);
                    }
                    setError(null);
                    setErrorCode(null);
                    onSwitchMode('register');
                  }}
                  className="inline-flex items-center justify-center min-h-[36px] px-3 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-[11px] font-bold transition-colors"
                >
                  {isBn
                    ? 'এই নম্বর দিয়ে নতুন অ্যাকাউন্ট তৈরি করুন'
                    : 'Create Account With This Number'}
                </button>
              )}
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-3.5" noValidate>
              <div className="space-y-1.5">
                <label
                  htmlFor="seller-login-phone"
                  className="block text-xs font-semibold text-[#1C1E21]"
                >
                  {isBn ? 'মোবাইল নম্বর (১১ ডিজিট)' : 'Mobile Number (11 digits)'}
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="seller-login-phone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    maxLength={14}
                    required
                    value={loginPhone}
                    onChange={(e) => setLoginPhone(toEnglishDigits(e.target.value))}
                    placeholder="01XXXXXXXXX"
                    className="w-full min-h-[48px] pl-10 pr-3.5 text-sm bg-white border border-[#D1D5DB] rounded-xl focus:border-[#059669] focus:ring-2 focus:ring-[#059669]/15 focus:outline-none transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="seller-login-pin"
                  className="block text-xs font-semibold text-[#1C1E21]"
                >
                  {isBn ? '৪ ডিজিট PIN / পাসওয়ার্ড' : '4-digit PIN / Password'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="seller-login-pin"
                    type={showLoginSecret ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={loginSecret}
                    onChange={(e) => setLoginSecret(toEnglishDigits(e.target.value))}
                    placeholder={isBn ? 'PIN বা পাসওয়ার্ড লিখুন' : 'Enter PIN or password'}
                    className="w-full min-h-[48px] pl-10 pr-12 text-sm bg-white border border-[#D1D5DB] rounded-xl focus:border-[#059669] focus:ring-2 focus:ring-[#059669]/15 focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginSecret((v) => !v)}
                    aria-label={showLoginSecret ? 'Hide PIN' : 'Show PIN'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-[#6B7280] hover:text-[#1C1E21]"
                  >
                    {showLoginSecret ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] mt-1 bg-[#059669] hover:bg-[#047857] active:scale-[0.99] text-white text-sm font-bold rounded-xl inline-flex items-center justify-center gap-2 transition-all disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isBn ? 'লগইন' : 'Log In'}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-3.5" noValidate>
              <div className="space-y-1">
                <label
                  htmlFor="reg-shop-name"
                  className="block text-xs font-semibold text-[#1C1E21]"
                >
                  {isBn ? 'শপের নাম' : 'Shop Name'}
                </label>
                <div className="relative">
                  <Store className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reg-shop-name"
                    type="text"
                    required
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    placeholder={isBn ? 'যেমন: নূর ফ্যাশন হাউস' : 'e.g. Noor Fashion House'}
                    className="w-full min-h-[46px] pl-10 pr-3.5 text-sm bg-white border border-[#D1D5DB] rounded-xl focus:border-[#059669] focus:ring-2 focus:ring-[#059669]/15 focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="reg-owner-name"
                  className="block text-xs font-semibold text-[#1C1E21]"
                >
                  {isBn ? 'মালিকের নাম' : 'Owner Name'}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reg-owner-name"
                    type="text"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder={isBn ? 'আপনার পূর্ণ নাম' : 'Your full name'}
                    className="w-full min-h-[46px] pl-10 pr-3.5 text-sm bg-white border border-[#D1D5DB] rounded-xl focus:border-[#059669] focus:ring-2 focus:ring-[#059669]/15 focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="reg-phone"
                  className="block text-xs font-semibold text-[#1C1E21]"
                >
                  {isBn ? 'WhatsApp মোবাইল নম্বর (১১ ডিজিট)' : 'WhatsApp Mobile Number (11 digits)'}
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reg-phone"
                    type="tel"
                    inputMode="numeric"
                    maxLength={14}
                    required
                    value={regPhone}
                    onChange={(e) => setRegPhone(toEnglishDigits(e.target.value))}
                    placeholder="01XXXXXXXXX"
                    className="w-full min-h-[46px] pl-10 pr-3.5 text-sm bg-white border border-[#D1D5DB] rounded-xl focus:border-[#059669] focus:ring-2 focus:ring-[#059669]/15 focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="reg-pickup"
                  className="block text-xs font-semibold text-[#1C1E21]"
                >
                  {isBn ? 'শপ পিকআপ লোকেশন' : 'Shop Pickup Location'}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    aria-label="Thana"
                    value={thanaId}
                    onChange={(e) => handleThanaChange(e.target.value)}
                    className="min-h-[44px] px-2.5 text-xs bg-white border border-[#D1D5DB] rounded-xl focus:border-[#059669] focus:outline-none"
                  >
                    {district.thanas.map((t) => (
                      <option key={t.id} value={t.id}>
                        {isBn ? t.nameBn : t.nameEn}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Area"
                    value={unionId}
                    onChange={(e) => setUnionId(e.target.value)}
                    className="min-h-[44px] px-2.5 text-xs bg-white border border-[#D1D5DB] rounded-xl focus:border-[#059669] focus:outline-none"
                  >
                    {selectedThana.unions.map((u) => (
                      <option key={u.id} value={u.id}>
                        {isBn ? u.nameBn : u.nameEn}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reg-pickup"
                    type="text"
                    required
                    value={pickupAddress}
                    onChange={(e) => setPickupAddress(e.target.value)}
                    placeholder={
                      isBn ? 'মার্কেট, রোড বা দোকান নম্বর' : 'Market, road, or shop no.'
                    }
                    className="w-full min-h-[46px] pl-10 pr-3.5 text-sm bg-white border border-[#D1D5DB] rounded-xl focus:border-[#059669] focus:ring-2 focus:ring-[#059669]/15 focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="reg-pin"
                  className="block text-xs font-semibold text-[#1C1E21]"
                >
                  {isBn ? '৪ ডিজিটের PIN' : '4-digit PIN'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reg-pin"
                    type={showRegPin ? 'text' : 'password'}
                    inputMode="numeric"
                    autoComplete="new-password"
                    maxLength={4}
                    required
                    value={regPin}
                    onChange={(e) =>
                      setRegPin(
                        toEnglishDigits(e.target.value)
                          .replace(/[^0-9]/g, '')
                          .slice(0, 4),
                      )
                    }
                    placeholder="••••"
                    className="w-full min-h-[46px] pl-10 pr-12 text-sm font-mono tracking-[0.25em] bg-white border border-[#D1D5DB] rounded-xl focus:border-[#059669] focus:ring-2 focus:ring-[#059669]/15 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegPin((v) => !v)}
                    aria-label={showRegPin ? 'Hide PIN' : 'Show PIN'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-[#6B7280] hover:text-[#1C1E21]"
                  >
                    {showRegPin ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
                <p className="text-[11px] text-[#6B7280]">
                  {isBn
                    ? 'লগইন করার জন্য ৪ সংখ্যার সহজ PIN দিন।'
                    : 'Choose a 4-digit numeric PIN for fast sign-in.'}
                </p>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] mt-1 bg-[#059669] hover:bg-[#047857] active:scale-[0.99] text-white text-sm font-bold rounded-xl inline-flex items-center justify-center gap-2 transition-all disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {isBn ? 'অ্যাকাউন্ট তৈরি করুন' : 'Create Account'}
                </span>
              </button>
            </form>
          )}
        </div>

        {/* Separate Secondary Button Below Card (Facebook Style) */}
        {mode === 'login' ? (
          <div className="mt-5 space-y-4">
            <div className="flex items-center gap-3 text-[11px] text-[#6B7280]">
              <span className="flex-1 h-px bg-[#E5E7EB]" />
              <span>{isBn ? 'অথবা' : 'or'}</span>
              <span className="flex-1 h-px bg-[#E5E7EB]" />
            </div>

            <button
              type="button"
              onClick={() => {
                setError(null);
                setErrorCode(null);
                onSwitchMode('register');
              }}
              className="w-full min-h-[46px] bg-white hover:bg-[#F8FAFC] text-[#0F172A] border border-[#CBD5E1] text-sm font-semibold rounded-lg transition-colors"
            >
              {isBn ? 'নতুন মার্চেন্ট অ্যাকাউন্ট তৈরি করুন' : 'Create New Merchant Account'}
            </button>

            <SellerPWAInstallButton lang={lang} />
          </div>
        ) : (
          <div className="mt-4 text-center">
            <button
              type="button"
              onClick={() => {
                setError(null);
                onSwitchMode('login');
              }}
              className="min-h-[44px] px-4 text-xs font-semibold text-[#059669] hover:underline"
            >
              {isBn
                ? 'আগেই অ্যাকাউন্ট আছে? লগইন করুন'
                : 'Already have an account? Log In'}
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
