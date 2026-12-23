import {useEffect, useMemo, useState} from 'react';
import {CheckCircle2, MessageCircle, Video, X} from 'lucide-react';
import {ORDER_PHONE} from '../types';
import type {Language} from '../i18n/translations';

interface ReportIssueModalProps {
  isOpen: boolean;
  lang: Language;
  onClose: () => void;
}

const ISSUE_OPTIONS = [
  {
    value: 'ভুল পণ্য এসেছে',
    labelBn: 'ভুল পণ্য এসেছে',
    labelEn: 'Wrong product received',
  },
  {
    value: 'সাইজ সমস্যা',
    labelBn: 'সাইজ সমস্যা',
    labelEn: 'Size issue',
  },
  {
    value: 'পণ্য ছেঁড়া বা ক্ষতিগ্রস্ত',
    labelBn: 'পণ্য ছেঁড়া বা ক্ষতিগ্রস্ত',
    labelEn: 'Torn or damaged item',
  },
  {
    value: 'অন্যান্য',
    labelBn: 'অন্যান্য',
    labelEn: 'Other',
  },
] as const;

export function ReportIssueModal({
  isOpen,
  lang,
  onClose,
}: ReportIssueModalProps) {
  const [customerContact, setCustomerContact] = useState('');
  const [issueType, setIssueType] = useState<string>(ISSUE_OPTIONS[0].value);
  const [sentHint, setSentHint] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setCustomerContact('');
    setIssueType(ISSUE_OPTIONS[0].value);
    setSentHint(false);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const whatsappUrl = useMemo(() => {
    const cleanPhone = ORDER_PHONE.replace(/[^0-9]/g, '');
    const whatsappPhone = cleanPhone.startsWith('880')
      ? cleanPhone
      : cleanPhone.startsWith('0')
        ? `88${cleanPhone}`
        : `880${cleanPhone}`;

    const trimmedContact = customerContact.trim();
    const lines = [
      'হ্যালো Oriyelle.com! আমার অর্ডার নিয়ে একটি অভিযোগ/সমস্যা জানাতে চাই।',
      `সমস্যার ধরন: ${issueType}`,
      ...(trimmedContact ? [`নাম/ফোন নম্বর: ${trimmedContact}`] : []),
      'আমি নিচে সমস্যার ছোট একটি ভিডিও পাঠাচ্ছি। দয়া করে দ্রুত সমাধান করে দিন।',
    ];
    return `https://wa.me/${whatsappPhone}?text=${encodeURIComponent(
      lines.join('\n'),
    )}`;
  }, [customerContact, issueType]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-issue-modal-title"
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-2xl border border-gray-200 shadow-2xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-gray-100">
          <div className="space-y-0.5">
            <h2
              id="report-issue-modal-title"
              className="font-display text-lg font-semibold text-[#111827]"
            >
              {lang === 'bn'
                ? 'অভিযোগ বা রিটার্ন জানান'
                : 'Report an Issue or Return'}
            </h2>
            <p className="text-xs text-[#4B5563]">
              {lang === 'bn'
                ? 'লগইন বা ফাইল আপলোডের ঝামেলা ছাড়াই দ্রুত সমাধান'
                : 'Quick support with no login or upload delays'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
            className="p-1 text-[#4B5563] hover:text-[#111827] rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Friendly short note */}
        <div className="flex items-start gap-3 bg-[#ECFDF5] border border-[#065F46]/15 rounded-xl p-3.5 text-xs sm:text-sm text-[#111827] leading-relaxed">
          <Video className="w-5 h-5 text-[#065F46] shrink-0 mt-0.5" />
          <p>
            {lang === 'bn'
              ? 'কোনো ঝামেলা ছাড়াই সরাসরি আমাদের হোয়াটসঅ্যাপে আপনার সমস্যার ছোট (১০-১৫ সেকেন্ডের) একটি ভিডিও পাঠিয়ে দিন। আমরা দ্রুত সমাধান করে দেব।'
              : 'Send us a short (10–15 second) video of the issue directly on WhatsApp—no hassle. We will resolve it quickly.'}
          </p>
        </div>

        {/* Simple 2-field form */}
        <div className="space-y-4">
          <div>
            <label
              htmlFor="issue-customer-contact"
              className="block text-xs sm:text-sm font-medium text-[#111827] mb-1.5"
            >
              {lang === 'bn'
                ? 'ক্রেতার নাম বা ফোন নম্বর (ঐচ্ছিক)'
                : 'Customer Name or Phone (Optional)'}
            </label>
            <input
              id="issue-customer-contact"
              type="text"
              value={customerContact}
              onChange={(e) => setCustomerContact(e.target.value)}
              placeholder={
                lang === 'bn'
                  ? 'যেমন: রাফি / 017XXXXXXXX'
                  : 'e.g. Rafi / 017XXXXXXXX'
              }
              className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] border border-gray-200 rounded-lg text-[#111827] placeholder:text-gray-400 focus:bg-white focus:border-[#065F46] focus:outline-none transition-colors"
            />
          </div>

          <div>
            <label
              htmlFor="issue-type-select"
              className="block text-xs sm:text-sm font-medium text-[#111827] mb-1.5"
            >
              {lang === 'bn' ? 'সমস্যার ধরন' : 'Issue Type'}
            </label>
            <select
              id="issue-type-select"
              value={issueType}
              onChange={(e) => setIssueType(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-[#F9FAFB] border border-gray-200 rounded-lg text-[#111827] focus:bg-white focus:border-[#065F46] focus:outline-none transition-colors"
            >
              {ISSUE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {lang === 'bn' ? opt.labelBn : opt.labelEn}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Primary green WhatsApp redirect button (real anchor link — popup safe) */}
        <div className="space-y-3 pt-1">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setSentHint(true)}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-[#065F46] hover:bg-[#064E3B] rounded-lg transition-colors"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>
              {lang === 'bn'
                ? 'হোয়াটসঅ্যাপে ভিডিও পাঠান'
                : 'Send Video on WhatsApp'}
            </span>
          </a>

          {sentHint && (
            <div className="flex items-start gap-2 bg-[#F9FAFB] border border-gray-200 rounded-lg px-3 py-2.5 text-xs text-[#4B5563] leading-relaxed">
              <CheckCircle2 className="w-4 h-4 text-[#065F46] shrink-0 mt-0.5" />
              <span>
                {lang === 'bn'
                  ? 'WhatsApp ওপেন হলে নিচের ক্যামেরা বা অ্যাটাচ (📎) আইকনে ট্যাপ করে আপনার ১০–১৫ সেকেন্ডের ভিডিওটি পাঠিয়ে দিন।'
                  : 'Once WhatsApp opens, tap the camera or attach (📎) icon to send your 10–15 second video.'}
              </span>
            </div>
          )}

          <p className="text-[11px] text-center text-[#4B5563]">
            {lang === 'bn'
              ? 'বাটনে ক্লিক করলে মেসেজ অটো তৈরি হয়ে WhatsApp ওপেন হবে।'
              : 'Clicking opens WhatsApp with your issue details pre-filled.'}
          </p>
        </div>
      </div>
    </div>
  );
}
