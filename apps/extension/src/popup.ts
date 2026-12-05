import type { ProviderHealth, TranslateResult } from "@cca/shared-types";
import type { Response } from "./messages";
import { getSettings, saveSettings } from "./settings";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const HAN = /[㐀-鿿]/;

async function currentTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function load() {
  const s = await getSettings();
  const tab = await currentTab();
  const host = tab?.url ? new URL(tab.url).hostname : "";
  $<HTMLInputElement>("selectionButton").checked = s.selectionButton;
  $<HTMLInputElement>("floatingToolbar").checked = s.floatingToolbar;
  $<HTMLInputElement>("autoSite").checked = s.autoSites.includes(host);
  $<HTMLInputElement>("allowExternal").checked = s.allowExternal;
  $<HTMLInputElement>("mmEnabled").checked = s.mymemory.enabled;
  $<HTMLInputElement>("mmEmail").value = s.mymemory.email;
  $<HTMLInputElement>("libreEnabled").checked = s.libre.enabled;
  $<HTMLInputElement>("libreUrl").value = s.libre.url;
  $<HTMLInputElement>("aiEnabled").checked = s.ai.enabled;
  $<HTMLInputElement>("aiBaseUrl").value = s.ai.baseUrl;
  $<HTMLInputElement>("aiModel").value = s.ai.model;
  const { secrets } = (await chrome.storage.local.get("secrets")) as { secrets?: { aiKey?: string } };
  $<HTMLInputElement>("aiKey").value = secrets?.aiKey ? "••••••••" : "";
  $("consent").hidden = (s.allowExternal && (s.mymemory.enabled || s.libre.enabled)) || s.ai.enabled || s.libre.enabled;
}

$("enable-mm").addEventListener("click", async () => {
  const s = await getSettings();
  await saveSettings({ allowExternal: true, mymemory: { ...s.mymemory, enabled: true } });
  load();
});

$("go").addEventListener("click", async () => {
  const text = $<HTMLTextAreaElement>("input").value.trim();
  if (!text) return;
  $("out").hidden = false;
  $("out").textContent = "Đang dịch…";
  const r: Response<TranslateResult> = await chrome.runtime.sendMessage({ type: "translate", text, target: HAN.test(text) ? "vi" : "zh" });
  if (r.ok) {
    $("out").textContent = r.data.text;
    $("meta").textContent = `${r.data.provider}${r.data.fromCache ? " · cache" : ""}${r.data.warnings.length ? " · ⚠ " + r.data.warnings.join("; ") : ""}`;
    $("copy").hidden = false;
  } else {
    $("out").textContent = r.error;
    $("meta").textContent = "";
  }
});

$("copy").addEventListener("click", async () => {
  await navigator.clipboard.writeText($("out").textContent ?? "");
  $("copy").textContent = "✓ Đã sao chép";
  setTimeout(() => ($("copy").textContent = "📋 Sao chép kết quả"), 1500);
});

$("page").addEventListener("click", async () => {
  const tab = await currentTab();
  if (tab?.id != null) await chrome.runtime.sendMessage({ type: "popup-translate-page", tabId: tab.id });
  window.close();
});

/** Xin quyền truy cập máy chủ AI/LibreTranslate từ xa khi người dùng nhập địa chỉ không phải localhost. */
async function ensureOrigin(url: string): Promise<boolean> {
  try {
    const u = new URL(url);
    if (["localhost", "127.0.0.1"].includes(u.hostname)) return true;
    return await chrome.permissions.request({ origins: [`${u.protocol}//${u.hostname}/*`] });
  } catch {
    return false;
  }
}

$("save").addEventListener("click", async () => {
  const s = await getSettings();
  const tab = await currentTab();
  const host = tab?.url ? new URL(tab.url).hostname : "";
  const autoSites = new Set(s.autoSites);
  if ($<HTMLInputElement>("autoSite").checked && host) autoSites.add(host);
  else autoSites.delete(host);
  const aiBaseUrl = $<HTMLInputElement>("aiBaseUrl").value.trim() || s.ai.baseUrl;
  const libreUrl = $<HTMLInputElement>("libreUrl").value.trim() || s.libre.url;
  const aiEnabled = $<HTMLInputElement>("aiEnabled").checked && (await ensureOrigin(aiBaseUrl));
  const libreEnabled = $<HTMLInputElement>("libreEnabled").checked && (await ensureOrigin(libreUrl));
  await saveSettings({
    selectionButton: $<HTMLInputElement>("selectionButton").checked,
    floatingToolbar: $<HTMLInputElement>("floatingToolbar").checked,
    autoSites: [...autoSites],
    allowExternal: $<HTMLInputElement>("allowExternal").checked,
    mymemory: { ...s.mymemory, enabled: $<HTMLInputElement>("mmEnabled").checked, email: $<HTMLInputElement>("mmEmail").value.trim() },
    libre: { enabled: libreEnabled, url: libreUrl },
    ai: { enabled: aiEnabled, baseUrl: aiBaseUrl, model: $<HTMLInputElement>("aiModel").value.trim() || s.ai.model },
  });
  const key = $<HTMLInputElement>("aiKey").value;
  if (!key.startsWith("•")) await chrome.storage.local.set({ secrets: { aiKey: key } });
  $("healthOut").textContent = "Đã lưu.";
  load();
});

$("health").addEventListener("click", async () => {
  $("healthOut").textContent = "Đang kiểm tra…";
  const r: Response<ProviderHealth[]> = await chrome.runtime.sendMessage({ type: "health" });
  $("healthOut").textContent = r.ok ? r.data.map((h) => `${h.id}: ${h.status}${h.message ? " – " + h.message : ""}`).join(" | ") : r.error;
});

load();
