import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CheckCircle2, Clock, Film, Loader2 } from 'lucide-react';
import { useLanguage } from '../lib/i18n';
import { formatLocalizedFullDate } from '../lib/jalali';
import { offlineStore } from '../lib/offlineStore';
import type { ProjectStatus } from '../types';

interface PublicTrackInfo {
  trackingCode: string;
  title: string;
  status: ProjectStatus;
  deadline: string;
  videoType: string;
}

const STEPS: Array<{ key: ProjectStatus; fa: string; en: string }> = [
  { key: 'NEW_REQUEST', fa: 'دریافت راش و بریف', en: 'Footage & Brief Received' },
  { key: 'IN_PROGRESS', fa: 'در حال تدوین', en: 'Editing in Progress' },
  { key: 'IN_REVISION', fa: 'اصلاحات و بازبینی', en: 'Revisions & Polish' },
  { key: 'DELIVERED', fa: 'آماده تحویل', en: 'Delivered' },
];

export function PublicTrackPage() {
  const { trackingCode = '' } = useParams<{ trackingCode: string }>();
  const { lang } = useLanguage();
  const isFa = lang === 'fa';
  const [info, setInfo] = useState<PublicTrackInfo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch(`/api/track/${encodeURIComponent(trackingCode)}`);
        if (res.ok) {
          const data = await res.json();
          if (active && data?.project) {
            setInfo(data.project);
            setLoading(false);
            return;
          }
        }
      } catch {
        // fallback to local store
      }
      const localMatch = offlineStore
        .listProjects()
        .find((p) => p.trackingCode.toLowerCase() === trackingCode.toLowerCase());
      if (active) {
        setInfo(
          localMatch
            ? {
                trackingCode: localMatch.trackingCode,
                title: localMatch.title,
                status: localMatch.status,
                deadline: localMatch.deadline,
                videoType: localMatch.videoType,
              }
            : null
        );
        setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [trackingCode]);

  const currentIdx = info ? STEPS.findIndex((s) => s.key === info.status) : -1;

  return (
    <div className="min-h-screen cf-app-bg flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl cf-glass p-6 space-y-5 shadow-2xl">
        <div className="flex items-center gap-2.5 text-[#818CF8]">
          <Film className="h-5 w-5" />
          <span className="font-mono text-[12px] font-semibold tracking-wide">
            CUTFLOW TRACKING
          </span>
        </div>

        {loading ? (
          <div className="py-10 flex justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-[#818CF8]" />
          </div>
        ) : !info ? (
          <p className="text-[14px] text-[#8E95AD]">
            {isFa
              ? `کد پیگیری ${trackingCode} پیدا نشد.`
              : `Tracking code ${trackingCode} was not found.`}
          </p>
        ) : (
          <>
            <div className="space-y-1">
              <h1 className="font-display text-[20px] font-bold text-[#F4F5F8]">
                {info.title}
              </h1>
              <p className="font-mono text-[12px] text-[#8E95AD]">
                {info.trackingCode} • {formatLocalizedFullDate(info.deadline, lang)}
              </p>
            </div>

            <div className="space-y-2.5">
              {STEPS.map((step, idx) => {
                const reached = idx <= currentIdx;
                return (
                  <div
                    key={step.key}
                    className={`flex items-center gap-3 rounded-2xl px-3.5 py-2.5 border ${
                      reached
                        ? 'border-[#6366F1]/40 bg-[#6366F1]/10 text-[#F4F5F8]'
                        : 'border-[var(--cf-border)] text-[#8E95AD]'
                    }`}
                  >
                    {reached ? (
                      <CheckCircle2 className="h-4 w-4 text-[#818CF8] shrink-0" />
                    ) : (
                      <Clock className="h-4 w-4 text-[#6B728E] shrink-0" />
                    )}
                    <span className="text-[13px] font-medium">
                      {isFa ? step.fa : step.en}
                    </span>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
