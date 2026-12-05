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
 * Chỉ trả kết quả khi khớp chính xác (sau chuẩn hóa) – không đoán.
 */
export class PhraseMemoryProvider implements TranslationProvider {
  readonly id = "phrasebook";
  readonly label = "Mẫu câu đã lưu (offline)";
  readonly external = false;
  readonly understandsInstructions = false;
  readonly maxBytes = 2000;
  private viToZh = new Map<string, string>();
  private zhToVi = new Map<string, string>();

  constructor(pairs: PhrasePair[] = []) {
    this.load(pairs);
  }

  load(pairs: PhrasePair[]) {
    for (const p of pairs) {
      this.viToZh.set(normalizePhrase(p.vi), p.zh);
      this.zhToVi.set(normalizePhrase(p.zh), p.vi);
    }
  }

  lookup(text: string, source: LangCode, target: LangCode): string | undefined {
    const k = normalizePhrase(text);
    if (source === "vi" && target === "zh") return this.viToZh.get(k);
    if (source === "zh" && target === "vi") return this.zhToVi.get(k);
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
