import React, {useRef, useState} from 'react';
import {
  Camera,
  Check,
  ImagePlus,
  Loader2,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import type {Language} from '../../i18n/translations';
import {InfoPopover} from './InfoPopover';

export interface StudioPhotoSlot {
  remoteUrl: string | null;
  rawFile: File | null;
  rawPreviewUrl: string | null;
  cleanedBlob: Blob | null;
  cleanedPreviewUrl: string | null;
  activeMode: 'original' | 'clean';
  backdropLabel: string | null;
  dirty: boolean;
  processing: boolean;
  processingText: string;
  processingProgress: number;
  uploading: boolean;
  uploadProgress: number;
  error: string | null;
}

export function getStudioSlotDisplayUrl(slot: StudioPhotoSlot): string | null {
  if (slot.activeMode === 'clean' && slot.cleanedPreviewUrl) {
    return slot.cleanedPreviewUrl;
  }
  return slot.rawPreviewUrl || slot.remoteUrl;
}

interface SmartPhotoStudioProps {
  lang: Language;
  slots: StudioPhotoSlot[];
  slotLabels: string[];
  activePhotoCount: number;
  onPickFile: (slotIdx: number, file: File | undefined) => void;
  onPickMultiple: (files: FileList) => void;
  onSelectOriginal: (slotIdx: number) => void;
  onSelectStudio: (slotIdx: number) => void;
  onRemovePhoto: (slotIdx: number) => void;
}

/**
 * Dedicated mobile-first Smart Photo Studio for Oriyelle Merchant.
 * Supports drag-and-drop, multi-select gallery, camera capture, instant
 * Original vs Studio toggle, non-destructive preservation, and clean progress UI.
 */
export function SmartPhotoStudio({
  lang,
  slots,
  slotLabels,
  activePhotoCount,
  onPickFile,
  onPickMultiple,
  onSelectOriginal,
  onSelectStudio,
  onRemovePhoto,
}: SmartPhotoStudioProps) {
  const isBn = lang === 'bn';
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);

  const activeSlot = slots[selectedIdx] ?? slots[0];
  const displaySrc = activeSlot ? getStudioSlotDisplayUrl(activeSlot) : null;
  const isBusy = activeSlot ? activeSlot.processing || activeSlot.uploading : false;

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onPickMultiple(e.dataTransfer.files);
    }
  };

  return (
    <section
      aria-label={isBn ? 'স্মার্ট ফটো স্টুডিও' : 'Smart Photo Studio'}
      className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden"
    >
      {/* Top Section */}
      <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h2 className="text-sm font-bold text-[#0F172A] truncate">
              {isBn ? 'স্মার্ট ফটো স্টুডিও' : 'Smart Photo Studio'}
            </h2>
            <InfoPopover
              title={isBn ? 'স্মার্ট ফটো স্টুডিও' : 'Smart Photo Studio'}
              body={
                isBn
                  ? 'ফ্ল্যাশ বন্ধ রেখে স্পষ্ট আলোয় পুরো পোশাকের ছবি তুলুন। স্টুডিও মোডে ব্যাকগ্রাউন্ড (#F8FAFC) পরিষ্কার, সেন্টার ফ্রেমিং ও ন্যাচারাল লাইট ব্যালেন্স হয় — আসল ছবি সবসময় নিরাপদ থাকে।'
                  : 'Shoot in clear light without flash. Studio mode cleans the backdrop (#F8FAFC), centers the garment, and gently balances light while always preserving your original photo.'
              }
            />
          </div>
          <p className="text-[11px] text-[#64748B] truncate">
            {isBn
              ? 'ছবি দিন — স্টোরের জন্য আমরা প্রস্তুত করে দেব।'
              : "Upload your product photo. We'll prepare it for your store."}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs font-mono font-semibold text-[#475569] tabular-nums">
            {activePhotoCount}/3
          </span>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => galleryInputRef.current?.click()}
            className="min-h-[34px] px-3 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-60"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{isBn ? 'আপলোড' : 'Upload'}</span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="p-4 space-y-3">
        {/* Main Preview / Upload Drop Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`relative w-full rounded-xl overflow-hidden transition-colors ${
            displaySrc
              ? 'bg-[#F8FAFC] border border-[#E2E8F0]'
              : isDragging
                ? 'bg-[#F1F5F9] border-2 border-dashed border-[#059669]'
                : 'bg-[#F8FAFC] border-2 border-dashed border-[#CBD5E1]'
          }`}
        >
          {displaySrc ? (
            <div className="relative w-full aspect-square max-h-[360px] mx-auto flex items-center justify-center">
              <img
                src={displaySrc}
                alt={slotLabels[selectedIdx]}
                referrerPolicy="no-referrer"
                className={`w-full h-full object-contain transition-opacity duration-150 ${
                  isBusy ? 'opacity-40' : 'opacity-100'
                }`}
              />

              {/* Subtle Processing Overlay */}
              {activeSlot.processing && (
                <div className="absolute inset-0 bg-[#0F172A]/70 flex flex-col items-center justify-center gap-2 px-6 text-center text-white">
                  <Loader2 className="w-6 h-6 animate-spin text-[#34D399]" />
                  <p className="text-xs font-semibold leading-snug">
                    {activeSlot.processingText}
                  </p>
                  <div className="w-full max-w-[180px] h-1.5 bg-white/25 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#10B981] transition-all duration-150"
                      style={{width: `${activeSlot.processingProgress}%`}}
                    />
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-white/90">
                    {activeSlot.processingProgress}%
                  </span>
                </div>
              )}

              {/* Subtle Upload Progress Overlay */}
              {!activeSlot.processing && activeSlot.uploading && (
                <div className="absolute inset-0 bg-[#0F172A]/70 flex flex-col items-center justify-center gap-2 px-6 text-center text-white">
                  <Loader2 className="w-6 h-6 animate-spin text-[#34D399]" />
                  <p className="text-xs font-semibold">
                    {isBn ? 'আপলোড হচ্ছে...' : 'Uploading photo...'}
                  </p>
                  <div className="w-full max-w-[180px] h-1.5 bg-white/25 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#10B981] transition-all duration-150"
                      style={{width: `${activeSlot.uploadProgress}%`}}
                    />
                  </div>
                  <span className="text-[11px] font-mono tabular-nums">
                    {activeSlot.uploadProgress}%
                  </span>
                </div>
              )}

              {/* Mode caption in corner (quiet text scrim) */}
              {!isBusy && (
                <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-[#0F172A]/80 text-white text-[10px] font-semibold tracking-wide">
                  {activeSlot.activeMode === 'clean' && activeSlot.cleanedPreviewUrl
                    ? isBn
                      ? `স্টুডিও${activeSlot.backdropLabel ? ` · ${activeSlot.backdropLabel}` : ''}`
                      : `Studio${activeSlot.backdropLabel ? ` · ${activeSlot.backdropLabel}` : ''}`
                    : isBn
                      ? 'আসল ছবি'
                      : 'Original'}
                </div>
              )}
            </div>
          ) : (
            <div className="py-10 px-4 flex flex-col items-center justify-center text-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-white border border-[#E2E8F0] flex items-center justify-center text-[#0F172A]">
                <ImagePlus className="w-5 h-5" />
              </div>
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-[#0F172A]">
                  {isBn
                    ? `${slotLabels[selectedIdx]} আপলোড করুন`
                    : `Add ${slotLabels[selectedIdx]}`}
                </p>
                <p className="text-[11px] text-[#64748B]">
                  {isBn
                    ? 'JPG, PNG বা WebP · একসাথে সর্বোচ্চ ৩টি ছবি'
                    : 'JPG, PNG, or WebP · Up to 3 photos'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="min-h-[40px] px-4 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>{isBn ? 'গ্যালারি' : 'Gallery'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="min-h-[40px] px-4 rounded-lg bg-white border border-[#CBD5E1] hover:border-[#0F172A] text-[#0F172A] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{isBn ? 'ক্যামেরা' : 'Camera'}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Original vs Studio Instant Toggle + Bottom Actions */}
        {displaySrc && (
          <div className="space-y-2.5">
            {/* Mandatory Original | Studio Segmented Toggle */}
            <div
              role="group"
              aria-label={isBn ? 'আসল বনাম স্টুডিও তুলনা' : 'Original vs Studio toggle'}
              className="grid grid-cols-2 p-1 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0] gap-1"
            >
              <button
                type="button"
                disabled={isBusy}
                aria-pressed={activeSlot.activeMode === 'original'}
                onClick={() => onSelectOriginal(selectedIdx)}
                className={`min-h-[40px] px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-60 inline-flex items-center justify-center gap-1.5 ${
                  activeSlot.activeMode === 'original'
                    ? 'bg-[#0F172A] text-white shadow-sm'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {activeSlot.activeMode === 'original' && (
                  <Check className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{isBn ? 'আসল (Original)' : 'Original'}</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                aria-pressed={activeSlot.activeMode === 'clean'}
                onClick={() => void onSelectStudio(selectedIdx)}
                className={`min-h-[40px] px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-60 inline-flex items-center justify-center gap-1.5 ${
                  activeSlot.activeMode === 'clean'
                    ? 'bg-[#059669] text-white shadow-sm'
                    : 'text-[#059669] bg-white hover:bg-[#ECFDF5]'
                }`}
              >
                {activeSlot.processing ? (
                  <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                ) : activeSlot.activeMode === 'clean' ? (
                  <Check className="w-3.5 h-3.5 shrink-0" />
                ) : null}
                <span>
                  {activeSlot.processing
                    ? isBn
                      ? 'প্রসেস হচ্ছে...'
                      : 'Processing...'
                    : isBn
                      ? 'স্টুডিও (Studio)'
                      : 'Studio'}
                </span>
              </button>
            </div>

            {/* Bottom Action Bar: Replace & Remove */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => replaceInputRef.current?.click()}
                className="flex-1 min-h-[38px] px-3 rounded-lg bg-white border border-[#E2E8F0] hover:border-[#0F172A] text-xs font-semibold text-[#0F172A] inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{isBn ? 'ছবি বদলান' : 'Replace Image'}</span>
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onRemovePhoto(selectedIdx)}
                className="min-h-[38px] px-3.5 rounded-lg bg-white border border-[#FECACA] hover:bg-[#FEF2F2] text-xs font-semibold text-[#DC2626] inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isBn ? 'বাদ দিন' : 'Remove'}</span>
              </button>
            </div>

            {activeSlot.error && (
              <p role="alert" className="text-[11px] font-medium text-[#DC2626]">
                {activeSlot.error}
              </p>
            )}
          </div>
        )}

        {/* Compact 3-Slot Thumbnail Strip */}
        <div className="grid grid-cols-3 gap-2 pt-1">
          {slots.map((slot, idx) => {
            const thumb = getStudioSlotDisplayUrl(slot);
            const active = idx === selectedIdx;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => setSelectedIdx(idx)}
                className={`relative rounded-lg p-1.5 border text-left transition-colors flex items-center gap-2 min-w-0 ${
                  active
                    ? 'border-[#0F172A] bg-[#F1F5F9]'
                    : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1]'
                }`}
              >
                <div className="w-10 h-10 rounded-md overflow-hidden bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center shrink-0">
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={slotLabels[idx]}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Camera className="w-4 h-4 text-[#94A3B8]" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold text-[#0F172A] truncate">
                    {slotLabels[idx]}
                  </p>
                  <p className="text-[10px] text-[#64748B] truncate">
                    {slot.processing
                      ? isBn
                        ? `${slot.processingProgress}%`
                        : `${slot.processingProgress}%`
                      : thumb
                        ? slot.activeMode === 'clean' && slot.cleanedPreviewUrl
                          ? isBn
                            ? 'স্টুডিও'
                            : 'Studio'
                          : isBn
                            ? 'আসল'
                            : 'Original'
                        : isBn
                          ? 'খালি'
                          : 'Empty'}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Hidden File Inputs: Gallery (multi), Camera (direct capture), Replace (single) */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = e.target.files;
          if (files && files.length > 0) {
            if (files.length === 1) {
              onPickFile(selectedIdx, files[0]);
            } else {
              onPickMultiple(files);
            }
          }
          e.target.value = '';
        }}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          onPickFile(selectedIdx, file);
          e.target.value = '';
        }}
      />
      <input
        ref={replaceInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          onPickFile(selectedIdx, file);
          e.target.value = '';
        }}
      />
    </section>
  );
}
