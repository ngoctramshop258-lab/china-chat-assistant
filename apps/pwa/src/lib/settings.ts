import type { TranslationMode } from "@cca/shared-types";

export interface AppSettings {
  theme: "system" | "light" | "dark";
  mode: TranslationMode;
  /** Dịch tự động khi gõ (true) hoặc chỉ khi bấm nút (false). */
  autoTranslate: boolean;
  /** Người dùng đã đồng ý cho gửi văn bản cần dịch tới dịch vụ bên ngoài. */
  allowExternal: boolean;
  /** Cho phép gửi ngữ cảnh hội thoại (vài tin nhắn trước) tới dịch vụ bên ngoài. */
  allowExternalContext: boolean;
  chromeBuiltin: { enabled: boolean };
  mymemory: { enabled: boolean; email: string; dailyLimit: number };
  libre: { enabled: boolean; url: string; dailyLimit: number };
  /** AI tùy chọn. enabled=false là tắt hoàn toàn (Phần 9). apiKey lưu riêng, mã hóa. */
  ai: { enabled: boolean; baseUrl: string; model: string; dailyLimit: number; useForTranslation: boolean };
  onboarded: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: "system",
  mode: "commercial",
  autoTranslate: false,
  allowExternal: false,
  allowExternalContext: false,
  chromeBuiltin: { enabled: true },
  mymemory: { enabled: false, email: "", dailyLimit: 200 },
  libre: { enabled: false, url: "http://localhost:5000", dailyLimit: 0 },
  ai: { enabled: false, baseUrl: "http://localhost:11434/v1", model: "qwen2.5:7b", dailyLimit: 300, useForTranslation: true },
  onboarded: false,
};

export function mergeSettings(saved: Partial<AppSettings> | undefined): AppSettings {
  const s = saved ?? {};
  return {
    ...DEFAULT_SETTINGS,
    ...s,
    chromeBuiltin: { ...DEFAULT_SETTINGS.chromeBuiltin, ...s.chromeBuiltin },
    mymemory: { ...DEFAULT_SETTINGS.mymemory, ...s.mymemory },
    libre: { ...DEFAULT_SETTINGS.libre, ...s.libre },
    ai: { ...DEFAULT_SETTINGS.ai, ...s.ai },
  };
}
