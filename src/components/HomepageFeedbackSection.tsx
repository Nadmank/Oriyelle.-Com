import React, {useState} from 'react';
import {Check, MessageSquareHeart} from 'lucide-react';
import {CUSTOMER_FEEDBACK_OPTIONS} from '../types';
import {submitHomepageFeedbackApi} from '../services/sellerApi';
import type {Language} from '../i18n/translations';

interface HomepageFeedbackSectionProps {
  lang: Language;
}

export function HomepageFeedbackSection({lang}: HomepageFeedbackSectionProps) {
  const isBn = lang === 'bn';
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleTopic = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
    if (error) setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0 && !note.trim()) {
      setError(
        isBn
          ? 'অন্তত একটি বিষয় বেছে নিন অথবা আপনার মতামত লিখুন।'
          : 'Please select at least one option or write your feedback.',
      );
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await submitHomepageFeedbackApi({
        topics: selectedIds,
        ...(note.trim() ? {note: note.trim()} : {}),
        ...(name.trim() ? {name: name.trim()} : {}),
      });
      setSubmitted(true);
      setSelectedIds([]);
      setName('');
      setNote('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isBn
            ? 'মতামত পাঠানো যায়নি। আবার চেষ্টা করুন।'
            : 'Could not send your feedback. Please try again.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      id="feedback"
      className="w-full bg-white border-t border-[#E5E7EB] scroll-mt-20"
    >
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-3.5 sm:space-y-4">
        {/* Compact Intro */}
        <div className="space-y-1">
          <p className="text-[11px] font-semibold tracking-wide text-[#6B7280]">
            {isBn ? 'আপনার মতামত' : 'Share Your Feedback'}
          </p>
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#1A1A1A] tracking-tight text-balance">
            {isBn
              ? 'অরিয়েলে-তে আর কী দেখতে চান?'
              : 'What would you like to see next on Oriyelle.com?'}
          </h2>
          <p className="text-xs text-[#52525B] leading-snug">
            {isBn
              ? 'নতুন কোনো পণ্য বা পরামর্শ থাকলে সংক্ষেপে লিখে জানান।'
              : 'Suggest products or share quick feedback to help us improve.'}
          </p>
        </div>

        {/* Compact Form Card */}
        <div className="bg-[#F8F8F8] border border-[#E5E7EB] rounded-[4px] p-3.5 sm:p-4">
          {submitted ? (
            <div className="py-3 text-center space-y-2">
              <div className="w-8 h-8 rounded-[3px] bg-[#E05248] text-white flex items-center justify-center mx-auto">
                <Check className="w-4 h-4" />
              </div>
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-[#1A1A1A]">
                  {isBn
                    ? 'ধন্যবাদ! আপনার মতামত সংরক্ষিত হয়েছে।'
                    : 'Thank you! Your feedback has been saved.'}
                </p>
                <p className="text-xs text-[#6B7280]">
                  {isBn
                    ? 'আপনার চাহিদা অনুযায়ী নতুন পণ্য যুক্ত করার চেষ্টা করব।'
                    : 'We review every suggestion to add what shoppers want most.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="inline-flex items-center justify-center min-h-[36px] px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#1C1E21] bg-white border border-[#1C1E21] hover:bg-[#1C1E21] hover:text-white rounded-[3px] transition-colors cursor-pointer"
              >
                {isBn ? 'আরেকটি মতামত দিন' : 'Send Another'}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-2.5" noValidate>
              <div className="flex items-center gap-1.5">
                <MessageSquareHeart className="w-4 h-4 text-[#E05248] shrink-0" />
                <p className="text-xs font-semibold text-[#1A1A1A]">
                  {isBn
                    ? 'পছন্দের বিষয় বেছে নিন (ঐচ্ছিক)'
                    : 'Select topics you care about (optional)'}
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {CUSTOMER_FEEDBACK_OPTIONS.map((opt) => {
                  const active = selectedIds.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleTopic(opt.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 min-h-[32px] text-[11px] font-semibold rounded-[3px] border transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[#1C1E21] text-white border-[#1C1E21]'
                          : 'bg-white text-[#1A1A1A] border-[#E5E7EB] hover:border-[#1C1E21]'
                      }`}
                    >
                      {active && <Check className="w-3 h-3 shrink-0" />}
                      <span>{isBn ? opt.labelBn : opt.labelEn}</span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  id="home-feedback-name"
                  type="text"
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  aria-label={isBn ? 'আপনার নাম (ঐচ্ছিক)' : 'Your Name (optional)'}
                  placeholder={isBn ? 'আপনার নাম (ঐচ্ছিক)' : 'Your name (optional)'}
                  className="w-full px-3 py-1.5 min-h-[38px] text-sm sm:text-xs bg-white border border-[#E5E7EB] rounded-[3px] focus:border-[#1C1E21] focus:outline-none sm:self-start"
                />

                <textarea
                  id="home-feedback-note"
                  rows={2}
                  maxLength={500}
                  value={note}
                  onChange={(e) => {
                    setNote(e.target.value);
                    if (error) setError(null);
                  }}
                  aria-label={isBn ? 'মতামত বা পরামর্শ' : 'Your Feedback or Suggestion'}
                  placeholder={
                    isBn
                      ? 'মতামত বা নতুন পণ্যের অনুরোধ লিখুন...'
                      : 'Write your suggestion or product request...'
                  }
                  className="sm:col-span-2 w-full px-3 py-1.5 text-sm sm:text-xs bg-white border border-[#E5E7EB] rounded-[3px] focus:border-[#1C1E21] focus:outline-none resize-none"
                />
              </div>

              {error && (
                <p role="alert" className="text-[11px] font-medium text-red-700">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-between gap-3">
                <span className="text-[10px] text-[#6B7280] font-mono tabular-nums">
                  {note.length}/500
                </span>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn-cta-lift inline-flex items-center justify-center min-h-[38px] px-4 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white bg-[#1C1E21] hover:bg-[#E05248] rounded-[3px] transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
                >
                  {saving
                    ? isBn
                      ? 'পাঠানো হচ্ছে...'
                      : 'Sending...'
                    : isBn
                      ? 'মতামত পাঠান'
                      : 'Send Feedback'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
