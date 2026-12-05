# Kiến trúc – China Chat Assistant (Giai đoạn 1: Phân tích & thiết kế)

## 1. Phân tích yêu cầu (tóm tắt)

Người dùng: người Việt không biết tiếng Trung, mua hàng trên 1688 / Taobao / Tmall / Pinduoduo / Alibaba.
Vòng lặp cốt lõi (tiêu chí hoàn thành cuối cùng):

1. Gõ tiếng Việt → nhận câu tiếng Trung tự nhiên → sao chép → dán vào chat của shop.
2. Shop trả lời tiếng Trung → sao chép/dán, dịch trang hoặc chụp màn hình → hiểu tiếng Việt ngay.

Ưu tiên: dễ dùng → nhanh → đúng ngữ cảnh mua bán → tiết kiệm → riêng tư → ổn định đa thiết bị.

Ràng buộc quan trọng rút ra:
- **Không có API dịch miễn phí vĩnh viễn** → phải có adapter thay thế được, dự phòng nhiều tầng, cache, giới hạn số lần gọi, và phần chạy offline (mẫu câu, từ điển, OCR).
- **Không tự gửi tin, không đặt hàng, không đọc mật khẩu/cookie** → extension chỉ đọc văn bản hiển thị và chèn phần tử bản dịch riêng.
- **Một mã nguồn cho nhiều nền tảng** → TypeScript dùng chung; PWA chạy trên iPhone/Android/Windows; extension cho Chrome; desktop Tauri bọc lại cùng UI.

## 2. Sơ đồ kiến trúc

```
┌──────────────────────────── Thiết bị người dùng ─────────────────────────────┐
│                                                                              │
│  apps/pwa (React)          apps/extension (MV3)        apps/desktop (Tauri)  │
│  iPhone · Android · PC     Chrome / Edge               Windows (giai đoạn 4) │
│        │                    popup │ content │ SW              │              │
│        └──────────────┬───────────┴─────────┴─────────────────┘              │
│                       ▼                                                      │
│  ┌──────────────────────── packages (TypeScript dùng chung) ──────────────┐  │
│  │ translation-engine   ai-assistant      dictionary     ocr-engine       │  │
│  │  • detect (offline)   • 19 kịch bản     • 12 nhóm      • Tesseract WASM │  │
│  │  • adapter + fallback • 5 văn phong     • ~250 thuật   • chi_sim, local │  │
│  │  • cache, giới hạn    • gợi ý offline     ngữ gốc      • hậu xử lý      │  │
│  │  • kiểm tra số/model  • prompt AI         + của bạn                     │  │
│  │                                                                        │  │
│  │ database (IndexedDB)                     shared-types                  │  │
│  │  • hội thoại, thuật ngữ, mẫu câu, cache   • kiểu dữ liệu chung          │  │
│  │  • id duy nhất + version + xóa mềm                                     │  │
│  │  • gộp khi nhập, AES-GCM cho API key                                   │  │
│  └────────────────────────────────────────────────────────────────────────┘  │
│        │ chỉ khi người dùng bật & đồng ý                                     │
└────────┼─────────────────────────────────────────────────────────────────────┘
         ▼
  Chuỗi dịch (thử lần lượt, lỗi/hết hạn mức → chuyển tiếp):
  ① Mẫu câu offline → ② AI (Ollama trên máy / dịch vụ người dùng chọn) →
  ③ Chrome Translator on-device → ④ LibreTranslate tự cài → ⑤ MyMemory (miễn phí, có hạn mức)
```

## 3. Công nghệ đã chốt

| Lớp | Công nghệ | Lý do |
|---|---|---|
| Ngôn ngữ | TypeScript 5 (strict) | Một ngôn ngữ cho mọi nền tảng, an toàn kiểu |
| Monorepo | pnpm workspaces | Nhẹ, nhanh, chia package rõ ràng |
| UI | React 19 + CSS thuần (biến CSS cho sáng/tối) | Ít phụ thuộc, bundle ~110 KB gzip |
| PWA | Vite 7 + vite-plugin-pwa (Workbox) | Service worker, offline, manifest, share_target |
| Lưu trữ | IndexedDB qua `idb` | Có trên mọi trình duyệt (kể cả Safari iOS), dung lượng lớn |
| Mã hóa | WebCrypto AES-GCM 256, PBKDF2-SHA256 | Có sẵn trong trình duyệt, không cần thư viện |
| OCR | tesseract.js 7 + `chi_sim` (best_int, 1,7 MB) | Chạy cục bộ bằng WASM, miễn phí, không gửi ảnh |
| Extension | Manifest V3, esbuild | Chuẩn hiện hành của Chrome; bundle nhỏ (~45 KB) |
| Desktop | Tauri 2 + cùng UI React (giai đoạn 4) | Nhẹ RAM hơn Electron, MSI/EXE, tray, hotkey, updater |
| Kiểm thử | Vitest (unit/integration), Playwright + Chrome thật (UI/E2E) | Nhanh; kiểm thử trên trình duyệt thật |

## 4. Cấu trúc thư mục

