import React, { useRef, useState } from 'react';
import {
  Cpu,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Moon,
  Palette,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sun,
  Type,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  AI_PROVIDERS,
  getProviderMeta,
  readAiSettings,
  saveAiSettings,
} from '../lib/aiSettings';
import { exportBackupFile } from '../lib/nativePlatform';
import { dateKeyFromDate } from '../types';
import { useLanguage } from '../lib/i18n';
import { ACCENT_PRESETS, useTheme } from '../lib/theme';
import type { AiProviderId, UserAiConfig } from '../types';
import { useToast } from './ToastProvider';

interface ThemeSettingsModalProps {
  open: boolean;
  onClose: () => void;
  onReplayOnboarding?: () => void;
}

export function ThemeSettingsModal({
  open,
  onClose,
  onReplayOnboarding,
}: ThemeSettingsModalProps) {
  const { lang } = useLanguage();
  const { notify } = useToast();
  const { mode, setMode, accentColor, setAccentColor, fontPreset, setFontPreset, resetTheme } =
    useTheme();
  const isFa = lang === 'fa';
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [aiConfig, setAiConfig] = useState<UserAiConfig>(readAiSettings);
  const [showKey, setShowKey] = useState(false);
  const [customModelMode, setCustomModelMode] = useState(false);
  const [fetchedModels, setFetchedModels] = useState<string[]>([]);
  const [fetchingModels, setFetchingModels] = useState(false);

  if (!open) return null;

  const providerMeta = getProviderMeta(aiConfig.provider);
  const modelChoices = Array.from(
    new Set([...fetchedModels, ...providerMeta.presetModels, aiConfig.model].filter(Boolean))
  );

  const handleProviderChange = (nextProvider: AiProviderId) => {
    const meta = getProviderMeta(nextProvider);
    setFetchedModels([]);
    setCustomModelMode(false);
    setAiConfig((prev) => ({
      ...prev,
      provider: nextProvider,
      baseUrl: meta.defaultBaseUrl,
      model: meta.presetModels[0],
    }));
  };

  const handleFetchModels = async () => {
    setFetchingModels(true);
    try {
      const list = await api.fetchAiModels(aiConfig);
      if (list.length > 0) {
        setFetchedModels(list);
        if (!list.includes(aiConfig.model)) {
          setAiConfig((prev) => ({ ...prev, model: list[0] }));
        }
        notify(
          isFa
            ? `${list.length} مدل از سرویس دریافت شد`
            : `Loaded ${list.length} models from API`
        );
      } else {
        notify(isFa ? 'مدلی یافت نشد' : 'No models returned', 'info');
      }
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setFetchingModels(false);
    }
  };

  const handleSaveAiConfig = () => {
    saveAiSettings({
      ...aiConfig,
      apiKey: aiConfig.apiKey.trim(),
      baseUrl: aiConfig.baseUrl.trim() || providerMeta.defaultBaseUrl,
      model: aiConfig.model.trim() || providerMeta.presetModels[0],
    });
    notify(isFa ? 'تنظیمات هوش مصنوعی ذخیره شد' : 'AI settings saved');
  };

  const handleExportBackup = async () => {
    try {
      const jsonText = await api.exportBackup();
      const filename = `cutflow-backup-${dateKeyFromDate(new Date())}.json`;
      await exportBackupFile(jsonText, filename);
      notify(isFa ? 'فایل بکاپ آماده شد' : 'Backup exported');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await api.importBackup(String(reader.result ?? ''));
        notify(
          isFa
            ? `${res.projectsCount} پروژه و ${res.tasksCount} کار بازیابی شد — در حال بازنشانی...`
            : `Restored ${res.projectsCount} projects & ${res.tasksCount} tasks — reloading...`
        );
        setTimeout(() => window.location.reload(), 600);
      } catch (err) {
        notify((err as Error).message, 'error');
      }
    };
    reader.readAsText(file);
  };

  const handleRevokeConsent = () => {
    try {
      window.localStorage.removeItem('cutflow_ai_consent_v1');
      notify(isFa ? 'اجازه ارسال داده به AI لغو شد' : 'AI consent revoked', 'info');
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl cf-glass shadow-2xl pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 border-b border-[var(--cf-border)] cf-glass-header">
          <div className="flex items-center gap-2.5">
            <Palette className="h-4 w-4 text-[#818CF8]" />
            <h2 className="font-display text-[16px] font-semibold text-[#F4F5F8]">
              {isFa ? 'تنظیمات، هوش مصنوعی و ظاهر' : 'Settings, AI & Appearance'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[var(--cf-surface-high)] text-[#8E95AD] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-6">
          {/* Dark / Light Mode */}
          <div className="space-y-2">
            <label className="block text-[12px] font-semibold text-[#8E95AD]">
              {isFa ? 'حالت نمایش (شب / روز)' : 'Display Mode'}
            </label>
            <div className="grid grid-cols-2 gap-2 rounded-full bg-[var(--cf-surface-high)] p-1">
              <button
                type="button"
                onClick={() => setMode('dark')}
                className={`flex items-center justify-center gap-2 rounded-full py-2 text-[13px] font-semibold transition-all cursor-pointer ${
                  mode === 'dark'
                    ? 'bg-[#6366F1] text-white shadow-sm'
                    : 'text-[#8E95AD] hover:text-[#F4F5F8]'
                }`}
              >
                <Moon className="h-4 w-4" />
                <span>{isFa ? 'حالت شب' : 'Dark'}</span>
              </button>

              <button
                type="button"
                onClick={() => setMode('light')}
                className={`flex items-center justify-center gap-2 rounded-full py-2 text-[13px] font-semibold transition-all cursor-pointer ${
                  mode === 'light'
                    ? 'bg-[#6366F1] text-white shadow-sm'
                    : 'text-[#8E95AD] hover:text-[#F4F5F8]'
                }`}
              >
                <Sun className="h-4 w-4" />
                <span>{isFa ? 'حالت روز' : 'Light'}</span>
              </button>
            </div>
          </div>

          {/* Color Picker + Presets */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-[12px] font-semibold text-[#8E95AD]">
                {isFa ? 'تم رنگی کل برنامه (Color Picker)' : 'Global Theme Color'}
              </label>
              <span className="font-mono text-[11.5px] text-[#8E95AD] uppercase">{accentColor}</span>
            </div>

            <div className="flex items-center gap-3 rounded-2xl bg-[var(--cf-surface-high)] p-3">
              <input
                type="color"
                aria-label={isFa ? 'انتخاب رنگ دلخواه' : 'Pick custom accent color'}
                value={accentColor}
                onChange={(e) => setAccentColor(e.target.value)}
                className="h-9 w-11 rounded-xl border border-[var(--cf-border)] bg-transparent cursor-pointer shrink-0"
              />
              <div className="flex flex-wrap items-center gap-2.5 flex-1">
                {ACCENT_PRESETS.map((preset) => {
                  const active = accentColor.toLowerCase() === preset.hex.toLowerCase();
                  return (
                    <button
                      key={preset.hex}
                      type="button"
                      title={preset.name}
                      onClick={() => setAccentColor(preset.hex)}
                      style={{ backgroundColor: preset.hex }}
                      className={`h-7 w-7 rounded-full transition-transform cursor-pointer ${
                        active ? 'ring-2 ring-white ring-offset-2 ring-offset-[#191C22] scale-110' : 'hover:scale-105'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          {/* Font Style */}
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-[12px] font-semibold text-[#8E95AD]">
              <Type className="h-3.5 w-3.5" />
              <span>{isFa ? 'سبک تایپوگرافی' : 'Typography'}</span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setFontPreset('modern')}
                className={`rounded-2xl border px-3.5 py-2.5 text-start transition-colors cursor-pointer ${
                  fontPreset === 'modern'
                    ? 'border-[#6366F1] bg-[#6366F1]/15 text-[#F4F5F8]'
                    : 'border-[var(--cf-border)] bg-[var(--cf-surface-high)] text-[#8E95AD]'
                }`}
              >
                <p className="text-[13px] font-semibold">
                  {isFa ? 'اپلی مدرن (وزیرمتن)' : 'Apple Modern'}
                </p>
                <p className="text-[11px] opacity-75 mt-0.5">
                  {isFa ? 'خوانا و تمیز' : 'Plus Jakarta & Instrument'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setFontPreset('editorial')}
                className={`rounded-2xl border px-3.5 py-2.5 text-start transition-colors cursor-pointer ${
                  fontPreset === 'editorial'
                    ? 'border-[#6366F1] bg-[#6366F1]/15 text-[#F4F5F8]'
                    : 'border-[var(--cf-border)] bg-[var(--cf-surface-high)] text-[#8E95AD]'
                }`}
              >
                <p className="text-[13px] font-semibold">
                  {isFa ? 'تیتر ضخیم و پرقدرت' : 'Bold Studio'}
                </p>
                <p className="text-[11px] opacity-75 mt-0.5">
                  {isFa ? 'کنتراست بیشتر تیترها' : 'High-contrast headers'}
                </p>
              </button>
            </div>
          </div>

          {/* COMPLETE AI & API SETTINGS */}
          <section className="rounded-2xl border border-[var(--cf-border)] bg-[var(--cf-surface-high)] p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cpu className="h-4 w-4 text-[#818CF8]" />
                <h3 className="text-[13.5px] font-semibold text-[#F4F5F8]">
                  {isFa ? 'تنظیمات کامل API و مدل هوش مصنوعی' : 'AI Provider & Model Settings'}
                </h3>
              </div>

              <button
                type="button"
                onClick={() =>
                  setAiConfig((prev) => ({ ...prev, enabled: !prev.enabled }))
                }
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                  aiConfig.enabled
                    ? 'bg-emerald-500/20 text-emerald-400'
                    : 'bg-rose-500/20 text-rose-400'
                }`}
              >
                {aiConfig.enabled
                  ? isFa
                    ? 'هوش مصنوعی روشن'
                    : 'AI Enabled'
                  : isFa
                    ? 'حالت آفلاین'
                    : 'Offline Only'}
              </button>
            </div>

            {/* Provider Select */}
            <div className="space-y-1">
              <label className="block text-[11.5px] font-medium text-[#8E95AD]">
                {isFa ? 'سرویس‌دهنده (Provider)' : 'AI Provider'}
              </label>
              <select
                value={aiConfig.provider}
                onChange={(e) => handleProviderChange(e.target.value as AiProviderId)}
                className="w-full rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 py-2 text-[12.5px] text-[#F4F5F8] focus:outline-none"
              >
                {AI_PROVIDERS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {isFa ? p.labelFa : p.label}
                  </option>
                ))}
              </select>
            </div>

            {/* API Key */}
            <div className="space-y-1">
              <label className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#8E95AD]">
                <KeyRound className="h-3 w-3" />
                <span>{isFa ? 'کلید API (اختیاری در نسخه ویندوز)' : 'API Key'}</span>
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={aiConfig.apiKey}
                  onChange={(e) => setAiConfig((prev) => ({ ...prev, apiKey: e.target.value }))}
                  placeholder={providerMeta.keyPlaceholder}
                  className="flex-1 min-w-0 rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 py-2 text-[12.5px] text-[#F4F5F8] placeholder-[#646C85] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  aria-label="Toggle key visibility"
                  className="rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface)] p-2 text-[#8E95AD] hover:text-white cursor-pointer"
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {/* Base URL */}
            <div className="space-y-1">
              <label className="block text-[11.5px] font-medium text-[#8E95AD]">
                {isFa ? 'آدرس سرور API (Base URL)' : 'API Base URL'}
              </label>
              <input
                type="url"
                value={aiConfig.baseUrl}
                onChange={(e) => setAiConfig((prev) => ({ ...prev, baseUrl: e.target.value }))}
                placeholder={providerMeta.defaultBaseUrl}
                className="w-full rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 py-2 text-[12px] font-mono text-[#F4F5F8] placeholder-[#646C85] focus:outline-none"
              />
            </div>

            {/* Model Picker + Fetch Models */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11.5px] font-medium text-[#8E95AD]">
                  {isFa ? 'انتخاب مدل متناسب با API' : 'Model Selection'}
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCustomModelMode((v) => !v)}
                    className="text-[11px] font-semibold text-[#818CF8] cursor-pointer"
                  >
                    {customModelMode
                      ? isFa
                        ? 'لیست مدل‌ها'
                        : 'Preset List'
                      : isFa
                        ? 'ورود دستی مدل'
                        : 'Custom ID'}
                  </button>
                  <button
                    type="button"
                    disabled={fetchingModels}
                    onClick={() => void handleFetchModels()}
                    className="inline-flex items-center gap-1 rounded-full bg-[#6366F1]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#818CF8] cursor-pointer disabled:opacity-50"
                  >
                    {fetchingModels ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3 w-3" />
                    )}
                    <span>{isFa ? 'دریافت مدل‌ها' : 'Fetch Models'}</span>
                  </button>
                </div>
              </div>

              {customModelMode ? (
                <input
                  type="text"
                  value={aiConfig.model}
                  onChange={(e) => setAiConfig((prev) => ({ ...prev, model: e.target.value }))}
                  placeholder="gemini-2.5-flash"
                  className="w-full rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 py-2 text-[12.5px] text-[#F4F5F8] focus:outline-none"
                />
              ) : (
                <select
                  value={aiConfig.model}
                  onChange={(e) => setAiConfig((prev) => ({ ...prev, model: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface)] px-3 py-2 text-[12.5px] text-[#F4F5F8] focus:outline-none"
                >
                  {modelChoices.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Temperature Slider */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11.5px] text-[#8E95AD]">
                <span>{isFa ? 'میزان خلاقیت مدل (Temperature)' : 'Temperature'}</span>
                <span className="font-mono">{aiConfig.temperature.toFixed(1)}</span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.1"
                value={aiConfig.temperature}
                onChange={(e) =>
                  setAiConfig((prev) => ({ ...prev, temperature: Number(e.target.value) }))
                }
                className="w-full accent-[#6366F1] cursor-pointer"
              />
            </div>

            <button
              type="button"
              onClick={handleSaveAiConfig}
              className="w-full rounded-xl bg-[#6366F1] hover:bg-[#4F46E5] py-2 text-[12.5px] font-semibold text-white cursor-pointer"
            >
              {isFa ? 'ذخیره تنظیمات هوش مصنوعی' : 'Save AI Configuration'}
            </button>
          </section>

          {/* Backup & Restore */}
          <div className="space-y-2">
            <label className="block text-[12px] font-semibold text-[#8E95AD]">
              {isFa ? 'پشتیبان‌گیری از داده‌های گوشی' : 'Local Data Backup'}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleExportBackup}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface-high)] py-2 text-[12px] font-semibold text-[#F4F5F8] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-[#818CF8]" />
                <span>{isFa ? 'خروجی بکاپ' : 'Export JSON'}</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--cf-border)] bg-[var(--cf-surface-high)] py-2 text-[12px] font-semibold text-[#F4F5F8] cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5 text-[#818CF8]" />
                <span>{isFa ? 'بازیابی بکاپ' : 'Import JSON'}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                onChange={handleImportBackup}
                className="hidden"
              />
            </div>
          </div>

          {/* Privacy, Consent & Onboarding Replay */}
          <div className="rounded-2xl bg-[var(--cf-surface-high)] p-3.5 space-y-2.5 text-[12px] text-[#8E95AD]">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                {isFa
                  ? 'CutFlow AI نسخه ۱.۰.۰ — داده‌های پروژه روی دستگاه ذخیره می‌شوند و تنها با رضایت شما به ارائه‌دهنده AI ارسال می‌گردند. پشتیبانی: support@cutflow.ai'
                  : 'CutFlow AI v1.0.0 — Projects stay on your device and prompts are sent to your chosen AI provider only with consent. Support: support@cutflow.ai'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11.5px]">
              <a
                href="https://cutflow.ai/privacy"
                target="_blank"
                rel="noreferrer"
                className="text-[#818CF8] underline underline-offset-2"
              >
                {isFa ? 'سیاست حریم خصوصی' : 'Privacy Policy'}
              </a>
              <a
                href="https://cutflow.ai/terms"
                target="_blank"
                rel="noreferrer"
                className="text-[#818CF8] underline underline-offset-2"
              >
                {isFa ? 'شرایط استفاده' : 'Terms of Service'}
              </a>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={handleRevokeConsent}
                className="rounded-full border border-[var(--cf-border)] px-3 py-1 text-[11.5px] font-medium text-[#C5CBDC] cursor-pointer"
              >
                {isFa ? 'لغو اجازه AI' : 'Revoke AI Consent'}
              </button>
              {onReplayOnboarding && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onReplayOnboarding();
                  }}
                  className="rounded-full border border-[var(--cf-border)] px-3 py-1 text-[11.5px] font-medium text-[#818CF8] cursor-pointer"
                >
                  {isFa ? 'نمایش مجدد آموزش اولیه' : 'Replay Onboarding'}
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between px-5 py-3.5 border-t border-[var(--cf-border)]">
          <button
            type="button"
            onClick={resetTheme}
            className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#8E95AD] hover:text-[#F4F5F8] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{isFa ? 'بازگشت به پیش‌فرض' : 'Reset'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-[#6366F1] hover:bg-[#4F46E5] px-5 py-2 text-[13px] font-semibold text-white cursor-pointer"
          >
            {isFa ? 'تأیید و بستن' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
}
