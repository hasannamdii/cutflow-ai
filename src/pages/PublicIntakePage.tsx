import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clapperboard,
  Globe,
  Loader2,
  Send,
} from 'lucide-react';
import { LocalizedDateInput } from '../components/LocalizedDateInput';
import { api } from '../lib/api';
import { useLanguage } from '../lib/i18n';
import {
  ASPECT_RATIOS,
  formatDateInputValue,
  isSafeHttpUrl,
  VIDEO_TYPES,
  type AspectRatio,
  type ProjectDTO,
  type VideoType,
} from '../types';

function defaultClientDeadline(): string {
  const d = new Date();
  d.setDate(d.getDate() + 5);
  return formatDateInputValue(d.toISOString());
}

export function PublicIntakePage({
  onOrderCreated,
}: {
  onOrderCreated?: (project?: ProjectDTO) => void;
}) {
  const { lang, isRtl, toggleLang, t } = useLanguage();
  const [clientName, setClientName] = useState('');
  const [clientContact, setClientContact] = useState('');
  const [title, setTitle] = useState('');
  const [videoType, setVideoType] = useState<VideoType>('REELS');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('9:16');
  const [deadline, setDeadline] = useState(defaultClientDeadline());
  const [rawFootageLink, setRawFootageLink] = useState('');
  const [referenceLinks, setReferenceLinks] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<{
    trackingCode: string;
    title: string;
    clientName: string;
    videoType: VideoType;
    aspectRatio: AspectRatio;
    notes: string;
  } | null>(null);

  const handleVideoTypeChange = (nextType: VideoType) => {
    setVideoType(nextType);
    if (nextType === 'YOUTUBE' || nextType === 'DOCUMENTARY') {
      setAspectRatio('16:9');
    } else {
      setAspectRatio('9:16');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!clientName.trim() || !clientContact.trim() || !title.trim() || !deadline) {
      setError(t.intake.errRequired);
      return;
    }
    if (!isSafeHttpUrl(rawFootageLink)) {
      setError(t.intake.errUrl);
      return;
    }

    setSubmitting(true);
    try {
      const result = await api.submitPublicIntake({
        clientName: clientName.trim(),
        clientContact: clientContact.trim(),
        title: title.trim(),
        videoType,
        aspectRatio,
        deadline,
        rawFootageLink: rawFootageLink.trim(),
        referenceLinks: referenceLinks.trim(),
        notes: notes.trim(),
        lang,
      });
      setReceipt({
        trackingCode: result.trackingCode,
        title: title.trim(),
        clientName: clientName.trim(),
        videoType,
        aspectRatio,
        notes: notes.trim(),
      });
      onOrderCreated?.(result.project);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setReceipt(null);
    setClientName('');
    setClientContact('');
    setTitle('');
    setVideoType('REELS');
    setAspectRatio('9:16');
    setDeadline(defaultClientDeadline());
    setRawFootageLink('');
    setReferenceLinks('');
    setNotes('');
    setError('');
  };

  const BackIcon = isRtl ? ArrowRight : ArrowLeft;

  return (
    <div className="min-h-screen bg-[#090A0F] text-[#F4F5F8] flex flex-col">
      {/* Standalone Studio Header */}
      <header className="border-b border-[#23283B] bg-[#0D0F17]/90 px-6 h-14 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 font-display font-bold text-[15px] tracking-tight">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#6366F1] text-white">
            <Clapperboard className="h-3.5 w-3.5" />
          </span>
          <span>{t.brandStudio}</span>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={toggleLang}
            aria-label={t.nav.switchLangAria}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#23283B] bg-[#121520] hover:bg-[#181C2B] px-2.5 py-1.5 text-[12px] font-medium text-[#C5CBDC] transition-colors cursor-pointer"
          >
            <Globe className="h-3.5 w-3.5 text-[#8E95AD]" />
            <span>{lang === 'fa' ? 'EN' : 'فارسی'}</span>
          </button>

          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#8E95AD] hover:text-white transition-colors whitespace-nowrap"
          >
            <BackIcon className="h-3.5 w-3.5" />
            <span>{t.intake.editorDashboard}</span>
          </Link>
        </div>
      </header>

      <main className="flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 py-10">
        {!receipt ? (
          <div>
            <div className="mb-8">
              <h1 className="font-display text-[26px] font-semibold tracking-tight text-[#F4F5F8]">
                {t.intake.title}
              </h1>
              <p className="mt-2 text-[14px] leading-relaxed text-[#8E95AD]">{t.intake.subtitle}</p>
            </div>

            <form
              onSubmit={handleSubmit}
              className="rounded-xl border border-[#23283B] bg-[#121520] p-6 sm:p-8 space-y-5"
            >
              {error && (
                <div className="rounded-md border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-[13px] text-rose-300">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="intake-client-name"
                    className="block text-[12.5px] font-medium text-[#C5CBDC] mb-1.5"
                  >
                    {t.intake.nameLabel}
                  </label>
                  <input
                    id="intake-client-name"
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder={t.intake.namePlaceholder}
                    required
                    className="w-full rounded-md border border-[#23283B] bg-[#0D0F17] px-3.5 py-2.5 text-[13.5px] text-[#F4F5F8] placeholder-[#646C85] focus:border-[#6366F1] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="intake-contact"
                    className="block text-[12.5px] font-medium text-[#C5CBDC] mb-1.5"
                  >
                    {t.intake.contactLabel}
                  </label>
                  <input
                    id="intake-contact"
                    type="text"
                    value={clientContact}
                    onChange={(e) => setClientContact(e.target.value)}
                    placeholder={t.intake.contactPlaceholder}
                    required
                    className="w-full rounded-md border border-[#23283B] bg-[#0D0F17] px-3.5 py-2.5 text-[13.5px] text-[#F4F5F8] placeholder-[#646C85] focus:border-[#6366F1] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="intake-title"
                  className="block text-[12.5px] font-medium text-[#C5CBDC] mb-1.5"
                >
                  {t.intake.titleLabel}
                </label>
                <input
                  id="intake-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t.intake.titlePlaceholder}
                  required
                  className="w-full rounded-md border border-[#23283B] bg-[#0D0F17] px-3.5 py-2.5 text-[13.5px] text-[#F4F5F8] placeholder-[#646C85] focus:border-[#6366F1] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label
                    htmlFor="intake-type"
                    className="block text-[12.5px] font-medium text-[#C5CBDC] mb-1.5"
                  >
                    {t.intake.typeLabel}
                  </label>
                  <select
                    id="intake-type"
                    value={videoType}
                    onChange={(e) => handleVideoTypeChange(e.target.value as VideoType)}
                    className="w-full rounded-md border border-[#23283B] bg-[#0D0F17] px-3 py-2.5 text-[13.5px] text-[#F4F5F8] focus:border-[#6366F1] focus:outline-none"
                  >
                    {VIDEO_TYPES.map((vt) => (
                      <option key={vt} value={vt}>
                        {t.videoType[vt]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="intake-aspect"
                    className="block text-[12.5px] font-medium text-[#C5CBDC] mb-1.5"
                  >
                    {t.intake.aspectLabel}
                  </label>
                  <select
                    id="intake-aspect"
                    value={aspectRatio}
                    onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                    className="w-full rounded-md border border-[#23283B] bg-[#0D0F17] px-3 py-2.5 font-mono text-[13px] text-[#F4F5F8] focus:border-[#6366F1] focus:outline-none"
                  >
                    {ASPECT_RATIOS.map((ar) => (
                      <option key={ar} value={ar}>
                        {ar}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="intake-deadline"
                    className="block text-[12.5px] font-medium text-[#C5CBDC] mb-1.5"
                  >
                    {t.intake.deadlineLabel}
                  </label>
                  <div className="rounded-md border border-[#23283B] bg-[#0D0F17] px-3 py-1.5">
                    <LocalizedDateInput
                      value={deadline}
                      onChange={setDeadline}
                      ariaLabel={t.intake.deadlineLabel}
                    />
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="intake-footage"
                  className="block text-[12.5px] font-medium text-[#C5CBDC] mb-1.5"
                >
                  {t.intake.footageLabel}
                </label>
                <input
                  id="intake-footage"
                  type="url"
                  dir="ltr"
                  value={rawFootageLink}
                  onChange={(e) => setRawFootageLink(e.target.value)}
                  placeholder="https://drive.google.com/drive/folders/..."
                  required
                  className="w-full rounded-md border border-[#23283B] bg-[#0D0F17] px-3.5 py-2.5 text-[13.5px] text-[#F4F5F8] placeholder-[#646C85] focus:border-[#6366F1] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="intake-refs"
                  className="block text-[12.5px] font-medium text-[#C5CBDC] mb-1.5"
                >
                  {t.intake.refsLabel}
                </label>
                <textarea
                  id="intake-refs"
                  rows={2}
                  dir="ltr"
                  value={referenceLinks}
                  onChange={(e) => setReferenceLinks(e.target.value)}
                  placeholder="https://www.instagram.com/reel/...&#10;https://www.youtube.com/watch?v=..."
                  className="w-full rounded-md border border-[#23283B] bg-[#0D0F17] px-3.5 py-2.5 text-[13.5px] text-[#F4F5F8] placeholder-[#646C85] focus:border-[#6366F1] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="intake-notes"
                  className="block text-[12.5px] font-medium text-[#C5CBDC] mb-1.5"
                >
                  {t.intake.notesLabel}
                </label>
                <textarea
                  id="intake-notes"
                  rows={4}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t.intake.notesPlaceholder}
                  className="w-full rounded-md border border-[#23283B] bg-[#0D0F17] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-[#F4F5F8] placeholder-[#646C85] focus:border-[#6366F1] focus:outline-none"
                />
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-4">
                <p className="text-[12px] text-[#6B728E]">{t.intake.footerHint}</p>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-md bg-[#6366F1] hover:bg-[#4F46E5] disabled:opacity-50 px-5 py-2.5 text-[13.5px] font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>{t.intake.submitting}</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      <span>{t.intake.submitBtn}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div className="rounded-xl border border-[#23283B] bg-[#121520] p-8">
            <div className="flex items-center gap-3 text-emerald-400">
              <CheckCircle2 className="h-6 w-6 shrink-0" />
              <h1 className="font-display text-[22px] font-semibold text-[#F4F5F8]">
                {t.intake.receivedTitle}
              </h1>
            </div>
            <p className="mt-2 text-[14px] text-[#8E95AD] leading-relaxed">
              {t.intake.receivedDesc}
            </p>

            <div className="mt-6 rounded-lg border border-[#23283B] bg-[#0D0F17] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-[12px] text-[#8E95AD]">{t.intake.trackingLabel}</p>
                <p className="mt-1 font-mono text-[22px] font-semibold text-indigo-300 tabular-nums">
                  {receipt.trackingCode}
                </p>
              </div>
              <div className="text-start sm:text-end text-[12.5px] text-[#8E95AD] space-y-0.5">
                <p className="text-[#F4F5F8] font-medium">{receipt.title}</p>
                <p>
                  {receipt.clientName} · {t.videoType[receipt.videoType]} ·{' '}
                  <span className="font-mono">{receipt.aspectRatio}</span>
                </p>
              </div>
            </div>

            {receipt.notes && (
              <div className="mt-6">
                <p className="text-[12px] font-medium text-[#8E95AD] mb-2">
                  {t.intake.aiBriefLabel}
                </p>
                <div className="rounded-lg border border-[#23283B] bg-[#0D0F17] p-4 text-[13.5px] leading-relaxed text-[#C5CBDC] whitespace-pre-line">
                  {receipt.notes}
                </div>
              </div>
            )}

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleReset}
                className="rounded-md bg-[#6366F1] hover:bg-[#4F46E5] px-4 py-2 text-[13px] font-medium text-white transition-colors cursor-pointer"
              >
                {t.intake.submitAnother}
              </button>
              <Link
                to="/"
                className="rounded-md border border-[#23283B] bg-[#0D0F17] hover:bg-[#181C2B] px-4 py-2 text-[13px] font-medium text-[#F4F5F8] transition-colors"
              >
                {t.intake.viewPipeline}
              </Link>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
