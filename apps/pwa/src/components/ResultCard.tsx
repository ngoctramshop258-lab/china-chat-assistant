import type { LangCode, TranslateResult } from "@cca/shared-types";
import { useMemo, useState } from "react";
import { useApp } from "../lib/context";
import { copyText, speak } from "../lib/util";

const PROVIDER_LABEL: Record<string, string> = {
  phrasebook: "Mẫu câu offline",
  "chrome-builtin": "Chrome (trên máy)",
  mymemory: "MyMemory",
  libretranslate: "LibreTranslate",
  ai: "AI",
  none: "",
};

export function CopyButton({ text, label = "Sao chép", big = false }: { text: string; label?: string; big?: boolean }) {
  const { toast } = useApp();
  return (
    <button
      className={`btn primary ${big ? "lg" : "sm"}`}
      disabled={!text}
      onClick={async () => toast((await copyText(text)) ? "Đã sao chép" : "Không sao chép được – hãy bôi đen và sao chép thủ công")}
    >
      📋 {label}
    </button>
  );
}

export function SpeakButton({ text, lang }: { text: string; lang: "zh" | "vi" }) {
  const { toast } = useApp();
  if (!("speechSynthesis" in window)) return null;
  return (
    <button className="btn ghost sm" disabled={!text} onClick={() => speak(text, lang) || toast("Thiết bị không có bộ đọc")}>
      🔊 Nghe
    </button>
  );
}

export function ProviderBadge({ r }: { r: TranslateResult }) {
  if (!r.provider || r.provider === "none") return null;
  return (
    <span className="badge" title="Dịch vụ đã dịch câu này">
      {PROVIDER_LABEL[r.provider] ?? r.provider}
      {r.fromCache ? " · cache" : ""}
    </span>
  );
}

export function Warnings({ r }: { r: TranslateResult | null }) {
  if (!r?.warnings.length) return null;
  return (
    <div className="notice warn small">
      ⚠ {r.warnings.join(" · ")}. Hãy đối chiếu với bản gốc trước khi gửi.
    </div>
  );
}

/** Giải thích ngữ cảnh: thuật ngữ chuyên ngành tìm thấy trong câu tiếng Trung (offline). */
export function GlossaryExplain({ zh }: { zh: string }) {
  const { svc } = useApp();
  const [open, setOpen] = useState(false);
  const matches = useMemo(() => (open ? svc.dictionary.findInText(zh) : []), [open, zh, svc]);
  if (!zh) return null;
  return (
    <div className="explain">
      <button className="btn ghost sm" onClick={() => setOpen(!open)}>
        💡 {open ? "Ẩn giải thích" : "Giải thích thuật ngữ"}
      </button>
      {open && (
        <ul className="terms">
          {matches.length === 0 && <li className="muted">Không tìm thấy thuật ngữ chuyên ngành trong từ điển.</li>}
          {matches.map((m, i) => (
            <li key={i}>
              <b lang="zh">{m.term.zh}</b> = {m.term.vi}
              {m.term.explanation && <small> – {m.term.explanation}</small>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function langLabel(l: LangCode) {
  return { vi: "Tiếng Việt", zh: "Tiếng Trung (giản thể)", "zh-Hant": "Tiếng Trung (phồn thể)", en: "Tiếng Anh" }[l];
}
