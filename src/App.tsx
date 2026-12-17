import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MagicIntakeModal } from './components/MagicIntakeModal';
import { OnboardingModal } from './components/OnboardingModal';
import { ProjectFormModal } from './components/ProjectFormModal';
import { StudioShell } from './components/StudioShell';
import { ToastProvider, useToast } from './components/ToastProvider';
import { api, setServerToken, UnauthorizedError } from './lib/api';
import { LanguageProvider, useLanguage } from './lib/i18n';
import {
  cancelProjectNotification,
  cancelTaskNotification,
  initNativeNotifications,
  isNativeApp,
  registerHardwareBackHandler,
  syncProjectNotification,
  syncTaskNotification,
} from './lib/nativePlatform';
import { ThemeProvider } from './lib/theme';
import { AgentPage } from './pages/AgentPage';
import { NewProjectPage } from './pages/NewProjectPage';
import { ProjectWorkspacePage } from './pages/ProjectWorkspacePage';
import { PublicIntakePage } from './pages/PublicIntakePage';
import { PublicTrackPage } from './pages/PublicTrackPage';
import { SchedulePage } from './pages/SchedulePage';
import { TodoPage } from './pages/TodoPage';
import {
  computeActiveReminders,
  formatDateInputValue,
  type AppHealthStatus,
  type AspectRatio,
  type DailyTaskDTO,
  type ProjectDTO,
  type ProjectPriority,
  type ProjectStatus,
  type ReminderAlertDTO,
  type TaskPriority,
  type VideoType,
} from './types';

const DISMISSED_DEADLINES_KEY = 'cutflow_dismissed_deadline_reminders';
const ONBOARDING_KEY = 'cutflow_onboarding_done_v1';

function readDismissedDeadlines(): Set<string> {
  try {
    const raw = window.localStorage.getItem(DISMISSED_DEADLINES_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((item): item is string => typeof item === 'string'));
    }
  } catch {
    // ignore storage errors
  }
  return new Set();
}

