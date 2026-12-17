import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ExternalLink, FolderKanban, Sparkles } from 'lucide-react';
import { LocalizedDateInput } from '../components/LocalizedDateInput';
import { useToast } from '../components/ToastProvider';
import { useLanguage } from '../lib/i18n';
import { formatLocalizedShortDate } from '../lib/jalali';
import {
  PRIORITY_ORDER,
  dateKeyFromDate,
  type AspectRatio,
  type ProjectDTO,
  type ProjectPriority,
  type VideoType,
} from '../types';

interface NewProjectPageProps {
  projects: ProjectDTO[];
  onOpenMagicIntake?: () => void;
  onCreateProject: (values: {
    title: string;
    clientName: string;
    clientContact: string;
    status: 'NEW_REQUEST';
    priority: ProjectPriority;
    deadline: string;
    videoType: VideoType;
    aspectRatio: AspectRatio;
    rawFootageLink: string;
    briefSummary: string;
    revisionNotes: string;
  }) => Promise<ProjectDTO>;
}

const ASPECT_OPTIONS: AspectRatio[] = ['9:16', '16:9', '1:1'];
const VIDEO_TYPE_OPTIONS: VideoType[] = ['REELS', 'YOUTUBE', 'AD', 'DOCUMENTARY'];

export function NewProjectPage({
  projects,
  onOpenMagicIntake,
  onCreateProject,
}: NewProjectPageProps) {
  const { lang, t } = useLanguage();
  const { notify } = useToast();
  const navigate = useNavigate();
  const isFa = lang === 'fa';

  const defaultDeadline = (() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return dateKeyFromDate(d);
  })();

  const [title, setTitle] = useState('');
  const [clientName, setClientName] = useState('');
  const [rawFootageLink, setRawFootageLink] = useState('');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('9:16');
  const [videoType, setVideoType] = useState<VideoType>('REELS');
  const [priority, setPriority] = useState<ProjectPriority>('MEDIUM');
  const [deadline, setDeadline] = useState(defaultDeadline);
  const [briefSummary, setBriefSummary] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleReset = () => {
    setTitle('');
    setClientName('');
    setRawFootageLink('');
    setAspectRatio('9:16');
    setVideoType('REELS');
    setPriority('MEDIUM');
    setDeadline(defaultDeadline);
    setBriefSummary('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !clientName.trim()) return;
    setSubmitting(true);
    try {
      const created = await onCreateProject({
        title: title.trim(),
        clientName: clientName.trim(),
        clientContact: '',
        status: 'NEW_REQUEST',
        priority,
        deadline,
        videoType,
        aspectRatio,
        rawFootageLink: rawFootageLink.trim(),
        briefSummary: briefSummary.trim(),
        revisionNotes: '',
      });
      handleReset();
      navigate(`/projects/${created.id}`);
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="space-y-5">
        {onOpenMagicIntake && (
          <button
            type="button"
            onClick={onOpenMagicIntake}
            className="w-full rounded-2xl cf-glass px-4 py-3 flex items-center justify-between gap-2 text-start hover:opacity-90 transition-opacity cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <Sparkles className="h-4 w-4 text-[#818CF8]" />
              <span className="text-[13px] font-semibold text-[#F4F5F8]">
                {isFa ? 'ثبت سریع پروژه از متن بریف با هوش مصنوعی' : 'AI Magic Intake (Paste Client Brief)'}
              </span>
            </div>
            <span className="rounded-full bg-[#6366F1]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#818CF8]">
              {isFa ? 'جادویی' : 'Magic'}
            </span>
          </button>
        )}
        {/* PROJECT DETAILS */}
        <section className="space-y-1.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-[12px] font-semibold uppercase tracking-wide text-[#8E95AD]">
              {isFa ? 'مشخصات پروژه' : 'PROJECT DETAILS'}
            </h2>
            <button
              type="button"
              onClick={handleReset}
              className="text-[12px] font-semibold text-[#818CF8] cursor-pointer min-h-[32px] px-2"
            >
              {isFa ? 'پاک کردن' : 'Reset'}
            </button>
          </div>
          <div className="rounded-2xl cf-glass divide-y divide-[var(--cf-border)] overflow-hidden">
            <label className="flex flex-col gap-0.5 px-4 py-3">
              <span className="text-[11.5px] font-medium text-[#8E95AD]">
                {isFa ? 'عنوان پروژه' : 'Title'}
              </span>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={isFa ? 'مثلاً ریلز معرفی محصول جدید' : 'Summer Tour Teaser — V2'}
                className="bg-transparent border-0 p-0 text-[15px] text-[#F4F5F8] placeholder-[#646C85] focus:outline-none min-h-[32px]"
              />
            </label>
            <label className="flex flex-col gap-0.5 px-4 py-3">
              <span className="text-[11.5px] font-medium text-[#8E95AD]">
                {isFa ? 'مشتری / برند' : 'Client / Artist'}
              </span>
              <input
                type="text"
                required
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder={isFa ? 'نام مشتری یا برند' : 'Studio Client'}
                className="bg-transparent border-0 p-0 text-[15px] text-[#F4F5F8] placeholder-[#646C85] focus:outline-none min-h-[32px]"
              />
            </label>
            <label className="flex flex-col gap-0.5 px-4 py-3">
              <span className="text-[11.5px] font-medium text-[#8E95AD]">
                {isFa ? 'لینک یا مسیر فوتیج خام (اختیاری)' : 'Footage URL / Path (Optional)'}
              </span>
              <input
                type="text"
                value={rawFootageLink}
                onChange={(e) => setRawFootageLink(e.target.value)}
                placeholder="https://drive.google.com/..."
                className="bg-transparent border-0 p-0 font-mono text-[13px] text-[#F4F5F8] placeholder-[#646C85] focus:outline-none min-h-[32px]"
              />
            </label>
          </div>
        </section>

        {/* EXPORT SPECS */}
        <section className="space-y-1.5">
          <h2 className="text-[12px] font-semibold uppercase tracking-wide text-[#8E95AD] px-1">
            {isFa ? 'فرمت و اولویت خروجی' : 'EXPORT SPECS'}
          </h2>
          <div className="rounded-2xl cf-glass p-4 space-y-3">
            <div className="flex flex-wrap gap-2">
              {ASPECT_OPTIONS.map((ar) => (
                <button
                  key={ar}
                  type="button"
                  onClick={() => setAspectRatio(ar)}
                  className={`rounded-full px-3.5 min-h-[36px] font-mono text-[12px] font-medium transition-colors cursor-pointer ${
                    aspectRatio === ar
                      ? 'bg-[#6366F1] text-white'
                      : 'bg-[var(--cf-surface-high)] text-[#8E95AD]'
                  }`}
                >
                  {ar}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              {VIDEO_TYPE_OPTIONS.map((vt) => (
                <button
                  key={vt}
                  type="button"
                  onClick={() => setVideoType(vt)}
                  className={`rounded-full px-3.5 min-h-[36px] text-[12px] font-semibold transition-colors cursor-pointer ${
                    videoType === vt
                      ? 'bg-[#6366F1] text-white'
                      : 'bg-[var(--cf-surface-high)] text-[#8E95AD]'
                  }`}
                >
                  {t.videoType[vt]}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              {PRIORITY_ORDER.map((pr) => (
                <button
                  key={pr}
                  type="button"
                  onClick={() => setPriority(pr)}
                  className={`rounded-full px-3.5 min-h-[36px] text-[12px] font-semibold transition-colors cursor-pointer ${
                    priority === pr
                      ? 'bg-[#6366F1] text-white'
                      : 'bg-[var(--cf-surface-high)] text-[#8E95AD]'
                  }`}
                >
                  {t.priority[pr]}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* DEADLINE & NOTES */}
        <section className="space-y-1.5">
          <h2 className="text-[12px] font-semibold uppercase tracking-wide text-[#8E95AD] px-1">
            {isFa ? 'ددلاین و یادداشت تدوین' : 'DEADLINE & NOTES'}
          </h2>
          <div className="rounded-2xl cf-glass divide-y divide-[var(--cf-border)] overflow-hidden">
            <div className="flex flex-col gap-1 px-4 py-3">
              <span className="text-[11.5px] font-medium text-[#8E95AD]">
                {isFa ? 'تاریخ ددلاین' : 'Hard Lock Date'}
              </span>
              <LocalizedDateInput
                value={deadline}
                onChange={setDeadline}
                ariaLabel={isFa ? 'تاریخ ددلاین' : 'Hard Lock Date'}
              />
            </div>
            <label className="flex flex-col gap-0.5 px-4 py-3">
              <span className="text-[11.5px] font-medium text-[#8E95AD]">
                {isFa ? 'توضیحات و بریف تدوین' : 'Edit Notes & Brief'}
              </span>
              <textarea
                rows={3}
                value={briefSummary}
                onChange={(e) => setBriefSummary(e.target.value)}
                placeholder={
                  isFa
                    ? 'جزئیات تدوین، رفرنس رنگ یا نکات مشتری...'
                    : 'Trim intro 4 frames, apply LUT, export clean + captioned...'
                }
                className="bg-transparent border-0 p-0 text-[13.5px] text-[#F4F5F8] placeholder-[#646C85] focus:outline-none resize-none"
              />
            </label>
          </div>
        </section>

        <button
          type="submit"
          disabled={submitting || !title.trim() || !clientName.trim()}
          className="w-full rounded-2xl bg-[#6366F1] hover:bg-[#4F46E5] disabled:opacity-50 min-h-[48px] text-[14.5px] font-semibold text-white shadow-sm transition-colors cursor-pointer"
        >
          {submitting
            ? isFa
              ? 'در حال ثبت...'
              : 'Saving...'
            : isFa
              ? 'ثبت و برنامه‌ریزی پروژه'
              : 'Schedule Project'}
        </button>
      </form>

      {/* Active Projects Quick List */}
      {projects.length > 0 && (
        <section className="space-y-2 pt-2">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-[12px] font-semibold uppercase tracking-wide text-[#8E95AD] flex items-center gap-1.5">
              <FolderKanban className="h-3.5 w-3.5" />
              <span>{isFa ? 'پروژه‌های ثبت‌شده' : 'ALL PROJECTS'}</span>
            </h2>
          </div>
          <div className="rounded-2xl cf-glass divide-y divide-[var(--cf-border)] overflow-hidden">
            {projects.map((p) => (
              <Link
                key={p.id}
                to={`/projects/${p.id}`}
                className="px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[var(--cf-surface-high)] transition-colors min-h-[56px]"
              >
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-[#F4F5F8] truncate">{p.title}</p>
                  <p className="text-[12px] text-[#8E95AD] truncate">
                    {p.clientName} • {formatLocalizedShortDate(p.deadline, lang)}
                  </p>
                </div>
                <ExternalLink className="h-4 w-4 text-[#818CF8] shrink-0" />
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
