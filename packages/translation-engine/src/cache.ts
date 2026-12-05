import type { TranslateResult } from "@cca/shared-types";

export interface CacheStore {
  get(key: string): Promise<TranslateResult | undefined>;
  set(key: string, value: TranslateResult): Promise<void>;
  clear(): Promise<void>;
}

/** Cache LRU trong bộ nhớ. Ứng dụng có thể bọc thêm lớp lưu IndexedDB. */
export class MemoryCache implements CacheStore {
  private map = new Map<string, TranslateResult>();
  constructor(private readonly max = 500) {}
  async get(key: string) {
    const v = this.map.get(key);
    if (v) {
      this.map.delete(key);
      this.map.set(key, v);
    }
    return v;
  }
  async set(key: string, value: TranslateResult) {
    this.map.delete(key);
    this.map.set(key, value);
    while (this.map.size > this.max) {
      const first = this.map.keys().next().value;
      if (first === undefined) break;
      this.map.delete(first);
    }
  }
  async clear() {
    this.map.clear();
  }
  get size() {
    return this.map.size;
  }
}

/** Khóa cache không phụ thuộc provider: cùng câu, cùng chiều, cùng chế độ => dùng lại. */
export function cacheKey(text: string, source: string, target: string, mode: string, tone = ""): string {
  const norm = text.trim().replace(/\s+/g, " ");
  // FNV-1a 32 bit + độ dài: đủ cho cache cục bộ, kèm văn bản để tránh va chạm.
  let h = 0x811c9dc5;
  for (let i = 0; i < norm.length; i++) {
    h ^= norm.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `${source}>${target}|${mode}|${tone}|${(h >>> 0).toString(36)}|${norm.length}|${norm}`;
}
