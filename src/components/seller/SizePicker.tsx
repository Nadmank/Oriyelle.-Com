import React, {useState} from 'react';
import {Plus, X} from 'lucide-react';
import type {Language} from '../../i18n/translations';

const APPAREL_PRESETS = ['S', 'M', 'L', 'XL', 'XXL', 'Free Size'];
const WAIST_PRESETS = ['30', '32', '34', '36', '38'];
const KIDS_PRESETS = ['2-3Y', '4-5Y', '6-7Y', '8-9Y', '10-12Y'];
const YARDAGE_PRESETS = ['২.৫ গজ দৈর্ঘ্য', '৩ গজ', '৩.৫ গজ', 'Free Size'];

export function getDefaultSizesForCategory(category: string): string[] {
  if (category === 'থান/গজ কাপড়' || category === 'মেয়েদের ওড়না') {
    return ['২.৫ গজ দৈর্ঘ্য'];
  }
  if (category === 'বাচ্চাদের পোশাক') {
    return ['2-3Y', '4-5Y', '6-7Y'];
  }
  return ['M', 'L', 'XL'];
}

function getPresetsForCategory(category: string): {
  primary: string[];
  secondary: string[];
  secondaryLabelBn: string;
  secondaryLabelEn: string;
} {
  if (category === 'থান/গজ কাপড়' || category === 'মেয়েদের ওড়না') {
    return {
      primary: YARDAGE_PRESETS,
      secondary: [],
      secondaryLabelBn: '',
      secondaryLabelEn: '',
    };
  }
  if (category === 'বাচ্চাদের পোশাক') {
    return {
      primary: KIDS_PRESETS,
      secondary: APPAREL_PRESETS.slice(0, 3),
      secondaryLabelBn: 'সাধারণ',
      secondaryLabelEn: 'Standard',
    };
  }
  return {
    primary: APPAREL_PRESETS,
    secondary: WAIST_PRESETS,
    secondaryLabelBn: 'ওয়েস্ট / প্যান্ট',
    secondaryLabelEn: 'Waist',
  };
}

interface SizePickerProps {
  category: string;
  selectedSizes: string[];
  onChange: (sizes: string[]) => void;
  lang: Language;
  disabled?: boolean;
  idPrefix: string;
}

export function SizePicker({
  category,
  selectedSizes,
  onChange,
  lang,
  disabled = false,
  idPrefix,
}: SizePickerProps) {
  const isBn = lang === 'bn';
  const [customSize, setCustomSize] = useState('');

  const {primary, secondary, secondaryLabelBn, secondaryLabelEn} =
    getPresetsForCategory(category);
  const presetSet = new Set([...primary, ...secondary]);
  const customSelected = selectedSizes.filter((s) => !presetSet.has(s));

  const toggleSize = (size: string) => {
    if (disabled) return;
    if (selectedSizes.includes(size)) {
      onChange(selectedSizes.filter((s) => s !== size));
    } else {
      onChange([...selectedSizes, size]);
    }
  };

  const handleAddCustom = () => {
    if (disabled) return;
    const trimmed = customSize.trim();
    if (!trimmed) return;
    // Allow comma-separated entry like "39, 40, 42"
    const additions = trimmed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (additions.length === 0) return;
    const next = [...selectedSizes];
    for (const val of additions) {
      if (!next.includes(val)) {
        next.push(val);
      }
    }
    onChange(next);
    setCustomSize('');
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={`${idPrefix}-custom-size`}
          className="block text-xs font-semibold text-[#111827]"
        >
          {isBn ? 'সাইজ বেছে নিন (একাধিক হতে পারে)' : 'Available Sizes (tap to select)'}
        </label>
        <span className="text-[11px] font-mono font-medium text-[#065F46]">
          {selectedSizes.length}{' '}
          {isBn ? 'টি সিলেক্টেড' : 'selected'}
        </span>
      </div>

      {/* Primary presets */}
      <div className="flex flex-wrap gap-1.5">
        {primary.map((size) => {
          const active = selectedSizes.includes(size);
          return (
            <button
              key={size}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              onClick={() => toggleSize(size)}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold border transition-colors ${
                active
                  ? 'bg-[#065F46] text-white border-[#065F46]'
                  : 'bg-white text-[#111827] border-gray-300 hover:border-[#065F46] hover:text-[#065F46]'
              } disabled:opacity-60`}
            >
              {size}
            </button>
          );
        })}
      </div>

      {/* Secondary presets (Waist / Kids standard) */}
      {secondary.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-[#6B7280] mr-1">
            {isBn ? secondaryLabelBn : secondaryLabelEn}:
          </span>
          {secondary.map((size) => {
            const active = selectedSizes.includes(size);
            return (
              <button
                key={size}
                type="button"
                disabled={disabled}
                aria-pressed={active}
                onClick={() => toggleSize(size)}
                className={`min-h-[34px] px-2.5 rounded-lg text-xs font-mono font-semibold border transition-colors ${
                  active
                    ? 'bg-[#065F46] text-white border-[#065F46]'
                    : 'bg-[#F9FAFB] text-[#374151] border-gray-300 hover:border-[#065F46] hover:text-[#065F46]'
                } disabled:opacity-60`}
              >
                {size}
              </button>
            );
          })}
        </div>
      )}

      {/* Custom added chips */}
      {customSelected.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {customSelected.map((size) => (
            <button
              key={size}
              type="button"
              disabled={disabled}
              onClick={() => toggleSize(size)}
              className="min-h-[34px] pl-2.5 pr-2 rounded-lg text-xs font-semibold bg-[#ECFDF5] text-[#065F46] border border-[#065F46]/30 inline-flex items-center gap-1 hover:bg-[#D1FAE5] transition-colors disabled:opacity-60"
            >
              <span>{size}</span>
              <X className="w-3.5 h-3.5 shrink-0" />
            </button>
          ))}
        </div>
      )}

      {/* Custom size input + Add button */}
      <div className="flex items-center gap-2">
        <input
          id={`${idPrefix}-custom-size`}
          type="text"
          disabled={disabled}
          value={customSize}
          onChange={(e) => setCustomSize(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAddCustom();
            }
          }}
          placeholder={
            isBn
              ? 'কাস্টম সাইজ লিখুন (যেমন: 40, 42 বা ৩ গজ)'
              : 'Custom size (e.g. 40, 42, or 3 yd)'
          }
          className="flex-1 min-w-0 min-h-[40px] px-3 py-1.5 text-xs sm:text-sm bg-white border border-gray-300 rounded-xl focus:border-[#065F46] focus:outline-none disabled:bg-gray-50"
        />
        <button
          type="button"
          disabled={disabled || !customSize.trim()}
          onClick={handleAddCustom}
          className="min-h-[40px] px-3.5 rounded-xl bg-gray-900 hover:bg-gray-800 text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition-colors disabled:opacity-45"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{isBn ? 'যোগ' : 'Add'}</span>
        </button>
      </div>
    </div>
  );
}
