import type { BackupFile, Conversation, GlossaryTerm, SavedPhrase, SyncRecord, TranslateResult } from "@cca/shared-types";
import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { SCHEMA_VERSION, validateBackup } from "./backup";
import { decryptString, encryptString, generateDeviceKey } from "./crypto";
import { newId } from "./ids";
import { mergeRecords, resolveConversation, type MergeReport } from "./merge";

interface CCASchema extends DBSchema {
  conversations: { key: string; value: Conversation; indexes: { updatedAt: number; shopName: string } };
  glossary: { key: string; value: GlossaryTerm };
  phrases: { key: string; value: SavedPhrase };
  cache: { key: string; value: { key: string; value: TranslateResult; at: number } };
  kv: { key: string; value: unknown };
}

export interface ConversationFilter {
  query?: string;
  shop?: string;
  from?: number;
  to?: number;
  tag?: string;
  favoritesOnly?: boolean;
  status?: Conversation["status"];
}

export interface ImportReport {
  conversations: MergeReport<Conversation>;
  glossary: MergeReport<GlossaryTerm>;
  phrases: MergeReport<SavedPhrase>;
}

/** Kho dữ liệu cục bộ (IndexedDB) – mặc định mọi dữ liệu ở trên thiết bị. */
export class AppDatabase {
  private constructor(private db: IDBPDatabase<CCASchema>) {}

  static async open(name = "china-chat-assistant"): Promise<AppDatabase> {
    const db = await openDB<CCASchema>(name, 1, {
      upgrade(d) {
        const conv = d.createObjectStore("conversations", { keyPath: "id" });
        conv.createIndex("updatedAt", "updatedAt");
        conv.createIndex("shopName", "shopName");
        d.createObjectStore("glossary", { keyPath: "id" });
        d.createObjectStore("phrases", { keyPath: "id" });
        d.createObjectStore("cache", { keyPath: "key" });
        d.createObjectStore("kv");
      },
    });
    return new AppDatabase(db);
  }

  close() {
    this.db.close();
  }

  // ---------- thiết bị & cài đặt ----------
  async deviceId(): Promise<string> {
    let id = (await this.db.get("kv", "deviceId")) as string | undefined;
    if (!id) {
      id = newId();
      await this.db.put("kv", id, "deviceId");
    }
    return id;
  }

  async getSetting<T>(key: string, fallback: T): Promise<T> {
    const v = await this.db.get("kv", `setting:${key}`);
    return v === undefined ? fallback : (v as T);
  }

  async setSetting<T>(key: string, value: T): Promise<void> {
    await this.db.put("kv", value, `setting:${key}`);
  }

  private async deviceKey(): Promise<CryptoKey> {
    let k = (await this.db.get("kv", "deviceKey")) as CryptoKey | undefined;
    if (!k) {
      k = await generateDeviceKey();
      await this.db.put("kv", k, "deviceKey");
    }
    return k;
  }

  /** Lưu bí mật (API key) đã mã hóa. Chuỗi rỗng = xóa. */
  async setSecret(name: string, value: string): Promise<void> {
    if (!value) {
      await this.db.delete("kv", `secret:${name}`);
      return;
    }
    await this.db.put("kv", await encryptString(await this.deviceKey(), value), `secret:${name}`);
  }

  async getSecret(name: string): Promise<string> {
    const v = (await this.db.get("kv", `secret:${name}`)) as string | undefined;
    if (!v) return "";
    try {
      return await decryptString(await this.deviceKey(), v);
    } catch {
      return "";
    }
  }

  // ---------- đếm lượt dùng (cho UsageStore) ----------
  async getCounter(key: string): Promise<number> {
    return ((await this.db.get("kv", `usage:${key}`)) as number | undefined) ?? 0;
  }
  async setCounter(key: string, v: number): Promise<void> {
    await this.db.put("kv", v, `usage:${key}`);
  }

  // ---------- cache dịch ----------
  async cacheGet(key: string): Promise<TranslateResult | undefined> {
    return (await this.db.get("cache", key))?.value;
  }
  async cacheSet(key: string, value: TranslateResult): Promise<void> {
    await this.db.put("cache", { key, value, at: Date.now() });
  }
  async cacheClear(): Promise<void> {
    await this.db.clear("cache");
  }
  async cacheCount(): Promise<number> {
    return this.db.count("cache");
  }

  // ---------- bản ghi đồng bộ ----------
  private async touch<T extends SyncRecord>(rec: Omit<T, keyof SyncRecord> & Partial<SyncRecord>): Promise<T> {
    const now = Date.now();
    return {
      ...rec,
      id: rec.id ?? newId(),
      createdAt: rec.createdAt ?? now,
      updatedAt: now,
      version: (rec.version ?? 0) + 1,
      deviceId: await this.deviceId(),
    } as T;
  }

