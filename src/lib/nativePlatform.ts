import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Share } from '@capacitor/share';
import type { DailyTaskDTO, ProjectDTO } from '../types';

function hashToInt(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % 2_000_000_000 || 1;
}

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

export async function ensureNotificationPermission(): Promise<boolean> {
  if (!isNativeApp()) return false;
  try {
    const check = await LocalNotifications.checkPermissions();
    if (check.display === 'granted') return true;
    const req = await LocalNotifications.requestPermissions();
    return req.display === 'granted';
  } catch {
    return false;
  }
}

export async function syncTaskNotification(task: DailyTaskDTO): Promise<void> {
  if (!isNativeApp()) return;
  const notifId = hashToInt(`task_${task.id}`);
  try {
    await LocalNotifications.cancel({ notifications: [{ id: notifId }] });
    if (task.completed || task.reminderDaysBefore === null || task.reminderDismissed) return;

    const granted = await ensureNotificationPermission();
    if (!granted) return;

    const match = task.dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return;
    const fireAt = new Date(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]) - task.reminderDaysBefore,
      9,
      0,
      0,
      0
    );
    if (fireAt.getTime() <= Date.now()) return;

    await LocalNotifications.schedule({
      notifications: [
        {
          id: notifId,
          channelId: 'cutflow_reminders',
          title: 'CutFlow AI',
          body: task.title,
          schedule: { at: fireAt },
          extra: { route: '/todos', taskId: task.id },
        },
      ],
    });
  } catch {
    // non-fatal on unsupported environments
  }
}

export async function cancelTaskNotification(taskId: string): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await LocalNotifications.cancel({ notifications: [{ id: hashToInt(`task_${taskId}`) }] });
  } catch {
    // ignore
  }
}

export async function syncProjectNotification(project: ProjectDTO): Promise<void> {
  if (!isNativeApp()) return;
  const notifId = hashToInt(`proj_${project.id}`);
  try {
    await LocalNotifications.cancel({ notifications: [{ id: notifId }] });
    if (project.status === 'DELIVERED') return;

    const granted = await ensureNotificationPermission();
    if (!granted) return;

    const d = new Date(project.deadline);
    if (Number.isNaN(d.getTime())) return;
    const fireAt = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, 9, 0, 0, 0);
    if (fireAt.getTime() <= Date.now()) return;

    await LocalNotifications.schedule({
      notifications: [
        {
          id: notifId,
          channelId: 'cutflow_reminders',
          title: 'CutFlow AI — Deadline',
          body: `${project.title} (${project.clientName})`,
          schedule: { at: fireAt },
          extra: { route: `/projects/${project.id}`, projectId: project.id },
        },
      ],
    });
  } catch {
    // ignore
  }
}

export async function cancelProjectNotification(projectId: string): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await LocalNotifications.cancel({ notifications: [{ id: hashToInt(`proj_${projectId}`) }] });
  } catch {
    // ignore
  }
}

export async function exportTextFile(
  content: string,
  filename: string,
  mimeType = 'text/plain;charset=utf-8'
): Promise<void> {
  if (isNativeApp()) {
    const saved = await Filesystem.writeFile({
      path: filename,
      data: content,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    await Share.share({
      title: filename,
      url: saved.uri,
      dialogTitle: filename,
    });
    return;
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function exportBackupFile(jsonText: string, filename: string): Promise<void> {
  return exportTextFile(jsonText, filename, 'application/json');
}

export function initNativeNotifications(
  onNavigate?: (route: string) => void
): () => void {
  if (!isNativeApp()) return () => {};
  let disposed = false;
  let handle: { remove: () => Promise<void> } | null = null;

  void (async () => {
    try {
      await LocalNotifications.createChannel({
        id: 'cutflow_reminders',
        name: 'CutFlow Reminders',
        description: 'Deadlines and daily editing tasks',
        importance: 4,
      });
    } catch {
      // ignore on iOS or unsupported devices
    }
    if (disposed || !onNavigate) return;
    try {
      const listener = await LocalNotifications.addListener('localNotificationActionPerformed', (ev) => {
        const route = (ev.notification?.extra as { route?: string } | undefined)?.route;
        if (route) onNavigate(route);
      });
      if (disposed) {
        void listener.remove();
      } else {
        handle = listener;
      }
    } catch {
      // ignore
    }
  })();

  return () => {
    disposed = true;
    void handle?.remove();
  };
}

export function registerHardwareBackHandler(onBack: () => boolean): () => void {
  if (!isNativeApp()) return () => {};
  let disposed = false;
  let handle: { remove: () => Promise<void> } | null = null;
  void CapApp.addListener('backButton', ({ canGoBack }) => {
    const handled = onBack();
    if (!handled && !canGoBack) {
      void CapApp.exitApp();
    }
  }).then((h) => {
    if (disposed) {
      void h.remove();
    } else {
      handle = h;
    }
  });

  return () => {
    disposed = true;
    void handle?.remove();
  };
}

export async function triggerHaptic(kind: 'light' | 'medium' | 'success' = 'light'): Promise<void> {
  if (!isNativeApp()) return;
  try {
    if (kind === 'success') {
      await Haptics.notification({ type: NotificationType.Success });
    } else {
      await Haptics.impact({ style: kind === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light });
    }
  } catch {
    // ignore haptic errors
  }
}
