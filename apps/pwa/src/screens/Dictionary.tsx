import type { GlossaryTerm } from "@cca/shared-types";
import { useMemo, useState } from "react";
import { CopyButton } from "../components/ResultCard";
import { useApp } from "../lib/context";

export function DictionaryScreen() {
  const { svc, toast, bump, revision } = useApp();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [favOnly, setFavOnly] = useState(false);
  const [editing, setEditing] = useState<Partial<GlossaryTerm> | null>(null);
  const cats = svc.dictionary.categories();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const results = useMemo(() => svc.dictionary.search(q, { category: cat || undefined, favoritesOnly: favOnly, limit: 200 }), [q, cat, favOnly, revision]);

  const persist = async (t: Partial<GlossaryTerm> & { zh: string; vi: string; category: string }) => {
    const saved = await svc.db.saveTerm({
      id: t.id,
      zh: t.zh.trim(),
      vi: t.vi.trim(),
      category: t.category,
      explanation: t.explanation?.trim() || undefined,
      confirmed: t.confirmed ?? true,
      favorite: t.favorite ?? false,
      origin: "user",
      createdAt: t.createdAt || undefined,
      version: t.version,
    });
    svc.dictionary.apply([saved]);
    bump();
    return saved;
  };

  return (
    <div className="stack">
      <div className="toolbar">
        <input className="grow" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tra cứu tiếng Trung hoặc tiếng Việt (gõ không dấu cũng được)…" />
        <select value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">Tất cả nhóm</option>
          {cats.map((c) => (
            <option key={c.id} value={c.id}>
              {c.vi} ({c.count})
            </option>
          ))}
        </select>
        <label className="inline">
          <input type="checkbox" checked={favOnly} onChange={(e) => setFavOnly(e.target.checked)} /> Yêu thích
        </label>
        <button className="btn primary" onClick={() => setEditing({ category: cat || "trade", confirmed: true })}>
          + Thêm từ
        </button>
      </div>

      {editing && (
        <section className="card">
          <h2>{editing.id ? "Sửa thuật ngữ" : "Thêm thuật ngữ"}</h2>
          <div className="fields">
            <label>
              Tiếng Trung *
              <input lang="zh-CN" value={editing.zh ?? ""} onChange={(e) => setEditing({ ...editing, zh: e.target.value })} />
            </label>
            <label>
              Tiếng Việt *
              <input value={editing.vi ?? ""} onChange={(e) => setEditing({ ...editing, vi: e.target.value })} />
            </label>
            <label>
              Nhóm
              <select value={editing.category} onChange={(e) => setEditing({ ...editing, category: e.target.value })}>
                {cats.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.vi}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Giải thích chuyên ngành
              <input value={editing.explanation ?? ""} onChange={(e) => setEditing({ ...editing, explanation: e.target.value })} />
            </label>
          </div>
          <div className="row gap">
            <button
              className="btn primary"
              disabled={!editing.zh?.trim() || !editing.vi?.trim()}
              onClick={async () => {
                await persist(editing as GlossaryTerm);
                setEditing(null);
                toast("Đã lưu thuật ngữ");
              }}
            >
              Lưu (xác nhận)
            </button>
            <button className="btn ghost" onClick={() => setEditing(null)}>
              Hủy
            </button>
          </div>
        </section>
      )}

      <ul className="term-list">
        {results.map((t) => (
          <li key={t.id} className="term">
            <div className="term-main">
              <span lang="zh-CN" className="zh big">
                {t.zh}
              </span>
              <span>{t.vi}</span>
              {t.explanation && <small className="muted">{t.explanation}</small>}
              <small className="muted">
                {cats.find((c) => c.id === t.category)?.vi}
                {t.origin === "user" ? " · của bạn" : ""}
                {t.confirmed ? " · đã xác nhận" : ""}
              </small>
            </div>
            <div className="row gap">
              <CopyButton text={t.zh} label="Chép" />
              <button className="icon-btn" title="Yêu thích" onClick={() => persist({ ...t, favorite: !t.favorite })}>
                {t.favorite ? "★" : "☆"}
              </button>
              <button className="icon-btn" title="Sửa" onClick={() => setEditing(t)}>
                ✎
              </button>
              {t.origin === "user" && !t.id.startsWith("builtin:") && (
                <button
                  className="icon-btn"
                  title="Xóa"
                  onClick={async () => {
                    if (!confirm(`Xóa thuật ngữ “${t.zh}”?`)) return;
                    const saved = await svc.db.saveTerm({ ...t, deleted: true });
                    svc.dictionary.apply([saved]);
                    bump();
                  }}
                >
                  🗑
                </button>
              )}
            </div>
          </li>
        ))}
        {results.length === 0 && <li className="muted">Không tìm thấy. Bấm “+ Thêm từ” để thêm thuật ngữ của bạn.</li>}
      </ul>
    </div>
  );
}
