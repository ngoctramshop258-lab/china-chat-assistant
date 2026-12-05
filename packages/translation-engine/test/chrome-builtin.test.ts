import { afterEach, describe, expect, it } from "vitest";
import { ChromeBuiltinProvider } from "../src";

const g = globalThis as unknown as { Translator?: unknown };
afterEach(() => delete g.Translator);

function fakeTranslator(state: string, createDelay = 0) {
  let created = 0;
  g.Translator = {
    availability: async () => state,
    create: async (o: { sourceLanguage: string; targetLanguage: string }) => {
      created++;
      await new Promise((r) => setTimeout(r, createDelay));
      return { translate: async (t: string) => `${o.sourceLanguage}>${o.targetLanguage}:${t}` };
    },
  };
  return () => created;
}

describe("ChromeBuiltinProvider", () => {
  it("không có Translator API => không hỗ trợ", async () => {
    expect(ChromeBuiltinProvider.isPresent()).toBe(false);
    expect((await new ChromeBuiltinProvider().healthCheck()).status).toBe("unavailable");
  });
  it("mô hình sẵn sàng => dịch trên máy", async () => {
    fakeTranslator("available");
    const p = new ChromeBuiltinProvider();
    expect(p.external).toBe(false);
    expect(await p.translate("你好", "zh", "vi", { mode: "fast" })).toBe("zh>vi:你好");
  });
  it("mô hình chưa tải => tải ngầm và báo lỗi ngay để chuyển dự phòng (không treo)", async () => {
    const created = fakeTranslator("downloadable", 10_000);
    const t0 = Date.now();
    await expect(new ChromeBuiltinProvider().translate("你好", "zh", "vi", { mode: "fast" })).rejects.toThrow(/đang tải/);
    expect(Date.now() - t0).toBeLessThan(500);
    expect(created()).toBe(1);
  });
  it("dịch quá lâu => hết thời gian chờ", async () => {
    g.Translator = {
      availability: async () => "available",
      create: async () => ({ translate: () => new Promise(() => {}) }),
    };
    await expect(new ChromeBuiltinProvider(50).translate("你好", "zh", "vi", { mode: "fast" })).rejects.toThrow(/quá lâu/);
  });
});