```
china-chat-assistant/
├── apps/
│   ├── pwa/                 Ứng dụng chính (iPhone, Android, PC) – React
│   │   ├── src/screens/     9 màn hình: Tổng quan, Dịch nhanh, Hội thoại, Website, Hình ảnh,
│   │   │                    Smart Seller, Từ điển, Lịch sử, Cài đặt
│   │   ├── src/components/  Thẻ kết quả, nút sao chép/nghe, cảnh báo dịch vụ…
│   │   ├── src/lib/         services (khởi tạo engine + DB), settings, context, util
│   │   └── scripts/         copy-ocr-assets.mjs (đóng gói dữ liệu OCR để chạy offline)
│   ├── desktop/             Windows (Tauri 2): src-tauri/ (Rust: khay, phím tắt, cửa sổ dịch nhanh,
│   │                        lưu file), dùng lại bản build của apps/pwa
│   └── extension/           Chrome Extension MV3
│       ├── src/             background (service worker), content (trang), popup, builtin
│       ├── public/          manifest.json, popup.html/css, icons, _locales
│       └── scripts/build.mjs
├── packages/
│   ├── shared-types/        Kiểu dữ liệu chung
│   ├── translation-engine/  Nhận diện, adapter, cache, giới hạn, bảo vệ số liệu, providers
│   ├── ai-assistant/        Smart Seller: kịch bản, soạn câu, gợi ý, prompt AI
│   ├── dictionary/          Từ điển chuyên ngành 12 nhóm + tra cứu + tìm thuật ngữ trong câu
│   ├── database/            IndexedDB, gộp/xung đột, sao lưu, CSV, mã hóa
│   └── ocr-engine/          Tesseract wrapper + hậu xử lý chữ Hán
├── tests/
│   ├── fixtures/            dataset.json (bộ dữ liệu kiểm thử), ocr-spec.png
│   └── e2e/                 pwa.e2e.mjs, extension.e2e.mjs (Chrome thật)
├── scripts/                 make-ocr-fixture.py
└── docs/                    INSTALL, USER_GUIDE, SECURITY, ARCHITECTURE, API_CONFIG
```

CI/CD: `.github/workflows/` – `ci.yml` (test + build + zip extension), `desktop-windows.yml` (MSI/EXE trên windows-latest), `pages.yml` (đưa PWA lên GitHub Pages khi repo công khai).

## 5. Thiết kế dữ liệu (IndexedDB `china-chat-assistant`, phiên bản 1)

Mọi bản ghi đồng bộ được đều có: `id` (UUID), `createdAt`, `updatedAt`, `version` (tăng mỗi lần sửa), `deleted` (xóa mềm), `deviceId`.

| Store | Khóa | Nội dung |
|---|---|---|
| `conversations` | id | shopName, website, product, productUrl, notes, status (`inquiry`/`negotiating`/`ordered`/`shipping`/`received`/`complaint`/`closed`), tags[], favorite, messages[] (`{id, from: me/seller, zh, vi, at}`). Index: `updatedAt`, `shopName` |
| `glossary` | id | Thuật ngữ của người dùng và bản sửa từ điển gốc: zh, vi, category, explanation, confirmed, favorite, origin |
| `phrases` | id | Mẫu câu đã lưu: vi, zh, category, favorite |
| `cache` | key | Kết quả dịch theo (nguồn, đích, chế độ, văn phong, văn bản chuẩn hóa) |
| `kv` | chuỗi | `deviceId`, `deviceKey` (CryptoKey không xuất được), `setting:*`, `secret:*` (đã mã hóa), `usage:*` (đếm lượt gọi/ngày) |

**Sao lưu/đồng bộ (Phần 11):** file JSON `{app, schemaVersion, exportedAt, deviceId, conversations, glossary, phrases}`.
Khi nhập: kiểm tra định dạng → gộp theo `id`: chỉ có một bên thì giữ; `version` cao hơn thắng; cùng version khác nội dung = **xung đột** → hội thoại được hợp nhất tin nhắn theo id (không mất tin), bản ghi khác lấy bản mới hơn. Xóa mềm được đồng bộ như một phiên bản. Không bao giờ ghi đè toàn bộ. Có thể mã hóa file bằng mật khẩu. API key **không** nằm trong file sao lưu.

## 6. Thiết kế giao diện

- 9 màn hình theo Phần 8; điều hướng thanh bên trên máy tính, **thanh dưới 5 mục** + menu trên điện thoại.
- **Dịch nhanh**: trái tiếng Việt, phải tiếng Trung (điện thoại: xếp dọc). Nút “Sao chép tiếng Trung” cỡ lớn. Chế độ Nhanh/Chuẩn/Thương mại, văn phong, dán, nghe, dịch ngược kiểm tra, lưu mẫu câu, giải thích thuật ngữ, cảnh báo khi số liệu/model bị đổi, nhãn dịch vụ đã dịch (minh bạch).
- Nút ≥ 44 px, chữ 16 px (tránh iOS tự phóng to), sáng/tối/theo hệ thống, tiếng Việt mặc định.
- Không có dữ liệu giả: khi chưa bật dịch vụ nào, ứng dụng **nói rõ** chỉ dịch được mẫu câu.
- Ảnh chụp giao diện thật (từ kiểm thử tự động): `tests/e2e/screenshots/`.

