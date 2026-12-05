# DEVELOPMENT_STATUS

Cập nhật: 2026-12-05 (phiên 2, sau khi lên GitHub) · Phiên bản: 0.1.0 (MVP + Windows)

## Đã hoàn thành và đã kiểm thử

### Kiểm thử đã chạy trong phiên này
| Bộ | Kết quả | Ghi chú |
|---|---|---|
| `pnpm test` (Vitest) | **82/82 đạt** | 8 file; gồm OCR thật trên `tests/fixtures/ocr-spec.png` (đọc đúng 220V, 1500W, 额定电压, 现货) |
| `pnpm typecheck` | Đạt | packages + PWA + extension |
| `pnpm build` | Đạt | PWA ~110 KB gzip JS; extension ~45 KB |
| `tests/e2e/pwa.e2e.mjs` (Chrome 158 thật, headless) | **17/17 bước đạt** | Dịch vụ MyMemory được **giả lập** (môi trường không ra được Internet) |
| `tests/e2e/extension.e2e.mjs` (Chrome 158 thật) | **5/5 bước đạt** | Trên trang **mô phỏng** 1688 phục vụ cục bộ, không phải website thật |
| Desktop Tauri: `cargo build` + `tauri build --no-bundle` trên **Linux** | Đạt | Ứng dụng khởi động, hiển thị đúng giao diện (chụp màn hình dưới Xvfb). **Chưa build/chạy trên Windows** – MSI/EXE do workflow `desktop-windows.yml` tạo |

### Đối chiếu 15 hạng mục kiểm thử bắt buộc (Phần 13)
| # | Hạng mục | Trạng thái |
|---|---|---|
| 1 | Dịch Trung → Việt | ✅ unit + E2E (dịch vụ giả lập) |
| 2 | Dịch Việt → Trung | ✅ unit + E2E; mẫu câu offline cho ra đúng câu mẫu trong yêu cầu |
| 3 | Câu giao dịch | ✅ 19 kịch bản Smart Seller; ví dụ “50 chiếc” và “220V” khớp nguyên văn yêu cầu |
| 4 | Đoạn chat dài | ✅ chia theo dòng/câu/byte, ghép lại giữ dòng |
| 5 | Nhận diện ngôn ngữ | ✅ 16 mẫu (giản thể, phồn thể, Việt có/không dấu, Anh) |
| 6 | OCR ảnh tiếng Trung | ✅ Node + trong trình duyệt (offline) |
| 7 | Sao chép bản dịch | ✅ E2E kiểm tra nội dung clipboard |
| 8 | Lưu lịch sử | ✅ unit (IndexedDB) + E2E |
| 9 | Xuất dữ liệu | ✅ JSON, JSON mã hóa, CSV (BOM, chống injection), PDF qua In |
| 10 | Khôi phục dữ liệu | ✅ nhập vào trình duyệt khác; gộp, không nhân bản, bản cũ không đè bản mới, xung đột gộp tin |
| 11 | Chạy offline | ✅ E2E: mất mạng, tải lại – mẫu câu + cache vẫn dịch |
| 12 | Dịch vụ lỗi | ✅ chuyển dự phòng, báo lỗi rõ, không treo (kể cả Chrome Translator đang tải mô hình) |
| 13 | Extension trên website mục tiêu | ⚠ **Chỉ trên trang mô phỏng.** Chưa kiểm thử trên 1688/Taobao/Pinduoduo/Alibaba thật → **chưa tuyên bố hỗ trợ** |
| 14 | Giao diện điện thoại | ✅ E2E viewport iPhone 390×844: bố cục dọc, thanh dưới, chế độ tối, không tràn ngang. Chưa thử trên iPhone/Android thật |
| 15 | Quyền riêng tư & bảo mật | ✅ xem docs/SECURITY.md mục “Kiểm thử bảo mật đã chạy” |

Bộ dữ liệu kiểm thử: `tests/fixtures/dataset.json` (giản thể, phồn thể, câu thường, câu giao dịch, thuật ngữ kỹ thuật, số liệu & đơn vị, model, câu nhiều nghĩa 拍/改价).

