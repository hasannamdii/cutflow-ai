import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Calendar,
  Globe,
  HelpCircle,
  ListTodo,
  Moon,
  Palette,
  PlusCircle,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useLanguage } from '../lib/i18n';
import { toLocalizedDigits } from '../lib/jalali';
import { useTheme } from '../lib/theme';
import type { AppHealthStatus, ProjectDTO, ReminderAlertDTO } from '../types';
import { HelpCenterModal } from './HelpCenterModal';
import { ReminderBell } from './ReminderBell';
import { ThemeSettingsModal } from './ThemeSettingsModal';

interface StudioShellProps {
  breadcrumb?: React.ReactNode;
  projects: ProjectDTO[];
  health: AppHealthStatus | null;
  reminders: ReminderAlertDTO[];
  onCompleteTaskReminder: (taskId: string) => Promise<void>;
  onDismissReminder: (alert: ReminderAlertDTO) => Promise<void>;
  onOpenMagicIntake?: () => void;
  onOpenNewProject?: () => void;
  onReplayOnboarding?: () => void;
  children: React.ReactNode;
}

export function StudioShell({
  projects,
  health,
  reminders,
  onCompleteTaskReminder,
  onDismissReminder,
  onReplayOnboarding,
  children,
}: StudioShellProps) {
  const location = useLocation();
  const { lang, toggleLang } = useLanguage();
  const { mode, toggleMode } = useTheme();
  const [themeOpen, setThemeOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const isFa = lang === 'fa';
  const activeCount = projects.filter((p) => p.status !== 'DELIVERED').length;

  let pageTitle = isFa ? 'برنامه‌ریزی' : 'Schedule';
  let monoSubtitle = isFa
    ? `${toLocalizedDigits(activeCount, lang)} پروژه فعال`
    : `${activeCount} ACTIVE CUTS`;

  if (location.pathname === '/todos') {
    pageTitle = isFa ? 'لیست کارها' : 'To-Do List';
    monoSubtitle = isFa ? 'مدیریت تسک‌ها و زیرموردها' : 'DAILY PRODUCTION QUEUE';
  } else if (location.pathname === '/new-project') {
    pageTitle = isFa ? 'اضافه کردن پروژه' : 'New Project';
    monoSubtitle = isFa ? 'ثبت سریع بریف و خروجی' : 'DELIVERABLE INTAKE';
  } else if (location.pathname === '/agent') {
    pageTitle = isFa ? 'دستیار هوشمند' : 'AI Agent';
    monoSubtitle =
      health?.aiMode === 'LIVE'
        ? isFa
          ? 'هوش مصنوعی فعال • آماده دستور'
          : 'GEMINI LIVE • READY'
        : isFa
          ? 'حالت آفلاین هوشمند'
          : 'SMART ASSISTANT';
  } else if (location.pathname.startsWith('/projects/')) {
    const projectId = location.pathname.replace('/projects/', '');
    const current = projects.find((p) => p.id === projectId);
    pageTitle = current?.title ?? (isFa ? 'جزئیات پروژه' : 'Project');
    monoSubtitle = current?.trackingCode ?? (isFa ? 'فضای کاری پروژه' : 'PROJECT WORKSPACE');
  }

  const navItems = [
    {
      to: '/',
      end: true,
      icon: Calendar,
      label: isFa ? 'برنامه‌ریزی' : 'Schedule',
    },
    {
      to: '/todos',
      end: false,
      icon: ListTodo,
      label: isFa ? 'تو دو لیست' : 'To-Do List',
    },
    {
      to: '/new-project',
      end: false,
      icon: PlusCircle,
      label: isFa ? 'پروژه جدید' : 'Add Project',
    },
    {
      to: '/agent',
      end: false,
      icon: Sparkles,
      label: isFa ? 'هوش مصنوعی' : 'AI Agent',
    },
  ];

  return (
    <div className="min-h-screen cf-app-bg flex flex-col">
      <div className="w-full max-w-[540px] md:max-w-4xl lg:max-w-5xl mx-auto flex-1 flex flex-col pb-32">
        {/* Frosted iOS Sticky Header with Safe-Area Top */}
        <header className="sticky top-0 z-20 cf-glass-header px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3 flex items-end justify-between gap-2">
          <div className="min-w-0 flex flex-col gap-0.5">
            <span className="font-mono text-[11px] font-medium text-[#818CF8] tabular-nums truncate">
              {monoSubtitle}
            </span>
            <h1 className="font-display text-[26px] leading-[32px] font-bold tracking-tight text-[#F4F5F8] truncate">
              {pageTitle}
            </h1>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 pb-0.5">
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              aria-label={isFa ? 'راهنما' : 'Help'}
              title={isFa ? 'راهنما' : 'Help'}
              className="inline-flex items-center justify-center w-10 h-10 rounded-full cf-glass text-[#818CF8] hover:opacity-85 transition-opacity cursor-pointer"
            >
              <HelpCircle className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={toggleMode}
              aria-label={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={mode === 'dark' ? 'Light Mode' : 'Dark Mode'}
              className="inline-flex items-center justify-center w-10 h-10 rounded-full cf-glass text-[#818CF8] hover:opacity-85 transition-opacity cursor-pointer"
            >
              {mode === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => setThemeOpen(true)}
              aria-label="Theme & Color Picker"
              title={isFa ? 'تم و رنگ‌بندی' : 'Theme & Colors'}
              className="inline-flex items-center justify-center w-10 h-10 rounded-full cf-glass text-[#818CF8] hover:opacity-85 transition-opacity cursor-pointer"
            >
              <Palette className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={toggleLang}
              aria-label="Switch language"
              className="inline-flex items-center gap-1 h-10 px-3 rounded-full cf-glass text-[12px] font-semibold text-[#C5CBDC] hover:opacity-85 transition-opacity cursor-pointer"
            >
              <Globe className="h-3.5 w-3.5 text-[#818CF8]" />
              <span>{lang === 'fa' ? 'EN' : 'فا'}</span>
            </button>

            <ReminderBell
              reminders={reminders}
              onCompleteTask={onCompleteTaskReminder}
              onDismissReminder={onDismissReminder}
            />
          </div>
        </header>

        {/* Viewport Content */}
        <main className="flex-1 px-4 pt-4">{children}</main>
      </div>

      {/* Floating Frosted iOS 4-Tab Bar */}
      <nav
        aria-label="Primary navigation"
        className="fixed bottom-3 inset-x-3 max-w-[496px] md:max-w-xl mx-auto z-30 rounded-2xl cf-glass shadow-xl px-2 py-1.5 grid grid-cols-4 gap-1 pb-[max(0.375rem,env(safe-area-inset-bottom))]"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition-colors ${
                  isActive
                    ? 'text-[#818CF8] bg-[#6366F1]/10'
                    : 'text-[#8E95AD] hover:text-[#F4F5F8]'
                }`
              }
            >
              <Icon className="h-5 w-5" />
              <span className="text-[11px] font-semibold truncate max-w-[78px]">
                {item.label}
              </span>
            </NavLink>
          );
        })}
      </nav>

      <ThemeSettingsModal
        open={themeOpen}
        onClose={() => setThemeOpen(false)}
        onReplayOnboarding={onReplayOnboarding}
      />
      <HelpCenterModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
}
