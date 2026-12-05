import type { LangCode, ProviderHealth } from "@cca/shared-types";
import { ProviderError } from "../errors";
import { buildTranslatePrompt } from "../prompts";
import type { FetchFn, ProviderTranslateOptions, TranslationProvider } from "./types";

export interface ChatMessageIn {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface AIProviderOptions {
  /** VD: http://localhost:11434/v1 (Ollama), https://openrouter.ai/api/v1 ... */
  baseUrl: string;
  model: string;
  /** Do người dùng tự nhập trong Cài đặt. Không bao giờ ghi vào mã nguồn. */
  apiKey?: string;
}

/**
 * AI tùy chọn qua giao thức OpenAI Chat Completions – dùng được với Ollama (chạy trên máy, miễn phí),
 * LM Studio, OpenRouter, hoặc bất kỳ dịch vụ tương thích nào người dùng tự chọn.
 * Tắt mặc định. Ứng dụng không tự chuyển sang dịch vụ trả phí.
 */
export class OpenAICompatibleProvider implements TranslationProvider {
  readonly id = "ai";
  readonly label = "AI (tùy chọn – Ollama / dịch vụ tương thích OpenAI)";
  readonly understandsInstructions = true;
  readonly maxBytes = 8000;
  readonly external: boolean;

  constructor(
    private readonly opts: AIProviderOptions,
    private readonly fetchFn: FetchFn = (...a) => fetch(...a),
  ) {
    this.external = !/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/.test(opts.baseUrl);
  }

  supports(s: LangCode, t: LangCode) {
    return s !== t && !!this.opts.baseUrl && !!this.opts.model;
  }

  async chat(messages: ChatMessageIn[], signal?: AbortSignal, temperature = 0.2): Promise<string> {
    const url = `${this.opts.baseUrl.replace(/\/+$/, "")}/chat/completions`;
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (this.opts.apiKey) headers.Authorization = `Bearer ${this.opts.apiKey}`;
    let res: Response;
    try {
      res = await this.fetchFn(url, {
        method: "POST",
        headers,
        body: JSON.stringify({ model: this.opts.model, messages, temperature, stream: false }),
        signal,
      });
    } catch (e) {
      throw new ProviderError(this.id, `Không kết nối được AI: ${(e as Error).message}`, "network");
    }
    if (res.status === 401 || res.status === 403) throw new ProviderError(this.id, "API key AI không hợp lệ", "auth");
    if (res.status === 429 || res.status === 402) throw new ProviderError(this.id, "AI đã hết hạn mức hoặc hết tín dụng", "quota");
    if (!res.ok) throw new ProviderError(this.id, `HTTP ${res.status}`, "network");
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const out = data.choices?.[0]?.message?.content?.trim();
    if (!out) throw new ProviderError(this.id, "AI trả về rỗng", "bad-response");
    // Một số mô hình (VD: deepseek-r1, qwen3) chèn phần suy nghĩ <think>…</think>.
    return out.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
  }

  async translate(text: string, source: LangCode, target: LangCode, o: ProviderTranslateOptions): Promise<string> {
    const system = buildTranslatePrompt({ source, target, mode: o.mode, tone: o.tone, context: o.context });
    return this.chat(
      [
        { role: "system", content: system },
        { role: "user", content: text },
      ],
      o.signal,
    );
  }

  async healthCheck(): Promise<ProviderHealth> {
    try {
      await this.chat([{ role: "user", content: "Reply with: OK" }], undefined, 0);
      return { id: this.id, status: "ok", checkedAt: Date.now() };
    } catch (e) {
      const err = e as ProviderError;
      return { id: this.id, status: err.kind === "quota" ? "quota-exceeded" : "error", message: err.message, checkedAt: Date.now() };
    }
  }
}
