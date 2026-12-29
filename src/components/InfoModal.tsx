import {useEffect} from 'react';
import {MessageCircle, X} from 'lucide-react';
import type {Language} from '../i18n/translations';

export type PolicyModalKind =
  | 'size-guide'
  | 'return'
  | 'delivery'
  | 'privacy'
  | 'about'
  | 'terms'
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
        'শপের এলাকা থেকে ক্রেতার GPS লোকেশন অথবা গাজীপুরের থানা ও ইউনিয়নের দূরত্ব অনুযায়ী ১০ টাকা ধাপে (৳৪০, ৳৫০, ৳৬০ ... সর্বোচ্চ ৳১০০) ডেলিভারি চার্জ স্বয়ংক্রিয়ভাবে নির্ধারিত হয়।',
        'একই এলাকায় অর্ডার করলে বেস চার্জ মাত্র ৳৪০। কার্টে একাধিক শপের পণ্য থাকলে সবচেয়ে দূরের শপ অনুযায়ী একবারই ডেলিভারি চার্জ নেওয়া হয়।',
        'শুধুমাত্র গাজীপুর জেলার ভেতরে সাধারণত ২৪–৪৮ ঘণ্টার মধ্যে দ্রুত ডেলিভারি ও ১০০% ক্যাশ অন ডেলিভারি (COD) সুবিধা রয়েছে।',
      ],
    },
    en: {
      title: 'Delivery Info & Rates',
      body: [
        'Delivery fee is calculated from the shop area to your GPS location or Gazipur Thana & Union in smooth ৳10 steps (৳40, ৳50, ৳60 ... capped at ৳100).',
        'Same-area orders start at the ৳40 base rate. Multi-shop carts are charged once based on the farthest shop.',
        'Deliveries are available within Gazipur district only, typically within 24–48 hours with 100% Cash on Delivery (COD).',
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
  about: {
    bn: {
      title: 'Oriyelle.com সম্পর্কে',
      body: [
        'Oriyelle.com গাজীপুর-ভিত্তিক একটি বাছাইকৃত অনলাইন ফ্যাশন ও ফ্যাব্রিক স্টোর। আমাদের লক্ষ্য হলো সহজ, বিশ্বস্ত ও ঝামেলামুক্ত অভিজ্ঞতায় মানসম্মত পোশাক ও গজ কাপড় পৌঁছে দেওয়া।',
        'প্রতিটি পণ্য যত্নসহকারে বাছাই করা হয় এবং গাজীপুর জুড়ে ১০০% ক্যাশ অন ডেলিভারি (COD) ও সরাসরি কাস্টমার সাপোর্টের মাধ্যমে সরবরাহ করা হয়।',
      ],
    },
    en: {
      title: 'About Oriyelle.com',
      body: [
        'Oriyelle.com is a curated online fashion and fabric store based in Gazipur, focused on bringing carefully selected everyday apparel and yardage fabrics with transparent pricing.',
        'Every order is supported with straightforward 100% Cash on Delivery (COD) across Gazipur and direct human assistance via WhatsApp and email.',
      ],
    },
  },
  terms: {
    bn: {
      title: 'শর্তাবলী (Terms & Conditions)',
      body: [
        'ওয়েবসাইটে প্রদর্শিত পণ্যের মূল্য, স্টক ও ডেলিভারি চার্জ অর্ডার কনফার্মের সময় অনুযায়ী প্রযোজ্য হবে।',
        'ডেলিভারির সময় পণ্য হাতে পেয়ে যাচাই করে মূল্য পরিশোধ করার অনুরোধ করা হচ্ছে। কাস্টম কাটা গজ কাপড় ত্রুটি বা ভুল মাপ ছাড়া ফেরতযোগ্য নয়।',
        'যেকোনো প্রশ্ন বা সহায়তার জন্য সরাসরি আমাদের WhatsApp বা support@oriyelle.com-এ যোগাযোগ করুন।',
      ],
    },
    en: {
      title: 'Terms & Conditions',
      body: [
        'Product prices, stock availability, and distance-based Gazipur delivery fees shown at checkout apply at the time of order confirmation.',
        'Please inspect your parcel upon delivery before completing Cash on Delivery payment. Custom-cut yardage fabrics are non-returnable except for defects or measurement errors.',
        'For any questions or order assistance, please contact us on WhatsApp or at support@oriyelle.com.',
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
        onClick={onClose}
      />
      <div className="relative z-10 w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto bg-white rounded-none sm:rounded-[2px] border border-[#E5E7EB] shadow-2xl p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-5">
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#E5E7EB]">
          <h2 className="font-display text-lg font-extrabold text-[#1A1A1A]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
            className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 flex items-center justify-center text-[#6B7280] hover:text-[#1A1A1A] hover:bg-[#F3F4F6] rounded-[2px]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isSizeGuide ? (
          <div className="space-y-5 text-xs sm:text-sm text-[#6B7280]">
            <div className="space-y-2">
              <h3 className="text-sm font-bold text-[#1A1A1A]">
                {lang === 'bn'
                  ? 'শার্ট, টি-শার্ট ও শীতের পোশাক (ইঞ্চি)'
                  : 'Shirts, T-Shirts & Winter Wear (inches)'}
              </h3>
              <div className="border border-[#E5E7EB] rounded-[2px] overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-[#F3F4F6] text-[#1A1A1A]">
                    <tr>
                      <th className="px-3 py-2 font-bold">Size</th>
                      <th className="px-3 py-2 font-bold">
                        {lang === 'bn' ? 'বুক (Chest)' : 'Chest'}
                      </th>
                      <th className="px-3 py-2 font-bold">
                        {lang === 'bn' ? 'লম্বা (Length)' : 'Length'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB] font-mono tabular-nums">
                    <tr>
                      <td className="px-3 py-2 font-bold text-[#1A1A1A]">M</td>
                      <td className="px-3 py-2">38–40"</td>
                      <td className="px-3 py-2">27"</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-bold text-[#1A1A1A]">L</td>
                      <td className="px-3 py-2">40–42"</td>
                      <td className="px-3 py-2">28"</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-bold text-[#1A1A1A]">XL</td>
                      <td className="px-3 py-2">42–44"</td>
                      <td className="px-3 py-2">29"</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-bold text-[#1A1A1A]">XXL</td>
                      <td className="px-3 py-2">44–46"</td>
                      <td className="px-3 py-2">30"</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-bold text-[#1A1A1A]">
                {lang === 'bn'
                  ? 'ছেলেদের প্যান্ট (ওয়েস্ট মাপ)'
                  : "Men's Pants (Waist Size)"}
              </h3>
              <p className="font-mono text-xs sm:text-sm text-[#1A1A1A] bg-[#F3F4F6] border border-[#E5E7EB] rounded-[2px] px-3.5 py-2.5">
                30 · 32 · 34 · 36 (Regular / Slim Fit, Length 39–41")
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-bold text-[#1A1A1A]">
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
          <div className="space-y-3 text-sm text-[#6B7280] leading-relaxed">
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
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 py-2.5 text-xs font-bold uppercase tracking-wider text-[#1A1A1A] bg-white border border-[#1C1E21] hover:bg-[#1C1E21] hover:text-white rounded-[2px] transition-colors"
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
            className="w-full min-h-[44px] py-2.5 text-xs font-bold uppercase tracking-wider text-white bg-[#E05248] hover:bg-[#C9433A] rounded-[2px] transition-colors"
          >
            {lang === 'bn' ? 'বুঝেছি' : 'Got it'}
          </button>
        </div>
      </div>
    </div>
  );
}
