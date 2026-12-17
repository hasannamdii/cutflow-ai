import React, { useMemo, useState } from 'react';
import { HelpCircle, Search, X } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { getHelpTopics } from '../data/helpContent';
import { useLanguage } from '../lib/i18n';

interface HelpCenterModalProps {
  open: boolean;
  onClose: () => void;
}

export function HelpCenterModal({ open, onClose }: HelpCenterModalProps) {
  const { lang } = useLanguage();
  const location = useLocation();
  const isFa = lang === 'fa';
  const [query, setQuery] = useState('');

  const topics = useMemo(() => getHelpTopics(lang), [lang]);

  const sortedTopics = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? topics.filter(
          (tp) =>
            tp.title.toLowerCase().includes(q) ||
            tp.bullets.some((b) => b.toLowerCase().includes(q))
        )
      : topics;

    return [...filtered].sort((a, b) => {
      const aMatch =
        a.routePrefix === '/'
          ? location.pathname === '/'
          : location.pathname.startsWith(a.routePrefix);
      const bMatch =
        b.routePrefix === '/'
          ? location.pathname === '/'
          : location.pathname.startsWith(b.routePrefix);
      if (aMatch && !bMatch) return -1;
      if (!aMatch && bMatch) return 1;
      return 0;
    });
  }, [topics, query, location.pathname]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl cf-glass shadow-2xl pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 border-b border-[var(--cf-border)] cf-glass-header">
          <div className="flex items-center gap-2">
            <HelpCircle className="h-4 w-4 text-[#818CF8]" />
            <h2 className="font-display text-[16px] font-semibold text-[#F4F5F8]">
              {isFa ? 'راهنمای صفحه و مرکز آموزش' : 'Help & Guide'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isFa ? 'بستن راهنما' : 'Close help'}
            className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[var(--cf-surface-high)] text-[#8E95AD] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="relative">
            <Search className="h-4 w-4 text-[#8E95AD] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isFa ? 'جستجو در راهنما...' : 'Search help topics...'}
              className="w-full rounded-full border border-[var(--cf-border)] bg-[var(--cf-surface-high)] ps-10 pe-4 py-2 text-[13px] text-[#F4F5F8] placeholder-[#8E95AD] focus:outline-none min-h-[40px]"
            />
          </div>

          <div className="space-y-3">
            {sortedTopics.map((topic) => {
              const isCurrent =
                topic.routePrefix === '/'
                  ? location.pathname === '/'
                  : location.pathname.startsWith(topic.routePrefix);
              return (
                <article
                  key={topic.id}
                  className={`rounded-2xl border p-4 space-y-2 ${
                    isCurrent
                      ? 'border-[#6366F1] bg-[#6366F1]/10'
                      : 'border-[var(--cf-border)] bg-[var(--cf-surface-high)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-[14.5px] font-semibold text-[#F4F5F8]">
                      {topic.title}
                    </h3>
                    {isCurrent && (
                      <span className="rounded-full bg-[#6366F1] px-2.5 py-0.5 text-[10.5px] font-semibold text-white">
                        {isFa ? 'همین صفحه' : 'Current'}
                      </span>
                    )}
                  </div>
                  <ul className="space-y-1.5 text-[12.5px] text-[#C5CBDC] list-disc ps-4">
                    {topic.bullets.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
