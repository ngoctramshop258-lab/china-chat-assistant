import { conversationsToCsv, decryptWithPassword, encryptWithPassword, type ImportReport } from "@cca/database";
import type { Conversation } from "@cca/shared-types";
import { useEffect, useState } from "react";
import type { Route } from "../App";
import { useApp } from "../lib/context";
import { download, errorMessage, fmtDate } from "../lib/util";
import { STATUS_LABEL, openConversation } from "./Conversation";

export function HistoryScreen({ go: _go }: { go: (r: Route) => void }) {
  const { svc, toast } = useApp();
  const [list, setList] = useState<Conversation[]>([]);
  const [shops, setShops] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [shop, setShop] = useState("");
  const [fav, setFav] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [tag, setTag] = useState("");
  const [report, setReport] = useState<ImportReport | null>(null);

  const reload = async () => {
    setList(
      await svc.db.listConversations({
        query: q,
        shop: shop || undefined,
        favoritesOnly: fav,
        tag: tag || undefined,
        from: from ? new Date(from).getTime() : undefined,
        to: to ? new Date(to).getTime() + 86_399_999 : undefined,
      }),
    );
    setShops(await svc.db.shops());
  };
  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, shop, fav, from, to, tag]);

  const stamp = new Date().toISOString().slice(0, 10);

  const exportJson = async (encrypted: boolean) => {
    const data = JSON.stringify(await svc.db.exportBackup(), null, 1);
    if (!encrypted) return download(`china-chat-backup-${stamp}.json`, data);
    const pw = prompt("Đặt mật khẩu cho file sao lưu (nhớ kỹ, mất mật khẩu sẽ không khôi phục được):");
    if (!pw) return;
    download(`china-chat-backup-${stamp}.ccabackup`, await encryptWithPassword(pw, data), "text/plain");
  };

  const importFile = async (file: File) => {
    try {
      let text = await file.text();
      if (text.startsWith("p1.")) {
        const pw = prompt("File được mã hóa. Nhập mật khẩu:");
        if (!pw) return;
        text = await decryptWithPassword(pw, text);
      }
      const r = await svc.db.importBackup(JSON.parse(text));
      setReport(r);
      svc.dictionary.apply(await svc.db.listTerms());
      svc.phrasebook.load((await svc.db.listPhrases()).map((p) => ({ vi: p.vi, zh: p.zh })));
      reload();
    } catch (e) {
      alert("Không nhập được: " + errorMessage(e));
    }
  };

  const exportPdf = () => {
    const w = window.open("", "_blank");
    if (!w) return toast("Trình duyệt chặn cửa sổ mới");
    const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
    w.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Lịch sử hội thoại ${stamp}</title>
      <style>body{font-family:system-ui,"Noto Sans SC","Microsoft YaHei",sans-serif;margin:24px;font-size:12px}h2{margin:18px 0 4px}
      table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:4px;vertical-align:top;text-align:left}</style></head><body>
      <h1>Lịch sử hội thoại – China Chat Assistant</h1><p>Xuất ngày ${fmtDate(Date.now())}</p>
      ${list
        .map(
          (c) => `<h2>${esc(c.shopName)} <small>(${esc(c.website)}${c.product ? " · " + esc(c.product) : ""}) – ${STATUS_LABEL[c.status]}</small></h2>
        ${c.notes ? `<p>Ghi chú: ${esc(c.notes)}</p>` : ""}
        <table><tr><th>Thời gian</th><th>Người gửi</th><th>Tiếng Trung</th><th>Tiếng Việt</th></tr>
        ${c.messages.map((m) => `<tr><td>${fmtDate(m.at)}</td><td>${m.from === "me" ? "Tôi" : "Shop"}</td><td lang="zh">${esc(m.zh)}</td><td>${esc(m.vi)}</td></tr>`).join("")}
        </table>`,
        )
        .join("")}
      <script>window.onload=()=>window.print()</script></body></html>`);
    w.document.close();
  };

  return (
    <div className="stack">
      <div className="toolbar wrap">
        <input className="grow" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm trong lịch sử (tiếng Việt hoặc tiếng Trung)…" />
        <select value={shop} onChange={(e) => setShop(e.target.value)}>
          <option value="">Tất cả shop</option>
          {shops.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <label className="inline">
          Từ <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="inline">
          Đến <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="Nhãn" size={8} />
        <label className="inline">
          <input type="checkbox" checked={fav} onChange={(e) => setFav(e.target.checked)} /> ★
        </label>
      </div>

      <ul className="list">
        {list.map((c) => (
          <li key={c.id} className="list-row">
            <button className="list-item" onClick={() => openConversation(c.id)}>
              <b>
                {c.favorite ? "★ " : ""}
                {c.shopName}
              </b>
              <small className="muted">
                {c.website} · {STATUS_LABEL[c.status]} · {c.messages.length} tin · {fmtDate(c.updatedAt)}
                {c.tags.length ? ` · #${c.tags.join(" #")}` : ""}
              </small>
              {c.messages.at(-1) && <small className="ellipsis">{c.messages.at(-1)!.vi}</small>}
            </button>
            <button
              className="icon-btn"
              title="Xóa"
              onClick={async () => {
                if (!confirm(`Xóa hội thoại với “${c.shopName}”?`)) return;
                await svc.db.deleteConversation(c.id);
                reload();
              }}
            >
              🗑
            </button>
          </li>
        ))}
        {list.length === 0 && <li className="muted">Chưa có hội thoại nào.</li>}
      </ul>

      <section className="card">
        <h2>Sao lưu & xuất dữ liệu</h2>
        <div className="row gap wrap">
          <button className="btn" onClick={() => exportJson(false)}>
            ⬇ Sao lưu JSON
          </button>
          <button className="btn" onClick={() => exportJson(true)}>
            🔒 Sao lưu có mật khẩu
          </button>
          <button className="btn" onClick={() => download(`china-chat-${stamp}.csv`, conversationsToCsv(list), "text/csv;charset=utf-8")}>
            ⬇ Xuất Excel (CSV)
          </button>
          <button className="btn" onClick={exportPdf}>
            🖨 Xuất PDF
          </button>
          <label className="btn">
            ⬆ Khôi phục / nhập
            <input type="file" accept=".json,.ccabackup,application/json,text/plain" hidden onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0])} />
          </label>
        </div>
        <small className="muted">
          Nhập dữ liệu sẽ GỘP với dữ liệu hiện có theo mã bản ghi và phiên bản – không ghi đè toàn bộ. Xuất PDF mở hộp thoại In, chọn “Lưu
          thành PDF”.
        </small>
        {report && (
          <div className="notice info">
            Đã nhập: {report.conversations.added} hội thoại mới, {report.conversations.updated} cập nhật, {report.conversations.conflicts} xung
            đột đã gộp; {report.glossary.added + report.glossary.updated} thuật ngữ; {report.phrases.added + report.phrases.updated} mẫu câu.
          </div>
        )}
      </section>
    </div>
  );
}
