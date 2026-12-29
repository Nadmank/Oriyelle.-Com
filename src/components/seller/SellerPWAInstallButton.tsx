import {useState} from 'react';
import {Download, Loader2, Smartphone} from 'lucide-react';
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
  const {isInstallable, isInstalled, install} = usePWAInstall();
  const [prompting, setPrompting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  if (isInstalled) {
    return null;
  }

  const label = isBn
    ? 'oriyelle.com merchant অ্যাপ ইনস্টল করুন'
    : 'Install oriyelle.com merchant app';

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
        className={`inline-flex items-center justify-center gap-2 font-semibold rounded-xl transition-colors whitespace-nowrap disabled:opacity-70 text-white bg-[#059669] hover:bg-[#047857] shadow-sm ${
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

      {toast && (
        <div className="absolute left-0 right-0 -top-12 z-20 bg-[#1C1E21] text-white text-xs px-3 py-2 rounded-lg shadow-lg text-center animate-fade-up">
          {toast}
        </div>
      )}
    </div>
  );
}
