import { SCENARIOS } from "@cca/ai-assistant";
import {
  LibreTranslateProvider,
  MemoryCache,
  MyMemoryProvider,
  OpenAICompatibleProvider,
  PhraseMemoryProvider,
  TranslationEngine,
  type PhrasePair,
  type UsageStore,
} from "@cca/translation-engine";
import type { Request, Response } from "./messages";
import { getSettings } from "./settings";

/** Đếm lượt gọi theo ngày trong chrome.storage (giữ qua khi service worker bị tắt). */
const usage: UsageStore = {
  async get(k) {
    const r = await chrome.storage.local.get(`usage:${k}`);
    return (r[`usage:${k}`] as number | undefined) ?? 0;
  },
  async set(k, v) {
    await chrome.storage.local.set({ [`usage:${k}`]: v });
  },
};

function phrasePairs(): PhrasePair[] {
  const out: PhrasePair[] = [];
  for (const s of SCENARIOS) {
    for (const t of Object.values(s.templates)) if (t) out.push(t);
    for (const f of s.followUps ?? []) out.push(f);
  }
  return out;
}

let engine: TranslationEngine | null = null;
const cache = new MemoryCache(2000);

async function getEngine(): Promise<TranslationEngine> {
  if (engine) return engine;
  const s = await getSettings();
  const { secrets } = (await chrome.storage.local.get("secrets")) as { secrets?: { aiKey?: string } };
  const e = new TranslationEngine({ cache, usage, allowExternal: s.allowExternal });
  e.register(new PhraseMemoryProvider(phrasePairs()), { priority: 0 });
  if (s.ai.enabled) e.register(new OpenAICompatibleProvider({ baseUrl: s.ai.baseUrl, model: s.ai.model, apiKey: secrets?.aiKey }), { priority: 5 });
  if (s.libre.enabled) e.register(new LibreTranslateProvider({ url: s.libre.url }), { priority: 20 });
  if (s.mymemory.enabled) e.register(new MyMemoryProvider({ email: s.mymemory.email || undefined }), { priority: 30, dailyLimit: s.mymemory.dailyLimit });
  engine = e;
  return e;
}

chrome.storage.onChanged.addListener((changes) => {
  if (changes.settings || changes.secrets) engine = null;
});

chrome.runtime.onMessage.addListener((msg: Request, _sender, sendResponse: (r: Response) => void) => {
  (async (): Promise<Response> => {
    try {
      const e = await getEngine();
      switch (msg.type) {
        case "translate":
          return { ok: true, data: await e.translate({ text: msg.text, target: msg.target, source: msg.source ?? "auto", mode: "standard" }) };
        case "translate-batch": {
          // Gộp nhiều đoạn thành một lần gọi (mỗi đoạn một dòng) để tiết kiệm hạn mức.
          const joined = msg.texts.map((t) => t.replace(/\n+/g, " ")).join("\n");
          const r = await e.translate({ text: joined, target: msg.target, source: "auto", mode: "standard" });
          const lines = r.text.split("\n");
          return { ok: true, data: lines.length === msg.texts.length ? lines : null };
        }
        case "health":
          return { ok: true, data: await e.healthCheckAll() };
        case "popup-translate-page":
          await runInTab(msg.tabId, "page");
          return { ok: true, data: null };
        case "reconfigure":
          engine = null;
          return { ok: true, data: null };
      }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  })().then(sendResponse);
  return true; // trả lời bất đồng bộ
});

// Menu chuột phải
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: "cca-translate", title: "Dịch “%s” với China Chat Assistant", contexts: ["selection"] });
  chrome.contextMenus.create({ id: "cca-page", title: "Dịch trang này (Trung → Việt)", contexts: ["page"] });
});

/** Chèn content script vào tab hiện tại khi người dùng chủ động yêu cầu (quyền activeTab – chỉ tab đó, chỉ lúc đó). */
async function ensureContent(tabId: number) {
  try {
    await chrome.tabs.sendMessage(tabId, { type: "ping" });
  } catch {
    await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ["content.js"] });
  }
}

async function runInTab(tabId: number | undefined, action: "selection" | "page", text?: string) {
  if (tabId == null) return;
  await ensureContent(tabId);
  await chrome.tabs.sendMessage(tabId, { type: action === "page" ? "toggle-page" : "translate-selection", text });
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "cca-translate") runInTab(tab?.id, "selection", info.selectionText);
  if (info.menuItemId === "cca-page") runInTab(tab?.id, "page");
});

chrome.commands.onCommand.addListener(async (command, tab) => {
  runInTab(tab?.id, command === "translate-page" ? "page" : "selection");
});
