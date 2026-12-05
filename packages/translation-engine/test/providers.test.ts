import { describe, expect, it } from "vitest";
import { LibreTranslateProvider, MyMemoryProvider, OpenAICompatibleProvider, ProviderError } from "../src";

function mockFetch(handler: (url: string, init?: RequestInit) => { status?: number; body: unknown }) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    const r = handler(url, init);
    return new Response(typeof r.body === "string" ? r.body : JSON.stringify(r.body), { status: r.status ?? 200 });
  }) as typeof fetch;
  return { fn, calls };
}

describe("MyMemoryProvider", () => {
  it("gửi đúng langpair zh-CN|vi và đọc kết quả", async () => {
    const m = mockFetch(() => ({ body: { responseStatus: 200, responseData: { translatedText: "Xin chào" } } }));
    const p = new MyMemoryProvider({ email: "a@b.c" }, m.fn);
    expect(await p.translate("你好", "zh", "vi", { mode: "fast" })).toBe("Xin chào");
    const u = new URL(m.calls[0]!.url);
    expect(u.searchParams.get("langpair")).toBe("zh-CN|vi");
    expect(u.searchParams.get("de")).toBe("a@b.c");
  });
  it("nhận biết hết hạn mức", async () => {
    const m = mockFetch(() => ({ body: { responseStatus: 429, responseData: { translatedText: "MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY" } } }));
    const p = new MyMemoryProvider({}, m.fn);
    await expect(p.translate("你好", "zh", "vi", { mode: "fast" })).rejects.toMatchObject({ kind: "quota" });
    expect((await p.healthCheck()).status).toBe("quota-exceeded");
  });
  it("lỗi mạng", async () => {
    const p = new MyMemoryProvider({}, (async () => { throw new TypeError("Failed to fetch"); }) as typeof fetch);
    await expect(p.translate("你好", "zh", "vi", { mode: "fast" })).rejects.toBeInstanceOf(ProviderError);
  });
});

describe("LibreTranslateProvider", () => {
  it("localhost được coi là cục bộ, gửi POST JSON", async () => {
    const m = mockFetch(() => ({ body: { translatedText: "Xin chào" } }));
    const p = new LibreTranslateProvider({ url: "http://localhost:5000/" }, m.fn);
    expect(p.external).toBe(false);
    expect(await p.translate("你好", "zh", "vi", { mode: "standard" })).toBe("Xin chào");
    expect(m.calls[0]!.url).toBe("http://localhost:5000/translate");
    expect(JSON.parse(String(m.calls[0]!.init!.body))).toMatchObject({ q: "你好", source: "zh-Hans", target: "vi" });
  });
  it("máy chủ từ xa được đánh dấu bên ngoài; báo lỗi API key", async () => {
    const m = mockFetch(() => ({ status: 403, body: { error: "Invalid API key" } }));
    const p = new LibreTranslateProvider({ url: "https://lt.example.com" }, m.fn);
    expect(p.external).toBe(true);
    await expect(p.translate("你好", "zh", "vi", { mode: "standard" })).rejects.toMatchObject({ kind: "auth" });
  });
  it("health check phát hiện thiếu mô hình tiếng Việt", async () => {
    const m = mockFetch(() => ({ body: [{ code: "en" }, { code: "zh-Hans" }] }));
    expect((await new LibreTranslateProvider({}, m.fn).healthCheck()).status).toBe("unavailable");
  });
});

describe("OpenAICompatibleProvider", () => {
  it("gửi prompt có quy tắc giữ số liệu + văn phong, bỏ phần <think>", async () => {
    const m = mockFetch(() => ({ body: { choices: [{ message: { content: "<think>...</think>我想买50个" } }] } }));
    const p = new OpenAICompatibleProvider({ baseUrl: "http://localhost:11434/v1", model: "qwen2.5:7b" }, m.fn);
    expect(p.external).toBe(false);
    const out = await p.translate("Tôi muốn mua 50 chiếc", "vi", "zh", { mode: "commercial", tone: "hard-bargain" });
    expect(out).toBe("我想买50个");
    const body = JSON.parse(String(m.calls[0]!.init!.body));
    expect(body.model).toBe("qwen2.5:7b");
    expect(body.messages[0].content).toMatch(/numbers/);
    expect(body.messages[0].content).toMatch(/negotiation/);
    expect((m.calls[0]!.init!.headers as Record<string, string>).Authorization).toBeUndefined();
  });
  it("gửi API key qua header khi có, phát hiện hết tín dụng", async () => {
    const m = mockFetch(() => ({ status: 402, body: {} }));
    const p = new OpenAICompatibleProvider({ baseUrl: "https://api.example.com/v1", model: "m", apiKey: "sk-test" }, m.fn);
    await expect(p.translate("x", "vi", "zh", { mode: "fast" })).rejects.toMatchObject({ kind: "quota" });
    expect((m.calls[0]!.init!.headers as Record<string, string>).Authorization).toBe("Bearer sk-test");
  });
});
