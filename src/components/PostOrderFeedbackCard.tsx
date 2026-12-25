import React, {useState} from 'react';
import {Check, MessageSquareHeart} from 'lucide-react';
import {CUSTOMER_FEEDBACK_OPTIONS} from '../types';
import {saveOrderCustomerFeedbackInFirestore} from '../services/firestoreService';
import type {Language} from '../i18n/translations';

interface PostOrderFeedbackCardProps {
  orderId: string;
  lang: Language;
}

export function PostOrderFeedbackCard({
  orderId,
  lang,
}: PostOrderFeedbackCardProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleTopic = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0 && !note.trim()) {
      setError(
        lang === 'bn'
          ? 'অন্তত একটি সেবা বেছে নিন অথবা আপনার পরামর্শ লিখুন।'
          : 'Please pick at least one option or write a suggestion.',
      );
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await saveOrderCustomerFeedbackInFirestore(orderId, selectedIds, note);
      setSubmitted(true);
    } catch {
      setError(
        lang === 'bn'
          ? 'মতামত সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।'
          : 'Could not save your feedback. Please try again.',
      );
    } finally {
      setSaving(false);
    }
  };

  if (submitted) {
    return (
      <div className="bg-[#F3F4F6] border border-[#1C1E21] rounded-[2px] p-5 text-center space-y-1.5">
        <div className="w-8 h-8 rounded-[2px] bg-[#E05248] text-white flex items-center justify-center mx-auto">
          <Check className="w-4 h-4" />
        </div>
        <p className="text-sm font-bold text-[#1A1A1A]">
          {lang === 'bn'
            ? 'ধন্যবাদ! আপনার মূল্যবান মতামত সংরক্ষিত হয়েছে।'
            : 'Thank you! Your feedback has been saved.'}
        </p>
        <p className="text-xs text-[#6B7280]">
          {lang === 'bn'
            ? 'আপনার চাহিদা অনুযায়ী খুব শীঘ্রই নতুন সেবা যুক্ত করতে চেষ্টা করবো।'
            : 'We will prioritize the services customers request most.'}
        </p>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-[#F3F4F6] border border-[#E5E7EB] rounded-[2px] p-5 space-y-4 text-left"
    >
      <div className="flex items-start gap-2.5">
        <MessageSquareHeart className="w-5 h-5 text-[#E05248] shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <h3 className="text-sm font-bold text-[#1A1A1A]">
            {lang === 'bn'
              ? 'ভবিষ্যতে Oriyelle.com-এ আপনি আর কোন সেবা বা পণ্য দেখতে চান?'
              : 'What services or products would you like to see next on Oriyelle.com?'}
          </h3>
          <p className="text-xs text-[#6B7280]">
            {lang === 'bn'
              ? 'একাধিক অপশন বেছে নিতে পারেন (ঐচ্ছিক)'
              : 'Select one or more options (optional)'}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {CUSTOMER_FEEDBACK_OPTIONS.map((opt) => {
          const active = selectedIds.includes(opt.id);
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={active}
              onClick={() => toggleTopic(opt.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-semibold rounded-[2px] border transition-colors ${
                active
                  ? 'bg-[#1C1E21] text-white border-[#1C1E21]'
                  : 'bg-white text-[#1A1A1A] border-[#E5E7EB] hover:border-[#1C1E21]'
              }`}
            >
              {active && <Check className="w-3.5 h-3.5 shrink-0" />}
              <span>
                {lang === 'bn' ? `${opt.labelBn} / ${opt.labelEn}` : opt.labelEn}
              </span>
            </button>
          );
        })}
      </div>

      <div className="space-y-1.5">
        <input
          type="text"
          maxLength={300}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            if (error) setError(null);
          }}
          placeholder={
            lang === 'bn'
              ? 'অন্য কোনো পরামর্শ বা পছন্দের পণ্য লিখুন...'
              : 'Any other service or product suggestion...'
          }
          className="w-full px-3.5 py-2.5 min-h-[44px] text-sm bg-white border border-[#E5E7EB] rounded-[2px] focus:border-[#1C1E21] focus:outline-none"
        />
      </div>

      {error && (
        <p className="text-xs font-medium text-red-700">{error}</p>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 min-h-[40px] text-xs font-bold uppercase tracking-wider text-white bg-[#1C1E21] hover:bg-[#E05248] rounded-[2px] transition-colors disabled:opacity-60"
        >
          {saving
            ? lang === 'bn'
              ? 'পাঠানো হচ্ছে...'
              : 'Saving...'
            : lang === 'bn'
              ? 'মতামত পাঠান'
              : 'Send Feedback'}
        </button>
      </div>
    </form>
  );
}
