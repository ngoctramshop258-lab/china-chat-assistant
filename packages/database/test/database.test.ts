import "fake-indexeddb/auto";
import type { Conversation } from "@cca/shared-types";
import { describe, expect, it } from "vitest";
import { AppDatabase, conversationsToCsv, decryptWithPassword, encryptWithPassword, mergeRecords, resolveConversation, validateBackup } from "../src";

let n = 0;
const fresh = () => AppDatabase.open(`test-${n++}`);

const conv = (over: Partial<Conversation> = {}) => ({
  shopName: "深圳电子商行",
  website: "1688.com",
  product: "Camera DS-2CD1043G0-I",
  status: "negotiating" as const,
  tags: ["camera"],
  favorite: false,
  messages: [{ id: "m1", from: "seller" as const, zh: "这款产品有现货", vi: "Sản phẩm này có sẵn hàng", at: 1000 }],
  ...over,
});

describe("Lịch sử hội thoại (13.8)", () => {
  it("lưu, tìm kiếm, lọc theo shop / nhãn / yêu thích", async () => {
    const db = await fresh();
    const a = await db.saveConversation(conv());
    await db.saveConversation(conv({ shopName: "义乌百货", website: "taobao.com", tags: ["gia dụng"], favorite: true, messages: [] }));
    expect(a.version).toBe(1);
    expect((await db.listConversations()).length).toBe(2);
    expect((await db.listConversations({ query: "现货" })).map((c) => c.id)).toEqual([a.id]);
    expect((await db.listConversations({ query: "có sẵn" })).length).toBe(1);
    expect((await db.listConversations({ shop: "义乌百货" })).length).toBe(1);
    expect((await db.listConversations({ tag: "camera" })).length).toBe(1);
    expect((await db.listConversations({ favoritesOnly: true })).length).toBe(1);
    expect(await db.shops()).toEqual(["义乌百货", "深圳电子商行"].sort());
  });
  it("sửa tăng phiên bản; xóa mềm; xóa toàn bộ", async () => {
    const db = await fresh();
    const a = await db.saveConversation(conv());
    const b = await db.saveConversation({ ...a, notes: "đã chốt giá" });
    expect(b.version).toBe(2);
    expect(b.id).toBe(a.id);
    await db.deleteConversation(a.id);
    expect(await db.getConversation(a.id)).toBeUndefined();
    const backup = await db.exportBackup();
    expect(backup.conversations[0]!.deleted).toBe(true);
    await db.saveConversation(conv());
    await db.wipeHistory();
    expect(await db.listConversations()).toEqual([]);
  });
});

describe("Sao lưu & khôi phục (13.9, 13.10)", () => {
  it("xuất JSON rồi nhập vào thiết bị khác – gộp, không ghi đè", async () => {
    const A = await fresh();
    const B = await fresh();
    const c = await A.saveConversation(conv());
    await A.savePhrase({ vi: "Còn hàng không?", zh: "还有货吗？", category: "stock", favorite: true });
    await B.saveConversation(conv({ shopName: "B-shop" }));
    const backup = JSON.parse(JSON.stringify(await A.exportBackup()));
    const rep = await B.importBackup(backup);
    expect(rep.conversations.added).toBe(1);
    expect((await B.listConversations()).length).toBe(2);
    expect((await B.listPhrases())[0]!.zh).toBe("还有货吗？");
    // Nhập lại lần nữa: không nhân bản
    const rep2 = await B.importBackup(backup);
    expect(rep2.conversations.added).toBe(0);
    expect((await B.listConversations()).length).toBe(2);
    expect((await B.getConversation(c.id))!.shopName).toBe("深圳电子商行");
  });
  it("bản cũ hơn không ghi đè bản mới hơn", async () => {
    const A = await fresh();
    const c1 = await A.saveConversation(conv());
    const old = JSON.parse(JSON.stringify(await A.exportBackup()));
    await A.saveConversation({ ...c1, notes: "mới" });
    await A.importBackup(old);
    expect((await A.getConversation(c1.id))!.notes).toBe("mới");
  });
  it("từ chối file không hợp lệ hoặc từ phiên bản mới hơn", () => {
    expect(() => validateBackup({ foo: 1 })).toThrow();
    expect(() => validateBackup({ app: "china-chat-assistant", schemaVersion: 99 })).toThrow(/phiên bản mới/);
    expect(validateBackup({ app: "china-chat-assistant", schemaVersion: 1, conversations: [{ bad: true }] }).conversations).toEqual([]);
  });
  it("xung đột cùng phiên bản: gộp tin nhắn, không mất tin", () => {
    const base = { ...conv(), id: "x", createdAt: 1, updatedAt: 10, version: 3 } as Conversation;
    const a = { ...base, messages: [...base.messages, { id: "ma", from: "me" as const, zh: "a", vi: "a", at: 2000 }] };
    const b = { ...base, updatedAt: 20, messages: [...base.messages, { id: "mb", from: "seller" as const, zh: "b", vi: "b", at: 3000 }] };
    const r = mergeRecords([a], [b], resolveConversation);
    expect(r.conflicts).toBe(1);
    expect(r.merged[0]!.messages.map((m) => m.id)).toEqual(["m1", "ma", "mb"]);
    expect(r.merged[0]!.version).toBe(4);
  });
  it("sao lưu mã hóa bằng mật khẩu", async () => {
    const enc = await encryptWithPassword("mật-khẩu", '{"a":1}');
    expect(enc).not.toContain('"a"');
    expect(await decryptWithPassword("mật-khẩu", enc)).toBe('{"a":1}');
    await expect(decryptWithPassword("sai", enc)).rejects.toThrow(/Sai mật khẩu/);
  });
});

describe("Xuất Excel (CSV)", () => {
  it("có BOM, đúng cột, chống formula injection", () => {
    const c = { ...conv({ notes: "=HYPERLINK(\"x\")" }), id: "1", createdAt: 0, updatedAt: 0, version: 1 } as Conversation;
    const csv = conversationsToCsv([c]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain("这款产品有现货");
    expect(csv).toContain("\"'=HYPERLINK");
  });
});

describe("Bảo mật (13.15)", () => {
  it("API key lưu mã hóa, không xuất hiện trong bản sao lưu", async () => {
    const db = await fresh();
    await db.setSecret("ai.apiKey", "sk-very-secret");
    expect(await db.getSecret("ai.apiKey")).toBe("sk-very-secret");
    const backup = JSON.stringify(await db.exportBackup());
    expect(backup).not.toContain("sk-very-secret");
    await db.setSecret("ai.apiKey", "");
    expect(await db.getSecret("ai.apiKey")).toBe("");
  });
  it("xóa toàn bộ dữ liệu", async () => {
    const db = await fresh();
    await db.saveConversation(conv());
    await db.setSetting("x", 1);
    await db.wipeAll();
    expect(await db.listConversations()).toEqual([]);
    expect(await db.getSetting("x", 0)).toBe(0);
  });
});
