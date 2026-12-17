import React from 'react';
import { exportBackupFile } from '../lib/nativePlatform';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message ?? 'Unexpected error' };
  }

  private async exportEmergencyBackup() {
    try {
      const parseSafeArray = (key: string): unknown[] => {
        const raw = window.localStorage.getItem(key);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
      };
      const payload = {
        schemaVersion: 1,
        app: 'CutFlow AI',
        exportedAt: new Date().toISOString(),
        projects: parseSafeArray('cutflow_offline_projects_v1'),
        tasks: parseSafeArray('cutflow_offline_tasks_v1'),
      };
      await exportBackupFile(
        JSON.stringify(payload, null, 2),
        `cutflow-emergency-backup-${Date.now()}.json`
      );
    } catch {
      // ignore
    }
  }

  override render() {
    if (this.state.hasError) {
      const isFa =
        typeof document !== 'undefined' && document.documentElement.lang === 'fa';
      return (
        <div className="min-h-screen cf-app-bg flex items-center justify-center p-6">
          <div className="max-w-sm w-full rounded-3xl cf-glass p-6 text-center space-y-4">
            <h1 className="font-display text-[18px] font-bold text-[#F4F5F8]">
              CutFlow AI
            </h1>
            <p className="text-[13px] text-[#8E95AD]">
              {isFa
                ? `خطای غیرمنتظره‌ای رخ داد: ${this.state.message}`
                : this.state.message}
            </p>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="w-full rounded-full bg-[#6366F1] py-2.5 text-[13px] font-semibold text-white cursor-pointer"
              >
                {isFa ? 'بارگذاری مجدد برنامه' : 'Reload App'}
              </button>
              <button
                type="button"
                onClick={() => void this.exportEmergencyBackup()}
                className="w-full rounded-full border border-[var(--cf-border)] py-2 text-[12.5px] font-medium text-[#818CF8] cursor-pointer"
              >
                {isFa ? 'خروجی بکاپ اضطراری (JSON)' : 'Export Emergency Backup'}
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
