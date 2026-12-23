import {useState} from 'react';
import {Download, Share, Smartphone, X} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({compact = false}: PWAInstallButtonProps) {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Hide once already launched as an installed app
  if (isInstalled) {
    return null;
  }

  // Native Chromium / Android one-tap install
  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-2 font-medium text-white bg-[#065F46] hover:bg-[#064E3B] rounded-lg transition-colors whitespace-nowrap ${
          compact ? 'px-3.5 py-2 text-xs' : 'w-full py-2.5 text-sm'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        অ্যাপ ইনস্টল করুন
      </button>
    );
  }

  // iOS Safari or Android Chrome manual menu instructions
  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={`inline-flex items-center justify-center gap-2 font-medium text-[#065F46] bg-[#065F46]/5 border border-[#065F46]/25 hover:bg-[#065F46]/10 rounded-lg transition-colors whitespace-nowrap ${
          compact ? 'px-3.5 py-2 text-xs' : 'w-full py-2.5 text-sm'
        }`}
      >
        <Smartphone className="w-4 h-4 shrink-0" />
        ফোনে অ্যাপ হিসেবে রাখুন
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="w-full max-w-sm bg-white border border-zinc-200 rounded-2xl p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h2
                  id="pwa-guide-title"
                  className="font-display text-lg font-semibold text-[#18181B]"
                >
                  ফোনে ওনার অ্যাপ ইনস্টল করুন
                </h2>
                <p className="text-xs text-[#52525B]">
                  হোম স্ক্রিন থেকে এক ক্লিকেই সরাসরি ওনার কন্ট্রোল প্যানেল খুলুন।
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="p-1.5 text-[#52525B] hover:text-[#18181B] rounded-lg hover:bg-zinc-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="text-sm text-[#18181B] space-y-2.5 list-decimal list-inside bg-[#FAFAFA] border border-zinc-200 rounded-xl p-4">
                <li>
                  Safari-এর নিচে থাকা{' '}
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <Share className="w-3.5 h-3.5 text-[#065F46]" /> Share
                  </span>{' '}
                  বাটনে ট্যাপ করুন।
                </li>
                <li>
                  নিচে স্ক্রল করে <strong>Add to Home Screen</strong> সিলেক্ট
                  করুন।
                </li>
                <li>
                  উপরের ডানপাশে <strong>Add</strong> চাপুন।
                </li>
              </ol>
            ) : (
              <ol className="text-sm text-[#18181B] space-y-2.5 list-decimal list-inside bg-[#FAFAFA] border border-zinc-200 rounded-xl p-4">
                <li>
                  ব্রাউজারের উপরের ডানপাশের <strong>⋮ (তিন ডট)</strong> মেনুতে
                  ট্যাপ করুন।
                </li>
                <li>
                  <strong>Install app</strong> অথবা{' '}
                  <strong>Add to Home screen</strong> সিলেক্ট করুন।
                </li>
                <li>
                  নিশ্চিত করলে ফোনের হোম স্ক্রিনে <strong>Oriyelle.com</strong>{' '}
                  আইকন চলে আসবে।
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 text-sm font-medium text-white bg-[#065F46] hover:bg-[#064E3B] rounded-lg transition-colors"
            >
              বুঝেছি
            </button>
          </div>
        </div>
      )}
    </>
  );
}
