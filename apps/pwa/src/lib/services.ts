import { SCENARIOS } from "@cca/ai-assistant";
import { AppDatabase } from "@cca/database";
import { Dictionary } from "@cca/dictionary";
import type { TranslateResult } from "@cca/shared-types";
import {
  ChromeBuiltinProvider,
  LibreTranslateProvider,
  MyMemoryProvider,
  OpenAICompatibleProvider,
  PhraseMemoryProvider,
  TranslationEngine,
  type CacheStore,
  type PhrasePair,
  type UsageStore,
} from "@cca/translation-engine";
import { mergeSettings, type AppSettings } from "./settings";

export interface Services {
  db: AppDatabase;
  engine: TranslationEngine;
  dictionary: Dictionary;
  phrasebook: PhraseMemoryProvider;
  ai?: OpenAICompatibleProvider;
}

/** Cache 2 tầng: bộ nhớ + IndexedDB (giữ qua lần mở app sau, dùng được offline). */
class DbCache implements CacheStore {
  private mem = new Map<string, TranslateResult>();
  constructor(private db: AppDatabase) {}
  async get(k: string) {
    return this.mem.get(k) ?? (await this.db.cacheGet(k));
  }
  async set(k: string, v: TranslateResult) {
    this.mem.set(k, v);
    await this.db.cacheSet(k, v);
  }
  async clear() {
    this.mem.clear();
    await this.db.cacheClear();
  }
}

class DbUsage implements UsageStore {
  constructor(private db: AppDatabase) {}
  get(k: string) {
    return this.db.getCounter(k);
  }
  set(k: string, v: number) {
    return this.db.setCounter(k, v);
  }
}

/** Câu mẫu Smart Seller (mọi văn phong, kể cả mẫu có tham số như số lượng/giá/model) dùng làm bộ nhớ dịch offline. */
export function builtinPhrasePairs(): PhrasePair[] {
  const out: PhrasePair[] = [];
  for (const s of SCENARIOS) {
    for (const t of Object.values(s.templates)) {
      if (t) out.push(t);
    }
    for (const f of s.followUps ?? []) out.push(f);
  }
  return out;
}

export async function loadSettings(db: AppDatabase): Promise<AppSettings> {
  return mergeSettings(await db.getSetting<Partial<AppSettings> | undefined>("app", undefined));
}

export async function configureEngine(svc: Services, s: AppSettings): Promise<void> {
  const e = svc.engine;
  e.setOptions({ allowExternal: s.allowExternal, allowExternalContext: s.allowExternalContext });
  for (const p of [...e.providers]) if (p.id !== "phrasebook") e.unregister(p.id);

  const aiKey = await svc.db.getSecret("ai.apiKey");
  svc.ai = s.ai.enabled ? new OpenAICompatibleProvider({ baseUrl: s.ai.baseUrl, model: s.ai.model, apiKey: aiKey }) : undefined;

  // Thứ tự: mẫu câu offline → AI (nếu bật, chất lượng thương mại tốt nhất) → Chrome on-device → LibreTranslate → MyMemory.
  if (svc.ai && s.ai.useForTranslation) e.register(svc.ai, { priority: 5, dailyLimit: s.ai.dailyLimit });
  if (ChromeBuiltinProvider.isPresent()) e.register(new ChromeBuiltinProvider(), { priority: 10, enabled: s.chromeBuiltin.enabled });
  if (s.libre.enabled) {
    e.register(new LibreTranslateProvider({ url: s.libre.url, apiKey: await svc.db.getSecret("libre.apiKey") }), {
      priority: 20,
      dailyLimit: s.libre.dailyLimit,
    });
  }
  if (s.mymemory.enabled) e.register(new MyMemoryProvider({ email: s.mymemory.email || undefined }), { priority: 30, dailyLimit: s.mymemory.dailyLimit });
}

export async function createServices(): Promise<{ svc: Services; settings: AppSettings }> {
  const db = await AppDatabase.open();
  const engine = new TranslationEngine({ cache: new DbCache(db), usage: new DbUsage(db), allowExternal: false });
  const dictionary = new Dictionary();
  dictionary.apply(await db.listTerms());
  const phrasebook = new PhraseMemoryProvider(builtinPhrasePairs());
  phrasebook.load((await db.listPhrases()).map((p) => ({ vi: p.vi, zh: p.zh })));
  engine.register(phrasebook, { priority: 0 });
  const svc: Services = { db, engine, dictionary, phrasebook };
  const settings = await loadSettings(db);
  await configureEngine(svc, settings);
  return { svc, settings };
}
