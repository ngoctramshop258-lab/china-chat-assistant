import type { TranslateResult } from "@cca/shared-types";
import { builtinTranslator } from "./builtin";
import type { Response } from "./messages";
import { getSettings } from "./settings";

/*
 * Content script: chỉ ĐỌC văn bản và CHÈN phần tử bản dịch riêng (có thể gỡ bỏ hoàn toàn).
 * Không sửa nội dung gốc, không đọc ô mật khẩu / ô nhập, không tự gửi tin nhắn hay bấm nút trên trang.
 */
declare global {
  interface Window {
    __ccaLoaded?: boolean;
  }
}

const HAN = /[㐀-鿿]/;
const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "SELECT", "OPTION", "CODE", "PRE", "SVG", "CANVAS", "CCA-TR", "IFRAME"]);
const TR_TAG = "cca-tr";

if (!window.__ccaLoaded) {
  window.__ccaLoaded = true;
  init();
}

function init() {
  // ---------- giao diện nổi (Shadow DOM: không ảnh hưởng CSS của trang) ----------
  const host = document.createElement("cca-ui");
  host.style.cssText = "all:initial;position:fixed;z-index:2147483647;top:0;left:0;width:0;height:0;";
  const root = host.attachShadow({ mode: "closed" });
  root.innerHTML = `<style>
    :host{all:initial}
    .btn{position:fixed;display:none;font:600 13px system-ui,sans-serif;background:#0f766e;color:#fff;border:0;border-radius:8px;padding:6px 10px;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.25)}
    .bubble{position:fixed;display:none;max-width:420px;min-width:220px;background:#fff;color:#111;border:1px solid #ccd;border-radius:12px;padding:12px 14px;font:14px/1.5 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.2)}
    .bubble .src{color:#666;font-size:12px;margin-bottom:6px;max-height:80px;overflow:auto}
    .bubble .out{white-space:pre-wrap}
    .bubble .meta{color:#888;font-size:11px;margin-top:6px}
    .bubble .warn{color:#a15c00;font-size:12px;margin-top:6px}
    .row{display:flex;gap:6px;margin-top:8px}
    .row button{font:12px system-ui;border:1px solid #ccd;background:#f6f7f9;border-radius:6px;padding:4px 8px;cursor:pointer}
    .bar{position:fixed;display:none;right:16px;bottom:16px;gap:6px;background:#fff;border:1px solid #ccd;border-radius:12px;padding:6px;box-shadow:0 4px 16px rgba(0,0,0,.18);font:13px system-ui}
    .bar button{font:13px system-ui;border:0;background:#0f766e;color:#fff;border-radius:8px;padding:6px 10px;cursor:pointer}
    @media (prefers-color-scheme: dark){.bubble{background:#1d2026;color:#eee;border-color:#333}.bubble .src{color:#aaa}.row button{background:#2a2e36;color:#eee;border-color:#444}.bar{background:#1d2026;border-color:#333}}
  </style>
  <button class="btn" part="btn">译 Dịch</button>
  <div class="bubble" role="dialog" aria-label="Bản dịch"><div class="src"></div><div class="out"></div><div class="warn"></div><div class="meta"></div>
    <div class="row"><button data-a="copy">Sao chép</button><button data-a="close">Đóng</button></div></div>
  <div class="bar"><button data-a="page">Dịch trang</button><button data-a="hide">✕</button></div>`;
  document.documentElement.appendChild(host);
  const btn = root.querySelector<HTMLButtonElement>(".btn")!;
  const bubble = root.querySelector<HTMLDivElement>(".bubble")!;
  const bar = root.querySelector<HTMLDivElement>(".bar")!;
  let lastSelection = "";

  getSettings().then((s) => {
    if (s.floatingToolbar) bar.style.display = "flex";
    if (s.autoSites.includes(location.hostname)) togglePage(true);
  });

  const showBubble = (rect: DOMRect, src: string, out: string, meta = "", warn = "") => {
    bubble.querySelector(".src")!.textContent = src;
    bubble.querySelector(".out")!.textContent = out;
    bubble.querySelector(".meta")!.textContent = meta;
    bubble.querySelector(".warn")!.textContent = warn;
    bubble.style.display = "block";
    const top = Math.min(window.innerHeight - 200, rect.bottom + 8);
    bubble.style.top = `${Math.max(8, top)}px`;
    bubble.style.left = `${Math.max(8, Math.min(window.innerWidth - 440, rect.left))}px`;
  };

  async function translateText(text: string): Promise<{ text: string; meta: string; warnings: string[] }> {
    const isZh = HAN.test(text);
    const local = await builtinTranslator(isZh ? "zh" : "vi", isZh ? "vi" : "zh");
    if (local) {
      try {
        const out = await Promise.race([local.translate(text), new Promise<never>((_r, rej) => setTimeout(() => rej(new Error("timeout")), 15000))]);
        return { text: out, meta: "Chrome dịch trên máy", warnings: [] };
      } catch {
        /* chuyển sang service worker */
      }
    }
    const r: Response<TranslateResult> = await chrome.runtime.sendMessage({ type: "translate", text, target: isZh ? "vi" : "zh" });
    if (!r?.ok) throw new Error(r?.error ?? "Không kết nối được tiện ích");
    return { text: r.data.text, meta: `${r.data.provider}${r.data.fromCache ? " · cache" : ""}`, warnings: r.data.warnings };
  }

  async function translateSelection(explicit?: string) {
    const sel = window.getSelection();
    const text = (explicit ?? sel?.toString() ?? "").trim().slice(0, 3000);
    if (!text) {
      const hasCanvas = [...document.querySelectorAll("canvas")].some((c) => c.width * c.height > 100_000);
      showBubble(
        new DOMRect(window.innerWidth / 2 - 200, 80, 0, 0),
        "",
        hasCanvas
          ? "Không đọc được chữ ở vùng này (có thể là ảnh/canvas). Hãy chụp màn hình rồi dùng “Dịch hình ảnh” trong ứng dụng China Chat Assistant."
          : "Hãy bôi đen đoạn chữ cần dịch.",
      );
      return;
    }
    const rect = sel && sel.rangeCount ? sel.getRangeAt(0).getBoundingClientRect() : new DOMRect(40, 80, 0, 0);
    showBubble(rect, text, "Đang dịch…");
    try {
      const r = await translateText(text);
      showBubble(rect, text, r.text, r.meta, r.warnings.join(" · "));
    } catch (e) {
      showBubble(rect, text, (e as Error).message);
    }
  }

  // Nút "Dịch" nổi khi bôi đen chữ Trung
  document.addEventListener("mouseup", (ev) => {
    if (ev.composedPath().includes(host)) return;
    setTimeout(async () => {
      const s = await getSettings();
      const sel = window.getSelection();
      const text = sel?.toString().trim() ?? "";
      if (!s.selectionButton || !text || !HAN.test(text) || !sel?.rangeCount) {
        btn.style.display = "none";
        return;
      }
      lastSelection = text;
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      btn.style.display = "block";
      btn.style.top = `${Math.max(4, rect.top - 36)}px`;
      btn.style.left = `${Math.min(window.innerWidth - 90, rect.right)}px`;
    }, 10);
  });
  btn.addEventListener("click", () => {
    btn.style.display = "none";
    translateSelection(lastSelection);
  });
  root.addEventListener("click", async (e) => {
    const a = (e.target as HTMLElement).dataset?.a;
    if (a === "close") bubble.style.display = "none";
    if (a === "copy") await navigator.clipboard.writeText(bubble.querySelector(".out")!.textContent ?? "");
    if (a === "page") togglePage();
    if (a === "hide") bar.style.display = "none";
  });
  document.addEventListener("keydown", (e) => e.key === "Escape" && (bubble.style.display = "none"));

  // ---------- dịch cả trang ----------
  let pageOn = false;
  let observer: MutationObserver | null = null;
  const done = new WeakSet<Element>();
  let timer: number | undefined;

  function isBlock(el: Element): boolean {
    const d = getComputedStyle(el).display;
    return !d.startsWith("inline") && d !== "contents";
  }

  /** Thu thập các khối chứa chữ Trung, kể cả trong Shadow DOM mở. */
  function collectBlocks(rootNode: Node, out: Set<Element>) {
    const walker = document.createTreeWalker(rootNode, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        if (n.nodeType === Node.ELEMENT_NODE) {
          const el = n as Element;
          if (SKIP_TAGS.has(el.tagName) || el === host || (el as HTMLElement).isContentEditable) return NodeFilter.FILTER_REJECT;
          if (el.shadowRoot) collectBlocks(el.shadowRoot, out);
          return NodeFilter.FILTER_SKIP;
        }
        return HAN.test(n.nodeValue ?? "") ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      },
    });
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      let el = n.parentElement;
      while (el && !isBlock(el) && el.parentElement) el = el.parentElement;
      if (el && !done.has(el) && !el.querySelector(TR_TAG)) {
        const text = (el as HTMLElement).innerText?.trim() ?? "";
        if (text && text.length <= 600 && HAN.test(text) && el.offsetParent !== null) out.add(el);
      }
    }
  }

  function insertTranslation(el: Element, vi: string) {
    const tr = document.createElement(TR_TAG);
    tr.setAttribute("data-cca", "1");
    tr.style.cssText = "display:block;color:#0f766e;font-size:0.92em;line-height:1.4;margin-top:2px;font-style:normal;";
    tr.textContent = vi;
    tr.lang = "vi";
    el.appendChild(tr);
    done.add(el);
  }

  async function translateBlocks() {
    const set = new Set<Element>();
    collectBlocks(document.body, set);
    // Bỏ khối cha nếu đã có khối con được chọn (tránh dịch trùng).
    const blocks = [...set].filter((b) => ![...set].some((o) => o !== b && b.contains(o))).slice(0, 300);
    const local = await builtinTranslator("zh", "vi");
    for (let i = 0; i < blocks.length; i += 25) {
      if (!pageOn) return;
      const batch = blocks.slice(i, i + 25);
      const texts = batch.map((b) => (b as HTMLElement).innerText.trim());
      let out: (string | null)[] | null = null;
      if (local) {
        out = await Promise.all(texts.map((t) => local.translate(t).catch(() => null)));
      } else {
        const r: Response<string[] | null> = await chrome.runtime.sendMessage({ type: "translate-batch", texts, target: "vi" });
        if (!r?.ok) {
          showBubble(new DOMRect(window.innerWidth / 2 - 200, 80, 0, 0), "", "Không dịch được trang: " + (r?.error ?? "lỗi"));
          return;
        }
        out = r.data;
        if (!out) {
          // Không ghép được theo dòng: dịch từng đoạn.
          out = [];
          for (const t of texts) {
            const one: Response<TranslateResult> = await chrome.runtime.sendMessage({ type: "translate", text: t, target: "vi" });
            out.push(one?.ok ? one.data.text : null);
          }
        }
      }
      batch.forEach((b, k) => out?.[k] && insertTranslation(b, out[k]!));
    }
  }

  function togglePage(force?: boolean) {
    pageOn = force ?? !pageOn;
    if (pageOn) {
      translateBlocks();
      // Nội dung động (khung chat, cuộn vô hạn): dịch phần mới xuất hiện.
      observer = new MutationObserver((muts) => {
        if (muts.every((m) => [...m.addedNodes].every((n) => n.nodeName === TR_TAG.toUpperCase()))) return;
        window.clearTimeout(timer);
        timer = window.setTimeout(translateBlocks, 900);
      });
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    } else {
      observer?.disconnect();
      observer = null;
      document.querySelectorAll(`${TR_TAG}[data-cca]`).forEach((n) => n.remove());
    }
  }

  chrome.runtime.onMessage.addListener((msg: { type: string; text?: string }, _s, reply) => {
    if (msg.type === "ping") reply("pong");
    if (msg.type === "toggle-page") togglePage();
    if (msg.type === "translate-selection" && document.hasFocus()) translateSelection(msg.text);
  });
}
