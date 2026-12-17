import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Loader2, Sparkles, X } from 'lucide-react';
import { LocalizedDateInput } from './LocalizedDateInput';
import { api } from '../lib/api';
import { useLanguage } from '../lib/i18n';
import {
  ASPECT_RATIOS,
  isSafeHttpUrl,
  PRIORITY_ORDER,
  VIDEO_TYPES,
  type AspectRatio,
  type MagicIntakeExtracted,
  type ProjectDTO,
  type ProjectPriority,
  type VideoType,
} from '../types';

interface MagicIntakeModalProps {
  open: boolean;
  onClose: () => void;
  onProjectCreated: (project: ProjectDTO) => void;
}

const SAMPLE_CHAT_EN = `hey! this is Marcus from PeakForm Hydration
can we get a punchy 35s IG Reel cut by next Thursday? vertical 9:16 obviously
raw 4k clips + product b-roll are here: https://drive.google.com/drive/folders/peakform-electrolyte-raw
make sure you open with the ice-drop slow mo shot in the first 2 seconds, add bold white captions (keep clear of reels buttons), and end on our 20% launch code PEAK20. Urgent launch push so high priority!`;

const SAMPLE_CHAT_FA = `سلام! مهدی هستم از برند قهوه نورت‌استار
میشه یه ریلز ۳۵ ثانیه‌ای پرانرژی برای اینستاگرام تا پنجشنبه هفته بعد آماده کنی؟ عمودی ۹:۱۶ باشه
فایل‌های راش 4K و B-roll محصول اینجاست: https://drive.google.com/drive/folders/northstar-espresso-raw
حتماً توی ۲ ثانیه اول با پلان اسلوموشن ریختن اسپرسو شروع کن، زیرنویس بولد فارسی بذار (جایی که زیر دکمه‌های ریلز نره) و آخرش کد تخفیف ۲۰٪ LAUNCH20 رو نمایش بده. کمپین فوریه پس اولویت بالا!`;