## 7. Phân tích phương án miễn phí

| Phương án | Chi phí | Riêng tư | Chất lượng zh↔vi | Nền tảng | Rủi ro |
|---|---|---|---|---|---|
| **Mẫu câu offline** (19 kịch bản × văn phong, có tham số) | 0 | Tuyệt đối | Cao (viết tay) nhưng chỉ câu mẫu | Mọi nơi | Phạm vi hẹp |
| **Chrome Translator API** (on-device) | 0 | Không gửi đi | Khá | Chrome/Edge máy tính 138+; **không có trên điện thoại/Safari** | Phải tải mô hình lần đầu; API mới, có thể đổi |
| **Ollama + Qwen2.5** (AI trên máy) | 0 (điện) | Không gửi đi | Tốt nhất cho văn phong thương mại | PC có ≥ 8 GB RAM | Máy yếu chạy chậm; cần cài đặt |
| **LibreTranslate tự cài** (Argos) | 0 | Không gửi đi (nếu trên máy) | Trung bình (đi vòng qua tiếng Anh) | PC/máy chủ riêng | Cài Docker/Python; máy chủ công khai cần key trả phí |
| **MyMemory** | 0, ~5.000 ký tự/ngày (50.000 với email) | Gửi văn bản tới Translated.net | Khá | Mọi nơi có mạng | Hạn mức có thể đổi; 500 byte/lần |
| AI trên mạng (OpenRouter, Gemini…) | Có gói miễn phí giới hạn / trả phí | Gửi đi | Tốt | Mọi nơi | Người dùng tự chọn & tự chịu phí; app **không** tự chuyển sang trả phí |

**Khuyến nghị mặc định:** điện thoại → MyMemory (sau khi đồng ý) + mẫu câu + cache; máy tính → Chrome on-device, thêm Ollama nếu máy đủ mạnh. Không phương án nào được giả định là vĩnh viễn – ứng dụng hiển thị trạng thái, số lượt đã dùng và tự chuyển dự phòng.

## 8. Rủi ro kỹ thuật & cách xử lý

| Rủi ro | Mức | Xử lý |
|---|---|---|
| Dịch vụ miễn phí đổi hạn mức/ngừng | Cao | Adapter + chuỗi dự phòng, cache IndexedDB, giới hạn lượt/ngày, phần offline |
| Máy dịch sai số liệu/model | Cao | `verifyPreserved` so sánh số/model/URL trước–sau, cảnh báo ngay dưới bản dịch |
| Câu thương mại bị dịch máy móc | Trung bình | Mẫu câu viết tay; AI với prompt văn phong; nút dịch ngược |
| Sàn TMĐT đổi DOM, dùng iframe/Shadow DOM/canvas | Trung bình | Duyệt cả Shadow DOM mở, `all_frames`, MutationObserver; canvas → hướng dẫn chụp màn hình + OCR. Chưa kiểm thử trên site thật |
| Chèn phần tử làm vỡ bố cục/React của trang | Trung bình | Chỉ `appendChild` phần tử `<cca-tr>` riêng, gỡ được 1 chạm; giao diện nổi trong Shadow DOM đóng |
| iOS Safari: không share_target, xóa dữ liệu PWA sau thời gian không dùng | Trung bình | Hướng dẫn dán; nhắc sao lưu JSON; cài lên màn hình chính để giảm rủi ro bị xóa |
| OCR chậm/sai trên máy yếu, ảnh mờ | Trung bình | Lazy-load, dữ liệu best_int nhỏ, cho sửa văn bản trước khi dịch |
| Lộ API key | Trung bình | Không hard-code; mã hóa AES-GCM khóa không xuất được; không đưa vào sao lưu |
| Build Windows MSI cần Windows/WebView2 | Trung bình | Build bằng GitHub Actions `windows-latest` ở giai đoạn 4 |

## 9. Kế hoạch triển khai

| Giai đoạn | Nội dung | Trạng thái |
|---|---|---|
| 1. Phân tích | Tài liệu này | ✅ |
| 2. Core engine | translation-engine, dictionary, ai-assistant, database, ocr-engine + 82 unit test | ✅ |
| 3. Giao diện | PWA 9 màn hình, tích hợp dịch 2 chiều, Smart Seller, quản lý dữ liệu | ✅ MVP |
| 4. Đa nền tảng | PWA iPhone/Android ✅ · Chrome Extension ✅ MVP · Windows Tauri ✅ mã nguồn, build MSI qua GitHub Actions | Gần xong |
| 5. Kiểm thử | Unit ✅ · E2E PWA (17 bước) ✅ · E2E Extension (5 bước, trang mô phỏng) ✅ · kiểm thử trên site thật ⏳ · hiệu năng ⏳ | Một phần |
| 6. Đóng gói | Zip extension ✅ · PWA dist ✅ · MSI/EXE qua CI ⏳ chờ chạy lần đầu · hosting PWA ⏳ | Một phần |

Chi tiết từng hạng mục còn thiếu: `DEVELOPMENT_STATUS.md`.
