import React, { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  Calendar,
  Clapperboard,
  Copy,
  Check,
  ExternalLink,
  FolderKanban,
  Globe,
  Info,
  ListTodo,
  Menu,
  Moon,
  Palette,
  Plus,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { useLanguage } from '../lib/i18n';
import { formatLocalizedShortDate, toLocalizedDigits } from '../lib/jalali';
import { useTheme } from '../lib/theme';
import type { AppHealthStatus, ProjectDTO, ReminderAlertDTO } from '../types';
import { ReminderBell } from './ReminderBell';
import { ThemeSettingsModal } from './ThemeSettingsModal';
import { useToast } from './ToastProvider';

interface StudioShellProps {
  breadcrumb: React.ReactNode;
  projects: ProjectDTO[];
  health: AppHealthStatus | null;
  reminders: ReminderAlertDTO[];
  onCompleteTaskReminder: (taskId: string) => Promise<void>;
  onDismissReminder: (alert: ReminderAlertDTO) => Promise<void>;
  onOpenMagicIntake: () => void;
  onOpenNewProject: () => void;
  children: React.ReactNode;
}

const EDITOR_AVATAR_URL = '/src/assets/images/avatar_studio_editor_1797155908866.jpg';

export function StudioShell({
  breadcrumb,
  projects,
  health,
  reminders,
  onCompleteTaskReminder,
  onDismissReminder,
  onOpenMagicIntake,
  onOpenNewProject,
  children,
}: StudioShellProps) {
  const location = useLocation();
  const { lang, toggleLang, t } = useLanguage();
  const { mode, toggleMode } = useTheme();
  const { notify } = useToast();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [copiedIntake, setCopiedIntake] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const activeProjects = projects.filter((p) => p.status !== 'DELIVERED').slice(0, 6);

  const copyIntakeLink = async () => {
    const url = `${window.location.origin}/intake`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedIntake(true);
      notify(t.toasts.linkCopied);
      setTimeout(() => setCopiedIntake(false), 2000);
    } catch {
      notify(url, 'info');
    }
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0D0F17] border-e border-[#23283B]">
      {/* Brand Wordmark */}
      <div className="flex h-14 items-center justify-between px-5 border-b border-[#23283B]">
        <Link
          to="/"
          onClick={() => setMobileMenuOpen(false)}
          className="flex items-center gap-2.5 text-[#F4F5F8] font-display font-bold text-[15px] tracking-tight whitespace-nowrap shrink-0"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#6366F1] text-white">
            <Clapperboard className="h-3.5 w-3.5" />
          </span>
          <span>{t.brandName}</span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label={t.nav.closeNav}
          className="lg:hidden text-[#8E95AD] hover:text-white p-1"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Primary Workspace Nav */}
      <div className="px-3 py-4 space-y-1">
        <NavLink
          to="/"
          end
          onClick={() => setMobileMenuOpen(false)}
          className={({ isActive }) =>
            `flex items-center gap-2.5 rounded-md px-3 py-2 text-[13.5px] font-medium transition-colors whitespace-nowrap ${
              isActive
                ? 'bg-[#181C2B] text-white'
                : 'text-[#8E95AD] hover:bg-[#121520] hover:text-[#F4F5F8]'
            }`
          }
        >
          <FolderKanban className="h-4 w-4 shrink-0" />
          <span>{t.nav.pipeline}</span>
        </NavLink>

        <NavLink
          to="/calendar"
          onClick={() => setMobileMenuOpen(false)}
          className={({ isActive }) =>
            `flex items-center justify-between gap-2.5 rounded-md px-3 py-2 text-[13.5px] font-medium transition-colors whitespace-nowrap ${
              isActive
                ? 'bg-[#181C2B] text-white'
                : 'text-[#8E95AD] hover:bg-[#121520] hover:text-[#F4F5F8]'
            }`
          }
        >
          <span className="flex items-center gap-2.5">
            <Calendar className="h-4 w-4 shrink-0" />
            <span>{t.nav.smartCalendar}</span>
          </span>
          {reminders.length > 0 && (
            <span className="font-mono text-[11px] font-semibold text-amber-300 tabular-nums">
              {toLocalizedDigits(reminders.length, lang)}
            </span>
          )}
        </NavLink>

        <NavLink
          to="/todos"
          onClick={() => setMobileMenuOpen(false)}
          className={({ isActive }) =>
            `flex items-center gap-2.5 rounded-md px-3 py-2 text-[13.5px] font-medium transition-colors whitespace-nowrap ${
              isActive
                ? 'bg-[#181C2B] text-white'
                : 'text-[#8E95AD] hover:bg-[#121520] hover:text-[#F4F5F8]'
            }`
          }
        >
          <ListTodo className="h-4 w-4 shrink-0" />
          <span>{t.calendar.tabs.todo}</span>
        </NavLink>
      </div>

      {/* Client Intake Link Section */}
      <div className="px-3 pb-4">
        <div className="rounded-lg border border-[#23283B] bg-[#121520] p-3">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[12px] font-medium text-[#C5CBDC]">
              {t.nav.publicIntakeForm}
            </span>
            <Link
              to="/intake"
              className="inline-flex items-center gap-1 text-[11.5px] text-[#818CF8] hover:text-indigo-300 transition-colors whitespace-nowrap shrink-0"
            >
              <span>{t.nav.open}</span>
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
          <p className="text-[12px] leading-relaxed text-[#8E95AD] mb-2.5">
            {t.nav.intakeCardDesc}
          </p>
          <button
            type="button"
            onClick={copyIntakeLink}
            className="w-full flex items-center justify-center gap-1.5 rounded-md border border-[#23283B] bg-[#0D0F17] hover:bg-[#181C2B] px-3 py-1.5 text-[12px] font-medium text-[#F4F5F8] transition-colors whitespace-nowrap cursor-pointer"
          >
            {copiedIntake ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span>{t.nav.linkCopied}</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-[#8E95AD]" />
                <span>{t.nav.copyClientLink}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Active Projects Quick Jump */}
      <div className="flex-1 overflow-y-auto px-3 pb-4 border-t border-[#23283B] pt-4">
        <div className="flex items-center justify-between px-2 mb-2">
          <span className="text-[12px] font-medium text-[#8E95AD]">{t.nav.activeCuts}</span>
          <span className="font-mono text-[11px] text-[#6B728E] tabular-nums">
            {toLocalizedDigits(activeProjects.length, lang)}
          </span>
        </div>

        {activeProjects.length === 0 ? (
          <p className="px-2 text-[12px] text-[#6B728E]">{t.nav.noActiveEdits}</p>
        ) : (
          <ul className="space-y-0.5">
            {activeProjects.map((project) => {
              const active = location.pathname === `/projects/${project.id}`;
              return (
                <li key={project.id}>
                  <Link
                    to={`/projects/${project.id}`}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-[12.5px] transition-colors ${
                      active
                        ? 'bg-[#181C2B] text-white font-medium'
                        : 'text-[#A2A9C0] hover:bg-[#121520] hover:text-white'
                    }`}
                  >
                    <span className="truncate">{project.title}</span>
                    <span className="font-mono text-[11px] text-[#6B728E] tabular-nums shrink-0">
                      {formatLocalizedShortDate(project.deadline, lang)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Studio Editor Profile Footer */}
      <div className="border-t border-[#23283B] px-4 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {!avatarFailed ? (
            <img
              src={EDITOR_AVATAR_URL}
              alt={t.nav.editorName}
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="h-8 w-8 rounded-full object-cover border border-[#23283B] shrink-0"
            />
          ) : (
            <div className="h-8 w-8 rounded-full bg-[#181C2B] border border-[#23283B] flex items-center justify-center text-xs font-semibold text-indigo-300 shrink-0">
              EL
            </div>
          )}
          <div className="min-w-0">
            <p className="text-[13px] font-medium text-[#F4F5F8] truncate">{t.nav.editorName}</p>
            <p className="text-[11.5px] text-[#8E95AD] truncate">{t.nav.editorRole}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleLang}
          aria-label={t.nav.switchLangAria}
          className="rounded-md border border-[#23283B] bg-[#121520] hover:bg-[#181C2B] px-2 py-1 text-[11.5px] font-medium text-[#C5CBDC] transition-colors shrink-0 cursor-pointer"
        >
          {lang === 'fa' ? 'EN' : 'فا'}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#090A0F] text-[#F4F5F8] flex">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-[252px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-[268px] max-w-[82vw] h-full">{sidebarContent}</div>
          <div
            className="flex-1 bg-black/60 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar (Contextual Breadcrumb + Reminders + Language + Primary Actions) */}
        <header className="sticky top-0 z-30 h-14 bg-[#090A0F]/95 backdrop-blur-sm border-b border-[#23283B] px-3.5 sm:px-6 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label={t.nav.openNav}
              className="lg:hidden p-2 -ms-1 rounded-md text-[#8E95AD] hover:text-white hover:bg-[#121520]"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="text-[13px] sm:text-[13.5px] font-medium text-[#C5CBDC] truncate flex items-center gap-1.5 sm:gap-2">
              {breadcrumb}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleMode}
              aria-label={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={mode === 'dark' ? 'Light Mode' : 'Dark Mode'}
              className="rounded-md border border-[#23283B] bg-[#121520] hover:bg-[#181C2B] p-2 text-[#C5CBDC] transition-colors shrink-0 cursor-pointer"
            >
              {mode === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => setThemeOpen(true)}
              aria-label="Theme & Color Picker"
              title={lang === 'fa' ? 'تم و رنگ‌بندی' : 'Theme & Colors'}
              className="rounded-md border border-[#23283B] bg-[#121520] hover:bg-[#181C2B] p-2 text-[#818CF8] transition-colors shrink-0 cursor-pointer"
            >
              <Palette className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={toggleLang}
              aria-label={t.nav.switchLangAria}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#23283B] bg-[#121520] hover:bg-[#181C2B] px-2.5 py-2 text-[12px] font-medium text-[#C5CBDC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe className="h-3.5 w-3.5 text-[#8E95AD]" />
              <span className="hidden xs:inline sm:inline">{lang === 'fa' ? 'EN' : 'فارسی'}</span>
            </button>

            <ReminderBell
              reminders={reminders}
              onCompleteTask={onCompleteTaskReminder}
              onDismissReminder={onDismissReminder}
            />

            <button
              type="button"
              onClick={onOpenMagicIntake}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-md bg-[#6366F1] hover:bg-[#4F46E5] px-3 py-2 text-[12.5px] font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{t.nav.aiMagicIntake}</span>
            </button>

            <button
              type="button"
              onClick={onOpenNewProject}
              className="hidden md:inline-flex items-center gap-1.5 rounded-md border border-[#23283B] bg-[#121520] hover:bg-[#181C2B] px-3 py-2 text-[12.5px] font-medium text-[#F4F5F8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 text-[#8E95AD]" />
              <span>{t.nav.newProject}</span>
            </button>
          </div>
        </header>

        {/* Sleek Dismissible Demo AI Mode Banner */}
        {health?.aiMode === 'DEMO' && !bannerDismissed && (
          <div className="border-b border-amber-500/25 bg-amber-500/[0.07] px-4 sm:px-6 py-2.5 flex items-center justify-between gap-4 text-[12.5px]">
            <div className="flex items-center gap-2.5 text-amber-200/95 min-w-0">
              <Info className="h-4 w-4 text-amber-400 shrink-0" />
              <p className="leading-snug">
                <span className="font-medium text-amber-300">{t.nav.demoModeActive}</span>{' '}
                {t.nav.demoModeBody}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setBannerDismissed(true)}
              aria-label={t.nav.closeNav}
              className="text-amber-300/70 hover:text-amber-200 p-1 shrink-0 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Viewport Content */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-8 pt-5 pb-24 lg:py-6">
          {children}
        </main>

        {/* Mobile Bottom Navigation Bar */}
        <nav
          aria-label="Mobile navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[#23283B] bg-[#0D0F17]/95 backdrop-blur-md pb-safe"
        >
          <div className="grid grid-cols-5 h-16 items-center px-1">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1 py-1.5 text-[10.5px] font-medium transition-colors ${
                  isActive ? 'text-[#818CF8]' : 'text-[#8E95AD]'
                }`
              }
            >
              <FolderKanban className="h-5 w-5" />
              <span className="truncate max-w-[64px]">{t.nav.pipeline}</span>
            </NavLink>

            <NavLink
              to="/todos"
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1 py-1.5 text-[10.5px] font-medium transition-colors ${
                  isActive ? 'text-[#818CF8]' : 'text-[#8E95AD]'
                }`
              }
            >
              <ListTodo className="h-5 w-5" />
              <span className="truncate max-w-[64px]">{lang === 'fa' ? 'کارها' : 'To-Do'}</span>
            </NavLink>

            <button
              type="button"
              onClick={onOpenMagicIntake}
              className="flex flex-col items-center justify-center gap-1 py-1.5 text-[10.5px] font-medium text-[#818CF8] active:scale-95 transition-transform cursor-pointer"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#6366F1] text-white shadow-sm">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
              <span className="truncate max-w-[64px]">{lang === 'fa' ? 'هوشمند' : 'AI'}</span>
            </button>

            <NavLink
              to="/calendar"
              className={({ isActive }) =>
                `relative flex flex-col items-center justify-center gap-1 py-1.5 text-[10.5px] font-medium transition-colors ${
                  isActive ? 'text-[#818CF8]' : 'text-[#8E95AD]'
                }`
              }
            >
              <div className="relative">
                <Calendar className="h-5 w-5" />
                {reminders.length > 0 && (
                  <span className="absolute -top-1.5 -end-2 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-[#090A0F] font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {toLocalizedDigits(reminders.length, lang)}
                  </span>
                )}
              </div>
              <span className="truncate max-w-[64px]">{lang === 'fa' ? 'تقویم' : 'Calendar'}</span>
            </NavLink>

            <button
              type="button"
              onClick={onOpenNewProject}
              className="flex flex-col items-center justify-center gap-1 py-1.5 text-[10.5px] font-medium text-[#8E95AD] hover:text-white active:scale-95 transition-transform cursor-pointer"
            >
              <Plus className="h-5 w-5" />
              <span className="truncate max-w-[64px]">{lang === 'fa' ? 'جدید' : 'New'}</span>
            </button>
          </div>
        </nav>

        <ThemeSettingsModal open={themeOpen} onClose={() => setThemeOpen(false)} />
      </div>
    </div>
  );
}
