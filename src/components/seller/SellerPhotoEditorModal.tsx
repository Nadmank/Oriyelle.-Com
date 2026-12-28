import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Check,
  Eye,
  Loader2,
  RotateCcw,
  Scissors,
  Sun,
  X,
} from 'lucide-react';
import type {Language} from '../../i18n/translations';
import {
  BACKDROP_SWATCHES,
  canvasToJpegFile,
  fileToWorkingCanvas,
  renderEditedPhotoCanvas,
  runOnDeviceBackgroundRemoval,
  suggestStudioBackdrop,
  type BackdropPreset,
  type SuggestedBackdrop,
} from '../../utils/sellerPhotoEditor';

interface SellerPhotoEditorModalProps {
  file: File;
  lang: Language;
  onCancel: () => void;
  onApply: (processedFile: File) => void;
}

export function SellerPhotoEditorModal({
  file,
  lang,
  onCancel,
  onApply,
}: SellerPhotoEditorModalProps) {
  const isBn = lang === 'bn';

  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [originalCanvas, setOriginalCanvas] = useState<HTMLCanvasElement | null>(
    null,
  );
  const [cutoutCanvas, setCutoutCanvas] = useState<HTMLCanvasElement | null>(
    null,
  );
  const [suggestedBackdrop, setSuggestedBackdrop] =
    useState<SuggestedBackdrop | null>(null);

  const [backdropPreset, setBackdropPreset] = useState<BackdropPreset>('auto');
  const [fixLight, setFixLight] = useState(false);
  const [lightStrength, setLightStrength] = useState(40);
  const [showOriginal, setShowOriginal] = useState(false);

  const [removingBg, setRemovingBg] = useState(false);
  const [bgProgress, setBgProgress] = useState(0);
  const [bgStage, setBgStage] = useState<'download' | 'process'>('process');
  const [bgError, setBgError] = useState<string | null>(null);

  const [applying, setApplying] = useState(false);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Prevent background scrolling and support Escape close
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !removingBg && !applying) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onCancel, removingBg, applying]);

  // Decode selected raw photo into working canvas (max 1200px for crisp mobile performance)
  useEffect(() => {
    let active = true;
    setLoadingInitial(true);
    setLoadError(null);
    fileToWorkingCanvas(file, 1200)
      .then((canvas) => {
        if (!active) return;
        setOriginalCanvas(canvas);
        setLoadingInitial(false);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : isBn
              ? 'ছবিটি লোড করা যায়নি।'
              : 'Could not load image.',
        );
        setLoadingInitial(false);
      });
    return () => {
      active = false;
    };
  }, [file, isBn]);

  const activeBackdropHex = useMemo<string | null>(() => {
    if (!cutoutCanvas || backdropPreset === 'original') return null;
    if (backdropPreset === 'auto') {
      return suggestedBackdrop?.hex ?? BACKDROP_SWATCHES.white.hex;
    }
    return BACKDROP_SWATCHES[backdropPreset].hex;
  }, [cutoutCanvas, backdropPreset, suggestedBackdrop]);

  // Re-render live preview canvas whenever options change
  useEffect(() => {
    const target = previewCanvasRef.current;
    if (!target || !originalCanvas) return;

    const rendered = showOriginal
      ? originalCanvas
      : renderEditedPhotoCanvas({
          originalCanvas,
          cutoutCanvas,
          backdropHex: activeBackdropHex,
          fixLight,
          lightStrength,
        });

    target.width = rendered.width;
    target.height = rendered.height;
    const ctx = target.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, target.width, target.height);
      ctx.drawImage(rendered, 0, 0);
    }
  }, [
    originalCanvas,
    cutoutCanvas,
    activeBackdropHex,
    fixLight,
    lightStrength,
    showOriginal,
  ]);

  const hasChanges =
    Boolean(cutoutCanvas && backdropPreset !== 'original') || fixLight;

  const handleRemoveBackground = async () => {
    if (removingBg || !originalCanvas) return;
    setRemovingBg(true);
    setBgError(null);
    setBgProgress(5);
    setBgStage('download');
    setShowOriginal(false);

    try {
      const cutoutBlob = await runOnDeviceBackgroundRemoval(
        file,
        (pct, stage) => {
          setBgProgress(pct);
          setBgStage(stage === 'download' ? 'download' : 'process');
        },
      );
      const nextCutout = await fileToWorkingCanvas(cutoutBlob, 1200);
      const suggestion = suggestStudioBackdrop(nextCutout);
      setCutoutCanvas(nextCutout);
      setSuggestedBackdrop(suggestion);
      setBackdropPreset('auto');
      setBgProgress(100);
    } catch (err) {
      setBgError(
        err instanceof Error
          ? err.message
          : isBn
            ? 'ব্যাকগ্রাউন্ড রিমুভ করা যায়নি। আবার চেষ্টা করুন বা লাইটিং ফিক্স ব্যবহার করুন।'
            : 'Background removal failed. Please retry or use Shop Light Fix.',
      );
    } finally {
      setRemovingBg(false);
    }
  };

  const handleReset = () => {
    setBackdropPreset('original');
    setFixLight(false);
    setLightStrength(40);
    setShowOriginal(false);
    setBgError(null);
  };

  const handleApply = async () => {
    if (!originalCanvas || applying || removingBg) return;
    setApplying(true);
    try {
      const finalCanvas = renderEditedPhotoCanvas({
        originalCanvas,
        cutoutCanvas,
        backdropHex: activeBackdropHex,
        fixLight,
        lightStrength,
      });
      const processedFile = await canvasToJpegFile(
        finalCanvas,
        file.name || 'product',
        1000,
        0.88,
      );
      onApply(processedFile);
    } catch (err) {
      setBgError(
        err instanceof Error
          ? err.message
          : isBn
            ? 'ছবিটি তৈরি করা যায়নি।'
            : 'Could not export edited photo.',
      );
      setApplying(false);
    }
  };

  const swatchOptions: Array<{
    key: BackdropPreset;
    label: string;
    swatchHex?: string;
  }> = [
    {
      key: 'auto',
      label: isBn
        ? `অটো (${suggestedBackdrop?.labelBn ?? 'স্মার্ট'})`
        : `Auto (${suggestedBackdrop?.labelEn ?? 'Smart'})`,
      swatchHex: suggestedBackdrop?.hex ?? '#FFFFFF',
    },
    {
      key: 'white',
      label: isBn
        ? BACKDROP_SWATCHES.white.labelBn
        : BACKDROP_SWATCHES.white.labelEn,
      swatchHex: BACKDROP_SWATCHES.white.hex,
    },
    {
      key: 'gray',
      label: isBn
        ? BACKDROP_SWATCHES.gray.labelBn
        : BACKDROP_SWATCHES.gray.labelEn,
      swatchHex: BACKDROP_SWATCHES.gray.hex,
    },
    {
      key: 'cream',
      label: isBn
        ? BACKDROP_SWATCHES.cream.labelBn
        : BACKDROP_SWATCHES.cream.labelEn,
      swatchHex: BACKDROP_SWATCHES.cream.hex,
    },
    {
      key: 'original',
      label: isBn ? 'আসল' : 'Original BG',
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isBn ? 'ছবি এডিট করুন' : 'Edit Product Photo'}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={() => {
        if (!removingBg && !applying) onCancel();
      }}
    >
      <div
        className="w-full sm:max-w-lg max-h-[94dvh] bg-white rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#E5E7EB] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              disabled={removingBg || applying}
              onClick={onCancel}
              aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
              className="min-w-[44px] min-h-[44px] rounded-xl bg-[#F7F8FA] hover:bg-[#E5E7EB] text-[#1C1E21] flex items-center justify-center transition-colors disabled:opacity-50"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-[#1C1E21] truncate">
                {isBn ? 'ছবি পরিষ্কার করুন' : 'Studio Photo Editor'}
              </h2>
              <p className="text-[11px] text-[#6B7280] truncate">
                {isBn
                  ? 'আসল রঙ ও ডিজাইন অক্ষত থাকবে'
                  : 'Original color & design preserved'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {originalCanvas && hasChanges && (
              <button
                type="button"
                onClick={() => setShowOriginal((v) => !v)}
                className={`min-h-[40px] px-2.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1 transition-colors ${
                  showOriginal
                    ? 'bg-[#1C1E21] text-white border-[#1C1E21]'
                    : 'bg-white text-[#1C1E21] border-[#D1D5DB] hover:bg-[#F7F8FA]'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>
                  {showOriginal
                    ? isBn
                      ? 'আসল'
                      : 'Before'
                    : isBn
                      ? 'তুলনা'
                      : 'Compare'}
                </span>
              </button>
            )}
            <button
              type="button"
              disabled={removingBg || applying || !hasChanges}
              onClick={handleReset}
              aria-label={isBn ? 'রিসেট করুন' : 'Reset'}
              className="min-w-[40px] min-h-[40px] rounded-xl border border-[#D1D5DB] text-[#6B7280] hover:text-[#1C1E21] hover:bg-[#F7F8FA] flex items-center justify-center transition-colors disabled:opacity-40"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4">
          {/* Live Canvas Preview */}
          <div className="relative w-full aspect-[4/3] sm:aspect-square max-h-[340px] rounded-2xl bg-[#F3F4F6] border border-[#E5E7EB] overflow-hidden flex items-center justify-center">
            {loadingInitial ? (
              <div className="flex flex-col items-center gap-2 text-[#6B7280]">
                <Loader2 className="w-6 h-6 animate-spin text-[#059669]" />
                <span className="text-xs font-medium">
                  {isBn ? 'ছবি খোলা হচ্ছে...' : 'Loading photo...'}
                </span>
              </div>
            ) : loadError ? (
              <p className="text-xs font-medium text-[#DC2626] px-4 text-center">
                {loadError}
              </p>
            ) : (
              <canvas
                ref={previewCanvasRef}
                className="max-w-full max-h-full w-auto h-auto object-contain"
              />
            )}

            {showOriginal && !loadingInitial && !loadError && (
              <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-md bg-black/75 text-white text-[11px] font-bold">
                {isBn ? 'আসল ছবি (Before)' : 'Original (Before)'}
              </span>
            )}

            {removingBg && (
              <div className="absolute inset-0 bg-[#1C1E21]/75 backdrop-blur-[1px] flex flex-col items-center justify-center gap-3 px-6 text-white text-center">
                <Loader2 className="w-7 h-7 animate-spin text-[#34D399]" />
                <div className="w-full max-w-[220px] space-y-1.5">
                  <p className="text-xs font-bold">
                    {bgStage === 'download'
                      ? isBn
                        ? 'ফ্রি টুল লোড হচ্ছে (প্রথমবার)...'
                        : 'Loading free tool (first time)...'
                      : isBn
                        ? 'ব্যাকগ্রাউন্ড আলাদা করা হচ্ছে...'
                        : 'Removing background on device...'}
                  </p>
                  <div className="w-full h-2 rounded-full bg-white/25 overflow-hidden">
                    <div
                      className="h-full bg-[#34D399] transition-all duration-200"
                      style={{width: `${bgProgress}%`}}
                    />
                  </div>
                  <p className="text-[11px] font-mono font-bold tabular-nums text-white/90">
                    {bgProgress}%
                  </p>
                </div>
              </div>
            )}
          </div>

          {bgError && (
            <div
              role="alert"
              className="text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3.5 py-2.5 leading-relaxed"
            >
              {bgError}
            </div>
          )}

          {/* 1. One-Tap Background Removal Action */}
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={loadingInitial || Boolean(loadError) || removingBg || applying}
              onClick={() => void handleRemoveBackground()}
              className={`w-full min-h-[48px] px-4 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 border transition-all disabled:opacity-55 ${
                cutoutCanvas
                  ? 'bg-[#ECFDF5] text-[#065F46] border-[#059669]/35 hover:bg-[#D1FAE5]'
                  : 'bg-[#1C1E21] text-white border-[#1C1E21] hover:bg-[#2F3338]'
              }`}
            >
              {cutoutCanvas ? (
                <Check className="w-4 h-4 text-[#059669]" />
              ) : (
                <Scissors className="w-4 h-4" />
              )}
              <span>
                {cutoutCanvas
                  ? isBn
                    ? 'ব্যাকগ্রাউন্ড রিমুভ হয়েছে (আবার করুন)'
                    : 'Background Removed (Re-run)'
                  : isBn
                    ? 'ব্যাকগ্রাউন্ড রিমুভ (ফ্রি)'
                    : 'Remove Background (Free)'}
              </span>
            </button>

            {!cutoutCanvas && (
              <p className="text-[11px] text-[#6B7280] leading-relaxed px-0.5">
                {isBn
                  ? 'প্রথমবার ফোনে ফ্রি টুলটি সেভ হতে একটু সময় লাগবে; এরপর দ্রুত কাজ করবে। ছবির পোশাক ও ডিজাইনে কোনো পরিবর্তন হবে না।'
                  : 'First use caches the free tool in your browser for faster future edits. Garment color & design stay untouched.'}
              </p>
            )}

            {/* Smart Adaptive Backdrop Swatches (shown after cutout is ready) */}
            {cutoutCanvas && (
              <div className="rounded-2xl bg-[#F7F8FA] border border-[#E5E7EB] p-3 space-y-2.5">
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-[#1C1E21]">
                    {isBn
                      ? 'স্টুডিও ব্যাকগ্রাউন্ড বেছে নিন'
                      : 'Choose Studio Backdrop'}
                  </p>
                  {suggestedBackdrop && backdropPreset === 'auto' && (
                    <p className="text-[11px] text-[#065F46] leading-snug">
                      {isBn
                        ? suggestedBackdrop.reasonBn
                        : suggestedBackdrop.reasonEn}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {swatchOptions.map((opt) => {
                    const active = backdropPreset === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setBackdropPreset(opt.key);
                          setShowOriginal(false);
                        }}
                        className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-white text-[#1C1E21] border-[#059669] ring-2 ring-[#059669]/20'
                            : 'bg-white text-[#374151] border-[#D1D5DB] hover:border-[#1C1E21]'
                        }`}
                      >
                        {opt.swatchHex ? (
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-[#9CA3AF]/60 shrink-0"
                            style={{backgroundColor: opt.swatchHex}}
                          />
                        ) : null}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* 2. Subtle Shop-Light Fix Toggle + Slider */}
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs sm:text-sm font-bold text-[#1C1E21] flex items-center gap-1.5">
                  <Sun className="w-4 h-4 text-[#D97706] shrink-0" />
                  <span>
                    {isBn ? 'হালকা লাইটিং ফিক্স' : 'Subtle Shop-Light Fix'}
                  </span>
                </p>
                <p className="text-[11px] text-[#6B7280] leading-snug">
                  {isBn
                    ? 'দোকানের হলুদ বা কড়া লাইটের প্রভাব কমায় — আসল রঙ বদলায় না'
                    : 'Calms raw shop-light cast without shifting garment color'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={fixLight}
                aria-label={isBn ? 'হালকা লাইটিং ফিক্স' : 'Subtle Shop-Light Fix'}
                disabled={loadingInitial || Boolean(loadError)}
                onClick={() => {
                  setFixLight((v) => !v);
                  setShowOriginal(false);
                }}
                className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
                  fixLight ? 'bg-[#059669]' : 'bg-[#D1D5DB]'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow transform transition-transform ${
                    fixLight ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {fixLight && (
              <div className="space-y-1.5 pt-2 border-t border-[#F3F4F6]">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#374151]">
                  <span>{isBn ? 'লাইটিং মাত্রা' : 'Correction Strength'}</span>
                  <span className="font-mono font-bold tabular-nums text-[#059669]">
                    {lightStrength}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={lightStrength}
                  onChange={(e) => {
                    setLightStrength(Number(e.target.value));
                    setShowOriginal(false);
                  }}
                  className="w-full accent-[#059669] h-2 cursor-pointer"
                />
              </div>
            )}
          </div>
        </div>

        {/* Sticky Bottom CTA */}
        <div className="px-4 pt-3 pb-[max(0.9rem,env(safe-area-inset-bottom))] border-t border-[#E5E7EB] bg-white flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={removingBg || applying}
            onClick={onCancel}
            className="min-h-[48px] px-4 rounded-xl border border-[#D1D5DB] text-sm font-semibold text-[#374151] hover:bg-[#F7F8FA] transition-colors shrink-0 disabled:opacity-50"
          >
            {isBn ? 'বাতিল' : 'Cancel'}
          </button>
          <button
            type="button"
            disabled={loadingInitial || Boolean(loadError) || removingBg || applying}
            onClick={() => void handleApply()}
            className="flex-1 min-h-[48px] rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-55"
          >
            {applying && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {isBn ? 'প্রয়োগ ও আপলোড করুন' : 'Apply & Upload'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
