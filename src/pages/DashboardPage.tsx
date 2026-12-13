import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Columns3,
  Edit3,
  ExternalLink,
  List,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useLanguage } from '../lib/i18n';
import { formatLocalizedShortDate, toLocalizedDigits } from '../lib/jalali';
import {
  computeConflictWindows,
  daysUntilDeadline,
  isSafeHttpUrl,
  PRIORITY_ORDER,
  PROJECT_PRIORITY_META,
  PROJECT_STATUS_META,
  STATUS_ORDER,
  VIDEO_TYPES,
  type ProjectDTO,
  type ProjectPriority,
  type ProjectStatus,
  type VideoType,
} from '../types';

interface DashboardPageProps {
  projects: ProjectDTO[];
  loading: boolean;
  onStatusChange: (projectId: string, newStatus: ProjectStatus) => Promise<void>;
  onEditProject: (project: ProjectDTO) => void;
  onDeleteProject: (project: ProjectDTO) => Promise<void>;
  onOpenMagicIntake: () => void;
  onOpenNewProject: () => void;
}

export function DashboardPage({
  projects,
  loading,
  onStatusChange,
  onEditProject,
  onDeleteProject,
  onOpenMagicIntake,
  onOpenNewProject,
}: DashboardPageProps) {
  const { lang, t } = useLanguage();
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | VideoType>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | ProjectPriority>('ALL');
  const [mobileStatusTab, setMobileStatusTab] = useState<'ALL' | ProjectStatus>('ALL');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverStatus, setDragOverStatus] = useState<ProjectStatus | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const metrics = useMemo(() => {
    const active = projects.filter((p) => p.status !== 'DELIVERED');
    const dueThisWeek = active.filter((p) => {
      const days = daysUntilDeadline(p.deadline);
      return days >= -1 && days <= 7;
    });
    const pendingRevisions = active.reduce(
      (sum, p) => sum + p.revisions.filter((r) => !r.completed).length,
      0
    );
    const conflicts = computeConflictWindows(projects, 2);

    let workloadKey: 'balanced' | 'tight' | 'overloaded' = 'balanced';
    if (conflicts.length > 0 || active.length >= 6) {
      workloadKey = 'overloaded';
    } else if (dueThisWeek.length >= 3 || active.length >= 4) {
      workloadKey = 'tight';
    }

    return {
      activeCount: active.length,
      dueThisWeekCount: dueThisWeek.length,
      pendingRevisions,
      workloadKey,
      conflictCount: conflicts.length,
    };
  }, [projects]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((p) => {
      if (typeFilter !== 'ALL' && p.videoType !== typeFilter) return false;
      if (priorityFilter !== 'ALL' && p.priority !== priorityFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.clientName.toLowerCase().includes(q) ||
        p.trackingCode.toLowerCase().includes(q) ||
        p.briefSummary.toLowerCase().includes(q)
      );
    });
  }, [projects, searchQuery, typeFilter, priorityFilter]);

  const handleDropOnColumn = async (targetStatus: ProjectStatus) => {
    setDragOverStatus(null);
    if (!draggingId) return;
    const dragged = projects.find((p) => p.id === draggingId);
    setDraggingId(null);
    if (!dragged || dragged.status === targetStatus) return;
    await onStatusChange(dragged.id, targetStatus);
  };

  const renderDeadlineText = (project: ProjectDTO) => {
    const days = daysUntilDeadline(project.deadline);
    const dateLabel = formatLocalizedShortDate(project.deadline, lang);
    if (project.status === 'DELIVERED') {
      return (
        <span className="font-mono text-[12px] text-emerald-400 tabular-nums">
          {dateLabel} · {t.dashboard.shipped}
        </span>
      );
    }
    if (days < 0) {
      return (
        <span className="font-mono text-[12px] text-rose-400 tabular-nums">
          {dateLabel} · {toLocalizedDigits(t.dashboard.overdue(Math.abs(days)), lang)}
        </span>
      );
    }
    if (days === 0) {
      return (
        <span className="font-mono text-[12px] text-rose-400 tabular-nums">
          {t.dashboard.today}
        </span>
      );
    }
    if (days <= 2) {
      return (
        <span className="font-mono text-[12px] text-amber-400 tabular-nums">
          {dateLabel} · {toLocalizedDigits(t.dashboard.daysLeft(days), lang)}
        </span>
      );
    }
    return (
      <span className="font-mono text-[12px] text-[#8E95AD] tabular-nums">
        {dateLabel} · {toLocalizedDigits(t.dashboard.daysLeft(days), lang)}
      </span>
    );
  };

  const deliveredCount = projects.filter((p) => p.status === 'DELIVERED').length;

  return (
    <div className="space-y-6">
      {/* Page Title & Quick Context */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[22px] font-semibold tracking-tight text-[#F4F5F8]">
            {t.dashboard.title}
          </h1>
          <p className="text-[13.5px] text-[#8E95AD] mt-1">{t.dashboard.subtitle}</p>
        </div>
        {metrics.conflictCount > 0 && (
          <Link
            to="/calendar"
            className="inline-flex items-center gap-2 rounded-md border border-amber-500/35 bg-amber-500/[0.08] hover:bg-amber-500/[0.14] px-3 py-1.5 text-[12.5px] font-medium text-amber-300 transition-colors whitespace-nowrap shrink-0"
          >
            <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            <span>{toLocalizedDigits(t.dashboard.crunchAlert(metrics.conflictCount), lang)}</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>

      {/* Top Metrics Strip */}
      <section
        aria-label={t.dashboard.title}
        className="grid grid-cols-2 lg:grid-cols-4 gap-px rounded-lg border border-[#23283B] bg-[#23283B] overflow-hidden"
      >
        <div className="bg-[#121520] px-4 sm:px-5 py-3.5 sm:py-4">
          <p className="text-[11.5px] sm:text-[12px] text-[#8E95AD]">{t.dashboard.activeProjects}</p>
          <p className="mt-1.5 font-mono text-[22px] sm:text-[24px] font-semibold text-[#F4F5F8] tabular-nums">
            {loading ? '—' : toLocalizedDigits(metrics.activeCount, lang)}
          </p>
          <p className="mt-1 text-[11.5px] sm:text-[12px] text-[#6B728E] tabular-nums">
            {toLocalizedDigits(t.dashboard.deliveredTotal(deliveredCount), lang)}
          </p>
        </div>

        <div className="bg-[#121520] px-4 sm:px-5 py-3.5 sm:py-4">
          <p className="text-[11.5px] sm:text-[12px] text-[#8E95AD]">{t.dashboard.deadlinesThisWeek}</p>
          <p className="mt-1.5 font-mono text-[22px] sm:text-[24px] font-semibold text-[#F4F5F8] tabular-nums">
            {loading ? '—' : toLocalizedDigits(metrics.dueThisWeekCount, lang)}
          </p>
          <p className="mt-1 text-[11.5px] sm:text-[12px] text-[#6B728E]">{t.dashboard.next7Days}</p>
        </div>

        <div className="bg-[#121520] px-4 sm:px-5 py-3.5 sm:py-4">
          <p className="text-[11.5px] sm:text-[12px] text-[#8E95AD]">{t.dashboard.pendingRevisions}</p>
          <p className="mt-1.5 font-mono text-[22px] sm:text-[24px] font-semibold text-[#F4F5F8] tabular-nums">
            {loading ? '—' : toLocalizedDigits(metrics.pendingRevisions, lang)}
          </p>
          <p className="mt-1 text-[11.5px] sm:text-[12px] text-[#6B728E]">{t.dashboard.openChecklistItems}</p>
        </div>

        <div className="bg-[#121520] px-4 sm:px-5 py-3.5 sm:py-4">
          <p className="text-[11.5px] sm:text-[12px] text-[#8E95AD]">{t.dashboard.workloadStatus}</p>
          <div className="mt-1.5 flex items-center gap-1.5 sm:gap-2">
            {metrics.workloadKey === 'overloaded' && (
              <AlertTriangle className="h-4 w-4 sm:h-5 sm:w-5 text-rose-400 shrink-0" />
            )}
            {metrics.workloadKey === 'tight' && (
              <AlertTriangle className="h-4 w-4 sm:h-5 sm:w-5 text-amber-400 shrink-0" />
            )}
            {metrics.workloadKey === 'balanced' && (
              <CheckCircle2 className="h-4 w-4 sm:h-5 sm:w-5 text-emerald-400 shrink-0" />
            )}
            <p
              className={`font-display text-[17px] sm:text-[20px] font-semibold ${
                metrics.workloadKey === 'overloaded'
                  ? 'text-rose-400'
                  : metrics.workloadKey === 'tight'
                    ? 'text-amber-400'
                    : 'text-emerald-400'
              }`}
            >
              {loading ? '—' : t.dashboard[metrics.workloadKey]}
            </p>
          </div>
          <p className="mt-1 text-[11.5px] sm:text-[12px] text-[#6B728E]">
            {metrics.conflictCount > 0 ? t.dashboard.exceedsLimit : t.dashboard.withinLimit}
          </p>
        </div>
      </section>

      {/* Pipeline Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center rounded-md border border-[#23283B] bg-[#0D0F17] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-[12.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'kanban'
                  ? 'bg-[#181C2B] text-white'
                  : 'text-[#8E95AD] hover:text-[#F4F5F8]'
              }`}
            >
              <Columns3 className="h-3.5 w-3.5" />
              <span>{t.dashboard.kanban}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-[12.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-[#181C2B] text-white'
                  : 'text-[#8E95AD] hover:text-[#F4F5F8]'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>{t.dashboard.list}</span>
            </button>
          </div>

          <select
            aria-label={t.dashboard.allTypes}
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'ALL' | VideoType)}
            className="rounded-md border border-[#23283B] bg-[#121520] px-3 py-1.5 text-[12.5px] text-[#C5CBDC] focus:border-[#6366F1] focus:outline-none"
          >
            <option value="ALL">{t.dashboard.allTypes}</option>
            {VIDEO_TYPES.map((vt) => (
              <option key={vt} value={vt}>
                {t.videoType[vt]}
              </option>
            ))}
          </select>

          <select
            aria-label={t.dashboard.allPriorities}
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'ALL' | ProjectPriority)}
            className="rounded-md border border-[#23283B] bg-[#121520] px-3 py-1.5 text-[12.5px] text-[#C5CBDC] focus:border-[#6366F1] focus:outline-none"
          >
            <option value="ALL">{t.dashboard.allPriorities}</option>
            {PRIORITY_ORDER.map((pr) => (
              <option key={pr} value={pr}>
                {t.priority[pr]}
              </option>
            ))}
          </select>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="h-3.5 w-3.5 text-[#6B728E] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.dashboard.searchPlaceholder}
            className="w-full rounded-md border border-[#23283B] bg-[#121520] ps-8 pe-3 py-1.5 text-[13px] text-[#F4F5F8] placeholder-[#646C85] focus:border-[#6366F1] focus:outline-none"
          />
        </div>
      </div>

      {/* Loading Skeleton */}
      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {STATUS_ORDER.map((col) => (
            <div
              key={col}
              className="rounded-lg border border-[#23283B] bg-[#0D0F17] p-4 space-y-3"
            >
              <div className="h-4 w-28 rounded bg-[#181C2B] animate-pulse" />
              <div className="h-28 rounded-md bg-[#121520] animate-pulse" />
              <div className="h-28 rounded-md bg-[#121520] animate-pulse" />
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && filteredProjects.length === 0 && (
        <div className="rounded-lg border border-[#23283B] bg-[#121520] px-6 py-14 text-center">
          <p className="font-display text-[16px] font-semibold text-[#F4F5F8]">
            {projects.length === 0 ? t.dashboard.emptyQueueTitle : t.dashboard.noMatchingTitle}
          </p>
          <p className="mt-1.5 text-[13.5px] text-[#8E95AD] max-w-md mx-auto">
            {projects.length === 0 ? t.dashboard.emptyQueueDesc : t.dashboard.noMatchingDesc}
          </p>
          <div className="mt-5 flex items-center justify-center gap-3">
            {projects.length === 0 ? (
              <>
                <button
                  type="button"
                  onClick={onOpenMagicIntake}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#6366F1] hover:bg-[#4F46E5] px-4 py-2 text-[13px] font-medium text-white transition-colors cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{t.dashboard.tryMagicIntake}</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenNewProject}
                  className="rounded-md border border-[#23283B] bg-[#0D0F17] hover:bg-[#181C2B] px-4 py-2 text-[13px] font-medium text-[#F4F5F8] transition-colors cursor-pointer"
                >
                  {t.dashboard.createManually}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setTypeFilter('ALL');
                  setPriorityFilter('ALL');
                }}
                className="rounded-md border border-[#23283B] bg-[#0D0F17] hover:bg-[#181C2B] px-4 py-2 text-[13px] font-medium text-[#F4F5F8] transition-colors cursor-pointer"
              >
                {t.dashboard.resetFilters}
              </button>
            )}
          </div>
        </div>
      )}

      {/* KANBAN BOARD VIEW */}
      {!loading && filteredProjects.length > 0 && viewMode === 'kanban' && (
        <div className="space-y-3">
          {/* Mobile Status Filter Pills */}
          <div className="flex md:hidden items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setMobileStatusTab('ALL')}
              className={`rounded-full border px-3 py-1.5 text-[12px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                mobileStatusTab === 'ALL'
                  ? 'border-[#6366F1] bg-[#6366F1]/20 text-white'
                  : 'border-[#23283B] bg-[#121520] text-[#8E95AD]'
              }`}
            >
              {lang === 'fa' ? 'همه' : 'All'} ({toLocalizedDigits(filteredProjects.length, lang)})
            </button>
            {STATUS_ORDER.map((statusKey) => {
              const count = filteredProjects.filter((p) => p.status === statusKey).length;
              const meta = PROJECT_STATUS_META[statusKey];
              const active = mobileStatusTab === statusKey;
              return (
                <button
                  key={statusKey}
                  type="button"
                  onClick={() => setMobileStatusTab(statusKey)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'border-[#6366F1] bg-[#6366F1]/20 text-white'
                      : 'border-[#23283B] bg-[#121520] text-[#8E95AD]'
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                  <span>{t.status[statusKey]}</span>
                  <span className="font-mono text-[11px] opacity-75 tabular-nums">
                    {toLocalizedDigits(count, lang)}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
            {STATUS_ORDER.map((statusKey) => {
              const colProjects = filteredProjects.filter((p) => p.status === statusKey);
              const meta = PROJECT_STATUS_META[statusKey];
              const isDropTarget = dragOverStatus === statusKey;
              const hiddenOnMobile = mobileStatusTab !== 'ALL' && mobileStatusTab !== statusKey;

              return (
                <div
                  key={statusKey}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverStatus(statusKey);
                  }}
                  onDragLeave={() => {
                    if (dragOverStatus === statusKey) setDragOverStatus(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    void handleDropOnColumn(statusKey);
                  }}
                  className={`${hiddenOnMobile ? 'hidden md:block' : ''} rounded-lg border transition-colors min-h-[240px] md:min-h-[380px] p-3 ${
                    isDropTarget
                    ? 'border-[#6366F1] bg-[#6366F1]/[0.06]'
                    : 'border-[#23283B] bg-[#0D0F17]'
                }`}
              >
                {/* Column Header */}
                <div className="flex items-center justify-between px-1 pb-3 mb-2 border-b border-[#23283B]">
                  <span className={`text-[13px] font-semibold ${meta.textClass}`}>
                    {t.status[statusKey]}
                  </span>
                  <span className="font-mono text-[12px] text-[#6B728E] tabular-nums">
                    {toLocalizedDigits(colProjects.length, lang)}
                  </span>
                </div>

                {/* Cards */}
                <div className="space-y-3">
                  {colProjects.length === 0 ? (
                    <div className="rounded-md border border-dashed border-[#23283B] px-3 py-8 text-center text-[12px] text-[#6B728E]">
                      {t.dashboard.dropHere}
                    </div>
                  ) : (
                    colProjects.map((project) => {
                      const openRevCount = project.revisions.filter((r) => !r.completed).length;
                      const prioMeta = PROJECT_PRIORITY_META[project.priority];

                      return (
                        <article
                          key={project.id}
                          draggable
                          onDragStart={() => setDraggingId(project.id)}
                          onDragEnd={() => {
                            setDraggingId(null);
                            setDragOverStatus(null);
                          }}
                          className={`group rounded-lg border border-[#23283B] bg-[#121520] hover:border-[#363E5B] p-4 transition-colors ${
                            draggingId === project.id ? 'opacity-50' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <Link
                              to={`/projects/${project.id}`}
                              className="font-display text-[14px] font-semibold leading-snug text-[#F4F5F8] hover:text-indigo-300 transition-colors"
                            >
                              {project.title}
                            </Link>
                            <span
                              className={`text-[11.5px] font-medium shrink-0 ${prioMeta.textClass}`}
                            >
                              {t.priority[project.priority]}
                            </span>
                          </div>

                          <p className="mt-1.5 text-[12px] text-[#8E95AD] leading-relaxed">
                            <span>{project.clientName}</span>
                            <span className="mx-1.5 text-[#49506B]">·</span>
                            <span>{t.videoType[project.videoType]}</span>
                            <span className="mx-1.5 text-[#49506B]">·</span>
                            <span className="font-mono tabular-nums">{project.aspectRatio}</span>
                          </p>

                          {project.briefSummary && (
                            <p className="mt-2.5 text-[12.5px] leading-relaxed text-[#A2A9C0] line-clamp-2">
                              {project.briefSummary.replace(/^•\s*/gm, '')}
                            </p>
                          )}

                          <div className="mt-3 pt-3 border-t border-[#23283B] flex items-center justify-between gap-2">
                            {renderDeadlineText(project)}
                            <span className="font-mono text-[11.5px] text-[#8E95AD] tabular-nums">
                              {toLocalizedDigits(t.dashboard.openRev(openRevCount), lang)}
                            </span>
                          </div>

                          <div className="mt-3 flex items-center justify-between gap-2">
                            <select
                              aria-label={project.title}
                              value={project.status}
                              onChange={(e) =>
                                void onStatusChange(project.id, e.target.value as ProjectStatus)
                              }
                              className="rounded border border-[#23283B] bg-[#0D0F17] px-2 py-1 text-[11.5px] text-[#C5CBDC] focus:border-[#6366F1] focus:outline-none cursor-pointer"
                            >
                              {STATUS_ORDER.map((s) => (
                                <option key={s} value={s}>
                                  {t.status[s]}
                                </option>
                              ))}
                            </select>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onEditProject(project)}
                                title={t.projectModal.editTitle}
                                aria-label={project.title}
                                className="rounded p-1.5 text-[#8E95AD] hover:bg-[#181C2B] hover:text-white transition-colors cursor-pointer"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              {confirmDeleteId === project.id ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmDeleteId(null);
                                    void onDeleteProject(project);
                                  }}
                                  className="rounded px-2 py-1 text-[11px] font-medium bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 transition-colors cursor-pointer"
                                >
                                  {t.dashboard.confirm}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(project.id)}
                                  title={t.dashboard.delete}
                                  aria-label={project.title}
                                  className="rounded p-1.5 text-[#8E95AD] hover:bg-rose-500/15 hover:text-rose-400 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
        </div>
      )}

      {/* CLEAN LIST VIEW */}
      {!loading && filteredProjects.length > 0 && viewMode === 'list' && (
        <>
          {/* Mobile Compact List Cards */}
          <div className="md:hidden space-y-2.5">
            {filteredProjects.map((project) => {
              const openRevCount = project.revisions.filter((r) => !r.completed).length;
              const prioMeta = PROJECT_PRIORITY_META[project.priority];
              return (
                <article
                  key={project.id}
                  className="rounded-lg border border-[#23283B] bg-[#121520] p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        to={`/projects/${project.id}`}
                        className="font-display text-[14px] font-semibold text-[#F4F5F8] hover:text-indigo-300 block truncate"
                      >
                        {project.title}
                      </Link>
                      <p className="text-[12px] text-[#8E95AD] mt-0.5">
                        {project.clientName} · <span className="font-mono text-[11px]">{project.trackingCode}</span>
                      </p>
                    </div>
                    <span className={`text-[11.5px] font-medium shrink-0 ${prioMeta.textClass}`}>
                      {t.priority[project.priority]}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#23283B]">
                    <select
                      aria-label={project.title}
                      value={project.status}
                      onChange={(e) =>
                        void onStatusChange(project.id, e.target.value as ProjectStatus)
                      }
                      className="rounded border border-[#23283B] bg-[#0D0F17] px-2.5 py-1 text-[12px] text-[#F4F5F8] focus:border-[#6366F1] focus:outline-none"
                    >
                      {STATUS_ORDER.map((s) => (
                        <option key={s} value={s}>
                          {t.status[s]}
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center gap-3 text-[12px]">
                      {renderDeadlineText(project)}
                      <span className="font-mono text-[#8E95AD] tabular-nums">
                        {toLocalizedDigits(`${openRevCount}/${project.revisions.length}`, lang)}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Desktop List Table */}
          <div className="hidden md:block rounded-lg border border-[#23283B] bg-[#121520] overflow-x-auto">
          <table className="w-full text-start border-collapse min-w-[820px]">
            <thead>
              <tr className="border-b border-[#23283B] bg-[#0D0F17] text-[12px] font-medium text-[#8E95AD]">
                <th className="py-3 px-4 text-start">{t.dashboard.table.project}</th>
                <th className="py-3 px-4 text-start">{t.dashboard.table.client}</th>
                <th className="py-3 px-4 text-start">{t.dashboard.table.format}</th>
                <th className="py-3 px-4 text-start">{t.dashboard.table.priority}</th>
                <th className="py-3 px-4 text-start">{t.dashboard.table.status}</th>
                <th className="py-3 px-4 text-end">{t.dashboard.table.deadline}</th>
                <th className="py-3 px-4 text-end">{t.dashboard.table.revisions}</th>
                <th className="py-3 px-4 text-end">{t.dashboard.table.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#23283B] text-[13px]">
              {filteredProjects.map((project) => {
                const openRevCount = project.revisions.filter((r) => !r.completed).length;
                const prioMeta = PROJECT_PRIORITY_META[project.priority];
                return (
                  <tr key={project.id} className="hover:bg-[#181C2B]/70 transition-colors">
                    <td className="py-3 px-4">
                      <Link
                        to={`/projects/${project.id}`}
                        className="font-medium text-[#F4F5F8] hover:text-indigo-300 transition-colors block"
                      >
                        {project.title}
                      </Link>
                      <span className="font-mono text-[11px] text-[#6B728E]">
                        {project.trackingCode}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-[#C5CBDC]">{project.clientName}</td>
                    <td className="py-3 px-4 text-[#8E95AD] whitespace-nowrap">
                      <span>{t.videoType[project.videoType]}</span>
                      <span className="mx-1.5 text-[#49506B]">·</span>
                      <span className="font-mono text-[12px] tabular-nums">
                        {project.aspectRatio}
                      </span>
                    </td>
                    <td className={`py-3 px-4 font-medium ${prioMeta.textClass}`}>
                      {t.priority[project.priority]}
                    </td>
                    <td className="py-3 px-4">
                      <select
                        aria-label={project.title}
                        value={project.status}
                        onChange={(e) =>
                          void onStatusChange(project.id, e.target.value as ProjectStatus)
                        }
                        className="rounded border border-[#23283B] bg-[#0D0F17] px-2.5 py-1 text-[12px] text-[#F4F5F8] focus:border-[#6366F1] focus:outline-none cursor-pointer"
                      >
                        {STATUS_ORDER.map((s) => (
                          <option key={s} value={s}>
                            {t.status[s]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-4 text-end whitespace-nowrap">
                      {renderDeadlineText(project)}
                    </td>
                    <td className="py-3 px-4 text-end font-mono text-[12px] text-[#C5CBDC] tabular-nums">
                      {toLocalizedDigits(`${openRevCount}/${project.revisions.length}`, lang)}
                    </td>
                    <td className="py-3 px-4 text-end">
                      <div className="inline-flex items-center gap-1">
                        {isSafeHttpUrl(project.rawFootageLink) && (
                          <a
                            href={project.rawFootageLink}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded p-1.5 text-[#8E95AD] hover:bg-[#181C2B] hover:text-white transition-colors"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => onEditProject(project)}
                          className="rounded p-1.5 text-[#8E95AD] hover:bg-[#181C2B] hover:text-white transition-colors cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        {confirmDeleteId === project.id ? (
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              void onDeleteProject(project);
                            }}
                            className="rounded px-2 py-1 text-[11px] font-medium bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 transition-colors cursor-pointer"
                          >
                            {t.dashboard.delete}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(project.id)}
                            className="rounded p-1.5 text-[#8E95AD] hover:bg-rose-500/15 hover:text-rose-400 transition-colors cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </>
      )}
    </div>
  );
}
