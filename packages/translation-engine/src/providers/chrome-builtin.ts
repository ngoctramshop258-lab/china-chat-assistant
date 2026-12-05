import type { LangCode, ProviderHealth } from "@cca/shared-types";
import { ProviderError } from "../errors";
import type { ProviderTranslateOptions, TranslationProvider } from "./types";

interface BuiltinTranslator {
  translate(text: string): Promise<string>;
  destroy?(): void;
}
interface TranslatorStatic {
  availability(o: { sourceLanguage: string; targetLanguage: string }): Promise<"unavailable" | "downloadable" | "downloading" | "available">;
  create(o: { sourceLanguage: string; targetLanguage: string; monitor?: (m: EventTarget) => void }): Promise<BuiltinTranslator>;
}

function getStatic(): TranslatorStatic | undefined {
  return (globalThis as unknown as { Translator?: TranslatorStatic }).Translator;
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error("Chrome dịch quá lâu, bỏ qua")), ms);
    p.then(
      (v) => (clearTimeout(t), res(v)),
      (e) => (clearTimeout(t), rej(e)),
    );
  });
}

const CODES: Record<LangCode, string> = { vi: "vi", zh: "zh", "zh-Hant": "zh-Hant", en: "en" };

/**
 * Bộ dịch tích hợp sẵn của Chrome (Translator API, Chrome 138+ trên máy tính).
 * Dịch hoàn toàn trên thiết bị, miễn phí, không gửi dữ liệu ra ngoài.
 * Không có trên điện thoại / Safari. Lần đầu tạo bộ dịch cần thao tác của người dùng (bấm nút).
 */
export class ChromeBuiltinProvider implements TranslationProvider {
  readonly id = "chrome-builtin";
  readonly label = "Chrome dịch trên máy (miễn phí, offline)";
  readonly external = false;
  readonly understandsInstructions = false;
  readonly maxBytes = 20000;
  private cache = new Map<string, Promise<BuiltinTranslator>>();
  constructor(private readonly timeoutMs = 15000) {}

  static isPresent(): boolean {
    return !!getStatic();
  }

  supports(s: LangCode, t: LangCode) {
    return s !== t && ChromeBuiltinProvider.isPresent();
  }

  /** Trạng thái mô hình của Chrome cho cặp ngôn ngữ (dùng cho giao diện). */
  static async availability(source: LangCode = "zh", target: LangCode = "vi"): Promise<string> {
    const T = getStatic();
    if (!T) return "unavailable";
    try {
      return await T.availability({ sourceLanguage: CODES[source], targetLanguage: CODES[target] });
    } catch {
      return "unavailable";
    }
  }

  private get(source: LangCode, target: LangCode): Promise<BuiltinTranslator> {
    const T = getStatic();
    if (!T) return Promise.reject(new ProviderError(this.id, "Trình duyệt không hỗ trợ Translator API", "unsupported"));
    const key = `${source}>${target}`;
    let p = this.cache.get(key);
    if (!p) {
      p = (async () => {
        const opts = { sourceLanguage: CODES[source], targetLanguage: CODES[target] };
        const a = await T.availability(opts);
        if (a === "unavailable") throw new ProviderError(this.id, `Chrome không hỗ trợ cặp ${key}`, "unsupported");
        return T.create(opts);
      })();
      p.catch(() => this.cache.delete(key));
      this.cache.set(key, p);
    }
    return p;
  }

  async translate(text: string, source: LangCode, target: LangCode, _o: ProviderTranslateOptions): Promise<string> {
    // Mô hình chưa tải xong: bắt đầu tải ngầm nhưng không bắt người dùng chờ – chuyển sang dịch vụ kế tiếp.
    const a = await ChromeBuiltinProvider.availability(source, target);
    if (a === "unavailable") throw new ProviderError(this.id, `Chrome không hỗ trợ ${source}→${target}`, "unsupported");
    const pending = this.get(source, target);
    if (a !== "available") {
      pending.catch(() => undefined);
      throw new ProviderError(this.id, "Chrome đang tải mô hình dịch trên máy, tạm thời chưa dùng được", "unsupported");
    }
    try {
      const tr = await withTimeout(pending, this.timeoutMs);
      return await withTimeout(tr.translate(text), this.timeoutMs);
    } catch (e) {
      if (e instanceof ProviderError) throw e;
      throw new ProviderError(this.id, (e as Error).message, "unsupported");
    }
  }

  async healthCheck(): Promise<ProviderHealth> {
    const T = getStatic();
    if (!T) return { id: this.id, status: "unavailable", message: "Chỉ có trên Chrome/Edge máy tính bản mới", checkedAt: Date.now() };
    try {
      const a = await T.availability({ sourceLanguage: "zh", targetLanguage: "vi" });
      if (a === "unavailable") return { id: this.id, status: "unavailable", message: "Chưa hỗ trợ zh→vi", checkedAt: Date.now() };
      return { id: this.id, status: "ok", message: a === "available" ? "Sẵn sàng" : "Sẽ tải mô hình ở lần dịch đầu", checkedAt: Date.now() };
    } catch (e) {
      return { id: this.id, status: "error", message: (e as Error).message, checkedAt: Date.now() };
    }
  }
}
