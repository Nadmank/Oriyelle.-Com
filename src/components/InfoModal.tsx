import {useEffect} from 'react';
import {MessageCircle, X} from 'lucide-react';
import type {Language} from '../i18n/translations';

export type PolicyModalKind =
  | 'size-guide'
  | 'return'
  | 'delivery'
  | 'privacy'
  | null;

interface InfoModalProps {
  kind: PolicyModalKind;
  lang: Language;
  onClose: () => void;
  onReportIssue?: () => void;
}

const POLICY_COPY = {
  return: {
    bn: {
      title: 'সহজ রিটার্ন ও এক্সচেঞ্জ নীতি',
      body: [
        'ডেলিভারিম্যানের সামনে পণ্য খুলে দেখে গ্রহণ করার অনুরোধ করা হচ্ছে। কোনো ত্রুটি, ভুল সাইজ বা ভুল রঙের পণ্য পেলে সাথে সাথে অথবা ৪৮ ঘণ্টার মধ্যে আমাদের WhatsApp-এ জানান।',
        'অব্যবহৃত ও মূল ট্যাগ অক্ষত থাকা অবস্থায় আমরা ৭ দিনের মধ্যে সাইজ এক্সচেঞ্জ বা রিটার্ন সুবিধা দিয়ে থাকি।',
        'কাস্টম কাটা থান/গজ কাপড় কাটার পর ফেরতযোগ্য নয়, তবে আমাদের ভুল মাপ বা কাপড়ের ত্রুটিতে সম্পূর্ণ বদলে দেওয়া হবে।',
      ],
    },
    en: {
      title: 'Easy Return & Exchange Policy',
      body: [
        'Please inspect your parcel upon delivery. If you receive a defective item, wrong size, or incorrect color, reach out on WhatsApp within 48 hours.',
        'Unworn items with original tags intact are eligible for hassle-free size exchange within 7 days.',
        'Custom-cut yardage fabric cannot be returned once cut, except in case of a defect or measurement mistake on our part.',
      ],
    },
  },
  delivery: {
    bn: {
      title: 'ডেলিভারি চার্জ ও তথ্য',
      body: [
        'GPS লোকেশন অথবা গাজীপুর এলাকা অনুযায়ী স্বয়ংক্রিয়ভাবে ডেলিভারি চার্জ নির্ধারিত হয় (জয়দেবপুর/শিববাড়ী ৳৪০, চৌরাস্তা/বোর্ডবাজার ৳৬০, টঙ্গী/কোনাবাড়ী ৳৮০, শ্রীপুর/কালিয়াকৈর ৳১০০, গাজীপুরের বাইরে ৳১২০)।',
        'গাজীপুরে সাধারণত ২৪–৪৮ ঘণ্টা এবং সারা বাংলাদেশে ২–৪ কার্যদিবসের মধ্যে ডেলিভারি সম্পন্ন হয়।',
        'রেডিমেড পোশাক ও থান/গজ কাপড়—সব পণ্যেই ১০০% ক্যাশ অন ডেলিভারি (COD) সুবিধা রয়েছে। কোনো অগ্রিম পেমেন্টের প্রয়োজন নেই।',
      ],
    },
    en: {
      title: 'Delivery Info & Rates',
      body: [
        'Delivery charge is automatically calculated by GPS distance or Gazipur zone (Joydebpur ৳40, Chowrasta/Boardbazar ৳60, Tongi/Konabari ৳80, Sreepur/Kaliakoir ৳100, Outside Gazipur ৳120).',
        'Typical delivery takes 24–48 hours inside Gazipur and 2–4 business days nationwide.',
        '100% Cash on Delivery (COD) applies to all products including yardage fabrics—zero advance payment needed.',
      ],
    },
  },
  privacy: {
    bn: {
      title: 'প্রাইভেসি পলিসি',
      body: [
        'অর্ডার কনফার্ম করতে আমরা শুধুমাত্র আপনার নাম, মোবাইল নম্বর এবং ডেলিভারি ঠিকানা সংগ্রহ করি।',
        'আপনার তথ্য কোনো তৃতীয় পক্ষের কাছে বিক্রি বা বিজ্ঞাপনের কাজে ব্যবহার করা হয় না—শুধুমাত্র ডেলিভারি ও গ্রাহক সহায়তার জন্যই ব্যবহার হয়।',
      ],
    },
    en: {
      title: 'Privacy Policy',
      body: [
        'We only collect your name, phone number, and delivery address to confirm and fulfill your orders.',
        'Your personal details are never sold or shared with third-party advertisers—only used for shipping and order support.',
      ],
    },
  },
} as const;

