import {useState} from 'react';
import {Download, Loader2, Smartphone} from 'lucide-react';
import {usePWAInstall} from '../../hooks/usePWAInstall';
import type {AdminLang} from './adminI18n';

interface AdminPWAInstallButtonProps {
  lang: AdminLang;
  compact?: boolean;
}

export function AdminPWAInstallButton({
  lang,
  compact = false,
}: AdminPWAInstallButtonProps) {
  const isBn = lang === 'bn';
  const {isInstallable, isInstalled, install} = usePWAInstall();
  const [prompting, setPrompting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  if (isInstalled) {
    return null;
  }

  const label = isBn
    ? 'Oriyelle Admin অ্যাপ ইনস্টল করুন'
    : 'Install Oriyelle Admin App';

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
        className={`w-full inline-flex items-center justify-center gap-2 font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-70 text-white bg-emerald-800 hover:bg-emerald-900 ${
          compact ? 'px-3 py-2 text-xs' : 'px-3.5 py-2.5 text-xs'
        }`}
      >
        {prompting ? (
          <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
        ) : isInstallable ? (
          <Download className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
        )}
        <span className="truncate">{label}</span>
      </button>

      {toast && (
        <div className="absolute left-0 right-0 -top-12 z-20 bg-slate-900 text-white text-[11px] px-3 py-2 rounded-lg shadow-lg text-center">
          {toast}
        </div>
      )}
    </div>
  );
}
