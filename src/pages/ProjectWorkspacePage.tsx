import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckSquare,
  ExternalLink,
  Film,
  FileText,
  Link2,
  ListChecks,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { EditorToolkitCard } from '../components/EditorToolkitCard';
import { api } from '../lib/api';
import { useLanguage } from '../lib/i18n';
import { formatLocalizedFullDate, formatLocalizedShortDate, toLocalizedDigits } from '../lib/jalali';
import {
  daysUntilDeadline,
  isSafeHttpUrl,
  PRIORITY_ORDER,
  STATUS_ORDER,
  type ProjectDTO,
  type ProjectPriority,
  type ProjectStatus,
} from '../types';
import { useToast } from '../components/ToastProvider';

type WorkspaceTab = 'overview' | 'references' | 'revisions';

interface ProjectWorkspacePageProps {
  refreshKey?: number;
  onProjectMutated: () => Promise<void>;
  onOpenEditModal: (project: ProjectDTO) => void;
  onDeleteProject?: (project: ProjectDTO) => Promise<void>;
}

export function ProjectWorkspacePage({
  refreshKey = 0,
  onProjectMutated,
  onOpenEditModal,
  onDeleteProject,
}: ProjectWorkspacePageProps) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { lang, isRtl, t } = useLanguage();
  const { notify } = useToast();

  const [project, setProject] = useState<ProjectDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');

  // Overview inline editor state
  const [briefDraft, setBriefDraft] = useState('');
  const [notesDraft, setNotesDraft] = useState('');
  const [savingBrief, setSavingBrief] = useState(false);

  // Footage form state
  const [footageLabel, setFootageLabel] = useState('');
  const [footageUrl, setFootageUrl] = useState('');
  const [addingFootage, setAddingFootage] = useState(false);

  // Manual reference form state
  const [refTitle, setRefTitle] = useState('');
  const [refUrl, setRefUrl] = useState('');
  const [refCreator, setRefCreator] = useState('');
  const [refNotes, setRefNotes] = useState('');
  const [addingRef, setAddingRef] = useState(false);

  // Revision form state
  const [newRevText, setNewRevText] = useState('');
  const [newRevCategory, setNewRevCategory] = useState<'CLIENT_NOTE' | 'INTERNAL'>('CLIENT_NOTE');
  const [addingRev, setAddingRev] = useState(false);
  const [confirmDeleteProject, setConfirmDeleteProject] = useState(false);

  const loadProject = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setNotFound(false);
    try {
      const data = await api.getProject(id);
      setProject(data);
      setBriefDraft(data.briefSummary);
      setNotesDraft(data.revisionNotes);
    } catch {
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadProject();
  }, [loadProject]);

  useEffect(() => {
    if (refreshKey > 0) {
      void loadProject();
    }
  }, [refreshKey, loadProject]);

  const handleStatusChange = async (status: ProjectStatus) => {
    if (!project) return;
    try {
      const updated = await api.updateProject(project.id, { status });
      setProject(updated);
      await onProjectMutated();
      notify(t.toasts.statusSaved);
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handlePriorityChange = async (priority: ProjectPriority) => {
    if (!project) return;
    try {
      const updated = await api.updateProject(project.id, { priority });
      setProject(updated);
      await onProjectMutated();
      notify(t.toasts.updatedProject(project.title));
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleSaveBriefNotes = async () => {
    if (!project) return;
    setSavingBrief(true);
    try {
      const updated = await api.updateProject(project.id, {
        briefSummary: briefDraft,
        revisionNotes: notesDraft,
      });
      setProject(updated);
      await onProjectMutated();
      notify(t.toasts.briefSaved);
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setSavingBrief(false);
    }
  };

  const handleDeleteProject = async () => {
    if (!project) return;
    try {
      if (onDeleteProject) {
        await onDeleteProject(project);
      } else {
        await api.deleteProject(project.id);
        await onProjectMutated();
        notify(t.toasts.projectDeleted);
      }
      navigate('/');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleAddFootage = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = footageUrl.trim();
    if (!project || !footageLabel.trim() || !cleaned || /^(javascript|data|vbscript):/i.test(cleaned)) {
      notify(t.projectModal.errUrl, 'error');
      return;
    }
    setAddingFootage(true);
    try {
      const created = await api.addFootageLink(project.id, {
        label: footageLabel.trim(),
        url: footageUrl.trim(),
      });
      setProject((prev) =>
        prev ? { ...prev, footageLinks: [...prev.footageLinks, created] } : prev
      );
      setFootageLabel('');
      setFootageUrl('');
      await onProjectMutated();
      notify(t.toasts.footageAdded);
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setAddingFootage(false);
    }
  };

  const handleDeleteFootage = async (footageId: string) => {
    if (!project) return;
    try {
      await api.deleteFootageLink(project.id, footageId);
      setProject((prev) =>
        prev
          ? { ...prev, footageLinks: prev.footageLinks.filter((f) => f.id !== footageId) }
          : prev
      );
      notify(t.toasts.footageRemoved);
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleAddManualReference = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || !refTitle.trim() || !isSafeHttpUrl(refUrl)) {
      notify(t.projectModal.errUrl, 'error');
      return;
    }
    setAddingRef(true);
    try {
      const created = await api.addReference(project.id, {
        title: refTitle.trim(),
        url: refUrl.trim(),
        creator: refCreator.trim(),
        styleNotes: refNotes.trim(),
        source: 'MANUAL',
      });
      setProject((prev) =>
        prev ? { ...prev, references: [created, ...prev.references] } : prev
      );
      setRefTitle('');
      setRefUrl('');
      setRefCreator('');
      setRefNotes('');
      await onProjectMutated();
      notify(t.toasts.refSaved);
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setAddingRef(false);
    }
  };

  const handleDeleteReference = async (refId: string) => {
    if (!project) return;
    try {
      await api.deleteReference(project.id, refId);
      setProject((prev) =>
        prev ? { ...prev, references: prev.references.filter((r) => r.id !== refId) } : prev
      );
      await onProjectMutated();
      notify(t.toasts.refRemoved);
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleAddRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || !newRevText.trim()) return;
    setAddingRev(true);
    try {
      const created = await api.addRevision(project.id, {
        text: newRevText.trim(),
        category: newRevCategory,
      });
      setProject((prev) =>
        prev ? { ...prev, revisions: [...prev.revisions, created] } : prev
      );
      setNewRevText('');
      await onProjectMutated();
      notify(t.toasts.revAdded);
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setAddingRev(false);
    }
  };

  const handleToggleRevision = async (revId: string, nextCompleted: boolean) => {
    if (!project) return;
    try {
      const updated = await api.toggleRevision(project.id, revId, nextCompleted);
      setProject((prev) =>
        prev
          ? {
              ...prev,
              revisions: prev.revisions.map((r) => (r.id === revId ? updated : r)),
            }
          : prev
      );
      await onProjectMutated();
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleDeleteRevision = async (revId: string) => {
    if (!project) return;
    try {
      await api.deleteRevision(project.id, revId);
      setProject((prev) =>
        prev ? { ...prev, revisions: prev.revisions.filter((r) => r.id !== revId) } : prev
      );
      await onProjectMutated();
      notify(t.toasts.revDeleted);
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const BackIcon = isRtl ? ArrowRight : ArrowLeft;

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-64 rounded bg-[#121520] animate-pulse" />
        <div className="h-44 rounded-lg bg-[#121520] animate-pulse" />
      </div>
    );
  }

  if (notFound || !project) {
    return (
      <div className="rounded-lg border border-[#23283B] bg-[#121520] p-12 text-center">
        <h1 className="font-display text-[18px] font-semibold text-[#F4F5F8]">
          {t.workspace.notFoundTitle}
        </h1>
        <p className="mt-2 text-[13.5px] text-[#8E95AD]">{t.workspace.notFoundDesc}</p>
        <Link
          to="/"
          className="mt-5 inline-flex items-center gap-1.5 rounded-md bg-[#6366F1] hover:bg-[#4F46E5] px-4 py-2 text-[13px] font-medium text-white transition-colors"
        >
          <BackIcon className="h-3.5 w-3.5" />
          <span>{t.workspace.backToPipeline}</span>
        </Link>
      </div>
    );
  }

  const completedRevCount = (project.revisions ?? []).filter((r) => r?.completed).length;
  const daysLeft = daysUntilDeadline(project.deadline);

  return (
    <div className="space-y-6">
      {/* Project Header */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-5 border-b border-[#23283B]">
        <div className="space-y-2 min-w-0">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-[12.5px] text-[#8E95AD] hover:text-white transition-colors"
          >
            <BackIcon className="h-3.5 w-3.5" />
            <span>{t.workspace.backToPipeline}</span>
          </Link>

          <h1 className="font-display text-[24px] font-semibold tracking-tight text-[#F4F5F8]">
            {project.title}
          </h1>

          <p className="text-[13px] text-[#8E95AD] flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-[#C5CBDC] font-medium">{project.clientName}</span>
            {project.clientContact && (
              <>
                <span className="text-[#49506B]">·</span>
                <span>{project.clientContact}</span>
              </>
            )}
            <span className="text-[#49506B]">·</span>
            <span>{t.videoType[project.videoType]}</span>
            <span className="text-[#49506B]">·</span>
            <span className="font-mono tabular-nums">{project.aspectRatio}</span>
            <span className="text-[#49506B]">·</span>
            <span className="font-mono tabular-nums">{project.trackingCode}</span>
            <span className="text-[#49506B]">·</span>
            <span
              className={`font-mono tabular-nums ${
                project.status === 'DELIVERED'
                  ? 'text-emerald-400'
                  : daysLeft < 0
                    ? 'text-rose-400'
                    : daysLeft <= 2
                      ? 'text-amber-400'
                      : 'text-[#C5CBDC]'
              }`}
            >
              {t.workspace.due} {formatLocalizedShortDate(project.deadline, lang)}
            </span>
          </p>
        </div>

        {/* Quick Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label={t.projectModal.status}
            value={project.status}
            onChange={(e) => void handleStatusChange(e.target.value as ProjectStatus)}
            className="rounded-md border border-[#23283B] bg-[#121520] px-3 py-2 text-[13px] font-medium text-[#F4F5F8] focus:border-[#6366F1] focus:outline-none cursor-pointer"
          >
            {STATUS_ORDER.map((s) => (
              <option key={s} value={s}>
                {t.status[s]}
              </option>
            ))}
          </select>

          <select
            aria-label={t.projectModal.priority}
            value={project.priority}
            onChange={(e) => void handlePriorityChange(e.target.value as ProjectPriority)}
            className="rounded-md border border-[#23283B] bg-[#121520] px-3 py-2 text-[13px] font-medium text-[#F4F5F8] focus:border-[#6366F1] focus:outline-none cursor-pointer"
          >
            {PRIORITY_ORDER.map((p) => (
              <option key={p} value={p}>
                {lang === 'fa'
                  ? `${t.workspace.prioritySuffix}: ${t.priority[p]}`
                  : `${t.priority[p]} ${t.workspace.prioritySuffix}`}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => onOpenEditModal(project)}
            className="rounded-md border border-[#23283B] bg-[#121520] hover:bg-[#181C2B] px-3.5 py-2 text-[13px] font-medium text-[#F4F5F8] transition-colors cursor-pointer whitespace-nowrap"
          >
            {t.workspace.editDetails}
          </button>

          {confirmDeleteProject ? (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleDeleteProject()}
                className="rounded-md bg-rose-500/20 border border-rose-500/40 px-3 py-2 text-[12.5px] font-semibold text-rose-300 cursor-pointer"
              >
                {lang === 'fa' ? 'تأیید حذف' : 'Confirm Delete'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteProject(false)}
                className="rounded-md border border-[#23283B] bg-[#121520] px-2.5 py-2 text-[12.5px] text-[#8E95AD] cursor-pointer"
              >
                {lang === 'fa' ? 'لغو' : 'Cancel'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDeleteProject(true)}
              title={t.dashboard.delete}
              className="rounded-md border border-[#23283B] bg-[#121520] hover:bg-rose-500/15 hover:border-rose-500/40 hover:text-rose-300 p-2 text-[#8E95AD] transition-colors cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Workspace Tabs */}
      <div className="flex items-center gap-1 border-b border-[#23283B] overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-[13.5px] font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'overview'
              ? 'border-[#6366F1] text-white'
              : 'border-transparent text-[#8E95AD] hover:text-[#F4F5F8]'
          }`}
        >
          <FileText className="h-4 w-4" />
          <span>{t.workspace.tabs.overview}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('references')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-[13.5px] font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'references'
              ? 'border-[#6366F1] text-white'
              : 'border-transparent text-[#8E95AD] hover:text-[#F4F5F8]'
          }`}
        >
          <Link2 className="h-4 w-4" />
          <span>{t.workspace.tabs.references}</span>
          <span className="font-mono text-[11.5px] text-[#6B728E] tabular-nums">
            {toLocalizedDigits(project.references.length, lang)}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('revisions')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-[13.5px] font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'revisions'
              ? 'border-[#6366F1] text-white'
              : 'border-transparent text-[#8E95AD] hover:text-[#F4F5F8]'
          }`}
        >
          <ListChecks className="h-4 w-4" />
          <span>{t.workspace.tabs.revisions}</span>
          <span className="font-mono text-[11.5px] text-[#6B728E] tabular-nums">
            {toLocalizedDigits(`${completedRevCount}/${project.revisions.length}`, lang)}
          </span>
        </button>
      </div>

      {/* TAB 1: OVERVIEW & BRIEF */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-5">
            <div className="rounded-lg border border-[#23283B] bg-[#121520] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-[15px] font-semibold text-[#F4F5F8]">
                  {t.workspace.briefHeading}
                </h2>
                <button
                  type="button"
                  onClick={() => void handleSaveBriefNotes()}
                  disabled={savingBrief}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#6366F1] hover:bg-[#4F46E5] disabled:opacity-50 px-3 py-1.5 text-[12.5px] font-medium text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{savingBrief ? t.workspace.saving : t.workspace.saveNotes}</span>
                </button>
              </div>

              <textarea
                rows={8}
                value={briefDraft}
                onChange={(e) => setBriefDraft(e.target.value)}
                placeholder={t.workspace.briefPlaceholder}
                className="w-full rounded-md border border-[#23283B] bg-[#0D0F17] px-3.5 py-3 text-[13.5px] leading-relaxed text-[#F4F5F8] placeholder-[#646C85] focus:border-[#6366F1] focus:outline-none"
              />

              <div>
                <label className="block text-[12.5px] font-medium text-[#C5CBDC] mb-1.5">
                  {t.workspace.notesLabel}
                </label>
                <textarea
                  rows={4}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder={t.workspace.notesPlaceholder}
                  className="w-full rounded-md border border-[#23283B] bg-[#0D0F17] px-3.5 py-3 text-[13.5px] leading-relaxed text-[#F4F5F8] placeholder-[#646C85] focus:border-[#6366F1] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-lg border border-[#23283B] bg-[#121520] p-5">
              <h2 className="font-display text-[15px] font-semibold text-[#F4F5F8] mb-3">
                {t.workspace.specsHeading}
              </h2>
              <dl className="divide-y divide-[#23283B] text-[13px]">
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#8E95AD]">{t.workspace.targetDeadline}</dt>
                  <dd className="font-mono text-[#F4F5F8] tabular-nums">
                    {formatLocalizedFullDate(project.deadline, lang)}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#8E95AD]">{t.workspace.format}</dt>
                  <dd className="text-[#F4F5F8]">
                    {t.videoType[project.videoType]} ({project.aspectRatio})
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#8E95AD]">{t.workspace.trackingCode}</dt>
                  <dd className="font-mono text-indigo-300 tabular-nums">{project.trackingCode}</dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#8E95AD]">{t.workspace.openRevisions}</dt>
                  <dd className="font-mono text-[#F4F5F8] tabular-nums">
                    {toLocalizedDigits(
                      t.workspace.remaining(project.revisions.length - completedRevCount),
                      lang
                    )}
                  </dd>
                </div>
              </dl>
            </div>

            <EditorToolkitCard
              key={project.id}
              projectId={project.id}
              projectTitle={project.title}
              trackingCode={project.trackingCode}
              revisionNotes={project.revisionNotes}
              revisions={project.revisions}
            />

            <div className="rounded-lg border border-[#23283B] bg-[#121520] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-[15px] font-semibold text-[#F4F5F8]">
                  {t.workspace.footageHeading}
                </h2>
                <span className="font-mono text-[12px] text-[#6B728E] tabular-nums">
                  {toLocalizedDigits(project.footageLinks.length, lang)}
                </span>
              </div>

              {project.footageLinks.length === 0 ? (
                <p className="text-[13px] text-[#8E95AD]">{t.workspace.noFootage}</p>
              ) : (
                <ul className="space-y-2">
                  {project.footageLinks.map((f) => (
                    <li
                      key={f.id}
                      className="flex items-center justify-between gap-3 rounded-md border border-[#23283B] bg-[#0D0F17] px-3.5 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <Film className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
                          <span className="text-[13px] font-medium text-[#F4F5F8] truncate">
                            {f.label}
                          </span>
                        </div>
                        {isSafeHttpUrl(f.url) ? (
                          <a
                            href={f.url}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-0.5 inline-flex items-center gap-1 text-[12px] text-[#818CF8] hover:text-indigo-300 truncate max-w-full"
                          >
                            <span className="truncate">{f.url}</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard?.writeText(f.url);
                              notify(lang === 'fa' ? 'مسیر فایل کپی شد.' : 'Path copied.');
                            }}
                            className="mt-0.5 inline-flex items-center gap-1 font-mono text-[11.5px] text-[#8E95AD] hover:text-[#F4F5F8] truncate max-w-full cursor-pointer"
                            title={f.url}
                          >
                            <span className="truncate">{f.url}</span>
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteFootage(f.id)}
                        aria-label={f.label}
                        className="rounded p-1.5 text-[#6B728E] hover:bg-rose-500/15 hover:text-rose-400 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <form onSubmit={handleAddFootage} className="pt-3 border-t border-[#23283B] space-y-2.5">
                <input
                  type="text"
                  value={footageLabel}
                  onChange={(e) => setFootageLabel(e.target.value)}
                  placeholder={t.workspace.footageLabelPlaceholder}
                  className="w-full rounded-md border border-[#23283B] bg-[#0D0F17] px-3 py-2 text-[13px] text-[#F4F5F8] placeholder-[#646C85] focus:border-[#6366F1] focus:outline-none"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    value={footageUrl}
                    onChange={(e) => setFootageUrl(e.target.value)}
                    placeholder="https://drive.google.com/..."
                    className="flex-1 min-w-0 rounded-md border border-[#23283B] bg-[#0D0F17] px-3 py-2 text-[13px] text-[#F4F5F8] placeholder-[#646C85] focus:border-[#6366F1] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={addingFootage}
                    className="inline-flex items-center gap-1 rounded-md border border-[#23283B] bg-[#181C2B] hover:bg-[#23283B] px-3.5 py-2 text-[12.5px] font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{t.workspace.addLink}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: REFERENCES HUB */}
      {activeTab === 'references' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-3">
            {project.references.length === 0 ? (
              <div className="rounded-lg border border-[#23283B] bg-[#121520] p-10 text-center">
                <p className="font-display text-[15px] font-semibold text-[#F4F5F8]">
                  {t.workspace.noRefsTitle}
                </p>
                <p className="mt-1.5 text-[13px] text-[#8E95AD] max-w-md mx-auto">
                  {t.workspace.noRefsDesc}
                </p>
              </div>
            ) : (
              project.references.map((ref) => (
                <article
                  key={ref.id}
                  className="rounded-lg border border-[#23283B] bg-[#121520] p-4 flex items-start justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <h3 className="font-display text-[14.5px] font-semibold text-[#F4F5F8]">
                        {ref.title}
                      </h3>
                      {ref.creator && (
                        <>
                          <span className="text-[#49506B]">·</span>
                          <span className="text-[12.5px] text-[#8E95AD]">{ref.creator}</span>
                        </>
                      )}
                      <span className="text-[#49506B]">·</span>
                      <span className="text-[12px] text-indigo-300">
                        {ref.source === 'AI_RESEARCH' ? t.workspace.savedFromAi : t.workspace.manual}
                      </span>
                    </div>

                    {ref.styleNotes && (
                      <p className="text-[13px] leading-relaxed text-[#C5CBDC]">{ref.styleNotes}</p>
                    )}

                    {isSafeHttpUrl(ref.url) && (
                      <a
                        href={ref.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[12.5px] text-[#818CF8] hover:text-indigo-300 break-all"
                      >
                        <span>{ref.url}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleDeleteReference(ref.id)}
                    aria-label={ref.title}
                    className="rounded p-1.5 text-[#6B728E] hover:bg-rose-500/15 hover:text-rose-400 transition-colors shrink-0 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </article>
              ))
            )}
          </div>

          <form
            onSubmit={handleAddManualReference}
            className="lg:col-span-4 rounded-lg border border-[#23283B] bg-[#121520] p-5 space-y-3.5"
          >
            <h2 className="font-display text-[15px] font-semibold text-[#F4F5F8]">
              {t.workspace.addRefHeading}
            </h2>
            <div>
              <label className="block text-[12px] text-[#8E95AD] mb-1">
                {t.workspace.refTitleLabel}
              </label>
              <input
                type="text"
                value={refTitle}
                onChange={(e) => setRefTitle(e.target.value)}
                placeholder={t.workspace.refTitlePlaceholder}
                required
                className="w-full rounded-md border border-[#23283B] bg-[#0D0F17] px-3 py-2 text-[13px] text-[#F4F5F8] placeholder-[#646C85] focus:border-[#6366F1] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[12px] text-[#8E95AD] mb-1">
                {t.workspace.refUrlLabel}
              </label>
              <input
                type="url"
                dir="ltr"
                value={refUrl}
                onChange={(e) => setRefUrl(e.target.value)}
                placeholder="https://youtube.com/..."
                required
                className="w-full rounded-md border border-[#23283B] bg-[#0D0F17] px-3 py-2 text-[13px] text-[#F4F5F8] placeholder-[#646C85] focus:border-[#6366F1] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[12px] text-[#8E95AD] mb-1">
                {t.workspace.refCreatorLabel}
              </label>
              <input
                type="text"
                value={refCreator}
                onChange={(e) => setRefCreator(e.target.value)}
                placeholder={t.workspace.refCreatorPlaceholder}
                className="w-full rounded-md border border-[#23283B] bg-[#0D0F17] px-3 py-2 text-[13px] text-[#F4F5F8] placeholder-[#646C85] focus:border-[#6366F1] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[12px] text-[#8E95AD] mb-1">
                {t.workspace.refNotesLabel}
              </label>
              <textarea
                rows={3}
                value={refNotes}
                onChange={(e) => setRefNotes(e.target.value)}
                placeholder={t.workspace.refNotesPlaceholder}
                className="w-full rounded-md border border-[#23283B] bg-[#0D0F17] px-3 py-2 text-[13px] text-[#F4F5F8] placeholder-[#646C85] focus:border-[#6366F1] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={addingRef}
              className="w-full rounded-md bg-[#6366F1] hover:bg-[#4F46E5] disabled:opacity-50 px-4 py-2 text-[13px] font-medium text-white transition-colors cursor-pointer"
            >
              {addingRef ? t.workspace.saving : t.workspace.saveRef}
            </button>
          </form>
        </div>
      )}

      {/* TAB 3: REVISION CHECKLIST */}
      {activeTab === 'revisions' && (
        <div className="max-w-3xl space-y-5">
          <form
            onSubmit={handleAddRevision}
            className="rounded-lg border border-[#23283B] bg-[#121520] p-4 flex flex-col sm:flex-row gap-2.5"
          >
            <input
              type="text"
              value={newRevText}
              onChange={(e) => setNewRevText(e.target.value)}
              placeholder={t.workspace.revPlaceholder}
              className="flex-1 min-w-0 rounded-md border border-[#23283B] bg-[#0D0F17] px-3.5 py-2 text-[13.5px] text-[#F4F5F8] placeholder-[#646C85] focus:border-[#6366F1] focus:outline-none"
            />
            <select
              aria-label={t.workspace.revHeading}
              value={newRevCategory}
              onChange={(e) => setNewRevCategory(e.target.value as 'CLIENT_NOTE' | 'INTERNAL')}
              className="rounded-md border border-[#23283B] bg-[#0D0F17] px-3 py-2 text-[12.5px] text-[#C5CBDC] focus:border-[#6366F1] focus:outline-none"
            >
              <option value="CLIENT_NOTE">{t.workspace.clientNote}</option>
              <option value="INTERNAL">{t.workspace.internalCut}</option>
            </select>
            <button
              type="submit"
              disabled={addingRev || !newRevText.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#6366F1] hover:bg-[#4F46E5] disabled:opacity-50 px-4 py-2 text-[13px] font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t.workspace.addItem}</span>
            </button>
          </form>

          <div className="flex items-center justify-between text-[12.5px] text-[#8E95AD] px-1">
            <span>{t.workspace.revHeading}</span>
            <span className="font-mono tabular-nums">
              {toLocalizedDigits(
                t.workspace.revProgress(completedRevCount, project.revisions.length),
                lang
              )}
            </span>
          </div>

          {project.revisions.length === 0 ? (
            <div className="rounded-lg border border-[#23283B] bg-[#121520] p-10 text-center">
              <p className="text-[14px] font-medium text-[#F4F5F8]">{t.workspace.noRevTitle}</p>
              <p className="mt-1 text-[13px] text-[#8E95AD]">{t.workspace.noRevDesc}</p>
            </div>
          ) : (
            <ul className="rounded-lg border border-[#23283B] bg-[#121520] divide-y divide-[#23283B]">
              {project.revisions.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-4 px-4 py-3.5 hover:bg-[#181C2B]/50 transition-colors"
                >
                  <label className="flex items-start gap-3 flex-1 min-w-0 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={item.completed}
                      onChange={(e) => void handleToggleRevision(item.id, e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-[#363E5B] bg-[#0D0F17] accent-[#6366F1] cursor-pointer"
                    />
                    <div className="min-w-0">
                      <p
                        className={`text-[13.5px] leading-snug ${
                          item.completed ? 'line-through text-[#6B728E]' : 'text-[#F4F5F8]'
                        }`}
                      >
                        {item.text}
                      </p>
                      <p className="mt-1 text-[11.5px] text-[#6B728E]">
                        {item.category === 'AI_HOOK'
                          ? t.workspace.exportedAiHook
                          : item.category === 'INTERNAL'
                            ? t.workspace.internalCheckpoint
                            : t.workspace.clientRevisionNote}
                      </p>
                    </div>
                  </label>

                  <button
                    type="button"
                    onClick={() => void handleDeleteRevision(item.id)}
                    aria-label={item.text}
                    className="rounded p-1.5 text-[#6B728E] hover:bg-rose-500/15 hover:text-rose-400 transition-colors shrink-0 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
