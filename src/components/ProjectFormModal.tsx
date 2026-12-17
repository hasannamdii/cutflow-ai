import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { LocalizedDateInput } from './LocalizedDateInput';
import { useLanguage } from '../lib/i18n';
import {
  ASPECT_RATIOS,
  formatDateInputValue,
  PRIORITY_ORDER,
  STATUS_ORDER,
  VIDEO_TYPES,
  type AspectRatio,
  type ProjectDTO,
  type ProjectPriority,
  type ProjectStatus,
  type VideoType,
} from '../types';

interface ProjectFormModalProps {
  open: boolean;
  initialProject?: ProjectDTO | null;
  onClose: () => void;
  onSubmit: (values: {
    title: string;
    clientName: string;
    clientContact: string;
    status: ProjectStatus;
    priority: ProjectPriority;
    deadline: string;
    videoType: VideoType;
    aspectRatio: AspectRatio;
    rawFootageLink: string;
    briefSummary: string;
    revisionNotes: string;
  }) => Promise<void>;
}

function defaultDeadlineValue(): string {
  const d = new Date();
  d.setDate(d.getDate() + 4);
  return formatDateInputValue(d.toISOString());
}

export function ProjectFormModal({
  open,
  initialProject,
  onClose,
  onSubmit,
}: ProjectFormModalProps) {
  const { t } = useLanguage();
  const [title, setTitle] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientContact, setClientContact] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('NEW_REQUEST');
  const [priority, setPriority] = useState<ProjectPriority>('MEDIUM');
  const [deadline, setDeadline] = useState(defaultDeadlineValue());
  const [videoType, setVideoType] = useState<VideoType>('REELS');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('9:16');
  const [rawFootageLink, setRawFootageLink] = useState('');
  const [briefSummary, setBriefSummary] = useState('');
  const [revisionNotes, setRevisionNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initialProject) {
      setTitle(initialProject.title);
      setClientName(initialProject.clientName);
      setClientContact(initialProject.clientContact);
      setStatus(initialProject.status);
      setPriority(initialProject.priority);
      setDeadline(formatDateInputValue(initialProject.deadline));
      setVideoType(initialProject.videoType);
      setAspectRatio(initialProject.aspectRatio);
      setRawFootageLink(initialProject.rawFootageLink);
      setBriefSummary(initialProject.briefSummary);
      setRevisionNotes(initialProject.revisionNotes);
    } else {
      setTitle('');
      setClientName('');
      setClientContact('');
      setStatus('NEW_REQUEST');
      setPriority('MEDIUM');
      setDeadline(defaultDeadlineValue());
      setVideoType('REELS');
      setAspectRatio('9:16');
      setRawFootageLink('');
      setBriefSummary('');
      setRevisionNotes('');
    }
    setError('');
  }, [open, initialProject]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!title.trim() || !clientName.trim() || !deadline) {
      setError(t.projectModal.errRequired);
      return;
    }
    if (rawFootageLink.trim() && /^(javascript|data|vbscript):/i.test(rawFootageLink.trim())) {
      setError(t.projectModal.errUrl);
      return;
    }

    setSaving(true);
    try {
      await onSubmit({
        title: title.trim(),
        clientName: clientName.trim(),
        clientContact: clientContact.trim(),
        status,
        priority,
        deadline,
        videoType,
        aspectRatio,
        rawFootageLink: rawFootageLink.trim(),
        briefSummary: briefSummary.trim(),
        revisionNotes: revisionNotes.trim(),
      });
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-[#23283B] bg-[#0D0F17] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#23283B] px-6 py-4">
          <div>
            <h2
              id="project-modal-title"
              className="font-display text-[16px] font-semibold text-[#F4F5F8]"
            >
              {initialProject ? t.projectModal.editTitle : t.projectModal.newTitle}
            </h2>
            <p className="text-[12.5px] text-[#8E95AD] mt-0.5">
              {initialProject
                ? t.projectModal.updatingCode(initialProject.trackingCode)
                : t.projectModal.newSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.projectModal.cancel}
            className="rounded-md p-1.5 text-[#8E95AD] hover:bg-[#181C2B] hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="rounded-md border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-[13px] text-rose-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-[12.5px] font-medium text-[#C5CBDC] mb-1.5">
                {t.projectModal.projectTitle}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t.projectModal.titlePlaceholder}
                required
                className="w-full rounded-md border border-[#23283B] bg-[#121520] px-3 py-2 text-[13.5px] text-[#F4F5F8] placeholder-[#646C85] focus:border-[#6366F1] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[12.5px] font-medium text-[#C5CBDC] mb-1.5">
                {t.projectModal.clientName}
              </label>
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder={t.projectModal.clientPlaceholder}
                required
                className="w-full rounded-md border border-[#23283B] bg-[#121520] px-3 py-2 text-[13.5px] text-[#F4F5F8] placeholder-[#646C85] focus:border-[#6366F1] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[12.5px] font-medium text-[#C5CBDC] mb-1.5">
                {t.projectModal.clientContact}
              </label>
              <input
                type="text"
                value={clientContact}
                onChange={(e) => setClientContact(e.target.value)}
                placeholder={t.projectModal.contactPlaceholder}
                className="w-full rounded-md border border-[#23283B] bg-[#121520] px-3 py-2 text-[13.5px] text-[#F4F5F8] placeholder-[#646C85] focus:border-[#6366F1] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[12.5px] font-medium text-[#C5CBDC] mb-1.5">
                {t.projectModal.status}
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                className="w-full rounded-md border border-[#23283B] bg-[#121520] px-3 py-2 text-[13.5px] text-[#F4F5F8] focus:border-[#6366F1] focus:outline-none"
              >
                {STATUS_ORDER.map((s) => (
                  <option key={s} value={s}>
                    {t.status[s]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[12.5px] font-medium text-[#C5CBDC] mb-1.5">
                {t.projectModal.priority}
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as ProjectPriority)}
                className="w-full rounded-md border border-[#23283B] bg-[#121520] px-3 py-2 text-[13.5px] text-[#F4F5F8] focus:border-[#6366F1] focus:outline-none"
              >
                {PRIORITY_ORDER.map((p) => (
                  <option key={p} value={p}>
                    {t.priority[p]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[12.5px] font-medium text-[#C5CBDC] mb-1.5">
                {t.projectModal.deadline}
              </label>
              <div className="rounded-md border border-[#23283B] bg-[#121520] px-3 py-2">
                <LocalizedDateInput
                  value={deadline}
                  onChange={setDeadline}
                  ariaLabel={t.projectModal.deadline}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[12.5px] font-medium text-[#C5CBDC] mb-1.5">
                  {t.projectModal.videoType}
                </label>
                <select
                  value={videoType}
                  onChange={(e) => setVideoType(e.target.value as VideoType)}
                  className="w-full rounded-md border border-[#23283B] bg-[#121520] px-2.5 py-2 text-[13.5px] text-[#F4F5F8] focus:border-[#6366F1] focus:outline-none"
                >
                  {VIDEO_TYPES.map((vt) => (
                    <option key={vt} value={vt}>
                      {t.videoType[vt]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[12.5px] font-medium text-[#C5CBDC] mb-1.5">
                  {t.projectModal.aspectRatio}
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
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[12.5px] font-medium text-[#C5CBDC] mb-1.5">
                {t.projectModal.rawFootage}
              </label>
              <input
                type="text"
                dir="ltr"
                value={rawFootageLink}
                onChange={(e) => setRawFootageLink(e.target.value)}
                placeholder="https://drive.google.com/drive/folders/..."
                className="w-full rounded-md border border-[#23283B] bg-[#121520] px-3 py-2 text-[13.5px] text-[#F4F5F8] placeholder-[#646C85] focus:border-[#6366F1] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[12.5px] font-medium text-[#C5CBDC] mb-1.5">
                {t.projectModal.briefLabel}
              </label>
              <textarea
                rows={4}
                value={briefSummary}
                onChange={(e) => setBriefSummary(e.target.value)}
                placeholder={t.projectModal.briefPlaceholder}
                className="w-full rounded-md border border-[#23283B] bg-[#121520] px-3 py-2 text-[13.5px] leading-relaxed text-[#F4F5F8] placeholder-[#646C85] focus:border-[#6366F1] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[12.5px] font-medium text-[#C5CBDC] mb-1.5">
                {t.projectModal.notesLabel}
              </label>
              <textarea
                rows={2}
                value={revisionNotes}
                onChange={(e) => setRevisionNotes(e.target.value)}
                placeholder={t.projectModal.notesPlaceholder}
                className="w-full rounded-md border border-[#23283B] bg-[#121520] px-3 py-2 text-[13.5px] leading-relaxed text-[#F4F5F8] placeholder-[#646C85] focus:border-[#6366F1] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#23283B]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-[#23283B] bg-[#121520] hover:bg-[#181C2B] px-4 py-2 text-[13px] font-medium text-[#C5CBDC] transition-colors cursor-pointer"
            >
              {t.projectModal.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-[#6366F1] hover:bg-[#4F46E5] disabled:opacity-50 px-4 py-2 text-[13px] font-medium text-white transition-colors cursor-pointer"
            >
              {saving
                ? t.projectModal.saving
                : initialProject
                  ? t.projectModal.saveChanges
                  : t.projectModal.createProject}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
