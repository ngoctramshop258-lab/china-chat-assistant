import { isDesktop, saveFileDesktop } from "./desktop";

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Dự phòng cho Safari cũ / ngữ cảnh không an toàn.
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}

export async function pasteText(): Promise<string | null> {
  try {
    return await navigator.clipboard.readText();
  } catch {
    return null;
  }
}

/** Đọc to bằng bộ đọc của hệ điều hành (nếu có giọng phù hợp). */
export function speak(text: string, lang: "zh" | "vi"): boolean {
  if (!("speechSynthesis" in window)) return false;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang === "zh" ? "zh-CN" : "vi-VN";
  const voice = speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang === "zh" ? "zh" : "vi"));
  if (voice) u.voice = voice;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
  return true;
}

export async function download(filename: string, content: string | Blob, type = "application/json"): Promise<void> {
  if (isDesktop()) {
    // WebView của bản desktop không có trình quản lý tải xuống: dùng hộp thoại lưu file.
    await saveFileDesktop(filename, typeof content === "string" ? content : await content.text());
    return;
  }
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export function fmtDate(ts: number): string {
  return new Date(ts).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });
}

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** In nội dung HTML (xuất PDF) bằng iframe ẩn – chạy được cả trên web lẫn bản desktop. */
export function printHtml(html: string) {
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  doc.open();
  doc.write(html);
  doc.close();
  const go = () => {
    frame.contentWindow!.focus();
    frame.contentWindow!.print();
    setTimeout(() => frame.remove(), 60_000);
  };
  if (doc.readyState === "complete") setTimeout(go, 100);
  else frame.onload = go;
}
