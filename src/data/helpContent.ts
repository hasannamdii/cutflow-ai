import type { AppLanguage } from '../types';

export interface OnboardingCard {
  title: string;
  body: string;
}

export interface ScreenHelpTopic {
  id: string;
  routePrefix: string;
  title: string;
  bullets: string[];
}

export function getOnboardingCards(lang: AppLanguage): OnboardingCard[] {
  if (lang === 'fa') {
    return [
      {
        title: 'پایپ‌لاین تدوین ویدیو در یک نگاه',
        body: 'تمام پروژه‌ها، ددلاین‌ها و کارهای روزانه شما با تقویم شمسی و میلادی در تب «برنامه‌ریزی» و «تو دو لیست» مرتب می‌شوند.',
      },
      {
        title: 'دستیار هوشمند با تأیید خودتان',
        body: 'در تب «هوش مصنوعی» می‌توانید پیام مشتری یا دستور بسپارید؛ دستیار پیش‌نویس تسک یا پروژه را آماده می‌کند و فقط با تأیید شما ثبت می‌شود.',
      },
      {
        title: 'حفظ حریم خصوصی و بکاپ محلی',
        body: 'داده‌های شما روی دستگاه خودتان ذخیره می‌شود. هر زمان از بخش تنظیمات می‌توانید خروجی بکاپ بگیرید یا تم و کلید AI خودتان را تنظیم کنید.',
      },
    ];
  }
  return [
    {
      title: 'Your Video Production Pipeline',
      body: 'Track every edit, hard deadline, and daily task with Jalali & Gregorian dates across Schedule and To-Do List.',
    },
    {
      title: 'AI Agent With Full Control',
      body: 'Paste client messages or ask for a schedule in AI Agent. Nothing is saved until you review and confirm.',
    },
    {
      title: 'Local-First & Portable Backups',
      body: 'Your projects and tasks stay on your device. Export JSON backups, customize theme colors, or connect your own AI key anytime.',
    },
  ];
}

export function getHelpTopics(lang: AppLanguage): ScreenHelpTopic[] {
  if (lang === 'fa') {
    return [
      {
        id: 'schedule',
        routePrefix: '/',
        title: 'برنامه‌ریزی و تقویم',
        bullets: [
          'نوار ۵ روزه بالا و حالت تقویم کامل ماهانه/هفتگی برای دیدن تمام ددلاین‌ها.',
          'کارت بالای صفحه نزدیک‌ترین ددلاین فعال را نشان می‌دهد.',
          'با زدن هر پروژه وارد فضای کاری کامل آن (فوتیج، رفرنس، چک‌لیست اصلاحات) می‌شوید.',
        ],
      },
      {
        id: 'todos',
        routePrefix: '/todos',
        title: 'تو دو لیست و زیرموردها',
        bullets: [
          'برای هر تاریخ دلخواه تسک بسازید و یادآور (همان‌روز، ۱ روز قبل، ۲ روز قبل) بگذارید.',
          'روی آیکون ویرایش بزنید تا عنوان، تاریخ، اولویت یا پروژه متصل را تغییر دهید.',
          'زیرموردها داخل خود تسک ذخیره می‌شوند و با حذف تسک با قابلیت «واگرد» قابل بازیابی هستند.',
        ],
      },
      {
        id: 'new-project',
        routePrefix: '/new-project',
        title: 'اضافه کردن پروژه',
        bullets: [
          'عنوان، نام مشتری، نسبت تصویر (۹:۱۶، ۱۶:۹، ۱:۱)، نوع ویدیو و ددلاین را ثبت کنید.',
          'اگر هنوز پروژه‌ای ندارید می‌توانید با دکمه «ساخت پروژه نمونه» ساختار را آزمایش کنید.',
        ],
      },
      {
        id: 'agent',
        routePrefix: '/agent',
        title: 'دستیار هوشمند (AI Agent)',
        bullets: [
          'دستورهایی مثل «یه تسک بزن برای فردا خروجی ریلز» یا پیام مشتری را بفرستید.',
          'هیچ تسک یا پروژه‌ای بدون زدن دکمه «تأیید و ثبت» ساخته نمی‌شود.',
          'اگر پاسخ AI مناسب نبود می‌توانید با دکمه «گزارش پاسخ» آن را علامت بزنید.',
        ],
      },
      {
        id: 'project',
        routePrefix: '/projects/',
        title: 'فضای کاری پروژه',
        bullets: [
          'لینک‌های فوتیج خام، رفرنس‌ها و چک‌لیست اصلاحات مشتری را یکجا نگه دارید.',
          'حذف پروژه همیشه نیاز به تأیید دارد تا اطلاعات تصادفی پاک نشود.',
        ],
      },
    ];
  }
  return [
    {
      id: 'schedule',
      routePrefix: '/',
      title: 'Schedule & Calendar',
      bullets: [
        'Switch between the 5-day strip and full Month/Week calendar views.',
        'The hero card highlights your next active hard-lock deadline.',
        'Tap any project to open its full workspace (footage, references, revisions).',
      ],
    },
    {
      id: 'todos',
      routePrefix: '/todos',
      title: 'To-Do List & Subtasks',
      bullets: [
        'Create tasks for any date with custom reminders (same day, 1 day, 2 days).',
        'Edit title, date, priority, reminder, or linked project inline.',
        'Deleting a task offers an instant Undo button.',
      ],
    },
    {
      id: 'new-project',
      routePrefix: '/new-project',
      title: 'Add Project',
      bullets: [
        'Capture title, client, aspect ratio (9:16, 16:9, 1:1), video type, and deadline.',
        'Load an optional fictional sample project when starting with an empty workspace.',
      ],
    },
    {
      id: 'agent',
      routePrefix: '/agent',
      title: 'AI Agent',
      bullets: [
        'Ask questions, paste client briefs, or request tasks in English or Persian.',
        'Proposed tasks and projects always wait for your explicit confirmation.',
        'Use the Report button on any AI message to flag inappropriate output.',
      ],
    },
    {
      id: 'project',
      routePrefix: '/projects/',
      title: 'Project Workspace',
      bullets: [
        'Manage raw footage links, visual references, and client revision checklists.',
        'Project deletion requires confirmation to prevent accidental data loss.',
      ],
    },
  ];
}
