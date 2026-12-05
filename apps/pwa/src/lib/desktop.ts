/**
 * Tích hợp bản desktop (Tauri). Trên trình duyệt/PWA các hàm này không làm gì.
 * Import động để gói @tauri-apps/api không nạp khi chạy trên web.
 */
export function isDesktop(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export const QUICK_TEXT_EVENT = "cca-quick-text";

/** Nhận văn bản clipboard khi người dùng bấm Ctrl+Shift+Space (cửa sổ dịch nhanh). */
export async function initDesktopBridge(): Promise<void> {
  if (!isDesktop()) return;
  const { getCurrentWebviewWindow } = await import("@tauri-apps/api/webviewWindow");
  await getCurrentWebviewWindow().listen<string>("cca://quick-text", (e) => {
    location.hash = "quick";
    window.dispatchEvent(new CustomEvent(QUICK_TEXT_EVENT, { detail: e.payload }));
  });
}

/** Lưu file qua hộp thoại "Lưu thành" của Windows. Trả về đường dẫn, hoặc null nếu hủy. */
export async function saveFileDesktop(filename: string, contents: string): Promise<string | null> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<string | null>("save_file", { filename, contents });
}
