import React, { useState } from 'react';
import { Globe, Sparkles, X } from 'lucide-react';
import { getOnboardingCards } from '../data/helpContent';
import { useLanguage } from '../lib/i18n';

interface OnboardingModalProps {
  open: boolean;
  onComplete: () => void;
}

export function OnboardingModal({ open, onComplete }: OnboardingModalProps) {
  const { lang, setLang } = useLanguage();
  const [step, setStep] = useState(0); // 0 = language picker, 1..3 = cards
  const isFa = lang === 'fa';

  if (!open) return null;

  const cards = getOnboardingCards(lang);

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-sm rounded-3xl cf-glass shadow-2xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#818CF8]">
            <Sparkles className="h-4 w-4" />
            <span>CutFlow AI</span>
          </span>
          <button
            type="button"
            onClick={onComplete}
            aria-label={isFa ? 'رد کردن آموزش' : 'Skip onboarding'}
            className="text-[12px] font-semibold text-[#8E95AD] hover:text-[#F4F5F8] inline-flex items-center gap-1 cursor-pointer"
          >
            <span>{isFa ? 'رد کردن' : 'Skip'}</span>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {step === 0 ? (
          <div className="space-y-4">
            <div className="space-y-1.5 text-center">
              <Globe className="h-8 w-8 mx-auto text-[#818CF8]" />
              <h2 className="font-display text-[18px] font-bold text-[#F4F5F8]">
                زبان برنامه را انتخاب کنید / Choose Language
              </h2>
              <p className="text-[12.5px] text-[#8E95AD]">
                هر زمان از نوار بالا می‌توانید زبان را تغییر دهید.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setLang('fa');
                  setStep(1);
                }}
                className={`rounded-2xl border py-3.5 text-[14px] font-semibold cursor-pointer transition-colors ${
                  lang === 'fa'
                    ? 'border-[#6366F1] bg-[#6366F1]/20 text-[#F4F5F8]'
                    : 'border-[var(--cf-border)] bg-[var(--cf-surface-high)] text-[#8E95AD]'
                }`}
              >
                فارسی (شمسی)
              </button>
              <button
                type="button"
                onClick={() => {
                  setLang('en');
                  setStep(1);
                }}
                className={`rounded-2xl border py-3.5 text-[14px] font-semibold cursor-pointer transition-colors ${
                  lang === 'en'
                    ? 'border-[#6366F1] bg-[#6366F1]/20 text-[#F4F5F8]'
                    : 'border-[var(--cf-border)] bg-[var(--cf-surface-high)] text-[#8E95AD]'
                }`}
              >
                English
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <h2 className="font-display text-[18px] font-bold text-[#F4F5F8]">
                {cards[step - 1]?.title}
              </h2>
              <p className="text-[13.5px] leading-relaxed text-[#C5CBDC]">
                {cards[step - 1]?.body}
              </p>
            </div>

            <div className="flex items-center justify-center gap-1.5 pt-1">
              {[1, 2, 3].map((dot) => (
                <span
                  key={dot}
                  className={`h-1.5 rounded-full transition-all ${
                    step === dot ? 'w-6 bg-[#6366F1]' : 'w-1.5 bg-[var(--cf-border-strong)]'
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center gap-2 pt-1">
              {step < cards.length ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => s + 1)}
                  className="w-full rounded-full bg-[#6366F1] hover:bg-[#4F46E5] min-h-[44px] text-[13.5px] font-semibold text-white cursor-pointer"
                >
                  {isFa ? 'بعدی' : 'Next'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onComplete}
                  className="w-full rounded-full bg-[#6366F1] hover:bg-[#4F46E5] min-h-[44px] text-[13.5px] font-semibold text-white cursor-pointer"
                >
                  {isFa ? 'شروع کار با برنامه' : 'Get Started'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
