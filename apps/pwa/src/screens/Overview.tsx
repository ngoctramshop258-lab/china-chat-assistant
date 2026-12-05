import { useEffect, useState } from "react";
import type { Route } from "../App";
import { ProviderNotice } from "../components/ProviderNotice";
import { useApp } from "../lib/context";

export function Overview({ go }: { go: (r: Route) => void }) {
  const { svc } = useApp();
  const [stats, setStats] = useState({ conv: 0, phrases: 0, terms: 0 });
  const [installEvt, setInstallEvt] = useState<Event & { prompt?: () => void } | null>(null);
  const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);

  useEffect(() => {
    (async () =>
      setStats({ conv: (await svc.db.listConversations()).length, phrases: (await svc.db.listPhrases()).length, terms: svc.dictionary.all().length }))();
    const on = (e: Event) => {
      e.preventDefault();
      setInstallEvt(e);
    };
    window.addEventListener("beforeinstallprompt", on);
    return () => window.removeEventListener("beforeinstallprompt", on);
  }, [svc]);

  const tiles: { r: Route; t: string; d: string }[] = [
    { r: "quick", t: "⇄ Dịch nhanh", d: "Gõ tiếng Việt → câu tiếng Trung để gửi shop, hoặc dán tin của shop để hiểu ngay." },
    { r: "chat", t: "💬 Dịch hội thoại", d: "Lưu cả cuộc trò chuyện với từng shop, có ngữ cảnh và trạng thái giao dịch." },
    { r: "seller", t: "🤝 Smart Seller", d: "19 tình huống mua bán soạn sẵn: mặc cả, hỏi điện áp, khiếu nại, đòi gửi bù…" },
    { r: "image", t: "🖼 Dịch hình ảnh", d: "Đọc chữ Trung trên ảnh/ảnh chụp màn hình ngay trên máy (OCR offline)." },
    { r: "dict", t: "📖 Từ điển", d: `${stats.terms} thuật ngữ kỹ thuật – thương mại, 12 nhóm ngành.` },
    { r: "history", t: "🕘 Lịch sử", d: `${stats.conv} hội thoại · ${stats.phrases} mẫu câu đã lưu. Sao lưu/xuất Excel/PDF.` },
  ];

  return (
    <div className="stack">
      <ProviderNotice />
      {!standalone && (
        <div className="notice info">
          <b>Cài lên màn hình chính:</b>{" "}
          {installEvt?.prompt ? (
            <button className="btn primary sm" onClick={() => installEvt.prompt?.()}>
              Cài đặt ứng dụng
            </button>
          ) : ios ? (
            "Trong Safari bấm nút Chia sẻ ⬆ rồi chọn “Thêm vào MH chính”."
          ) : (
            "Mở menu trình duyệt và chọn “Cài đặt ứng dụng” / “Thêm vào màn hình chính”."
          )}
        </div>
      )}
      <div className="tiles">
        {tiles.map((t) => (
          <button key={t.r} className="tile" onClick={() => go(t.r)}>
            <b>{t.t}</b>
            <span>{t.d}</span>
          </button>
        ))}
      </div>
      <section className="card">
        <h2>Cách dùng nhanh</h2>
        <ol>
          <li>Mở Dịch nhanh, gõ câu tiếng Việt, bấm “Dịch sang tiếng Trung”.</li>
          <li>Bấm “Sao chép tiếng Trung” và dán vào khung chat của shop trên Taobao/1688.</li>
          <li>Khi shop trả lời, sao chép tin nhắn, dán vào ô tiếng Trung và bấm “Dịch sang tiếng Việt”.</li>
        </ol>
      </section>
    </div>
  );
}
