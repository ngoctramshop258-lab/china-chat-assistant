# China Chat Assistant 1.0 (MVP 0.1.0)

Trợ lý dịch thuật & giao tiếp Trung – Việt cho người Việt mua hàng trên 1688, Taobao, Tmall, Pinduoduo, Alibaba.
Gõ tiếng Việt → câu tiếng Trung tự nhiên để gửi shop. Shop trả lời → hiểu ngay tiếng Việt.

## Có gì trong bản này
| Thành phần | Trạng thái |
|---|---|
| **PWA** (iPhone · Android · máy tính): Dịch nhanh 2 chiều, Dịch hội thoại, Smart Seller, Dịch hình ảnh (OCR offline), Từ điển, Lịch sử, Cài đặt | ✅ chạy được, kiểm thử UI tự động trên Chrome thật |
| **Chrome Extension** MV3: bôi đen để dịch, dịch cả trang (kể cả Shadow DOM, nội dung động), popup, menu chuột phải, phím tắt | ✅ MVP, kiểm thử trên trang mô phỏng (chưa kiểm thử trên website thật) |
| Bộ máy dịch: nhận diện ngôn ngữ, 5 dịch vụ có dự phòng, cache, giới hạn lượt, kiểm tra số liệu/model | ✅ |
| Smart Seller: 19 tình huống × 5 văn phong, mẫu câu offline, AI tùy chọn | ✅ |
| Từ điển 12 nhóm ngành (~250 thuật ngữ) + thuật ngữ của bạn | ✅ |
| Lịch sử, sao lưu/khôi phục JSON (gộp, không ghi đè), mật khẩu, CSV, PDF | ✅ |
| **Windows** (Tauri 2): khay hệ thống, Ctrl+Shift+Space mở cửa sổ dịch nhanh với nội dung clipboard, chạy 1 phiên bản, lưu file bằng hộp thoại | ✅ mã nguồn, đã chạy thử bản Linux; MSI/EXE build bằng GitHub Actions |

Chi tiết trung thực về những gì đã/chưa làm: [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md).

## Dùng ngay
- **Điện thoại / máy tính (PWA):** https://ngoctramshop258-lab.github.io/china-chat-assistant/ → “Thêm vào màn hình chính”
- **Windows:** tải MSI/EXE trong tab **Actions → Desktop Windows → Artifacts** (hoặc mục Releases)
- **Chrome Extension:** tải zip trong **Actions → CI → Artifacts**, cài theo docs/INSTALL.md

## Bắt đầu nhanh
```bash
corepack enable && pnpm install
pnpm test          # 82 test (unit + integration, gồm OCR ảnh thật)
pnpm dev:pwa       # http://localhost:5173
pnpm build         # apps/pwa/dist + apps/extension/build
```

## Tài liệu
- [docs/INSTALL.md](docs/INSTALL.md) – cài đặt cho người dùng và nhà phát triển
- [docs/USER_GUIDE.md](docs/USER_GUIDE.md) – hướng dẫn sử dụng, sao lưu
- [docs/API_CONFIG.md](docs/API_CONFIG.md) – cấu hình dịch vụ dịch miễn phí/tùy chọn
- [docs/SECURITY.md](docs/SECURITY.md) – bảo mật & quyền riêng tư
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) – phân tích giai đoạn 1: kiến trúc, công nghệ, dữ liệu, UI, rủi ro, kế hoạch

## Nguyên tắc
Dữ liệu lưu trên thiết bị · không tự gửi tin nhắn hay đặt hàng · không đọc mật khẩu/cookie · không hard-code API key · không tự dùng dịch vụ trả phí · không giả định API miễn phí tồn tại mãi.
