import React, {useState} from 'react';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  HelpCircle,
  Languages,
  Loader2,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Store,
  User,
} from 'lucide-react';
import type {Language} from '../../i18n/translations';
import type {SellerProfile} from '../../types';
import {
  OFFICIAL_LOGO_URL,
  ORDER_PHONE,
  SUPPORT_EMAIL,
} from '../../config/storeConfig';
import {
  DEFAULT_DISTRICT_ID,
  DEFAULT_THANA_ID,
  DEFAULT_UNION_ID,
  DELIVERY_DISTRICTS,
  formatLocationLabel,
  resolveGazipurLocation,
} from '../../config/gazipurLocations';
import {sellerLoginApi, sellerRegisterApi} from '../../services/sellerApi';
import {
  isValidBdPhone,
  normalizeBdPhone,
  toEnglishDigits,
} from '../../utils/phoneValidation';
import {SellerPWAInstallButton} from './SellerPWAInstallButton';

interface SellerAuthViewProps {
  mode: 'login' | 'register';
  lang: Language;
  onToggleLang: () => void;
  onSwitchMode: (mode: 'login' | 'register') => void;
  onAuthenticated: (seller: SellerProfile, rememberMe: boolean) => void;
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
  const [rememberMe, setRememberMe] = useState(true);
  const [showForgotHelp, setShowForgotHelp] = useState(false);

  // Registration state
  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [pickupAddress, setPickupAddress] = useState('');
  const [thanaId, setThanaId] = useState(DEFAULT_THANA_ID);
  const [unionId, setUnionId] = useState(DEFAULT_UNION_ID);
  const [regPin, setRegPin] = useState('');
  const [regConfirmPin, setRegConfirmPin] = useState('');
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

