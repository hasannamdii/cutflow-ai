import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { MagicIntakeModal } from './components/MagicIntakeModal';
import { ProjectFormModal } from './components/ProjectFormModal';
import { StudioShell } from './components/StudioShell';
import { ToastProvider, useToast } from './components/ToastProvider';
import { api } from './lib/api';
import { LanguageProvider, useLanguage } from './lib/i18n';
import { ThemeProvider } from './lib/theme';
import { AgentPage } from './pages/AgentPage';
import { NewProjectPage } from './pages/NewProjectPage';
import { ProjectWorkspacePage } from './pages/ProjectWorkspacePage';
import { PublicIntakePage } from './pages/PublicIntakePage';
import { SchedulePage } from './pages/SchedulePage';
import { TodoPage } from './pages/TodoPage';
import {
  computeActiveReminders,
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
  const { t } = useLanguage();

  const [projects, setProjects] = useState<ProjectDTO[]>([]);
  const [tasks, setTasks] = useState<DailyTaskDTO[]>([]);
  const [dismissedDeadlineIds, setDismissedDeadlineIds] = useState<Set<string>>(
    readDismissedDeadlines
  );
  const [health, setHealth] = useState<AppHealthStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [magicOpen, setMagicOpen] = useState(false);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectDTO | null>(null);
  const [workspaceRefreshKey, setWorkspaceRefreshKey] = useState(0);
  const sessionToastShownRef = useRef(false);

  const fetchProjects = useCallback(async () => {
    try {
      const list = await api.listProjects();
      setProjects(list);
    } catch (err) {
      notify((err as Error).message, 'error');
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
  }) => {
    const created = await api.createTask(payload);
    setTasks((prev) => [...prev, created]);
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
    }>
  ) => {
    const updated = await api.updateTask(id, payload);
    setTasks((prev) => prev.map((task) => (task.id === id ? updated : task)));
    return updated;
  };

  const handleDeleteTask = async (id: string) => {
    await api.deleteTask(id);
    setTasks((prev) => prev.filter((task) => task.id !== id));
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

  const handleStatusChange = async (projectId: string, newStatus: ProjectStatus) => {
    const previous = projects;
    setProjects((prev) =>
      prev.map((p) => (p.id === projectId ? { ...p, status: newStatus } : p))
    );
    try {
      const updated = await api.updateProject(projectId, { status: newStatus });
      setProjects((prev) => prev.map((p) => (p.id === projectId ? updated : p)));
      notify(t.toasts.statusSaved);
    } catch (err) {
      setProjects(previous);
      notify((err as Error).message, 'error');
    }
  };

  const handleDeleteProject = async (project: ProjectDTO) => {
    try {
      await api.deleteProject(project.id);
      setProjects((prev) => prev.filter((p) => p.id !== project.id));
      notify(t.toasts.deletedProject(project.title));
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
      setWorkspaceRefreshKey((k) => k + 1);
      notify(t.toasts.updatedProject(updated.title));
    } else {
      const created = await api.createProject(values);
      setProjects((prev) => [created, ...prev]);
      notify(t.toasts.createdProject(created.title));
    }
    setEditingProject(null);
  };

  const handleMagicProjectCreated = (created: ProjectDTO) => {
    setProjects((prev) => [created, ...prev]);
    notify(t.toasts.magicAdded(created.title));
    if (location.pathname !== '/') {
      navigate(`/projects/${created.id}`);
    }
  };

  // Standalone public client intake route (no internal editor chrome)
  if (location.pathname === '/intake') {
    return (
      <PublicIntakePage
        onOrderCreated={(project) => {
          setProjects((prev) => [project, ...prev]);
        }}
      />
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
                onCreateProject={async (values) => {
                  const created = await api.createProject(values);
                  setProjects((prev) => [created, ...prev]);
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
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <LanguageProvider>
          <ToastProvider>
            <CutFlowRoutes />
          </ToastProvider>
        </LanguageProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}
