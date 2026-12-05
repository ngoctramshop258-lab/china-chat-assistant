import type { LangCode, ProviderHealth } from "@cca/shared-types";
import { ProviderError } from "../errors";
import type { FetchFn, ProviderTranslateOptions, TranslationProvider } from "./types";

const CODES: Record<LangCode, string> = { vi: "vi", zh: "zh-CN", "zh-Hant": "zh-TW", en: "en" };

/**
 * MyMemory (Translated.net) – có hạn mức miễn phí, không cần tài khoản:
 * ~5.000 ký tự/ngày theo IP, ~50.000 nếu cung cấp email (tham số `de`).
 * Mỗi lần gọi tối đa 500 byte. Hạn mức có thể thay đổi bất cứ lúc nào.
 */
export class MyMemoryProvider implements TranslationProvider {
  readonly id = "mymemory";
  readonly label = "MyMemory (miễn phí, có hạn mức)";
  readonly external = true;
  readonly understandsInstructions = false;
  readonly maxBytes = 480;

  constructor(
    private readonly opts: { email?: string; endpoint?: string } = {},
    private readonly fetchFn: FetchFn = (...a) => fetch(...a),
  ) {}

  supports(s: LangCode, t: LangCode) {
    return s !== t;
  }

  async translate(text: string, source: LangCode, target: LangCode, o: ProviderTranslateOptions): Promise<string> {
    const url = new URL(this.opts.endpoint ?? "https://api.mymemory.translated.net/get");
    url.searchParams.set("q", text);
    url.searchParams.set("langpair", `${CODES[source]}|${CODES[target]}`);
    if (this.opts.email) url.searchParams.set("de", this.opts.email);
    let res: Response;
    try {
      res = await this.fetchFn(url.toString(), { signal: o.signal });
    } catch (e) {
      throw new ProviderError(this.id, `Lỗi mạng: ${(e as Error).message}`, "network");
    }
    if (res.status === 429) throw new ProviderError(this.id, "Đã hết hạn mức miễn phí hôm nay", "quota");
    if (!res.ok) throw new ProviderError(this.id, `HTTP ${res.status}`, "network");
    const data = (await res.json()) as { responseData?: { translatedText?: string }; responseStatus?: number | string; responseDetails?: string; quotaFinished?: boolean };
    const status = Number(data.responseStatus);
    const out = data.responseData?.translatedText ?? "";
    if (data.quotaFinished || /MYMEMORY WARNING|USED ALL AVAILABLE FREE TRANSLATIONS/i.test(out)) {
      throw new ProviderError(this.id, "Đã hết hạn mức miễn phí hôm nay", "quota");
    }
    if (status !== 200 || !out) throw new ProviderError(this.id, data.responseDetails || `Phản hồi lỗi (${status})`, "bad-response");
    return out;
  }

  async healthCheck(): Promise<ProviderHealth> {
    try {
      await this.translate("你好", "zh", "vi", { mode: "fast" });
      return { id: this.id, status: "ok", checkedAt: Date.now() };
    } catch (e) {
      const err = e as ProviderError;
      return { id: this.id, status: err.kind === "quota" ? "quota-exceeded" : "error", message: err.message, checkedAt: Date.now() };
    }
  }
}