function CutFlowRoutes() {
  const location = useLocation();
  const navigate = useNavigate();
  const { notify } = useToast();
  const { lang, t } = useLanguage();

  const [projects, setProjects] = useState<ProjectDTO[]>([]);
  const [tasks, setTasks] = useState<DailyTaskDTO[]>([]);
  const [dismissedDeadlineIds, setDismissedDeadlineIds] = useState<Set<string>>(
    readDismissedDeadlines
  );
  const [health, setHealth] = useState<AppHealthStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [authRequired, setAuthRequired] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const [magicOpen, setMagicOpen] = useState(false);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectDTO | null>(null);
  const [workspaceRefreshKey, setWorkspaceRefreshKey] = useState(0);
  const [onboardingOpen, setOnboardingOpen] = useState(() => {
    try {
      return !window.localStorage.getItem(ONBOARDING_KEY);
    } catch {
      return false;
    }
  });
  const sessionToastShownRef = useRef(false);
  const pathnameRef = useRef(location.pathname);

  useEffect(() => {
    pathnameRef.current = location.pathname;
  }, [location.pathname]);

  useEffect(() => {
    return initNativeNotifications((route) => navigate(route));
  }, [navigate]);

  useEffect(() => {
    return registerHardwareBackHandler(() => {
      if (pathnameRef.current !== '/') {
        navigate(-1);
        return true;
      }
      return false;
    });
  }, [navigate]);

  const fetchProjects = useCallback(async () => {
    try {
      const list = await api.listProjects();
      setProjects(list);
      setAuthRequired(false);
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        setAuthRequired(true);
      } else {
        notify((err as Error).message, 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [notify]);

  const fetchTasks = useCallback(async () => {
    try {
      const list = await api.listTasks();
      setTasks(list);
    } catch {
      // keep existing tasks if route temporarily unavailable
    }
  }, []);

  useEffect(() => {
    void fetchProjects();
    void fetchTasks();
    void api
      .getHealth()
      .then(setHealth)
      .catch(() => {});
  }, [fetchProjects, fetchTasks]);

  const activeReminders = useMemo(
    () => computeActiveReminders(tasks, projects, dismissedDeadlineIds),
    [tasks, projects, dismissedDeadlineIds]
  );

  // Fire a 1-time session toast alert on entry if active reminders exist (e.g. tomorrow's task!)
  useEffect(() => {
    if (loading || sessionToastShownRef.current || activeReminders.length === 0) return;
    if (location.pathname === '/intake') return;
    sessionToastShownRef.current = true;
    const first = activeReminders[0];
    const when =
      first.daysUntil < 0
        ? t.reminders.overdue(Math.abs(first.daysUntil))
        : first.daysUntil === 0
          ? t.reminders.today
          : first.daysUntil === 1
            ? t.reminders.tomorrow
            : t.reminders.inDays(first.daysUntil);
    notify(t.reminders.sessionToast(activeReminders.length, first.title, when), 'info');
  }, [loading, activeReminders, location.pathname, notify, t]);

  const handleCreateTask = async (payload: {
    dateKey: string;
    title: string;
    notes?: string;
    priority: TaskPriority;
    reminderDaysBefore: number | null;
    projectId: string | null;
    subtasks?: DailyTaskDTO['subtasks'];
  }) => {
    const created = await api.createTask(payload);
    setTasks((prev) => [...prev, created]);
    void syncTaskNotification(created);
    return created;
  };

  const handleUpdateTask = async (
    id: string,
    payload: Partial<{
      dateKey: string;
      title: string;
      notes: string;
      completed: boolean;
      priority: TaskPriority;
      reminderDaysBefore: number | null;
      reminderDismissed: boolean;
      projectId: string | null;
      subtasks: DailyTaskDTO['subtasks'];
    }>
  ) => {
    const updated = await api.updateTask(id, payload);
    setTasks((prev) => prev.map((task) => (task.id === id ? updated : task)));
    void syncTaskNotification(updated);
    return updated;
  };

  const handleDeleteTask = async (id: string) => {
    await api.deleteTask(id);
    setTasks((prev) => prev.filter((task) => task.id !== id));
    void cancelTaskNotification(id);
  };

  const handleCompleteTaskReminder = async (taskId: string) => {
    try {
      await handleUpdateTask(taskId, { completed: true });
      notify(t.calendar.todo.taskCompleted);
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleDismissReminder = async (alert: ReminderAlertDTO) => {
    if (alert.kind === 'TASK') {
      try {
        await handleUpdateTask(alert.sourceId, { reminderDismissed: true });
      } catch (err) {
        notify((err as Error).message, 'error');
      }
      return;
    }

    setDismissedDeadlineIds((prev) => {
      const next = new Set(prev);
      next.add(alert.sourceId);
      try {
        window.localStorage.setItem(DISMISSED_DEADLINES_KEY, JSON.stringify([...next]));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleDeleteProject = async (project: ProjectDTO) => {
    try {
      await api.deleteProject(project.id);
      setProjects((prev) => prev.filter((p) => p.id !== project.id));
      void cancelProjectNotification(project.id);
      notify(t.toasts.deletedProject(project.title), 'info', {
        label: lang === 'fa' ? 'بازگردانی' : 'Undo',
        onClick: async () => {
          try {
            const restored = await api.createProject({
              title: project.title,
              clientName: project.clientName,
              clientContact: project.clientContact,
              status: project.status,
              priority: project.priority,
              deadline: project.deadline ? formatDateInputValue(project.deadline) : '',
              videoType: project.videoType,
              aspectRatio: project.aspectRatio,
              rawFootageLink: project.rawFootageLink,
              briefSummary: project.briefSummary,
              revisionNotes: project.revisionNotes,
            });
            setProjects((prev) => [restored, ...prev]);
            void syncProjectNotification(restored);
          } catch (err) {
            notify((err as Error).message, 'error');
          }
        },
      });
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleSaveProjectForm = async (values: {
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
  }) => {
    if (editingProject) {
      const updated = await api.updateProject(editingProject.id, values);
      setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      void syncProjectNotification(updated);
      setWorkspaceRefreshKey((k) => k + 1);
      notify(t.toasts.updatedProject(updated.title));
    } else {
      const created = await api.createProject(values);
      setProjects((prev) => [created, ...prev]);
      void syncProjectNotification(created);
      notify(t.toasts.createdProject(created.title));
    }
    setEditingProject(null);
  };

  const handleMagicProjectCreated = (created: ProjectDTO) => {
    setProjects((prev) => [created, ...prev]);
    void syncProjectNotification(created);
    notify(t.toasts.magicAdded(created.title));
    if (location.pathname !== '/') {
      navigate(`/projects/${created.id}`);
    }
  };

  // Public read-only client tracking portal
  if (location.pathname.startsWith('/track/')) {
    return (
      <Routes>
        <Route path="/track/:trackingCode" element={<PublicTrackPage />} />
      </Routes>
    );
  }

  // Standalone public client intake route (hidden in native mobile builds)
  if (location.pathname === '/intake' && !isNativeApp()) {
    return (
      <PublicIntakePage
        onOrderCreated={(project) => {
          if (project) {
            setProjects((prev) => [project, ...prev]);
            void syncProjectNotification(project);
          } else {
            void fetchProjects();
          }
        }}
      />
    );
  }

  if (authRequired) {
    return (
      <div className="min-h-screen cf-app-bg flex items-center justify-center p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!tokenInput.trim()) return;
            setServerToken(tokenInput.trim(), true);
            setLoading(true);
            void fetchProjects();
            void fetchTasks();
          }}
          className="w-full max-w-sm rounded-3xl cf-glass p-6 space-y-4 shadow-2xl"
        >
          <div className="space-y-1">
            <h1 className="font-display text-[20px] font-bold text-[#F4F5F8]">
              CutFlow AI
            </h1>
            <p className="text-[13px] text-[#8E95AD]">
              {lang === 'fa'
                ? 'برای اتصال به سرور محلی، توکن دسترسی (CUTFLOW_API_TOKEN) را وارد کنید.'
                : 'Enter your server access token (CUTFLOW_API_TOKEN) to unlock your workspace.'}
            </p>
          </div>
          <input
            type="password"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
            placeholder="CUTFLOW_API_TOKEN"
            required
            className="w-full rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface-high)] px-3.5 py-2.5 text-[13px] text-[#F4F5F8] focus:outline-none"
          />
          <button
            type="submit"
            className="w-full rounded-full bg-[#6366F1] hover:bg-[#4F46E5] py-2.5 text-[13px] font-semibold text-white cursor-pointer"
          >
            {lang === 'fa' ? 'ورود به فضای کاری' : 'Unlock Workspace'}
          </button>
        </form>
      </div>
    );
  }

  let breadcrumb: React.ReactNode = <span>{t.nav.productionPipeline}</span>;
  if (location.pathname === '/calendar') {
    breadcrumb = (
      <>
        <span className="text-[#6B728E]">{t.nav.workspace}</span>
        <span className="text-[#49506B]">/</span>
        <span className="text-[#F4F5F8]">{t.nav.smartCalendar}</span>
      </>
    );
  } else if (location.pathname === '/todos') {
    breadcrumb = (
      <>
        <span className="text-[#6B728E]">{t.nav.workspace}</span>
        <span className="text-[#49506B]">/</span>
        <span className="text-[#F4F5F8]">{t.calendar.tabs.todo}</span>
      </>
    );
  } else if (location.pathname.startsWith('/projects/')) {
    const projectId = location.pathname.replace('/projects/', '');
    const current = projects.find((p) => p.id === projectId);
    breadcrumb = (
      <>
        <span className="text-[#6B728E]">{t.nav.projects}</span>
        <span className="text-[#49506B]">/</span>
        <span className="text-[#F4F5F8] truncate">{current?.title ?? t.nav.workspace}</span>
      </>
    );
  } else {
    breadcrumb = (
      <>
        <span className="text-[#6B728E]">{t.nav.workspace}</span>
        <span className="text-[#49506B]">/</span>
        <span className="text-[#F4F5F8]">{t.nav.pipeline}</span>
      </>
    );
  }

  return (
    <>
      <StudioShell
        breadcrumb={breadcrumb}
        projects={projects}
        health={health}
        reminders={activeReminders}
        onCompleteTaskReminder={handleCompleteTaskReminder}
        onDismissReminder={handleDismissReminder}
        onOpenMagicIntake={() => setMagicOpen(true)}
        onOpenNewProject={() => {
          setEditingProject(null);
          setProjectModalOpen(true);
        }}
        onReplayOnboarding={() => setOnboardingOpen(true)}
      >
        <Routes>
          <Route
            path="/"
            element={
              <SchedulePage
                projects={projects}
                tasks={tasks}
                loading={loading}
                onUpdateTask={handleUpdateTask}
                onLoadSample={async () => {
                  const { project, task } = await api.loadSampleProject(lang);
                  setProjects((prev) => [project, ...prev]);
                  setTasks((prev) => [...prev, task]);
                  void syncProjectNotification(project);
                  void syncTaskNotification(task);
                  notify(lang === 'fa' ? 'پروژه نمونه اضافه شد.' : 'Sample project added.');
                }}
              />
            }
          />
          <Route
            path="/todos"
            element={
              <TodoPage
                projects={projects}
                tasks={tasks}
                loading={loading}
                onCreateTask={handleCreateTask}
                onUpdateTask={handleUpdateTask}
                onDeleteTask={handleDeleteTask}
              />
            }
          />
          <Route
            path="/new-project"
            element={
              <NewProjectPage
                projects={projects}
                onOpenMagicIntake={() => setMagicOpen(true)}
                onCreateProject={async (values) => {
                  const created = await api.createProject(values);
                  setProjects((prev) => [created, ...prev]);
                  void syncProjectNotification(created);
                  notify(t.toasts.createdProject(created.title));
                  return created;
                }}
              />
            }
          />
          <Route
            path="/agent"
            element={
              <AgentPage
                onCreateTask={handleCreateTask}
                onCreateProject={async (values) => {
                  const created = await api.createProject(values);
                  setProjects((prev) => [created, ...prev]);
                  void syncProjectNotification(created);
                  return created;
                }}
              />
            }
          />
          <Route
            path="/projects/:id"
            element={
              <ProjectWorkspacePage
                refreshKey={workspaceRefreshKey}
                onProjectMutated={fetchProjects}
                onDeleteProject={handleDeleteProject}
                onOpenEditModal={(project) => {
                  setEditingProject(project);
                  setProjectModalOpen(true);
                }}
              />
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </StudioShell>

      <MagicIntakeModal
        open={magicOpen}
        onClose={() => setMagicOpen(false)}
        onProjectCreated={handleMagicProjectCreated}
      />

      <ProjectFormModal
        open={projectModalOpen}
        initialProject={editingProject}
        onClose={() => {
          setProjectModalOpen(false);
          setEditingProject(null);
        }}
        onSubmit={handleSaveProjectForm}
      />

      <OnboardingModal
        open={onboardingOpen}
        onComplete={() => {
          setOnboardingOpen(false);
          try {
            window.localStorage.setItem(ONBOARDING_KEY, '1');
          } catch {
            // ignore storage errors
          }
        }}
      />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <ThemeProvider>
          <LanguageProvider>
            <ToastProvider>
              <CutFlowRoutes />
            </ToastProvider>
          </LanguageProvider>
        </ThemeProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