  const cleanSupportPhone = ORDER_PHONE.replace(/[^0-9]/g, '');
  const whatsappUrl = `https://wa.me/${cleanSupportPhone}?text=${encodeURIComponent(
    isBn
      ? 'হ্যালো Oriyelle Support, আমি আমার Oriyelle Merchant অ্যাকাউন্টের PIN পুনরুদ্ধার করতে চাই।'
      : 'Hello Oriyelle Support, I need assistance resetting my Oriyelle Merchant PIN.',
  )}`;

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
      onAuthenticated(seller, rememberMe);
    } catch (err) {
      const typedErr = err as Error & {code?: string; status?: number};
      setErrorCode(typedErr.code || null);
      if (typedErr.code === 'ACCOUNT_NOT_FOUND' || typedErr.status === 404) {
        setError(
          isBn
            ? 'এই নম্বরে কোনো মার্চেন্ট অ্যাকাউন্ট নেই। প্রথমে নতুন অ্যাকাউন্ট তৈরি করুন।'
            : 'No merchant account found with this number. Please register first.',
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
            ? 'আপনার মার্চেন্ট অ্যাকাউন্ট সাময়িকভাবে স্থগিত করা হয়েছে। সাপোর্টে যোগাযোগ করুন।'
            : 'Your merchant account is temporarily suspended. Please contact support.',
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
    const cleanConfirm = toEnglishDigits(regConfirmPin.trim());
    if (!/^\d{4}$/.test(cleanPin)) {
      setError(
        isBn
          ? 'ঠিক ৪ ডিজিটের সংখ্যার PIN দিন (যেমন: 1234)।'
          : 'Enter an exact 4-digit numeric PIN.',
      );
      return;
    }
    if (cleanPin !== cleanConfirm) {
      setError(
        isBn
          ? 'PIN এবং কনফার্ম PIN মিলছে না। দয়া করে একই ৪ ডিজিট দিন।'
          : 'PIN and Confirm PIN do not match. Please enter the same 4 digits.',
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
        confirmPassword: cleanConfirm,
      });
      onAuthenticated(seller, true);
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
    <div className="min-h-screen bg-[#F8F9FA] text-[#171717] flex flex-col">
      {/* Clean Minimalist Top Bar (3-zone contract) */}
      <header className="sticky top-0 z-30 bg-white border-b border-[#E5E7EB]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            {mode === 'register' && (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  onSwitchMode('login');
                }}
                aria-label={isBn ? 'লগইনে ফিরুন' : 'Back to Sign In'}
                className="min-w-[40px] min-h-[40px] -ml-1.5 rounded-lg text-[#52525B] hover:text-[#171717] hover:bg-[#F4F4F5] flex items-center justify-center transition-colors shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <a
              href="/"
              className="flex items-center gap-2.5 min-w-0 whitespace-nowrap shrink-0"
            >
              <img
                src={OFFICIAL_LOGO_URL}
                alt="Oriyelle.com"
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-lg object-contain border border-[#E5E7EB] bg-white shrink-0"
              />
              <span className="text-sm sm:text-base font-bold tracking-tight text-[#171717]">
                ORIYELLE MERCHANT
              </span>
            </a>
          </div>

          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg bg-[#F8F9FA] border border-[#E5E7EB] hover:border-[#171717] text-xs font-semibold text-[#171717] transition-colors whitespace-nowrap shrink-0"
          >
            <Languages className="w-3.5 h-3.5 text-[#52525B]" />
            <span>{isBn ? 'EN | বাং' : 'বাং | EN'}</span>
          </button>
        </div>
      </header>

      {/* Responsive Enterprise Auth Shell */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 py-8 sm:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Left Editorial Brand Context (Desktop & Tablet visual anchor) */}
        <section className="hidden lg:flex lg:col-span-5 flex-col justify-center space-y-6 pr-4">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E05248]">
              ORIYELLE.COM PARTNER PORTAL
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-[#171717] leading-tight">
              {isBn
                ? 'আপনার ফ্যাশন ব্র্যান্ড ও স্টোর পরিচালনা করুন এক জায়গা থেকে।'
                : 'Manage your Oriyelle fashion storefront with confidence.'}
            </h1>
            <p className="text-sm text-[#52525B] leading-relaxed">
              {isBn
                ? 'পণ্য যোগ করা, রিয়েল-টাইম অর্ডার ট্র্যাকিং, স্টক আপডেট এবং স্বচ্ছ পেমেন্ট লেজার—সবকিছুই আপনার মোবাইল বা কম্পিউটার থেকে।'
                : 'List curated products, track Cash on Delivery orders in real time, monitor stock, and review verified payout statements.'}
            </p>
          </div>

          <div className="border-t border-[#E5E7EB] pt-5 space-y-3 text-sm text-[#52525B]">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
              <span>
                {isBn
                  ? 'নিরাপদ সেশন ও সম্পূর্ণ আলাদা মার্চেন্ট ডাটাবেজ সুরক্ষা'
                  : 'Verified merchant session and isolated store records'}
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <Store className="w-4 h-4 text-[#171717] shrink-0 mt-0.5" />
              <span>
                {isBn
                  ? 'গাজীপুরব্যাপী দ্রুত পিকআপ ও ১০০% COD সাপোর্ট'
                  : 'Gazipur-wide rapid rider pickup and full COD fulfillment'}
              </span>
            </div>
          </div>
        </section>

        {/* Right Form Card */}
        <section className="lg:col-span-7 w-full max-w-[460px] mx-auto">
          <div className="lg:hidden text-center mb-6 space-y-2">
            <img
              src={OFFICIAL_LOGO_URL}
              alt="Oriyelle Merchant"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-xl object-contain mx-auto border border-[#E5E7EB] bg-white p-1"
            />
            <h1 className="text-xl font-bold tracking-tight text-[#171717]">
              {mode === 'login'
                ? isBn
                  ? 'মার্চেন্ট সাইন ইন'
                  : 'Merchant Sign In'
                : isBn
                  ? 'মার্চেন্ট রেজিস্ট্রেশন'
                  : 'Create Merchant Account'}
            </h1>
            <p className="text-xs text-[#52525B]">
              {mode === 'login'
                ? isBn
                  ? 'আপনার Oriyelle.com শপ পরিচালনা করতে লগইন করুন'
                  : 'Sign in to access your Oriyelle Merchant dashboard'
                : isBn
                  ? 'মাত্র ২ মিনিটে আপনার ফ্যাশন শপ চালু করুন'
                  : 'Set up your shop details to start selling on Oriyelle.com'}
            </p>
          </div>

          <div className="bg-white border border-[#E5E7EB] rounded-xl p-6 sm:p-8 shadow-xs space-y-5">
            <div className="hidden lg:block space-y-1 pb-4 border-b border-[#F4F4F5]">
              <h2 className="text-xl font-bold tracking-tight text-[#171717]">
                {mode === 'login'
                  ? isBn
                    ? 'আপনার অ্যাকাউন্টে লগইন করুন'
                    : 'Sign in to your store'
                  : isBn
                    ? 'নতুন মার্চেন্ট অ্যাকাউন্ট তৈরি করুন'
                    : 'Register your shop'}
              </h2>
              <p className="text-xs text-[#52525B]">
                {mode === 'login'
                  ? isBn
                    ? 'রেজিস্টার্ড মোবাইল নম্বর ও PIN দিয়ে প্রবেশ করুন'
                    : 'Enter your registered mobile number and 4-digit PIN'
                  : isBn
                    ? 'সকল তথ্য সঠিকভাবে পূরণ করুন'
                    : 'Complete your shop and pickup details below'}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-4 py-3 leading-relaxed space-y-2"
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
                    className="inline-flex items-center justify-center min-h-[36px] px-3.5 rounded-lg bg-[#171717] hover:bg-[#2E2E2E] text-white text-xs font-semibold transition-colors"
                  >
                    {isBn
                      ? 'এই নম্বর দিয়ে নতুন অ্যাকাউন্ট খুলুন'
                      : 'Register With This Number'}
                  </button>
                )}
              </div>
            )}

            {mode === 'login' ? (
              <form onSubmit={handleLogin} className="space-y-4" noValidate>
                <div className="space-y-1.5">
                  <label
                    htmlFor="seller-login-phone"
                    className="block text-xs font-semibold text-[#171717]"
                  >
                    {isBn
                      ? 'মোবাইল নম্বর (১১ ডিজিট)'
                      : 'Mobile Number (11 digits)'}
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="seller-login-phone"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel"
                      maxLength={14}
                      required
                      value={loginPhone}
                      onChange={(e) =>
                        setLoginPhone(toEnglishDigits(e.target.value))
                      }
                      placeholder="01XXXXXXXXX"
                      className="w-full min-h-[46px] pl-10 pr-3.5 text-sm font-mono bg-white border border-[#D4D4D8] rounded-lg focus:border-[#171717] focus:ring-2 focus:ring-[#171717]/10 focus:outline-none transition-colors"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="seller-login-pin"
                      className="block text-xs font-semibold text-[#171717]"
                    >
                      {isBn
                        ? '৪ ডিজিট PIN / পাসওয়ার্ড'
                        : '4-Digit PIN / Password'}
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowForgotHelp((v) => !v)}
                      className="text-xs font-medium text-[#E05248] hover:underline"
                    >
                      {isBn ? 'PIN ভুলে গেছেন?' : 'Forgot PIN?'}
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="seller-login-pin"
                      type={showLoginSecret ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={loginSecret}
                      onChange={(e) =>
                        setLoginSecret(toEnglishDigits(e.target.value))
                      }
                      placeholder={
                        isBn
                          ? 'আপনার PIN বা পাসওয়ার্ড লিখুন'
                          : 'Enter your PIN or password'
                      }
                      className="w-full min-h-[46px] pl-10 pr-12 text-sm bg-white border border-[#D4D4D8] rounded-lg focus:border-[#171717] focus:ring-2 focus:ring-[#171717]/10 focus:outline-none transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginSecret((v) => !v)}
                      aria-label={
                        showLoginSecret ? 'Hide password' : 'Show password'
                      }
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[42px] min-h-[42px] flex items-center justify-center text-[#71717A] hover:text-[#171717]"
                    >
                      {showLoginSecret ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {showForgotHelp && (
                  <div className="rounded-lg bg-[#F8F9FA] border border-[#E5E7EB] p-3.5 space-y-2 text-xs text-[#52525B]">
                    <p className="font-semibold text-[#171717] flex items-center gap-1.5">
                      <HelpCircle className="w-3.5 h-3.5 text-[#E05248]" />
                      <span>
                        {isBn
                          ? 'অ্যাকাউন্ট PIN রিসেট সহায়তা'
                          : 'Need help recovering your PIN?'}
                      </span>
                    </p>
                    <p className="leading-relaxed">
                      {isBn
                        ? 'নিরাপত্তার স্বার্থে আপনার রেজিস্টার্ড WhatsApp নম্বর যাচাই করে সাপোর্ট টিম PIN রিসেট করে দেবে।'
                        : 'For merchant account security, our partner support team resets PINs after verifying your registered WhatsApp number.'}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#171717] text-white font-semibold hover:bg-[#2E2E2E]"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>
                          {isBn ? 'WhatsApp সাপোর্ট' : 'WhatsApp Support'}
                        </span>
                      </a>
                      <a
                        href={`mailto:${SUPPORT_EMAIL}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-[#D4D4D8] text-[#171717] font-semibold hover:border-[#171717]"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>{SUPPORT_EMAIL}</span>
                      </a>
                    </div>
                  </div>
                )}

                <label className="flex items-center gap-2.5 text-xs text-[#52525B] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded border-[#D4D4D8] accent-[#171717]"
                  />
                  <span>
                    {isBn
                      ? 'এই ডিভাইসে লগইন তথ্য মনে রাখুন'
                      : 'Remember me on this device'}
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[48px] bg-[#171717] hover:bg-[#2E2E2E] active:scale-[0.99] text-white text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-2 transition-all disabled:opacity-60"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{isBn ? 'সাইন ইন করুন' : 'Sign In'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="space-y-3.5" noValidate>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1">
                    <label
                      htmlFor="reg-shop-name"
                      className="block text-xs font-semibold text-[#171717]"
                    >
                      {isBn ? 'শপের নাম *' : 'Shop Name *'}
                    </label>
                    <div className="relative">
                      <Store className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="reg-shop-name"
                        type="text"
                        required
                        value={shopName}
                        onChange={(e) => setShopName(e.target.value)}
                        placeholder={
                          isBn ? 'যেমন: নূর ফ্যাশন' : 'e.g. Noor Fashion'
                        }
                        className="w-full min-h-[44px] pl-9 pr-3 text-sm bg-white border border-[#D4D4D8] rounded-lg focus:border-[#171717] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="reg-owner-name"
                      className="block text-xs font-semibold text-[#171717]"
                    >
                      {isBn ? 'মালিকের নাম *' : 'Owner Name *'}
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="reg-owner-name"
                        type="text"
                        required
                        value={ownerName}
                        onChange={(e) => setOwnerName(e.target.value)}
                        placeholder={isBn ? 'আপনার পূর্ণ নাম' : 'Your full name'}
                        className="w-full min-h-[44px] pl-9 pr-3 text-sm bg-white border border-[#D4D4D8] rounded-lg focus:border-[#171717] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="reg-phone"
                    className="block text-xs font-semibold text-[#171717]"
                  >
                    {isBn
                      ? 'WhatsApp মোবাইল নম্বর (১১ ডিজিট) *'
                      : 'WhatsApp Mobile Number (11 digits) *'}
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="reg-phone"
                      type="tel"
                      inputMode="numeric"
                      maxLength={14}
                      required
                      value={regPhone}
                      onChange={(e) =>
                        setRegPhone(toEnglishDigits(e.target.value))
                      }
                      placeholder="01XXXXXXXXX"
                      className="w-full min-h-[44px] pl-9 pr-3 text-sm font-mono bg-white border border-[#D4D4D8] rounded-lg focus:border-[#171717] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="reg-pickup"
                    className="block text-xs font-semibold text-[#171717]"
                  >
                    {isBn
                      ? 'শপ পিকআপ লোকেশন (গাজীপুর) *'
                      : 'Shop Pickup Location (Gazipur) *'}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      aria-label="Thana"
                      value={thanaId}
                      onChange={(e) => handleThanaChange(e.target.value)}
                      className="min-h-[42px] px-2.5 text-xs bg-white border border-[#D4D4D8] rounded-lg focus:border-[#171717] focus:outline-none"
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
                      className="min-h-[42px] px-2.5 text-xs bg-white border border-[#D4D4D8] rounded-lg focus:border-[#171717] focus:outline-none"
                    >
                      {selectedThana.unions.map((u) => (
                        <option key={u.id} value={u.id}>
                          {isBn ? u.nameBn : u.nameEn}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="reg-pickup"
                      type="text"
                      required
                      value={pickupAddress}
                      onChange={(e) => setPickupAddress(e.target.value)}
                      placeholder={
                        isBn
                          ? 'মার্কেট, রোড বা দোকান নম্বর'
                          : 'Market, road, or shop number'
                      }
                      className="w-full min-h-[44px] pl-9 pr-3 text-sm bg-white border border-[#D4D4D8] rounded-lg focus:border-[#171717] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1">
                    <label
                      htmlFor="reg-pin"
                      className="block text-xs font-semibold text-[#171717]"
                    >
                      {isBn ? '৪ ডিজিটের PIN *' : '4-Digit PIN *'}
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                        className="w-full min-h-[44px] pl-9 pr-10 text-sm font-mono tracking-[0.25em] bg-white border border-[#D4D4D8] rounded-lg focus:border-[#171717] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPin((v) => !v)}
                        aria-label={showRegPin ? 'Hide PIN' : 'Show PIN'}
                        className="absolute right-0.5 top-1/2 -translate-y-1/2 min-w-[38px] min-h-[38px] flex items-center justify-center text-[#71717A] hover:text-[#171717]"
                      >
                        {showRegPin ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="reg-confirm-pin"
                      className="block text-xs font-semibold text-[#171717]"
                    >
                      {isBn ? 'PIN নিশ্চিত করুন *' : 'Confirm PIN *'}
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="reg-confirm-pin"
                        type={showRegPin ? 'text' : 'password'}
                        inputMode="numeric"
                        autoComplete="new-password"
                        maxLength={4}
                        required
                        value={regConfirmPin}
                        onChange={(e) =>
                          setRegConfirmPin(
                            toEnglishDigits(e.target.value)
                              .replace(/[^0-9]/g, '')
                              .slice(0, 4),
                          )
                        }
                        placeholder="••••"
                        className="w-full min-h-[44px] pl-9 pr-3 text-sm font-mono tracking-[0.25em] bg-white border border-[#D4D4D8] rounded-lg focus:border-[#171717] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
                <p className="text-[11px] text-[#71717A]">
                  {isBn
                    ? 'দ্রুত লগইনের জন্য যেকোনো ৪ ডিজিটের সংখ্যার PIN দিন।'
                    : 'Choose a 4-digit numeric PIN for quick sign-in.'}
                </p>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[48px] mt-1 bg-[#171717] hover:bg-[#2E2E2E] active:scale-[0.99] text-white text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-2 transition-all disabled:opacity-60"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {isBn
                      ? 'মার্চেন্ট অ্যাকাউন্ট তৈরি করুন'
                      : 'Create Merchant Account'}
                  </span>
                </button>
              </form>
            )}

            <div className="pt-4 border-t border-[#F4F4F5]">
              {mode === 'login' ? (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setErrorCode(null);
                      onSwitchMode('register');
                    }}
                    className="w-full min-h-[44px] bg-white hover:bg-[#F8F9FA] text-[#171717] border border-[#D4D4D8] text-xs sm:text-sm font-semibold rounded-lg transition-colors"
                  >
                    {isBn
                      ? 'নতুন মার্চেন্ট হিসেবে রেজিস্ট্রেশন করুন'
                      : 'Register as a New Merchant'}
                  </button>
                  <SellerPWAInstallButton lang={lang} />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    onSwitchMode('login');
                  }}
                  className="w-full min-h-[42px] text-xs font-semibold text-[#52525B] hover:text-[#171717] transition-colors"
                >
                  {isBn
                    ? 'আগেই অ্যাকাউন্ট আছে? সাইন ইন করুন'
                    : 'Already registered? Sign In'}
                </button>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
