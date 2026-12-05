import type { LangCode, ProviderHealth } from "@cca/shared-types";
import { ProviderError } from "../errors";
import type { FetchFn, ProviderTranslateOptions, TranslationProvider } from "./types";

/**
 * LibreTranslate – mã nguồn mở, có thể tự chạy trên máy (Docker / pip) để dịch offline.
 * Máy chủ công khai libretranslate.com yêu cầu API key trả phí, nên mặc định trỏ tới localhost.
 * Lưu ý: chất lượng zh<->vi của mô hình Argos thường thấp hơn dịch vụ thương mại (đi vòng qua tiếng Anh).
 */
export class LibreTranslateProvider implements TranslationProvider {
  readonly id = "libretranslate";
  readonly label = "LibreTranslate (tự cài đặt, offline)";
  readonly understandsInstructions = false;
  readonly maxBytes = 5000;
  readonly external: boolean;

  constructor(
    private readonly opts: { url?: string; apiKey?: string; zhCode?: string } = {},
    private readonly fetchFn: FetchFn = (...a) => fetch(...a),
  ) {
    const u = this.baseUrl();
    this.external = !/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/.test(u);
  }

  private baseUrl() {
    return (this.opts.url || "http://localhost:5000").replace(/\/+$/, "");
  }

  private code(l: LangCode) {
    if (l === "zh") return this.opts.zhCode || "zh-Hans";
    if (l === "zh-Hant") return "zh-Hant";
    return l;
  }

  supports(s: LangCode, t: LangCode) {
    return s !== t;
  }

  async translate(text: string, source: LangCode, target: LangCode, o: ProviderTranslateOptions): Promise<string> {
    let res: Response;
    try {
      res = await this.fetchFn(`${this.baseUrl()}/translate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ q: text, source: this.code(source), target: this.code(target), format: "text", api_key: this.opts.apiKey || undefined }),
        signal: o.signal,
      });
    } catch (e) {
      throw new ProviderError(this.id, `Không kết nối được ${this.baseUrl()}: ${(e as Error).message}`, "network");
    }
    if (res.status === 429) throw new ProviderError(this.id, "Vượt giới hạn yêu cầu", "quota");
    if (res.status === 403 || res.status === 401) throw new ProviderError(this.id, "API key không hợp lệ hoặc thiếu", "auth");
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new ProviderError(this.id, `HTTP ${res.status} ${body.slice(0, 120)}`, res.status === 400 ? "unsupported" : "network");
    }
    const data = (await res.json()) as { translatedText?: string };
    if (!data.translatedText) throw new ProviderError(this.id, "Phản hồi rỗng", "bad-response");
    return data.translatedText;
  }

  async healthCheck(): Promise<ProviderHealth> {
    try {
      const res = await this.fetchFn(`${this.baseUrl()}/languages`);
      if (!res.ok) return { id: this.id, status: "error", message: `HTTP ${res.status}`, checkedAt: Date.now() };
      const langs = (await res.json()) as { code: string }[];
      const codes = new Set(langs.map((l) => l.code));
      const hasZh = codes.has(this.code("zh")) || codes.has("zh");
      if (!codes.has("vi") || !hasZh) {
        return { id: this.id, status: "unavailable", message: "Máy chủ chưa cài mô hình tiếng Việt hoặc tiếng Trung", checkedAt: Date.now() };
      }
      return { id: this.id, status: "ok", checkedAt: Date.now() };
    } catch (e) {
      return { id: this.id, status: "unavailable", message: (e as Error).message, checkedAt: Date.now() };
    }
  }
}
