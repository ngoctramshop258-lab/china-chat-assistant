import { newId } from "@cca/database";
import type { ChatMessage, Conversation, DealStatus } from "@cca/shared-types";
import { detectLanguage, isChinese } from "@cca/translation-engine";
import { useEffect, useState } from "react";
import { CopyButton, GlossaryExplain, SpeakButton, Warnings } from "../components/ResultCard";
import { ProviderNotice } from "../components/ProviderNotice";
import { useTranslator } from "../components/useTranslator";
import { useApp } from "../lib/context";
import { fmtDate } from "../lib/util";

export const STATUS_LABEL: Record<DealStatus, string> = {
  inquiry: "Đang hỏi",
  negotiating: "Đang thương lượng",
  ordered: "Đã đặt hàng",
  shipping: "Đang giao",
  received: "Đã nhận",
  complaint: "Khiếu nại",
  closed: "Đã đóng",
};

export const WEBSITES = ["1688.com", "taobao.com", "tmall.com", "pinduoduo.com", "alibaba.com", "Khác"];

export function openConversation(id: string) {
  sessionStorage.setItem("cca.openConversation", id);
  location.hash = "chat";
}

export function ConversationScreen() {
  const { svc, settings, toast } = useApp();
  const [list, setList] = useState<Conversation[]>([]);
  const [current, setCurrent] = useState<Conversation | null>(null);
  const [draft, setDraft] = useState("");
  const { translate, busy, error } = useTranslator();
  const [lastWarn, setLastWarn] = useState<string[]>([]);

  const reload = async () => {
    const l = await svc.db.listConversations();
    setList(l);
    const want = sessionStorage.getItem("cca.openConversation");
    if (want) {
      sessionStorage.removeItem("cca.openConversation");
      setCurrent(l.find((c) => c.id === want) ?? null);
    }
  };
  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async (c: Conversation) => {
    const saved = await svc.db.saveConversation(c);
    setCurrent(saved);
    setList((l) => [saved, ...l.filter((x) => x.id !== saved.id)]);
    return saved;
  };

  const createNew = async (form: { shopName: string; website: string; product: string }) => {
    const saved = await svc.db.saveConversation({ ...form, status: "inquiry", tags: [], favorite: false, messages: [] });
    setCurrent(saved);
    setList((l) => [saved, ...l]);
  };

  const add = async (from: "me" | "seller") => {
    if (!current || !draft.trim()) return;
    const text = draft.trim();
    const isZh = isChinese(detectLanguage(text).lang);
    // Ngữ cảnh: vài tin gần nhất bằng tiếng Trung (chỉ được gửi ra ngoài nếu người dùng cho phép trong Cài đặt).
    const context = current.messages.slice(-6).map((m) => `${m.from === "me" ? "Buyer" : "Seller"}: ${m.zh}`);
    let msg: ChatMessage;
    if (isZh) {
      const r = await translate(text, "vi", { source: "auto", context });
      if (!r) return;
      setLastWarn(r.warnings);
      msg = { id: newId(), from, zh: text, vi: r.text, at: Date.now() };
    } else {
      const r = await translate(text, "zh", { source: "vi", context });
      if (!r) return;
      setLastWarn(r.warnings);
      msg = { id: newId(), from, zh: r.text, vi: text, at: Date.now() };
    }
    setDraft("");
    await save({ ...current, messages: [...current.messages, msg] });
  };

  const removeMsg = async (id: string) => {
    if (!current) return;
    await save({ ...current, messages: current.messages.filter((m) => m.id !== id) });
  };

  if (!current) {
    return (
      <div className="stack">
        <ProviderNotice />
        <NewConversationForm onCreate={createNew} />
        {list.length > 0 && (
          <section className="card">
            <h2>Tiếp tục hội thoại</h2>
            <ul className="list">
              {list.slice(0, 20).map((c) => (
                <li key={c.id}>
                  <button className="list-item" onClick={() => setCurrent(c)}>
                    <b>{c.shopName || "(chưa đặt tên)"}</b>
                    <small className="muted">
                      {c.website} · {STATUS_LABEL[c.status]} · {c.messages.length} tin · {fmtDate(c.updatedAt)}
                    </small>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="stack chat-screen">
      <div className="card conv-head">
        <button className="btn ghost sm" onClick={() => setCurrent(null)}>
          ← Danh sách
        </button>
        <div className="conv-title">
          <b>{current.shopName}</b>
          <small className="muted">
            {current.website}
            {current.product ? ` · ${current.product}` : ""}
          </small>
        </div>
        <select value={current.status} onChange={(e) => save({ ...current, status: e.target.value as DealStatus })}>
          {Object.entries(STATUS_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <button className="icon-btn" title="Yêu thích" onClick={() => save({ ...current, favorite: !current.favorite })}>
          {current.favorite ? "★" : "☆"}
        </button>
      </div>

      <div className="messages">
        {current.messages.length === 0 && (
          <p className="muted center">
            Dán tin nhắn của shop rồi bấm “Shop gửi”, hoặc gõ tiếng Việt rồi bấm “Tôi gửi” để có câu tiếng Trung sao chép gửi shop.
          </p>
        )}
        {current.messages.map((m) => (
          <div key={m.id} className={`bubble ${m.from}`}>
            <div className="who">
              {m.from === "me" ? "Tôi" : "Shop"} · {fmtDate(m.at)}
            </div>
            <p lang="zh-CN" className="zh">
              {m.zh}
            </p>
            <p className="vi">{m.vi}</p>
            <div className="row gap wrap">
              <CopyButton text={m.zh} label={m.from === "me" ? "Chép tiếng Trung" : "Chép"} />
              <SpeakButton text={m.zh} lang="zh" />
              <button className="btn ghost sm" onClick={() => removeMsg(m.id)}>
                Xóa
              </button>
            </div>
            {m.from === "seller" && <GlossaryExplain zh={m.zh} />}
          </div>
        ))}
      </div>

      {error && <div className="notice error">{error}</div>}
      {lastWarn.length > 0 && <Warnings r={{ text: "", source: "zh", target: "vi", provider: "", fromCache: false, warnings: lastWarn }} />}

      <div className="composer card">
        <textarea
          className="short"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Dán tin nhắn tiếng Trung của shop, hoặc gõ tiếng Việt để trả lời…"
        />
        <div className="row gap wrap">
          <button className="btn" disabled={busy || !draft.trim()} onClick={() => add("seller")}>
            📥 Shop gửi
          </button>
          <button className="btn primary" disabled={busy || !draft.trim()} onClick={() => add("me")}>
            {busy ? "Đang dịch…" : "📤 Tôi gửi"}
          </button>
        </div>
        <small className="muted">
          {settings.allowExternalContext
            ? "Đang gửi kèm 6 tin gần nhất làm ngữ cảnh cho dịch vụ dịch."
            : "Ngữ cảnh hội thoại không được gửi ra ngoài (có thể bật trong Cài đặt)."}
        </small>
      </div>

      <section className="card">
        <label>
          Ghi chú
          <textarea
            className="short"
            defaultValue={current.notes ?? ""}
            onBlur={(e) => e.target.value !== (current.notes ?? "") && save({ ...current, notes: e.target.value }).then(() => toast("Đã lưu ghi chú"))}
          />
        </label>
        <label>
          Nhãn (cách nhau bởi dấu phẩy)
          <input
            defaultValue={current.tags.join(", ")}
            onBlur={(e) => {
              const tags = e.target.value.split(",").map((t) => t.trim()).filter(Boolean);
              if (tags.join() !== current.tags.join()) save({ ...current, tags });
            }}
          />
        </label>
      </section>
    </div>
  );
}

function NewConversationForm({ onCreate }: { onCreate: (f: { shopName: string; website: string; product: string }) => void }) {
  const [shopName, setShop] = useState("");
  const [website, setWebsite] = useState(WEBSITES[0]!);
  const [product, setProduct] = useState("");
  return (
    <section className="card">
      <h2>Hội thoại mới</h2>
      <div className="fields">
        <label>
          Tên shop *
          <input value={shopName} onChange={(e) => setShop(e.target.value)} placeholder="VD: 深圳XX电子 hoặc tên bạn tự đặt" />
        </label>
        <label>
          Website
          <select value={website} onChange={(e) => setWebsite(e.target.value)}>
            {WEBSITES.map((w) => (
              <option key={w}>{w}</option>
            ))}
          </select>
        </label>
        <label>
          Sản phẩm
          <input value={product} onChange={(e) => setProduct(e.target.value)} placeholder="VD: Camera IP 4MP" />
        </label>
      </div>
      <button className="btn primary" disabled={!shopName.trim()} onClick={() => onCreate({ shopName: shopName.trim(), website, product: product.trim() })}>
        Bắt đầu
      </button>
    </section>
  );
}
