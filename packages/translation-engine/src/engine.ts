import type { LangCode, ProviderConfig, ProviderHealth, TranslateRequest, TranslateResult } from "@cca/shared-types";
import { cacheKey, MemoryCache, type CacheStore } from "./cache";
import { splitText } from "./chunk";
import { detectLanguage } from "./detect";
import { AllProvidersFailedError, ProviderError } from "./errors";
import { verifyPreserved } from "./protect";
import type { TranslationProvider } from "./providers/types";
import { dayKey, MemoryUsageStore, type UsageStore } from "./usage";

export interface EngineOptions {
  cache?: CacheStore;
  usage?: UsageStore;
  /** Cho phép gửi ngữ cảnh hội thoại ra dịch vụ bên ngoài (mặc định: không). */
  allowExternalContext?: boolean;
  /** Cho phép dùng dịch vụ bên ngoài (mặc định: có, nhưng app hỏi đồng ý lần đầu). */
  allowExternal?: boolean;
  now?: () => number;
}

interface Entry {
  provider: TranslationProvider;
  config: ProviderConfig;
}

/**
 * Translation Provider Adapter (Phần 9):
 * - chuỗi dự phòng theo độ ưu tiên, tự chuyển provider khi lỗi / hết hạn mức
 * - cache theo nội dung
 * - giới hạn số lần gọi mỗi ngày
 * - kiểm tra số liệu/model sau dịch
 */
export class TranslationEngine {
  private entries: Entry[] = [];
  readonly cache: CacheStore;
  readonly usage: UsageStore;
  private now: () => number;

  constructor(private opts: EngineOptions = {}) {
    this.cache = opts.cache ?? new MemoryCache();
    this.usage = opts.usage ?? new MemoryUsageStore();
    this.now = opts.now ?? Date.now;
  }

  setOptions(o: Partial<EngineOptions>) {
    this.opts = { ...this.opts, ...o };
  }

  register(provider: TranslationProvider, config: Partial<ProviderConfig> = {}) {
    this.entries = this.entries.filter((e) => e.provider.id !== provider.id);
    this.entries.push({
      provider,
      config: { id: provider.id, enabled: true, priority: 100, dailyLimit: 0, options: {}, ...config },
    });
    this.entries.sort((a, b) => a.config.priority - b.config.priority);
  }

  unregister(id: string) {
    this.entries = this.entries.filter((e) => e.provider.id !== id);
  }

  get providers(): TranslationProvider[] {
    return this.entries.map((e) => e.provider);
  }

  getProvider(id: string): TranslationProvider | undefined {
    return this.entries.find((e) => e.provider.id === id)?.provider;
  }

  async usageToday(id: string): Promise<number> {
    return this.usage.get(dayKey(id, this.now()));
  }

  private resolveSource(req: TranslateRequest): LangCode {
    if (req.source !== "auto") return req.source;
    const d = detectLanguage(req.text);
    if (d.lang === "unknown") return req.target === "vi" ? "zh" : "vi";
    return d.lang;
  }

  async translate(req: TranslateRequest): Promise<TranslateResult> {
    const text = req.text.trim();
    const target = req.target;
    const source = this.resolveSource(req);
    const mode = req.mode ?? "standard";
    if (!text) return { text: "", source, target, provider: "none", fromCache: false, warnings: [] };
    if (source === target) return { text, source, target, provider: "none", fromCache: false, warnings: ["Văn bản đã ở ngôn ngữ đích"] };

    const key = cacheKey(text, source, target, mode, req.tone);
    const cached = await this.cache.get(key);
    if (cached) return { ...cached, fromCache: true };

    const errors: ProviderError[] = [];
    for (const { provider, config } of this.entries) {
      if (!config.enabled) continue;
      if (!provider.supports(source, target)) continue;
      if (provider.external && this.opts.allowExternal === false) continue;
      const uKey = dayKey(provider.id, this.now());
      const pieces = splitText(text, provider.maxBytes);
      if (config.dailyLimit > 0) {
        const used = await this.usage.get(uKey);
        if (used + pieces.length > config.dailyLimit) {
          errors.push(new ProviderError(provider.id, `Đã dùng hết giới hạn ${config.dailyLimit} lần/ngày`, "quota"));
          continue;
        }
      }
      const context = provider.external && !this.opts.allowExternalContext ? undefined : req.context;
      try {
        const out: string[] = [];
        for (const p of pieces) {
          out.push(await provider.translate(p, source, target, { mode, tone: req.tone, context, signal: req.signal }));
          if (provider.id !== "phrasebook") await this.usage.set(uKey, (await this.usage.get(uKey)) + 1);
        }
        const spaced = target === "vi" || target === "en";
        const joined = out.reduce((acc, cur, i) => {
          if (i === 0) return cur;
          const prevEndsLine = /\n$/.test(pieces[i - 1] ?? "");
          if (prevEndsLine) return acc.replace(/\s+$/, "") + "\n" + cur.replace(/^\s+/, "");
          const needsSpace = spaced && !/\s$/.test(acc) && !/^\s/.test(cur);
          return acc + (needsSpace ? " " : "") + cur;
        }, "");
        const result: TranslateResult = {
          text: joined,
          source,
          target,
          provider: provider.id,
          fromCache: false,
          warnings: verifyPreserved(text, joined),
        };
        await this.cache.set(key, result);
        return result;
      } catch (e) {
        if (req.signal?.aborted) throw e;
        errors.push(e instanceof ProviderError ? e : new ProviderError(provider.id, (e as Error).message));
      }
    }
    // Lỗi "không có mẫu câu" là bình thường, không nên làm nhiễu thông báo.
    const meaningful = errors.filter((e) => !(e.providerId === "phrasebook" && e.kind === "unsupported"));
    throw new AllProvidersFailedError(meaningful);
  }

  async healthCheckAll(): Promise<ProviderHealth[]> {
    return Promise.all(
      this.entries.map(async ({ provider, config }) => {
        if (!config.enabled) return { id: provider.id, status: "disabled" as const, checkedAt: this.now() };
        return provider.healthCheck();
      }),
    );
  }
}
