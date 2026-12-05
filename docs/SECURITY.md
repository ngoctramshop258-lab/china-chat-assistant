# Bảo mật & quyền riêng tư

Nguyên tắc: **Privacy First** – mặc định mọi dữ liệu ở trên thiết bị; không có máy chủ của ứng dụng.

## Những gì ứng dụng KHÔNG làm
- Không lưu/đọc mật khẩu Taobao, 1688, Alibaba; không yêu cầu cookie; không đọc mật khẩu trình duyệt.
- Không thu thập thông tin thanh toán. Không tự gửi tin nhắn. Không tự đặt hàng. Không bấm nút trên trang.
- Không vượt CAPTCHA hay cơ chế bảo vệ đăng nhập.
- Không gửi lịch sử chat ra ngoài. Ngữ cảnh hội thoại chỉ được gửi khi bạn bật “Cho phép gửi kèm ngữ cảnh”.
- Không có API key nào trong mã nguồn.

## Dữ liệu đi đâu
| Dữ liệu | Lưu ở | Gửi ra ngoài? |
|---|---|---|
| Lịch sử, từ điển riêng, mẫu câu, cache | IndexedDB trên thiết bị | Không |
| Ảnh OCR | Xử lý trong trình duyệt (WASM) | Không |
| Văn bản cần dịch | – | Chỉ tới dịch vụ bạn **bật** và **đồng ý** (MyMemory / LibreTranslate / AI). Chrome on-device, Ollama, LibreTranslate trên `localhost` không gửi ra Internet |
| API key | IndexedDB, mã hóa AES-GCM 256 | Chỉ tới chính dịch vụ đó (header `Authorization`) |

Engine chặn mọi dịch vụ “bên ngoài” khi `allowExternal = false` (mặc định cho tới khi bạn bấm đồng ý). Dịch vụ được coi là bên ngoài nếu địa chỉ không phải `localhost/127.0.0.1`.

## Mã hóa
- **API key**: AES-GCM 256, IV ngẫu nhiên 12 byte, khóa thiết bị là `CryptoKey` **không xuất được** lưu trong IndexedDB. File sao lưu không chứa khóa và không chứa API key.
  Giới hạn trung thực: mã chạy trong cùng ứng dụng (hoặc người có quyền truy cập máy đang mở ứng dụng) vẫn dùng được khóa để giải mã. Mục tiêu là chống lộ khi sao chép dữ liệu/sao lưu ra ngoài, không chống mã độc trên chính máy.
- **Sao lưu có mật khẩu**: PBKDF2-SHA256 210.000 vòng + AES-GCM 256, salt 16 byte. Quên mật khẩu = không khôi phục được.
- Extension: API key AI lưu trong `chrome.storage.local` (chỉ tiện ích đọc được; Chrome không mã hóa riêng). Khuyến nghị dùng Ollama trên máy (không cần key).

## Quyền của Chrome Extension (tối thiểu)
| Quyền | Lý do |
|---|---|
| `storage` | Lưu cài đặt, đếm lượt gọi |
| `contextMenus` | Menu chuột phải “Dịch …” |
| `activeTab` + `scripting` | Dịch trang **chỉ khi bạn bấm**, chỉ tab đó, chỉ lúc đó (website ngoài 5 sàn mặc định) |
| Content script trên `*.1688.com, *.taobao.com, *.tmall.com, *.pinduoduo.com, *.yangkeduo.com, *.alibaba.com` | Nút “Dịch” khi bôi đen, dịch trang |
| `host_permissions`: `api.mymemory.translated.net`, `localhost`, `127.0.0.1` | Gọi MyMemory, LibreTranslate/Ollama trên máy |
| `optional_host_permissions` | Chỉ xin khi bạn nhập địa chỉ AI/LibreTranslate từ xa |

**Không** có `<all_urls>`, `tabs`, `cookies`, `webRequest`, `history`. Content script bỏ qua `input`, `textarea`, `contenteditable`, `password` (đã kiểm thử: ô mật khẩu không bị đọc).
Phần tử giao diện nổi nằm trong Shadow DOM **đóng** – trang web không đọc/sửa được bản dịch trong bong bóng.

## Ứng dụng web
- Content-Security-Policy: chỉ chạy script của chính ứng dụng (`'wasm-unsafe-eval'` cho OCR), `object-src 'none'`.
- Xuất CSV chống “formula injection” (ô bắt đầu bằng `= + - @` được thêm `'`).
- File sao lưu được kiểm tra định dạng/phiên bản trước khi nhập; bản ghi hỏng bị bỏ qua.

## Xóa dữ liệu
Cài đặt → **Xóa toàn bộ lịch sử** hoặc **Xóa tất cả dữ liệu** (lịch sử, từ điển riêng, mẫu câu, cache, cài đặt, API key). Có hộp thoại xác nhận trước khi xóa.

## Kiểm thử bảo mật đã chạy
- Unit: API key không xuất hiện trong bản sao lưu; sai mật khẩu bị từ chối; CSV injection; chặn dịch vụ ngoài khi chưa đồng ý; không gửi ngữ cảnh khi chưa cho phép.
- E2E extension: không đọc ô mật khẩu; không chạy trên website không khai báo; manifest không có quyền rộng.

## Báo lỗi bảo mật
Tạo issue riêng tư trên kho mã nguồn (khi có) hoặc liên hệ người duy trì. Không đăng API key trong issue.
