import type { ChatMessage, Conversation, SyncRecord } from "@cca/shared-types";

export interface MergeReport<T> {
  merged: T[];
  added: number;
  updated: number;
  unchanged: number;
  conflicts: number;
}

function sameContent(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Gộp hai tập bản ghi theo id – KHÔNG ghi đè toàn bộ (Phần 11).
 * - Bản ghi chỉ có ở một bên: giữ lại.
 * - Cùng id: phiên bản cao hơn thắng; bằng nhau thì updatedAt mới hơn thắng.
 * - Cùng phiên bản nhưng khác nội dung: xung đột → dùng hàm resolve (mặc định: bản mới hơn).
 * Xóa mềm (deleted) cũng là một phiên bản, nên được đồng bộ đúng.
 */
export function mergeRecords<T extends SyncRecord>(
  local: T[],
  incoming: T[],
  resolve: (a: T, b: T) => T = (a, b) => (b.updatedAt > a.updatedAt ? b : a),
): MergeReport<T> {
  const map = new Map(local.map((r) => [r.id, r]));
  let added = 0;
  let updated = 0;
  let unchanged = 0;
  let conflicts = 0;
  for (const inc of incoming) {
    if (!inc || typeof inc.id !== "string") continue;
    const cur = map.get(inc.id);
    if (!cur) {
      map.set(inc.id, inc);
      added++;
    } else if (sameContent(cur, inc)) {
      unchanged++;
    } else if (inc.version > cur.version) {
      map.set(inc.id, inc);
      updated++;
    } else if (inc.version < cur.version) {
      unchanged++;
    } else {
      conflicts++;
      const winner = resolve(cur, inc);
      if (winner !== cur) updated++;
      map.set(inc.id, winner);
    }
  }
  return { merged: [...map.values()], added, updated, unchanged, conflicts };
}

/** Xử lý xung đột hội thoại: hợp nhất tin nhắn theo id để không mất tin nào. */
export function resolveConversation(a: Conversation, b: Conversation): Conversation {
  const newer = b.updatedAt > a.updatedAt ? b : a;
  const msgs = new Map<string, ChatMessage>();
  for (const m of [...a.messages, ...b.messages]) msgs.set(m.id, m);
  return {
    ...newer,
    tags: [...new Set([...a.tags, ...b.tags])],
    messages: [...msgs.values()].sort((x, y) => x.at - y.at),
    version: Math.max(a.version, b.version) + 1,
    updatedAt: Math.max(a.updatedAt, b.updatedAt),
  };
}
