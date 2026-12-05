//! China Chat Assistant – vỏ desktop (Tauri 2).
//! Giao diện dùng lại toàn bộ PWA (apps/pwa). Phần Rust chỉ lo những gì trình duyệt không làm được:
//! khay hệ thống, phím tắt toàn cục, cửa sổ dịch nhanh luôn nổi, lưu file bằng hộp thoại, chạy 1 phiên bản.

use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, WindowEvent,
};
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

/// Phím tắt mặc định: Ctrl+Shift+Space – mở cửa sổ dịch nhanh với nội dung clipboard.
fn quick_shortcut() -> Shortcut {
    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::Space)
}

fn show_window(app: &AppHandle, label: &str) {
    if let Some(w) = app.get_webview_window(label) {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// Bật/tắt cửa sổ dịch nhanh. Khi mở: gửi văn bản trong clipboard (nếu có) để dịch ngay.
fn toggle_mini(app: &AppHandle) {
    let Some(w) = app.get_webview_window("mini") else { return };
    if w.is_visible().unwrap_or(false) && w.is_focused().unwrap_or(false) {
        let _ = w.hide();
        return;
    }
    show_window(app, "mini");
    let text = app.clipboard().read_text().unwrap_or_default();
    let text: String = text.chars().take(5000).collect();
    if !text.trim().is_empty() {
        let _ = w.emit("cca://quick-text", text);
    }
}

/// Lưu file (sao lưu JSON, CSV…) qua hộp thoại "Lưu thành" của hệ điều hành.
/// Trả về đường dẫn đã lưu, hoặc None nếu người dùng hủy.
#[tauri::command]
async fn save_file(app: AppHandle, filename: String, contents: String) -> Result<Option<String>, String> {
    let ext = std::path::Path::new(&filename)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("txt")
        .to_string();
    let picked = app
        .dialog()
        .file()
        .set_file_name(&filename)
        .add_filter(ext.to_uppercase(), &[ext.as_str()])
        .blocking_save_file();
    let Some(path) = picked else { return Ok(None) };
    let path = path.into_path().map_err(|e| e.to_string())?;
    std::fs::write(&path, contents.as_bytes()).map_err(|e| format!("Không ghi được file: {e}"))?;
    Ok(Some(path.display().to_string()))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Mở lần 2 → đưa cửa sổ đang chạy lên trước thay vì chạy thêm tiến trình (tiết kiệm RAM).
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_window(app, "main")))
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state() == ShortcutState::Pressed && shortcut == &quick_shortcut() {
                        toggle_mini(app);
                    }
                })
                .build(),
        )
        .invoke_handler(tauri::generate_handler![save_file])
        .setup(|app| {
            // Phím tắt có thể bị ứng dụng khác chiếm: không coi là lỗi nghiêm trọng.
            if let Err(e) = app.global_shortcut().register(quick_shortcut()) {
                eprintln!("Không đăng ký được phím tắt Ctrl+Shift+Space: {e}");
            }

            let open = MenuItem::with_id(app, "open", "Mở China Chat Assistant", true, None::<&str>)?;
            let quick = MenuItem::with_id(app, "quick", "Dịch nhanh (Ctrl+Shift+Space)", true, None::<&str>)?;
            let sep = PredefinedMenuItem::separator(app)?;
            let quit = MenuItem::with_id(app, "quit", "Thoát", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &quick, &sep, &quit])?;

            TrayIconBuilder::with_id("main-tray")
                .icon(app.default_window_icon().cloned().expect("thiếu icon"))
                .tooltip("China Chat Assistant")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "open" => show_window(app, "main"),
                    "quick" => toggle_mini(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                        show_window(tray.app_handle(), "main");
                    }
                })
                .build(app)?;
            Ok(())
        })
        // Bấm X: ẩn xuống khay hệ thống thay vì thoát (thoát bằng menu khay).
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .run(tauri::generate_context!())
        .expect("lỗi khi chạy China Chat Assistant");
}
