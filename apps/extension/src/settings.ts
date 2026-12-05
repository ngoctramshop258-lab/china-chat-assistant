export interface ExtSettings {
  /** Đồng ý gửi văn bản tới dịch vụ bên ngoài. */
  allowExternal: boolean;
  mymemory: { enabled: boolean; email: string; dailyLimit: number };
  libre: { enabled: boolean; url: string };
  ai: { enabled: boolean; baseUrl: string; model: string };
  /** Hiện nút "Dịch" nổi khi bôi đen chữ Trung. */
  selectionButton: boolean;
  /** Tự dịch trang + nội dung mới (chat) trên các site đã bật. */
  autoSites: string[];
  /** Thanh công cụ nổi trên trang. */
  floatingToolbar: boolean;
}

export const DEFAULTS: ExtSettings = {
  allowExternal: false,
  mymemory: { enabled: false, email: "", dailyLimit: 300 },
  libre: { enabled: false, url: "http://localhost:5000" },
  ai: { enabled: false, baseUrl: "http://localhost:11434/v1", model: "qwen2.5:7b" },
  selectionButton: true,
  autoSites: [],
  floatingToolbar: false,
};

export async function getSettings(): Promise<ExtSettings> {
  const { settings } = await chrome.storage.local.get("settings");
  const s = (settings ?? {}) as Partial<ExtSettings>;
  return {
    ...DEFAULTS,
    ...s,
    mymemory: { ...DEFAULTS.mymemory, ...s.mymemory },
    libre: { ...DEFAULTS.libre, ...s.libre },
    ai: { ...DEFAULTS.ai, ...s.ai },
  };
}

export async function saveSettings(patch: Partial<ExtSettings>): Promise<ExtSettings> {
  const next = { ...(await getSettings()), ...patch };
  await chrome.storage.local.set({ settings: next });
  return next;
}