  async saveConversation(c: Omit<Conversation, keyof SyncRecord> & Partial<SyncRecord>): Promise<Conversation> {
    const rec = await this.touch<Conversation>(c);
    await this.db.put("conversations", rec);
    return rec;
  }

  async getConversation(id: string): Promise<Conversation | undefined> {
    const c = await this.db.get("conversations", id);
    return c && !c.deleted ? c : undefined;
  }

  async listConversations(f: ConversationFilter = {}): Promise<Conversation[]> {
    const all = await this.db.getAll("conversations");
    const q = f.query?.trim().toLowerCase();
    return all
      .filter((c) => !c.deleted)
      .filter((c) => !f.shop || c.shopName === f.shop)
      .filter((c) => !f.status || c.status === f.status)
      .filter((c) => !f.favoritesOnly || c.favorite)
      .filter((c) => !f.tag || c.tags.includes(f.tag))
      .filter((c) => (f.from == null || c.updatedAt >= f.from) && (f.to == null || c.createdAt <= f.to))
      .filter(
        (c) =>
          !q ||
          [c.shopName, c.website, c.product ?? "", c.notes ?? "", ...c.tags, ...c.messages.flatMap((m) => [m.zh, m.vi])]
            .join("\n")
            .toLowerCase()
            .includes(q),
      )
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async shops(): Promise<string[]> {
    const all = await this.listConversations();
    return [...new Set(all.map((c) => c.shopName).filter(Boolean))].sort();
  }

  /** Xóa mềm – giữ "bia mộ" để xóa đồng bộ đúng trên thiết bị khác. */
  async deleteConversation(id: string): Promise<void> {
    const c = await this.db.get("conversations", id);
    if (!c) return;
    await this.db.put("conversations", await this.touch<Conversation>({ ...c, deleted: true, messages: [], notes: "" }));
  }

  /** Xóa toàn bộ lịch sử hội thoại trên thiết bị này (không thể hoàn tác). */
  async wipeHistory(): Promise<void> {
    await this.db.clear("conversations");
  }

  /** Xóa toàn bộ dữ liệu: lịch sử, từ điển người dùng, mẫu câu, cache, cài đặt, bí mật. */
  async wipeAll(): Promise<void> {
    for (const s of ["conversations", "glossary", "phrases", "cache", "kv"] as const) await this.db.clear(s);
  }

  async saveTerm(t: Omit<GlossaryTerm, keyof SyncRecord> & Partial<SyncRecord>): Promise<GlossaryTerm> {
    const rec = await this.touch<GlossaryTerm>(t);
    await this.db.put("glossary", rec);
    return rec;
  }
  async listTerms(): Promise<GlossaryTerm[]> {
    return this.db.getAll("glossary");
  }

  async savePhrase(p: Omit<SavedPhrase, keyof SyncRecord> & Partial<SyncRecord>): Promise<SavedPhrase> {
    const rec = await this.touch<SavedPhrase>(p);
    await this.db.put("phrases", rec);
    return rec;
  }
  async listPhrases(): Promise<SavedPhrase[]> {
    return (await this.db.getAll("phrases")).filter((p) => !p.deleted).sort((a, b) => b.updatedAt - a.updatedAt);
  }
  async deletePhrase(id: string): Promise<void> {
    const p = await this.db.get("phrases", id);
    if (p) await this.db.put("phrases", await this.touch<SavedPhrase>({ ...p, deleted: true }));
  }

  // ---------- sao lưu ----------
  async exportBackup(): Promise<BackupFile> {
    return {
      app: "china-chat-assistant",
      schemaVersion: SCHEMA_VERSION,
      exportedAt: Date.now(),
      deviceId: await this.deviceId(),
      conversations: await this.db.getAll("conversations"),
      glossary: await this.db.getAll("glossary"),
      phrases: await this.db.getAll("phrases"),
    };
  }

  /** Nhập bằng cách GỘP theo id/phiên bản – không ghi đè toàn bộ dữ liệu hiện có. */
  async importBackup(raw: unknown): Promise<ImportReport> {
    const data = validateBackup(raw);
    const conversations = mergeRecords(await this.db.getAll("conversations"), data.conversations, resolveConversation);
    const glossary = mergeRecords(await this.db.getAll("glossary"), data.glossary);
    const phrases = mergeRecords(await this.db.getAll("phrases"), data.phrases);
    const tx = this.db.transaction(["conversations", "glossary", "phrases"], "readwrite");
    await Promise.all([
      ...conversations.merged.map((r) => tx.objectStore("conversations").put(r)),
      ...glossary.merged.map((r) => tx.objectStore("glossary").put(r)),
      ...phrases.merged.map((r) => tx.objectStore("phrases").put(r)),
      tx.done,
    ]);
    return { conversations, glossary, phrases };
  }
}
