import React from 'react';
import { Moon, Palette, RotateCcw, Sun, Type, X } from 'lucide-react';
import { useLanguage } from '../lib/i18n';
import { ACCENT_PRESETS, useTheme } from '../lib/theme';

interface ThemeSettingsModalProps {
  open: boolean;
  onClose: () => void;
}

export function ThemeSettingsModal({ open, onClose }: ThemeSettingsModalProps) {
  const { lang } = useLanguage();
  const { mode, setMode, accentColor, setAccentColor, fontPreset, setFontPreset, resetTheme } =
    useTheme();
  const isFa = lang === 'fa';

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border border-[#23283B] bg-[#121520] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#23283B] bg-[#0D0F17]">
          <div className="flex items-center gap-2.5">
            <Palette className="h-4 w-4 text-[#818CF8]" />
            <h2 className="font-display text-[15px] font-semibold text-[#F4F5F8]">
              {isFa ? 'شخصی‌سازی ظاهر و تم رنگی' : 'Theme & Appearance'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-[#8E95AD] hover:bg-[#181C2B] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-6">
          {/* Dark / Light Mode */}
          <div className="space-y-2.5">
            <label className="block text-[12.5px] font-medium text-[#C5CBDC]">
              {isFa ? 'حالت نمایش (شب / روز)' : 'Display Mode'}
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setMode('dark')}
                className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-[13px] font-medium transition-colors cursor-pointer ${
                  mode === 'dark'
                    ? 'border-[#6366F1] bg-[#181C2B] text-white'
                    : 'border-[#23283B] bg-[#0D0F17] text-[#8E95AD] hover:text-[#F4F5F8]'
                }`}
              >
                <Moon className="h-4 w-4" />
                <span>{isFa ? 'حالت شب (Dark)' : 'Dark Mode'}</span>
              </button>

              <button
                type="button"
                onClick={() => setMode('light')}
                className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-[13px] font-medium transition-colors cursor-pointer ${
                  mode === 'light'
                    ? 'border-[#6366F1] bg-[#181C2B] text-white'
                    : 'border-[#23283B] bg-[#0D0F17] text-[#8E95AD] hover:text-[#F4F5F8]'
                }`}
              >
                <Sun className="h-4 w-4" />
                <span>{isFa ? 'حالت روز (Light)' : 'Light Mode'}</span>
              </button>
            </div>
          </div>

          {/* Color Picker + Presets */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-[12.5px] font-medium text-[#C5CBDC]">
                {isFa ? 'رنگ اصلی تم (Color Picker)' : 'Accent Color'}
              </label>
              <span className="font-mono text-[12px] text-[#8E95AD] uppercase">{accentColor}</span>
            </div>

            <div className="flex items-center gap-3 rounded-lg border border-[#23283B] bg-[#0D0F17] p-3">
              <input
                type="color"
                aria-label={isFa ? 'انتخاب رنگ دلخواه' : 'Pick custom accent color'}
                value={accentColor}
                onChange={(e) => setAccentColor(e.target.value)}
                className="h-9 w-12 rounded border border-[#23283B] bg-transparent cursor-pointer shrink-0"
              />
              <div className="flex flex-wrap items-center gap-2 flex-1">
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
                        active ? 'ring-2 ring-white ring-offset-2 ring-offset-[#0D0F17] scale-110' : 'hover:scale-105'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          {/* Font Style */}
          <div className="space-y-2.5">
            <label className="flex items-center gap-1.5 text-[12.5px] font-medium text-[#C5CBDC]">
              <Type className="h-3.5 w-3.5 text-[#8E95AD]" />
              <span>{isFa ? 'سبک فونت فارسی و انگلیسی' : 'Typography Style'}</span>
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setFontPreset('modern')}
                className={`rounded-lg border px-3.5 py-2.5 text-start transition-colors cursor-pointer ${
                  fontPreset === 'modern'
                    ? 'border-[#6366F1] bg-[#181C2B] text-white'
                    : 'border-[#23283B] bg-[#0D0F17] text-[#8E95AD]'
                }`}
              >
                <p className="text-[13px] font-semibold">
                  {isFa ? 'مدرن (وزیرمتن + اسپیس)' : 'Modern Studio'}
                </p>
                <p className="text-[11px] opacity-75 mt-0.5">
                  {isFa ? 'خوانا و مینیمال' : 'Space Grotesk & Outfit'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setFontPreset('editorial')}
                className={`rounded-lg border px-3.5 py-2.5 text-start transition-colors cursor-pointer ${
                  fontPreset === 'editorial'
                    ? 'border-[#6366F1] bg-[#181C2B] text-white'
                    : 'border-[#23283B] bg-[#0D0F17] text-[#8E95AD]'
                }`}
              >
                <p className="text-[13px] font-semibold">
                  {isFa ? 'تیتر نمایشی (لاله‌زار)' : 'Editorial Bold'}
                </p>
                <p className="text-[11px] opacity-75 mt-0.5">
                  {isFa ? 'تیترهای قوی‌تر و سینمایی' : 'Display headlines'}
                </p>
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between px-5 py-3.5 border-t border-[#23283B] bg-[#0D0F17]">
          <button
            type="button"
            onClick={resetTheme}
            className="inline-flex items-center gap-1.5 text-[12.5px] text-[#8E95AD] hover:text-white cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{isFa ? 'بازگشت به پیش‌فرض' : 'Reset Default'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-[#6366F1] hover:bg-[#4F46E5] px-4 py-1.5 text-[12.5px] font-medium text-white cursor-pointer"
          >
            {isFa ? 'تأیید و بستن' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
}
