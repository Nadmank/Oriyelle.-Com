import {useState} from 'react';
import {Download, Loader2, Smartphone} from 'lucide-react';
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
  const {isInstallable, isInstalled, install} = usePWAInstall();
  const [prompting, setPrompting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const isBn = lang === 'bn';

  if (isInstalled) {
    return null;
  }

  const label = isBn
    ? 'oriyelle.com অ্যাপ ইনস্টল করুন'
    : 'Install oriyelle.com App';

  const handleClick = async () => {
    if (prompting) return;
    setPrompting(true);
    try {
      const success = await install();
      if (!success) {
        setToast(
          isBn
            ? 'ইনস্টল প্রম্পট প্রস্তুত হচ্ছে। অনুগ্রহ করে একটু পরে আবার চাপ দিন।'
            : 'Install prompt is preparing. Please tap again in a moment.',
        );
        window.setTimeout(() => setToast(null), 3500);
      }
    } finally {
      setPrompting(false);
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => void handleClick()}
        disabled={prompting}
        className={`inline-flex items-center justify-center gap-1.5 font-semibold text-[#059669] bg-[#ECFDF5] border border-[#059669]/25 hover:bg-[#D1FAE5] rounded-lg transition-colors whitespace-nowrap disabled:opacity-70 ${
          compact
            ? 'px-3.5 py-2 min-h-[38px] text-xs'
            : 'w-full px-4 py-2.5 min-h-[44px] text-sm'
        }`}
      >
        {prompting ? (
          <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
        ) : isInstallable ? (
          <Download className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
        )}
        <span>{label}</span>
      </button>

      {toast && (
        <div className="absolute left-0 right-0 -top-12 z-20 bg-[#1C1E21] text-white text-xs px-3 py-2 rounded-lg shadow-lg text-center animate-fade-up">
          {toast}
        </div>
      )}
    </div>
  );
}
