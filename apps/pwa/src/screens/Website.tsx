import type { Route } from "../App";

export function WebsiteScreen({ go }: { go: (r: Route) => void }) {
  return (
    <div className="stack">
      <section className="card">
        <h2>Dịch trực tiếp trên trang Taobao, 1688, Pinduoduo, Alibaba</h2>
        <p>
          Trên máy tính, cài <b>China Chat Assistant cho Chrome</b> (tiện ích mở rộng). Khi xem trang sản phẩm hoặc khung chat với shop, bôi đen
          chữ tiếng Trung để thấy bản dịch ngay cạnh, hoặc bấm “Dịch trang” để chèn bản dịch dưới từng đoạn – không thay đổi trang gốc.
        </p>
        <p className="muted">Hướng dẫn cài: xem docs/INSTALL.md, mục “Chrome Extension”.</p>
      </section>
      <section className="card">
        <h2>Trên điện thoại hoặc khi không đọc được trang</h2>
        <p>Một số khung chat là ảnh/canvas hoặc nằm trong ứng dụng nên không đọc trực tiếp được. Khi đó:</p>
        <div className="row gap wrap">
          <button className="btn primary" onClick={() => go("quick")}>
            Sao chép rồi dán để dịch
          </button>
          <button className="btn" onClick={() => go("image")}>
            Chụp màn hình rồi dịch ảnh (OCR)
          </button>
        </div>
        <p className="muted">
          Android: trong ứng dụng Taobao/1688, bôi đen chữ → Chia sẻ → chọn ChinaChat (cần cài PWA lên màn hình chính trước). iPhone: sao chép rồi
          dán vào ứng dụng.
        </p>
      </section>
    </div>
  );
}
