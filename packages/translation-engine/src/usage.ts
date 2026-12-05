/** Đếm số lần gọi mỗi provider theo ngày để áp giới hạn (Phần 9, mục 6–7). */
export interface UsageStore {
  get(key: string): Promise<number>;
  set(key: string, value: number): Promise<void>;
}

export class MemoryUsageStore implements UsageStore {
  private m = new Map<string, number>();
  async get(k: string) {
    return this.m.get(k) ?? 0;
  }
  async set(k: string, v: number) {
    this.m.set(k, v);
  }
}

export function dayKey(providerId: string, now = Date.now()): string {
  const d = new Date(now);
  return `${providerId}:${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
