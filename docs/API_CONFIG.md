# Cấu hình dịch vụ dịch

Ứng dụng dùng **Translation Provider Adapter**: nhiều dịch vụ, thử theo thứ tự, lỗi/hết hạn mức thì tự chuyển sang dịch vụ kế tiếp. Không dịch vụ nào bắt buộc. Không có dịch vụ trả phí nào được bật tự động.

Thứ tự: **Mẫu câu offline → AI → Chrome on-device → LibreTranslate → MyMemory.**
Mọi kết quả được cache (IndexedDB), nên dịch lại câu cũ không tốn lượt và dùng được khi mất mạng.

## 1. Mẫu câu offline (luôn bật)
- Toàn bộ câu mẫu Smart Seller (mọi văn phong) và câu bạn bấm **⭐ Lưu mẫu câu**.
- Hiểu mẫu có tham số: “Tôi muốn mua **120** chiếc, nếu mua số lượng này…” → “我想买**120**个…” (giữ nguyên số).
- Chỉ trả kết quả khi khớp trọn câu, không đoán.

## 2. Chrome Translator API (on-device)
- Có trên Chrome/Edge **máy tính** bản 138 trở lên. Không có trên điện thoại, Safari, Firefox.
- Lần đầu Chrome tải mô hình ngôn ngữ (cần mạng, vài chục MB). Trong lúc tải, ứng dụng dùng dịch vụ khác và báo “đang tải mô hình”.
- Miễn phí, không giới hạn, không gửi văn bản ra ngoài.

## 3. MyMemory
- Bật: nút **Bật MyMemory miễn phí** hoặc Cài đặt → MyMemory.
- Hạn mức (theo tài liệu công khai, có thể thay đổi): ~5.000 ký tự/ngày theo IP; ~50.000 ký tự/ngày nếu nhập email (tham số `de`). Mỗi lần gọi ≤ 500 byte – đoạn dài được chia nhỏ tự động.
- Khi hết hạn mức, ứng dụng báo “Đã hết hạn mức miễn phí hôm nay” và chuyển dự phòng. Có ô giới hạn số lần gọi/ngày (mặc định 200).
- Văn bản được gửi tới máy chủ Translated.net (Ý).

## 4. LibreTranslate (tự cài, chạy offline)
Cài trên máy tính của bạn:
```bash
# Docker
docker run -d -p 5000:5000 -e LT_LOAD_ONLY=en,zh,vi libretranslate/libretranslate
# hoặc Python
pip install libretranslate && libretranslate --load-only en,zh,vi
```
Cài đặt → LibreTranslate → bật, địa chỉ `http://localhost:5000`. Bấm **Kiểm tra trạng thái**: nếu báo thiếu mô hình tiếng Việt/Trung, cài thêm gói ngôn ngữ.
Lưu ý: mô hình Argos dịch zh↔vi thường qua tiếng Anh, chất lượng thấp hơn AI. Máy chủ công khai libretranslate.com cần API key trả phí. Bản LibreTranslate mới dùng mã `zh-Hans`; bản cũ dùng `zh` (ứng dụng có tùy chọn `zhCode` trong mã nguồn).

## 5. AI (tùy chọn – chuẩn OpenAI Chat Completions)
**Miễn phí, chạy trên máy (khuyến nghị):** [Ollama](https://ollama.com)
```bash
ollama pull qwen2.5:7b          # ~4,7 GB, cần ~8 GB RAM; máy yếu: qwen2.5:3b
# Cho phép PWA chạy trên web gọi vào Ollama:
#   Windows: setx OLLAMA_ORIGINS "*"   rồi khởi động lại Ollama
#   macOS/Linux: OLLAMA_ORIGINS="*" ollama serve
```
Cài đặt → AI: bật, Địa chỉ `http://localhost:11434/v1`, Model `qwen2.5:7b`, để trống API key.
Qwen do Alibaba phát triển, dịch Trung ↔ Việt và văn phong thương mại tốt.

**Dịch vụ trên mạng (người dùng tự chọn, có thể tính phí):** OpenRouter (`https://openrouter.ai/api/v1`), Google Gemini (endpoint tương thích OpenAI), DeepSeek, Groq… Nhập địa chỉ, model, API key của bạn. Ứng dụng có giới hạn lượt/ngày (mặc định 300) để tránh tốn tiền ngoài ý muốn. Kiểm tra bảng giá của nhà cung cấp trước khi dùng.

**Tắt hoàn toàn:** bỏ chọn “Bật AI” – không có lời gọi AI nào được thực hiện.

## Kiểm tra trạng thái
Cài đặt → **Kiểm tra trạng thái**: gọi thử từng dịch vụ đang bật, hiển thị ✅ / ⚠ hết hạn mức / ❌ lỗi và số lượt đã gọi hôm nay. (Mỗi lần kiểm tra MyMemory/AI tốn 1 lượt.)

## Thêm dịch vụ mới (nhà phát triển)
Cài đặt interface `TranslationProvider` trong `packages/translation-engine/src/providers/types.ts` (`id`, `external`, `maxBytes`, `supports`, `translate`, `healthCheck`), rồi `engine.register(provider, { priority, dailyLimit })`. Ném `ProviderError` với `kind: "quota"` khi hết hạn mức để engine chuyển dự phòng.
