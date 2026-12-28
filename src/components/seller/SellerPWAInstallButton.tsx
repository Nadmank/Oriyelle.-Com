import {useState} from 'react';
import {
  Download,
  ExternalLink,
  Loader2,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import {usePWAInstall} from '../../hooks/usePWAInstall';
import type {Language} from '../../i18n/translations';

interface SellerPWAInstallButtonProps {
  lang: Language;
  compact?: boolean;
}

export function SellerPWAInstallButton({
  lang,
  compact = false,
}: SellerPWAInstallButtonProps) {
  const isBn = lang === 'bn';
  const {isInstallable, isInstalled, isIOS, isInAppBrowser, install} =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [prompting, setPrompting] = useState(false);

  if (isInstalled) {
    return null;
  }

  const label = isBn
    ? 'oriyelle.com merchant অ্যাপ ইনস্টল করুন'
    : 'Install oriyelle.com merchant app';

  const handleClick = async () => {
    if (prompting) return;
    if (isInstallable) {
      setPrompting(true);
      try {
        await install();
      } finally {
        setPrompting(false);
      }
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        disabled={prompting}
        className={`inline-flex items-center justify-center gap-2 font-semibold rounded-xl transition-colors whitespace-nowrap disabled:opacity-70 ${
          isInstallable
            ? 'text-white bg-[#059669] hover:bg-[#047857] shadow-sm'
            : 'text-[#059669] bg-[#ECFDF5] border border-[#059669]/25 hover:bg-[#D1FAE5]'
        } ${
          compact
            ? 'px-3 py-2 text-xs min-h-[38px]'
            : 'w-full py-3 px-4 text-sm min-h-[48px]'
        }`}
      >
        {prompting ? (
          <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
        ) : isInstallable ? (
          <Download className="w-4 h-4 shrink-0" />
        ) : (
          <Smartphone className="w-4 h-4 shrink-0" />
        )}
        <span>{label}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="seller-pwa-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm bg-white border border-gray-200 rounded-2xl p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h2
                  id="seller-pwa-title"
                  className="text-base font-bold text-[#1C1E21]"
                >
                  {label}
                </h2>
                <p className="text-xs text-gray-600 leading-relaxed">
                  {isBn
                    ? 'হোম স্ক্রিন থেকে আলাদা অ্যাপ হিসেবে সরাসরি Oriyelle Merchant খুলুন।'
                    : 'Open Oriyelle Merchant directly from your home screen.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close"
                className="p-1.5 text-gray-500 hover:text-[#1C1E21] rounded-lg hover:bg-gray-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isInAppBrowser ? (
              <div className="text-sm text-[#1C1E21] space-y-2.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-4 leading-relaxed">
                <div className="flex items-center gap-2 font-semibold text-[#92400E]">
                  <ExternalLink className="w-4 h-4 shrink-0" />
                  <span>
                    {isBn
                      ? 'প্রথমে Chrome ব্রাউজারে খুলুন'
                      : 'Open in Chrome first'}
                  </span>
                </div>
                <p className="text-xs text-[#78350F]">
                  {isBn
                    ? 'WhatsApp, Messenger বা Facebook-এর ভেতর থেকে সরাসরি অ্যাপ ইনস্টল হয় না। উপরের ⋮ মেনু থেকে "Open in Chrome" / "Open in browser" চাপুন — তারপর এক ট্যাপেই ইনস্টল বাটন কাজ করবে।'
                    : 'Direct app install is blocked inside WhatsApp/Messenger/Facebook browsers. Tap ⋮ and choose "Open in Chrome", then tap the install button.'}
                </p>
              </div>
            ) : isIOS ? (
              <ol className="text-sm text-[#1C1E21] space-y-2.5 list-decimal list-inside bg-[#F6F7F8] border border-gray-200 rounded-xl p-4 leading-relaxed">
                <li>
                  {isBn ? 'Safari-এর নিচে ' : 'Tap '}
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <Share className="w-3.5 h-3.5 text-[#059669]" /> Share
                  </span>
                  {isBn ? ' বাটনে ট্যাপ করুন।' : ' in Safari.'}
                </li>
                <li>
                  {isBn
                    ? 'Add to Home Screen সিলেক্ট করুন।'
                    : 'Select Add to Home Screen.'}
                </li>
                <li>
                  {isBn
                    ? 'উপরে Add চাপুন — Oriyelle Merchant আইকন চলে আসবে।'
                    : 'Tap Add — the Oriyelle Merchant icon will appear.'}
                </li>
              </ol>
            ) : (
              <div className="space-y-2.5">
                <p className="text-xs text-gray-600 leading-relaxed">
                  {isBn
                    ? 'এই ব্রাউজারটি এখন স্বয়ংক্রিয় ইনস্টল পপআপ দেয়নি। Chrome ব্যবহার করে পেজটি রিফ্রেশ করুন, অথবা নিচের সহজ ধাপ অনুসরণ করুন:'
                    : 'Your browser did not offer a direct install popup right now. Open in Chrome or use these quick steps:'}
                </p>
                <ol className="text-sm text-[#1C1E21] space-y-2.5 list-decimal list-inside bg-[#F6F7F8] border border-gray-200 rounded-xl p-4 leading-relaxed">
                  <li>
                    {isBn
                      ? 'ব্রাউজারের উপরের ডানপাশের ⋮ মেনুতে ট্যাপ করুন।'
                      : 'Tap the ⋮ menu in the top-right corner.'}
                  </li>
                  <li>
                    {isBn
                      ? 'Install app অথবা Add to Home screen সিলেক্ট করুন।'
                      : 'Choose Install app or Add to Home screen.'}
                  </li>
                  <li>
                    {isBn
                      ? 'Oriyelle Merchant আইকনটি আলাদাভাবে হোম স্ক্রিনে যুক্ত হবে।'
                      : 'Oriyelle Merchant will install as its own standalone app.'}
                  </li>
                </ol>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 text-sm font-semibold text-white bg-[#1C1E21] hover:bg-black rounded-xl transition-colors"
            >
              {isBn ? 'বুঝেছি' : 'Got it'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
