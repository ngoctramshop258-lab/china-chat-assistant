import { TONE_LABELS, composeMessage, getScenario, suggestScenarios } from "@cca/ai-assistant";
import type { Tone, TranslateResult, TranslationMode } from "@cca/shared-types";
import { detectLanguage, isChinese } from "@cca/translation-engine";
import { useEffect, useMemo, useRef, useState } from "react";
import { CopyButton, GlossaryExplain, ProviderBadge, SpeakButton, Warnings } from "../components/ResultCard";
import { ProviderNotice } from "../components/ProviderNotice";
import { useTranslator } from "../components/useTranslator";
import { useApp } from "../lib/context";
import { QUICK_TEXT_EVENT } from "../lib/desktop";
import { pasteText } from "../lib/util";

const MODES: { id: TranslationMode; label: string }[] = [
  { id: "fast", label: "Nhanh" },
  { id: "standard", label: "Chuẩn" },
  { id: "commercial", label: "Thương mại" },
];

export function QuickTranslate({ initialText = "" }: { initialText?: string }) {
  const { svc, settings, updateSettings, toast } = useApp();
  const initialIsZh = initialText ? isChinese(detectLanguage(initialText).lang) : false;
  const [vi, setVi] = useState(initialIsZh ? "" : initialText);
  const [zh, setZh] = useState(initialIsZh ? initialText : "");
  const [lastEdited, setLastEdited] = useState<"vi" | "zh">(initialIsZh ? "zh" : "vi");
  const [tone, setTone] = useState<Tone>("polite");
  const [result, setResult] = useState<TranslateResult | null>(null);
  const [backCheck, setBackCheck] = useState<string>("");
  const { translate, busy, error } = useTranslator();
  const timer = useRef<number | undefined>(undefined);
  const aiOn = !!svc.ai && settings.ai.useForTranslation;

  const run = async (dir: "vi>zh" | "zh>vi", text?: string) => {
    setBackCheck("");
    if (dir === "vi>zh") {
      const r = await translate(text ?? vi, "zh", { source: "vi", tone });
      if (r) {
        setZh(r.text);
        setResult(r);
      }
    } else {
      const r = await translate(text ?? zh, "vi", { source: "auto" });
      if (r) {
        setVi(r.text);
        setResult(r);
      }
    }
  };

  // Dịch tự động khi gõ (nếu bật trong Cài đặt).
  useEffect(() => {
    if (!settings.autoTranslate) return;
    window.clearTimeout(timer.current);
    const text = lastEdited === "vi" ? vi : zh;
    if (!text.trim()) return;
    timer.current = window.setTimeout(() => run(lastEdited === "vi" ? "vi>zh" : "zh>vi"), 900);
    return () => window.clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vi, zh, settings.autoTranslate]);

  // Văn bản chia sẻ vào app: dịch ngay.
  useEffect(() => {
    if (initialText) run(initialIsZh ? "zh>vi" : "vi>zh");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Bản desktop: Ctrl+Shift+Space gửi nội dung clipboard vào đây và dịch ngay.
  const runRef = useRef(run);
  runRef.current = run;
  useEffect(() => {
    const on = (e: Event) => {
      const text = String((e as CustomEvent<string>).detail ?? "").trim();
      if (!text) return;
      const zhText = isChinese(detectLanguage(text).lang);
      if (zhText) {
        setZh(text);
        setLastEdited("zh");
      } else {
        setVi(text);
        setLastEdited("vi");
      }
      runRef.current(zhText ? "zh>vi" : "vi>zh", text);
    };
    window.addEventListener(QUICK_TEXT_EVENT, on);
    return () => window.removeEventListener(QUICK_TEXT_EVENT, on);
  }, []);

  const suggestions = useMemo(() => (lastEdited === "vi" && vi.length > 4 ? suggestScenarios(vi, 2) : []), [vi, lastEdited]);

  const backTranslate = async () => {
    const r = await translate(zh, "vi", { source: "zh", mode: "standard" });
    if (r) setBackCheck(r.text);
  };

  const savePhrase = async () => {
    if (!vi.trim() || !zh.trim()) return;
    await svc.db.savePhrase({ vi: vi.trim(), zh: zh.trim(), category: "user", favorite: false });
    svc.phrasebook.load([{ vi: vi.trim(), zh: zh.trim() }]);
    toast("Đã lưu mẫu câu – lần sau dịch offline");
  };

  const pasteInto = async (side: "vi" | "zh") => {
    const t = await pasteText();
    if (t == null) return toast("Trình duyệt chặn dán tự động – hãy nhấn giữ ô nhập và chọn Dán");
    if (side === "vi") setVi(t);
    else setZh(t);
    setLastEdited(side);
  };

  return (
    <div className="stack">
      <ProviderNotice />
      <div className="toolbar">
        <div className="seg" role="group" aria-label="Chế độ dịch">
          {MODES.map((m) => (
            <button key={m.id} className={settings.mode === m.id ? "on" : ""} onClick={() => updateSettings({ mode: m.id })}>
              {m.label}
            </button>
          ))}
        </div>
        <label className="inline">
          Văn phong
          <select value={tone} onChange={(e) => setTone(e.target.value as Tone)} title={aiOn ? "" : "Văn phong chỉ áp dụng khi bật AI hoặc dùng Smart Seller"}>
            {Object.entries(TONE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
                {aiOn ? "" : " (cần AI)"}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="split">
        <section className="pane">
          <div className="pane-head">
            <h2>🇻🇳 Tiếng Việt</h2>
            <div className="row gap">
              <button className="btn ghost sm" onClick={() => pasteInto("vi")}>
                Dán
              </button>
              <button className="btn ghost sm" onClick={() => { setVi(""); setResult(null); }}>
                Xóa
              </button>
            </div>
          </div>
          <textarea
            value={vi}
            lang="vi"
            placeholder="Nhập câu tiếng Việt muốn gửi cho shop… VD: Tôi muốn mua 50 chiếc, có giảm giá thêm không?"
            onChange={(e) => {
              setVi(e.target.value);
              setLastEdited("vi");
            }}
          />
          {suggestions.length > 0 && (
            <div className="chips">
              <small className="muted">Mẫu câu gợi ý (offline):</small>
              {suggestions.map((s) => (
                <button
                  key={s.scenarioId}
                  className="chip"
                  onClick={() => {
                    const c = composeMessage(s.scenarioId, tone, s.values);
                    if (c.missing.length) return toast("Mẫu này cần thêm thông tin – mở Smart Seller để điền");
                    setVi(c.vi);
                    setZh(c.zh);
                    setResult({ text: c.zh, source: "vi", target: "zh", provider: "phrasebook", fromCache: false, warnings: [] });
                  }}
                >
                  {getScenario(s.scenarioId)?.title}
                </button>
              ))}
            </div>
          )}
          <div className="row gap wrap">
            <button className="btn primary" disabled={busy || !vi.trim()} onClick={() => run("vi>zh")}>
              {busy && lastEdited === "vi" ? "Đang dịch…" : "Dịch sang tiếng Trung →"}
            </button>
            <CopyButton text={vi} label="Sao chép" />
            <SpeakButton text={vi} lang="vi" />
          </div>
        </section>

        <section className="pane">
          <div className="pane-head">
            <h2>🇨🇳 Tiếng Trung</h2>
            <div className="row gap">
              <button className="btn ghost sm" onClick={() => pasteInto("zh")}>
                Dán
              </button>
              <button className="btn ghost sm" onClick={() => { setZh(""); setResult(null); }}>
                Xóa
              </button>
            </div>
          </div>
          <textarea
            value={zh}
            lang="zh-CN"
            placeholder="Dán tin nhắn tiếng Trung của shop vào đây… VD: 这款产品有现货，今天下单明天可以发货。"
            onChange={(e) => {
              setZh(e.target.value);
              setLastEdited("zh");
            }}
          />
          <div className="row gap wrap">
            <button className="btn primary" disabled={busy || !zh.trim()} onClick={() => run("zh>vi")}>
              {busy && lastEdited === "zh" ? "Đang dịch…" : "← Dịch sang tiếng Việt"}
            </button>
            <CopyButton text={zh} label="Sao chép tiếng Trung" big />
            <SpeakButton text={zh} lang="zh" />
          </div>
        </section>
      </div>

      {error && <div className="notice error">{error}</div>}
      {result && (
        <div className="result-meta">
          <ProviderBadge r={result} />
          <Warnings r={result} />
          <div className="row gap wrap">
            {result.target === "zh" && (
              <button className="btn ghost sm" disabled={busy || !zh} onClick={backTranslate}>
                🔁 Dịch ngược để kiểm tra
              </button>
            )}
            <button className="btn ghost sm" disabled={!vi || !zh} onClick={savePhrase}>
              ⭐ Lưu mẫu câu
            </button>
          </div>
          {backCheck && (
            <div className="notice info">
              <b>Dịch ngược:</b> {backCheck}
            </div>
          )}
          <GlossaryExplain zh={zh} />
        </div>
      )}
    </div>
  );
}
