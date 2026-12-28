import {useState} from 'react';
import {Download, Share, Smartphone, X} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';
import type {Language} from '../i18n/translations';

interface StorefrontInstallButtonProps {
  lang: Language;
  compact?: boolean;
}

export function StorefrontInstallButton({
  lang,
  compact = false,
}: StorefrontInstallButtonProps) {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const isBn = lang === 'bn';

  if (isInstalled) {
    return null;
  }

  const label = isBn
    ? 'oriyelle.com অ্যাপ ইনস্টল করুন'
    : 'Install oriyelle.com App';

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (isInstallable) {
            void install();
          } else {
            setShowGuide(true);
          }
        }}
        className={`inline-flex items-center justify-center gap-1.5 font-semibold text-[#059669] bg-[#ECFDF5] border border-[#059669]/25 hover:bg-[#D1FAE5] rounded-lg transition-colors whitespace-nowrap ${
          compact
            ? 'px-3.5 py-2 min-h-[38px] text-xs'
            : 'w-full px-4 py-2.5 min-h-[44px] text-sm'
        }`}
      >
        {isInstallable ? (
          <Download className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
        )}
        <span>{label}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="oriyelle-install-guide-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm bg-white border border-[#E5E7EB] rounded-2xl p-5 space-y-4 shadow-xl text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h2
                  id="oriyelle-install-guide-title"
                  className="text-base font-bold text-[#1C1E21]"
                >
                  {label}
                </h2>
                <p className="text-xs text-[#6B7280] leading-relaxed">
                  {isBn
                    ? 'হোম স্ক্রিন থেকে এক ট্যাপেই সরাসরি Oriyelle.com শপ খুলুন।'
                    : 'Open the Oriyelle.com shop directly from your home screen.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close"
                className="p-1.5 text-[#6B7280] hover:text-[#1C1E21] rounded-lg hover:bg-[#F3F4F6]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="text-xs sm:text-sm text-[#1C1E21] space-y-2.5 list-decimal list-inside bg-[#F9FAFB] border border-[#E5E7EB] rounded-xl p-4 leading-relaxed">
                <li>
                  {isBn ? 'Safari-এর নিচে থাকা ' : 'Tap '}
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <Share className="w-3.5 h-3.5 text-[#059669]" /> Share
                  </span>
                  {isBn ? ' বাটনে ট্যাপ করুন।' : ' in Safari.'}
                </li>
                <li>
                  {isBn ? (
                    <>
                      নিচে স্ক্রল করে <strong>Add to Home Screen</strong> বেছে নিন।
                    </>
                  ) : (
                    <>
                      Scroll down and select <strong>Add to Home Screen</strong>.
                    </>
                  )}
                </li>
                <li>
                  {isBn ? (
                    <>
                      উপরের ডানপাশে <strong>Add</strong> চাপুন।
                    </>
                  ) : (
                    <>
                      Tap <strong>Add</strong> in the top right corner.
                    </>
                  )}
                </li>
              </ol>
            ) : (
              <ol className="text-xs sm:text-sm text-[#1C1E21] space-y-2.5 list-decimal list-inside bg-[#F9FAFB] border border-[#E5E7EB] rounded-xl p-4 leading-relaxed">
                <li>
                  {isBn ? (
                    <>
                      ব্রাউজারের উপরের ডানপাশের <strong>⋮ (তিন ডট)</strong> মেনুতে
                      ট্যাপ করুন।
                    </>
                  ) : (
                    <>
                      Tap the <strong>⋮ (menu)</strong> icon in the browser.
                    </>
                  )}
                </li>
                <li>
                  {isBn ? (
                    <>
                      <strong>Install app</strong> অথবা{' '}
                      <strong>Add to Home screen</strong> বেছে নিন।
                    </>
                  ) : (
                    <>
                      Choose <strong>Install app</strong> or{' '}
                      <strong>Add to Home screen</strong>.
                    </>
                  )}
                </li>
                <li>
                  {isBn ? (
                    <>
                      হোম স্ক্রিনে <strong>Oriyelle.com</strong> আইকন যুক্ত হবে।
                    </>
                  ) : (
                    <>
                      <strong>Oriyelle.com</strong> will appear on your home
                      screen.
                    </>
                  )}
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[44px] py-2.5 text-sm font-semibold text-white bg-[#059669] hover:bg-[#047857] rounded-lg transition-colors"
            >
              {isBn ? 'বুঝেছি' : 'Got it'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