export function MagicIntakeModal({
  open,
  onClose,
  onProjectCreated,
}: MagicIntakeModalProps) {
  const { lang, isRtl, t } = useLanguage();
  const [rawMessage, setRawMessage] = useState('');
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [extracted, setExtracted] = useState<MagicIntakeExtracted | null>(null);

  const [title, setTitle] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientContact, setClientContact] = useState('');
  const [deadline, setDeadline] = useState('');
  const [videoType, setVideoType] = useState<VideoType>('REELS');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('9:16');
  const [priority, setPriority] = useState<ProjectPriority>('HIGH');
  const [rawFootageLink, setRawFootageLink] = useState('');
  const [briefSummary, setBriefSummary] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleParse = async () => {
    setError('');
    if (rawMessage.trim().length < 10) {
      setError(t.magicModal.errTooShort);
      return;
    }

    setParsing(true);
    try {
      const result = await api.parseMagicIntake(rawMessage, lang);
      setExtracted(result);
      setTitle(result.title);
      setClientName(result.clientName);
      setClientContact(result.clientContact);
      setDeadline(result.deadline);
      setVideoType(result.videoType);
      setAspectRatio(result.aspectRatio);
      setPriority(result.priority);
      setRawFootageLink(result.rawFootageLink);
      setBriefSummary(result.briefSummary);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setParsing(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!title.trim() || !clientName.trim() || !deadline) {
      setError(t.magicModal.errRequired);
      return;
    }
    if (rawFootageLink.trim() && !isSafeHttpUrl(rawFootageLink)) {
      setError(t.magicModal.errUrl);
      return;
    }

    setSaving(true);
    try {
      const extraFootageLinks = (extracted?.extraFootageLinks ?? [])
        .filter((u) => isSafeHttpUrl(u) && u !== rawFootageLink.trim())
        .map((url, idx) => ({
          label: lang === 'fa' ? `لینک فایل اضافی ${idx + 1}` : `Additional Asset Link ${idx + 1}`,
          url,
        }));

      const created = await api.createProject({
        title: title.trim(),
        clientName: clientName.trim(),
        clientContact: clientContact.trim(),
        status: 'NEW_REQUEST',
        priority,
        deadline,
        videoType,
        aspectRatio,
        rawFootageLink: rawFootageLink.trim(),
        briefSummary: briefSummary.trim(),
        extraFootageLinks,
      });

      setRawMessage('');
      setExtracted(null);
      onProjectCreated(created);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const resetAll = () => {
    setExtracted(null);
    setError('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="magic-intake-title"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-[#23283B] bg-[#0D0F17] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#23283B] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[#6366F1]/15 border border-[#6366F1]/30 text-indigo-300">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <h2
                id="magic-intake-title"
                className="font-display text-[16px] font-semibold text-[#F4F5F8]"
              >
                {t.magicModal.title}
              </h2>
              <p className="text-[12px] text-[#8E95AD]">{t.magicModal.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.magicModal.cancel}
            className="rounded-md p-1.5 text-[#8E95AD] hover:bg-[#181C2B] hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6">
          {error && (
            <div className="mb-4 rounded-md border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-[13px] text-rose-300">
              {error}
            </div>
          )}

          {!extracted ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="magic-chat-input"
                  className="text-[12.5px] font-medium text-[#C5CBDC]"
                >
                  {t.magicModal.rawLabel}
                </label>
                <button
                  type="button"
                  onClick={() => setRawMessage(lang === 'fa' ? SAMPLE_CHAT_FA : SAMPLE_CHAT_EN)}
                  className="text-[12px] font-medium text-[#818CF8] hover:text-indigo-300 transition-colors cursor-pointer"
                >
                  {t.magicModal.loadSample}
                </button>
              </div>

              <textarea
                id="magic-chat-input"
                rows={8}
                value={rawMessage}
                onChange={(e) => setRawMessage(e.target.value)}
                placeholder={t.magicModal.placeholder}
                className="w-full rounded-lg border border-[#23283B] bg-[#121520] px-4 py-3 text-[13.5px] leading-relaxed text-[#F4F5F8] placeholder-[#646C85] focus:border-[#6366F1] focus:outline-none"
              />

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <span className="text-[12px] text-[#6B728E]">{t.magicModal.dateHint}</span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-md border border-[#23283B] bg-[#121520] hover:bg-[#181C2B] px-4 py-2 text-[13px] font-medium text-[#C5CBDC] transition-colors cursor-pointer"
                  >
                    {t.magicModal.cancel}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleParse()}
                    disabled={parsing || !rawMessage.trim()}
                    className="inline-flex items-center gap-2 rounded-md bg-[#6366F1] hover:bg-[#4F46E5] disabled:opacity-50 px-4 py-2 text-[13px] font-medium text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {parsing ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>{t.magicModal.extracting}</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>{t.magicModal.extractBtn}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSave} className="space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#23283B]">
                <button
                  type="button"
                  onClick={resetAll}
                  className="inline-flex items-center gap-1.5 text-[12.5px] text-[#8E95AD] hover:text-white transition-colors cursor-pointer"
                >
                  {isRtl ? (
                    <ArrowRight className="h-3.5 w-3.5" />
                  ) : (
                    <ArrowLeft className="h-3.5 w-3.5" />
                  )}
                  <span>{t.magicModal.editRaw}</span>
                </button>
                <span className="text-[12px] text-[#8E95AD]">
                  {extracted.isDemo ? t.magicModal.extractedDemo : t.magicModal.extractedLive}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-[12.5px] font-medium text-[#C5CBDC] mb-1.5">
                    {t.magicModal.projectTitle}
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                    className="w-full rounded-md border border-[#23283B] bg-[#121520] px-3 py-2 text-[13.5px] text-[#F4F5F8] focus:border-[#6366F1] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[12.5px] font-medium text-[#C5CBDC] mb-1.5">
                    {t.magicModal.clientName}
                  </label>
                  <input
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    required
                    className="w-full rounded-md border border-[#23283B] bg-[#121520] px-3 py-2 text-[13.5px] text-[#F4F5F8] focus:border-[#6366F1] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[12.5px] font-medium text-[#C5CBDC] mb-1.5">
                    {t.magicModal.resolvedDeadline}
                  </label>
                  <div className="rounded-md border border-[#23283B] bg-[#121520] px-3 py-1.5">
                    <LocalizedDateInput
                      value={deadline}
                      onChange={setDeadline}
                      ariaLabel={t.magicModal.resolvedDeadline}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[12.5px] font-medium text-[#C5CBDC] mb-1.5">
                    {t.magicModal.videoType}
                  </label>
                  <select
                    value={videoType}
                    onChange={(e) => setVideoType(e.target.value as VideoType)}
                    className="w-full rounded-md border border-[#23283B] bg-[#121520] px-3 py-2 text-[13.5px] text-[#F4F5F8] focus:border-[#6366F1] focus:outline-none"
                  >
                    {VIDEO_TYPES.map((vt) => (
                      <option key={vt} value={vt}>
                        {t.videoType[vt]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[12.5px] font-medium text-[#C5CBDC] mb-1.5">
                      {t.magicModal.aspectRatio}
                    </label>
                    <select
                      value={aspectRatio}
                      onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                      className="w-full rounded-md border border-[#23283B] bg-[#121520] px-2.5 py-2 font-mono text-[13px] text-[#F4F5F8] focus:border-[#6366F1] focus:outline-none"
                    >
                      {ASPECT_RATIOS.map((ar) => (
                        <option key={ar} value={ar}>
                          {ar}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[12.5px] font-medium text-[#C5CBDC] mb-1.5">
                      {t.magicModal.priority}
                    </label>
                    <select
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as ProjectPriority)}
                      className="w-full rounded-md border border-[#23283B] bg-[#121520] px-2.5 py-2 text-[13.5px] text-[#F4F5F8] focus:border-[#6366F1] focus:outline-none"
                    >
                      {PRIORITY_ORDER.map((pr) => (
                        <option key={pr} value={pr}>
                          {t.priority[pr]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[12.5px] font-medium text-[#C5CBDC] mb-1.5">
                    {t.magicModal.footageLink}
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    value={rawFootageLink}
                    onChange={(e) => setRawFootageLink(e.target.value)}
                    placeholder="https://drive.google.com/..."
                    className="w-full rounded-md border border-[#23283B] bg-[#121520] px-3 py-2 text-[13.5px] text-[#F4F5F8] focus:border-[#6366F1] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[12.5px] font-medium text-[#C5CBDC] mb-1.5">
                    {t.magicModal.briefLabel}
                  </label>
                  <textarea
                    rows={5}
                    value={briefSummary}
                    onChange={(e) => setBriefSummary(e.target.value)}
                    className="w-full rounded-md border border-[#23283B] bg-[#121520] px-3 py-2 text-[13.5px] leading-relaxed text-[#F4F5F8] focus:border-[#6366F1] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#23283B]">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-md border border-[#23283B] bg-[#121520] hover:bg-[#181C2B] px-4 py-2 text-[13px] font-medium text-[#C5CBDC] transition-colors cursor-pointer"
                >
                  {t.magicModal.cancel}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-md bg-[#6366F1] hover:bg-[#4F46E5] disabled:opacity-50 px-4 py-2 text-[13px] font-medium text-white transition-colors cursor-pointer"
                >
                  {saving ? t.magicModal.saving : t.magicModal.saveBtn}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