### File chính đã hoàn thành
- `packages/translation-engine/src/` – detect, protect, chunk, cache, usage, errors, prompts, engine, providers/{mymemory, libretranslate, chrome-builtin, openai-compatible, phrase-memory}
- `packages/ai-assistant/src/` – scenarios (19), compose, suggest, ai-prompts
- `packages/dictionary/src/` – categories (12), builtin-terms, dictionary
- `packages/database/src/` – db (IndexedDB), merge, backup, crypto, ids
- `packages/ocr-engine/src/` – ocr, postprocess
- `apps/pwa/` – 9 màn hình, service worker, manifest + share_target, icon, OCR offline
- `apps/extension/` – manifest MV3, background, content, popup, builtin, build script
- `apps/desktop/src-tauri/` – lib.rs (khay hệ thống, phím tắt toàn cục Ctrl+Shift+Space, cửa sổ dịch nhanh luôn nổi, lưu file qua hộp thoại, single-instance, bấm X ẩn xuống khay), tauri.conf.json (MSI tiếng Việt + NSIS, tự cài WebView2), capabilities tối thiểu, icon
- `apps/pwa/src/lib/desktop.ts` – cầu nối desktop (nhận clipboard, lưu file); xuất PDF chuyển sang in qua iframe (chạy cả web lẫn desktop)
- `.github/workflows/` – ci.yml, desktop-windows.yml, pages.yml
- `tests/` – dataset, ảnh OCR, 2 bộ E2E · `docs/` – 5 tài liệu

## Chưa làm / còn thiếu (trung thực)

| Hạng mục | Tình trạng | Ghi chú |
|---|---|---|
| Windows: chạy thử trên Windows 10/11 thật | ⏳ | MSI/EXE đã build thành công trên GitHub Actions (`windows-latest`, run 47518951371), test cũng đạt trên Windows. Chưa có ai cài và dùng thử |
| Windows: tự cập nhật phiên bản | ❌ | Cần khóa ký (tauri signer) lưu trong GitHub Secrets + bản phát hành công khai. Làm sau khi chốt repo công khai/riêng tư |
| Windows: ký số file cài đặt | ❌ | Cần chứng thư số trả phí; hiện SmartScreen sẽ cảnh báo |
| Windows: đổi phím tắt trong Cài đặt | ❌ | Hiện cố định Ctrl+Shift+Space |
| Kiểm thử dịch vụ dịch **thật** (MyMemory, Chrome Translator, Ollama, LibreTranslate) | ❌ | Môi trường phát triển chặn Internet; mọi kiểm thử dùng dịch vụ giả lập theo đúng định dạng API công khai |
| Kiểm thử extension trên **website thật** | ❌ | Cần chạy trên máy có mạng; ghi kết quả từng site vào đây |
| Nút dịch riêng cho từng tin nhắn trong khung chat của từng sàn | ❌ | Cần selector riêng cho từng site sau khi khảo sát DOM thật. Hiện có: bôi đen + dịch trang (tự dịch tin mới) |
| Extension: chụp vùng màn hình + OCR ngay trong tiện ích | ❌ | Hiện hướng dẫn dùng OCR trong PWA |
| Hosting PWA (HTTPS) | ✅ | GitHub Pages: https://ngoctramshop258-lab.github.io/china-chat-assistant/ (workflow deploy thành công; chưa mở thử từ thiết bị thật) |
| Google Drive Sync (tùy chọn) | ❌ | Hiện có sao lưu/nhập thủ công (đủ cho bản đầu theo Phần 11) |
| Xuất file .xlsx thật | ⚠ | Đang xuất CSV UTF-8 có BOM (Excel mở trực tiếp). Tránh thư viện `xlsx` bản npm có lỗ hổng đã biết |
| Dịch video phụ đề | ❌ | Ngoài phạm vi MVP |
| Tiếng Trung phồn thể / tiếng Anh trong giao diện chọn chiều | ⚠ | Engine hỗ trợ (`zh-Hant`, `en`), nhận diện tự động; UI hiện tập trung vi ↔ zh giản thể |
| Kiểm thử hiệu năng, kiểm thử trên thiết bị thật | ❌ | |
| Chrome Web Store, ký số Windows | ❌ | Cần tài khoản của chủ dự án |

## Lệnh tiếp tục ở phiên sau
```bash
cd china-chat-assistant && pnpm install && pnpm test && pnpm build
```
Gợi ý câu lệnh cho Claude ở phiên sau:
> Đọc DEVELOPMENT_STATUS.md và docs/ARCHITECTURE.md của China Chat Assistant. Kiểm tra kết quả workflow Desktop Windows, sửa lỗi nếu có; thêm tự cập nhật (tauri-plugin-updater + khóa ký trong GitHub Secrets); kiểm thử extension trên website thật. Chạy lại toàn bộ test trước và sau khi sửa, cập nhật DEVELOPMENT_STATUS.md.
