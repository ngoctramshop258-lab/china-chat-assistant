import type { LangCode, ProviderHealth } from "@cca/shared-types";
import { ProviderError } from "../errors";
import type { ProviderTranslateOptions, TranslationProvider } from "./types";

export interface PhrasePair {
  vi: string;
  zh: string;
}

/** Chuẩn hóa để so khớp: bỏ dấu câu, khoảng trắng thừa, chữ hoa. Giữ dấu tiếng Việt. */
export function normalizePhrase(s: string): string {
  return s
    .normalize("NFC")
    .toLowerCase()
    .replace(/[\s。，、！？!?,.;；:：~～…"'“”‘’()（）]+/g, " ")
    .trim();
}

/**
 * Bộ nhớ câu (translation memory) chạy offline: mẫu câu có sẵn + câu người dùng đã lưu.
 * Chỉ trả kết quả khi khớp chính xác (sau chuẩn hóa) hoặc khớp trọn vẹn một mẫu có tham số – không đoán.
 */
interface PhrasePattern {
  re: RegExp;
  keys: string[];
  zh: string;
}

const PUNCT_RUN = "[\\s。，、！？!?,.;；:：~～…\"'“”‘’()（）]*";

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Mở rộng phần tùy chọn [ ... ]: mỗi phần có thể có hoặc không. */
function expandOptional(tpl: string): string[] {
  const m = tpl.match(/\[([^\]]*)\]/);
  if (!m) return [tpl];
  const [before, after] = [tpl.slice(0, m.index), tpl.slice(m.index! + m[0].length)];
  return [...expandOptional(before + m[1] + after), ...expandOptional(before + after)];
}

function stripOptionalFor(zh: string, keys: Set<string>): string {
  return zh
    .replace(/\[([^\]]*)\]/g, (_m, inner: string) => {
      const ks = [...inner.matchAll(/\{(\w+)\}/g)].map((x) => x[1]!);
      return ks.every((k) => keys.has(k)) ? inner : "";
    });
}

/** Biên dịch mẫu câu có tham số {qty}, {price}… thành biểu thức khớp câu người dùng gõ. */
function compilePattern(vi: string, zh: string): PhrasePattern[] {
  const out: PhrasePattern[] = [];
  for (const variant of expandOptional(vi)) {
    const keys: string[] = [];
    const parts = variant.split(/(\{\w+\})/);
    let src = "^" + PUNCT_RUN;
    for (const part of parts) {
      const k = part.match(/^\{(\w+)\}$/);
      if (k) {
        keys.push(k[1]!);
        src += "(.{1,40}?)";
      } else {
        src += part
          .split(/[\s。，、！？!?,.;；:：~～…"'“”‘’()（）]+/)
          .filter(Boolean)
          .map(escapeRe)
          .join(PUNCT_RUN);
        if (/[\s,.?!]$/.test(part) || /^[\s,.?!]/.test(part)) src += PUNCT_RUN;
      }
    }
    src += PUNCT_RUN + "$";
    if (!keys.length) continue;
    out.push({ re: new RegExp(src.replace(/(\[\\s[^\]]*\]\*)+/g, PUNCT_RUN), "iu"), keys, zh: stripOptionalFor(zh, new Set(keys)) });
  }
  return out;
}

export class PhraseMemoryProvider implements TranslationProvider {
  readonly id = "phrasebook";
  readonly label = "Mẫu câu đã lưu (offline)";
  readonly external = false;
  readonly understandsInstructions = false;
  readonly maxBytes = 2000;
  private viToZh = new Map<string, string>();
  private zhToVi = new Map<string, string>();
  private patterns: PhrasePattern[] = [];

  constructor(pairs: PhrasePair[] = []) {
    this.load(pairs);
  }

  load(pairs: PhrasePair[]) {
    for (const p of pairs) {
      if (/\{\w+\}/.test(p.vi)) {
        this.patterns.push(...compilePattern(p.vi, p.zh));
        continue;
      }
      this.viToZh.set(normalizePhrase(p.vi), p.zh);
      this.zhToVi.set(normalizePhrase(p.zh), p.vi);
    }
  }

  lookup(text: string, source: LangCode, target: LangCode): string | undefined {
    const k = normalizePhrase(text);
    if (source === "vi" && target === "zh") return this.viToZh.get(k) ?? this.matchPattern(text.trim());
    if (source === "zh" && target === "vi") return this.zhToVi.get(k);
    return undefined;
  }

  /** Khớp mẫu có tham số; giá trị (số lượng, giá, model) được chép nguyên văn sang câu tiếng Trung. */
  private matchPattern(text: string): string | undefined {
    for (const p of this.patterns) {
      const m = text.match(p.re);
      if (!m) continue;
      const vals = Object.fromEntries(p.keys.map((k, i) => [k, m[i + 1]!.trim()]));
      if (Object.values(vals).some((v) => !v || /[{}]/.test(v))) continue;
      return p.zh.replace(/\{(\w+)\}/g, (_x, k: string) => vals[k] ?? "");
    }
    return undefined;
  }

  supports(s: LangCode, t: LangCode) {
    return (s === "vi" && t === "zh") || (s === "zh" && t === "vi");
  }

  async translate(text: string, source: LangCode, target: LangCode, _o: ProviderTranslateOptions): Promise<string> {
    const hit = this.lookup(text, source, target);
    if (!hit) throw new ProviderError(this.id, "Không có mẫu câu khớp", "unsupported");
    return hit;
  }

  async healthCheck(): Promise<ProviderHealth> {
    return { id: this.id, status: "ok", message: `${this.viToZh.size} mẫu câu`, checkedAt: Date.now() };
  }
}
