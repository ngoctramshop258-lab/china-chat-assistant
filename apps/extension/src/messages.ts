import type { LangCode, TranslateResult } from "@cca/shared-types";

/** Thông điệp giữa content script / popup và service worker. */
export type Request =
  | { type: "translate"; text: string; target: LangCode; source?: LangCode | "auto" }
  | { type: "translate-batch"; texts: string[]; target: LangCode }
  | { type: "health" }
  | { type: "reconfigure" }
  | { type: "popup-translate-page"; tabId: number };

export type Response<T = unknown> = { ok: true; data: T } | { ok: false; error: string };

export type TranslateResponse = Response<TranslateResult>;

export function send<T>(msg: Request): Promise<Response<T>> {
  return chrome.runtime.sendMessage(msg);
}