export function InfoModal({
  kind,
  lang,
  onClose,
  onReportIssue,
}: InfoModalProps) {
  useEffect(() => {
    if (!kind) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [kind, onClose]);

  if (!kind) return null;

  const isSizeGuide = kind === 'size-guide';
  const title = isSizeGuide
    ? lang === 'bn'
      ? 'সাইজ গাইড (পোশাক ও গজ কাপড়)'
      : 'Size Guide (Apparel & Fabrics)'
    : POLICY_COPY[kind][lang].title;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-lg max-h-[88vh] overflow-y-auto bg-white rounded-2xl border border-gray-200 shadow-2xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-gray-100">
          <h2 className="font-display text-lg font-semibold text-[#111827]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
            className="p-1 text-[#4B5563] hover:text-[#111827] rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isSizeGuide ? (
          <div className="space-y-5 text-xs sm:text-sm text-[#4B5563]">
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-[#111827]">
                {lang === 'bn'
                  ? 'শার্ট, টি-শার্ট ও শীতের পোশাক (ইঞ্চি)'
                  : 'Shirts, T-Shirts & Winter Wear (inches)'}
              </h3>
              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-[#F9FAFB] text-[#111827]">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Size</th>
                      <th className="px-3 py-2 font-semibold">
                        {lang === 'bn' ? 'বুক (Chest)' : 'Chest'}
                      </th>
                      <th className="px-3 py-2 font-semibold">
                        {lang === 'bn' ? 'লম্বা (Length)' : 'Length'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 font-mono tabular-nums">
                    <tr>
                      <td className="px-3 py-2 font-semibold text-[#111827]">M</td>
                      <td className="px-3 py-2">38–40"</td>
                      <td className="px-3 py-2">27"</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-semibold text-[#111827]">L</td>
                      <td className="px-3 py-2">40–42"</td>
                      <td className="px-3 py-2">28"</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-semibold text-[#111827]">XL</td>
                      <td className="px-3 py-2">42–44"</td>
                      <td className="px-3 py-2">29"</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-semibold text-[#111827]">XXL</td>
                      <td className="px-3 py-2">44–46"</td>
                      <td className="px-3 py-2">30"</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-[#111827]">
                {lang === 'bn'
                  ? 'ছেলেদের প্যান্ট (ওয়েস্ট মাপ)'
                  : "Men's Pants (Waist Size)"}
              </h3>
              <p className="font-mono text-xs sm:text-sm text-[#111827] bg-[#F9FAFB] border border-gray-200 rounded-lg px-3.5 py-2.5">
                30 · 32 · 34 · 36 (Regular / Slim Fit, Length 39–41")
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-[#111827]">
                {lang === 'bn'
                  ? 'ওড়না ও গজ কাপড়ের ধারণা'
                  : 'Orna & Yardage Fabric Guide'}
              </h3>
              <ul className="space-y-1.5 list-disc list-inside leading-relaxed">
                <li>
                  {lang === 'bn'
                    ? 'মেয়েদের ওড়না: স্ট্যান্ডার্ড ২.৫ গজ দৈর্ঘ্য (পাঁচ হাত)।'
                    : "Women's Orna: Standard 2.5 yards length."}
                </li>
                <li>
                  {lang === 'bn'
                    ? 'গজ কাপড়: ১ গজ (হাতা/ব্লাউজ), ২ গজ (কুর্তি), ২.৫ গজ (সাধারণ জামা), ৩–৩.৫ গজ (লম্বা/ঘেরওয়ালা জামা)।'
                    : 'Yardage Fabric: 1 yd (sleeve/blouse), 2 yds (kurti), 2.5 yds (standard dress), 3–3.5 yds (long/flared).'}
                </li>
              </ul>
            </div>
          </div>
        ) : (
          <div className="space-y-3 text-sm text-[#4B5563] leading-relaxed">
            {POLICY_COPY[kind][lang].body.map((para, i) => (
              <p key={i}>{para}</p>
            ))}
          </div>
        )}

        <div className="pt-2 space-y-2.5">
          {kind === 'return' && onReportIssue && (
            <button
              type="button"
              onClick={onReportIssue}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm font-semibold text-[#065F46] bg-[#ECFDF5] border border-[#065F46]/25 hover:bg-[#D1FAE5] rounded-lg transition-colors"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>
                {lang === 'bn'
                  ? 'পণ্য নিয়ে অভিযোগ জানান'
                  : 'Report an Issue'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 text-sm font-semibold text-white bg-[#065F46] hover:bg-[#064E3B] rounded-lg transition-colors"
          >
            {lang === 'bn' ? 'বুঝেছি' : 'Got it'}
          </button>
        </div>
      </div>
    </div>
  );
}
