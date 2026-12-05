# Hướng dẫn cài đặt

## A. Dành cho người dùng (không cần biết lập trình)

### 1. Ứng dụng trên iPhone (PWA)
1. Mở địa chỉ web của ứng dụng bằng **Safari** (địa chỉ có sau khi đưa bản build lên hosting – xem mục C).
2. Bấm nút **Chia sẻ** ⬆ → **Thêm vào MH chính** → **Thêm**.
3. Mở biểu tượng **ChinaChat** trên màn hình chính. Ứng dụng chạy toàn màn hình, dùng được cả khi mất mạng (mẫu câu, từ điển, lịch sử, OCR, câu đã dịch trước đó).

> iPhone không hỗ trợ “Chia sẻ vào ứng dụng” cho PWA. Cách dùng: sao chép tin nhắn trong Taobao/1688 → mở ChinaChat → bấm **Dán**.

### 2. Ứng dụng trên Android (PWA)
1. Mở địa chỉ web bằng **Chrome** → menu ⋮ → **Cài đặt ứng dụng** (hoặc nút “Cài đặt ứng dụng” trong màn hình Tổng quan).
2. Sau khi cài, trong ứng dụng Taobao/1688: bôi đen chữ → **Chia sẻ** → chọn **ChinaChat** → bản dịch hiện ngay.

### 3. Trên máy tính Windows 10/11 (bản cài đặt)
1. Tải `China Chat Assistant_x.y.z_x64_vi-VN.msi` (hoặc `..._x64-setup.exe`) từ mục **Releases** / **Actions → Desktop Windows → Artifacts** của repo.
2. Chạy file cài đặt. Nếu Windows SmartScreen cảnh báo (bản chưa ký số), bấm **More info → Run anyway**.
3. Máy thiếu WebView2 (Windows 10 cũ) sẽ được tự cài.
4. Dùng:
   - Bấm **X** chỉ ẩn xuống **khay hệ thống** (góc phải taskbar); thoát bằng chuột phải biểu tượng khay → **Thoát**.
   - **Ctrl+Shift+Space** ở bất kỳ đâu: mở **cửa sổ dịch nhanh** luôn nổi, tự dán và dịch nội dung vừa sao chép. Bấm lại để ẩn.
   - Mở ứng dụng lần nữa chỉ đưa cửa sổ cũ lên (không chạy thêm tiến trình).
- Cách khác không cần cài: mở địa chỉ PWA bằng Chrome/Edge → “Cài đặt ứng dụng”.

### 4. Chrome Extension (dịch trực tiếp trên Taobao, 1688…)
1. Giải nén file `china-chat-assistant-extension-0.1.0.zip` vào một thư mục cố định (đừng xóa sau khi cài).
2. Mở Chrome, vào `chrome://extensions`, bật **Chế độ dành cho nhà phát triển** (góc phải).
3. Bấm **Tải tiện ích đã giải nén** → chọn thư mục vừa giải nén.
4. Ghim biểu tượng ChinaChat lên thanh công cụ. Bấm vào để mở cửa sổ dịch nhanh và **bật dịch vụ dịch** (lần đầu).
5. Edge: tương tự tại `edge://extensions`.

### 5. Bật dịch vụ dịch (lần đầu)
Ngay khi mở, ứng dụng dịch được các **mẫu câu** offline. Để dịch câu tự do, chọn ít nhất một dịch vụ trong **Cài đặt** (xem API_CONFIG.md):
- Bấm **Bật MyMemory miễn phí** (đơn giản nhất, cần mạng), hoặc
- Trên Chrome máy tính: bộ dịch on-device tự bật khi Chrome tải xong mô hình, hoặc
- Cài Ollama (AI miễn phí trên máy) / LibreTranslate.

## B. Dành cho nhà phát triển

Yêu cầu: Node.js ≥ 20, pnpm 10 (`corepack enable`).

```bash
pnpm install
pnpm test              # unit + integration (Vitest), gồm OCR ảnh tiếng Trung thật
pnpm typecheck         # kiểm tra kiểu toàn bộ packages + apps
pnpm dev:pwa           # chạy PWA ở http://localhost:5173
pnpm build             # build PWA (apps/pwa/dist) + extension (apps/extension/build)
pnpm zip:extension     # tạo file zip để cài/đăng Chrome Web Store
```

Kiểm thử giao diện bằng Chrome thật (cần Playwright và Chrome):
```bash
pnpm build
node tests/e2e/pwa.e2e.mjs
node tests/e2e/extension.e2e.mjs
# Nếu playwright cài ở nơi khác: PLAYWRIGHT_MODULE=/đường/dẫn/playwright/index.mjs node tests/e2e/pwa.e2e.mjs
```

### Build bản Windows
```bash
# Trên Windows (cần Rust, WebView2, Visual Studio Build Tools):
pnpm --filter @cca/desktop build      # → apps/desktop/src-tauri/target/release/bundle/{msi,nsis}
pnpm --filter @cca/desktop dev        # chạy thử với hot reload
```
Không có máy Windows: đẩy tag `v0.x.y` hoặc chạy workflow **Desktop Windows** trên GitHub Actions – file MSI/EXE nằm ở mục Artifacts.
Linux (để kiểm tra): cần `libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev librsvg2-dev`, rồi `npx tauri build --no-bundle` trong `apps/desktop`.

## C. Đưa PWA lên mạng (miễn phí)

PWA cần HTTPS để cài được trên iPhone/Android. Thư mục cần đưa lên: `apps/pwa/dist/` (đường dẫn tương đối, chạy được ở thư mục con).
Các lựa chọn miễn phí: GitHub Pages (repo công khai – workflow `.github/workflows/pages.yml` đã có sẵn, chỉ cần Settings → Pages → Source: GitHub Actions), Cloudflare Pages, Netlify. Ví dụ Cloudflare Pages: tạo project → upload thư mục `dist` → nhận địa chỉ `https://<tên>.pages.dev`.
Không cần máy chủ riêng hay cơ sở dữ liệu: toàn bộ dữ liệu nằm trên thiết bị người dùng.
