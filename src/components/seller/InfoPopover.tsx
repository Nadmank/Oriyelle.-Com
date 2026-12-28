import {useEffect, useRef, useState} from 'react';
import {Info, X} from 'lucide-react';

interface InfoPopoverProps {
  title: string;
  body: string;
  ariaLabel?: string;
}

/**
 * Compact mobile-friendly (i) information popover that replaces verbose
 * inline paragraphs while keeping guidance one tap away.
 */
export function InfoPopover({title, body, ariaLabel}: InfoPopoverProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative inline-flex items-center">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={ariaLabel || title}
        aria-expanded={open}
        className="w-6 h-6 rounded-full inline-flex items-center justify-center text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F172A]/20 transition-colors"
      >
        <Info className="w-3.5 h-3.5" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={title}
          className="fixed inset-x-4 bottom-24 z-50 sm:absolute sm:inset-x-auto sm:bottom-auto sm:left-0 sm:top-full sm:mt-1.5 sm:w-72 bg-white border border-[#E2E8F0] rounded-xl shadow-lg p-3.5 text-left"
        >
          <div className="flex items-start justify-between gap-2 mb-1">
            <p className="text-xs font-semibold text-[#0F172A] leading-snug">
              {title}
            </p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close info"
              className="p-0.5 -m-0.5 text-[#64748B] hover:text-[#0F172A] rounded"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-[11px] text-[#475569] leading-relaxed">{body}</p>
        </div>
      )}
    </div>
  );
}
