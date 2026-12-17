import type { AiProviderId, UserAiConfig } from '../types';

export const AI_SETTINGS_STORAGE_KEY = 'cutflow_ai_settings_v1';

export interface AiProviderMeta {
  id: AiProviderId;
  label: string;
  labelFa: string;
  defaultBaseUrl: string;
  keyPlaceholder: string;
  presetModels: string[];
}

export const AI_PROVIDERS: AiProviderMeta[] = [
  {
    id: 'gemini',
    label: 'Google Gemini',
    labelFa: 'گوگل جمینی (Google Gemini)',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    keyPlaceholder: 'AIza... / AQ...',
    presetModels: [
      'gemini-4-hydrogen',
      'gemini-2.5-flash',
      'gemini-2.5-pro',
      'gemini-2.5-flash-lite',
      'gemini-3-flash-preview',
    ],
  },
  {
    id: 'openrouter',
    label: 'OpenRouter (Free & Paid)',
    labelFa: 'اوپن‌روتر (مدل‌های رایگان و پولی)',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    keyPlaceholder: 'sk-or-v1-...',
    presetModels: [
      'google/gemini-2.5-flash',
      'meta-llama/llama-3.3-70b-instruct:free',
      'deepseek/deepseek-chat-v3-0324:free',
      'anthropic/claude-3.5-sonnet',
      'openai/gpt-4o-mini',
    ],
  },
  {
    id: 'openai',
    label: 'OpenAI',
    labelFa: 'اوپن‌ای‌آی (OpenAI)',
    defaultBaseUrl: 'https://api.openai.com/v1',
    keyPlaceholder: 'sk-...',
    presetModels: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'o4-mini'],
  },
  {
    id: 'groq',
    label: 'Groq (Ultra Fast)',
    labelFa: 'گروک (سریع و رایگان)',
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    keyPlaceholder: 'gsk_...',
    presetModels: [
      'llama-3.3-70b-versatile',
      'llama-3.1-8b-instant',
      'mixtral-8x7b-32768',
    ],
  },
  {
    id: 'custom',
    label: 'Custom (OpenAI-Compatible)',
    labelFa: 'آدرس دلخواه (سازگار با OpenAI)',
    defaultBaseUrl: 'https://api.openai.com/v1',
    keyPlaceholder: 'sk-...',
    presetModels: ['gpt-4o-mini'],
  },
];

export function getProviderMeta(provider: AiProviderId): AiProviderMeta {
  return AI_PROVIDERS.find((p) => p.id === provider) ?? AI_PROVIDERS[0];
}

export function getDefaultAiSettings(): UserAiConfig {
  return {
    enabled: true,
    provider: 'gemini',
    apiKey: '',
    baseUrl: AI_PROVIDERS[0].defaultBaseUrl,
    model: AI_PROVIDERS[0].presetModels[0],
    temperature: 0.3,
  };
}

export function readAiSettings(): UserAiConfig {
  const defaults = getDefaultAiSettings();
  try {
    const raw = window.localStorage.getItem(AI_SETTINGS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<UserAiConfig>;
    const provider: AiProviderId =
      parsed.provider && AI_PROVIDERS.some((p) => p.id === parsed.provider)
        ? parsed.provider
        : defaults.provider;
    const meta = getProviderMeta(provider);
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      provider,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : defaults.apiKey,
      baseUrl:
        typeof parsed.baseUrl === 'string' && parsed.baseUrl.trim()
          ? parsed.baseUrl.trim()
          : meta.defaultBaseUrl,
      model:
        typeof parsed.model === 'string' && parsed.model.trim()
          ? parsed.model.trim()
          : meta.presetModels[0],
      temperature:
        typeof parsed.temperature === 'number' && parsed.temperature >= 0 && parsed.temperature <= 1.5
          ? parsed.temperature
          : 0.3,
    };
  } catch {
    return defaults;
  }
}

export function saveAiSettings(config: UserAiConfig): void {
  try {
    window.localStorage.setItem(AI_SETTINGS_STORAGE_KEY, JSON.stringify(config));
    window.dispatchEvent(new Event('cutflow-ai-settings-changed'));
  } catch (err) {
    throw new Error(`Failed to save AI settings: ${(err as Error).message}`);
  }
}

export async function fetchAvailableModels(config: UserAiConfig): Promise<string[]> {
  const key = config.apiKey.trim();
  const meta = getProviderMeta(config.provider);
  const baseUrl = (config.baseUrl.trim() || meta.defaultBaseUrl).replace(/\/+$/, '');

  if (config.provider === 'gemini') {
    if (!key) {
      return meta.presetModels;
    }
    const res = await fetch(`${baseUrl}/models?key=${encodeURIComponent(key)}`);
    if (!res.ok) {
      throw new Error(`Gemini API error (${res.status})`);
    }
    const data = (await res.json()) as {
      models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
    };
    const names = (data.models ?? [])
      .filter((m) =>
        !m.supportedGenerationMethods ||
        m.supportedGenerationMethods.includes('generateContent')
      )
      .map((m) => (m.name ?? '').replace(/^models\//, '').trim())
      .filter((n) => n.length > 0 && !n.includes('tts') && !n.includes('image') && !n.includes('transcribe'));
    return names.length > 0 ? names : meta.presetModels;
  }

  // OpenAI-compatible /models endpoint
  const headers: Record<string, string> = {};
  if (key) headers.Authorization = `Bearer ${key}`;
  const res = await fetch(`${baseUrl}/models`, { headers });
  if (!res.ok) {
    throw new Error(`Provider API error (${res.status})`);
  }
  const data = (await res.json()) as { data?: Array<{ id?: string }> };
  const ids = (data.data ?? [])
    .map((m) => String(m.id ?? '').trim())
    .filter(Boolean)
    .slice(0, 60);
  return ids.length > 0 ? ids : meta.presetModels;
}
