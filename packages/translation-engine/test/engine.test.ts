import type { LangCode, ProviderHealth } from "@cca/shared-types";
import { describe, expect, it, vi } from "vitest";
import dataset from "../../../tests/fixtures/dataset.json";
import {
  AllProvidersFailedError,
  PhraseMemoryProvider,
  ProviderError,
  TranslationEngine,
  type ProviderTranslateOptions,
  type TranslationProvider,
} from "../src";

class FakeProvider implements TranslationProvider {
  understandsInstructions = false;
  calls: { text: string; opts: ProviderTranslateOptions }[] = [];
  constructor(
    public id: string,
    public external: boolean,
    private impl: (t: string, s: LangCode, d: LangCode) => string,
    public maxBytes = 5000,
  ) {}
  label = "fake";
  supports() {
    return true;
  }
  async translate(text: string, s: LangCode, d: LangCode, opts: ProviderTranslateOptions) {
    this.calls.push({ text, opts });
    return this.impl(text, s, d);
  }
  async healthCheck(): Promise<ProviderHealth> {
    return { id: this.id, status: "ok", checkedAt: 0 };
  }
}

describe("TranslationEngine", () => {
  it("dịch Trung → Việt, tự nhận diện nguồn (13.1)", async () => {
    const e = new TranslationEngine();
    e.register(new FakeProvider("p", true, (t) => `VI(${t})`));
    const r = await e.translate({ text: "这款产品有现货", source: "auto", target: "vi" });
    expect(r.source).toBe("zh");
    expect(r.text).toBe("VI(这款产品有现货)");
    expect(r.provider).toBe("p");
  });

  it("dịch Việt → Trung (13.2)", async () => {
    const e = new TranslationEngine();
    e.register(new FakeProvider("p", true, () => "我想买50个"));
    const r = await e.translate({ text: "Tôi muốn mua 50 chiếc", source: "auto", target: "zh" });
    expect(r.source).toBe("vi");
    expect(r.warnings).toEqual([]);
  });

  it("dùng mẫu câu offline trước khi gọi dịch vụ ngoài (13.3)", async () => {
    const e = new TranslationEngine();
    const ext = new FakeProvider("ext", true, () => "SHOULD NOT BE USED");
    e.register(new PhraseMemoryProvider([{ vi: dataset.cases[12]!.text, zh: dataset.cases[12]!.expected_zh! }]), { priority: 0 });
    e.register(ext, { priority: 10 });
    const r = await e.translate({ text: "Tôi muốn mua 50 chiếc, nếu mua số lượng này bạn có thể giảm giá thêm không", source: "vi", target: "zh" });
    expect(r.text).toBe("我想买50个，如果购买这个数量，您可以再给我优惠一些吗？");
    expect(r.provider).toBe("phrasebook");
    expect(ext.calls).toHaveLength(0);
  });

  it("tự chuyển sang dịch vụ dự phòng khi dịch vụ chính lỗi (13.12)", async () => {
    const e = new TranslationEngine();
    e.register(new FakeProvider("a", true, () => { throw new ProviderError("a", "down", "network"); }), { priority: 1 });
    e.register(new FakeProvider("b", true, () => "ok"), { priority: 2 });
    const r = await e.translate({ text: "你好", source: "zh", target: "vi" });
    expect(r.provider).toBe("b");
  });

  it("báo lỗi rõ ràng khi mọi dịch vụ lỗi", async () => {
    const e = new TranslationEngine();
    e.register(new FakeProvider("a", true, () => { throw new ProviderError("a", "Đã hết hạn mức miễn phí hôm nay", "quota"); }));
    await expect(e.translate({ text: "你好", source: "zh", target: "vi" })).rejects.toThrow(/hết hạn mức/);
  });

  it("không có dịch vụ nào bật => hướng dẫn vào Cài đặt", async () => {
    const e = new TranslationEngine();
    e.register(new FakeProvider("a", true, () => "x"), { enabled: false });
    await expect(e.translate({ text: "你好", source: "zh", target: "vi" })).rejects.toBeInstanceOf(AllProvidersFailedError);
  });

  it("cache: câu trùng không gọi lại dịch vụ", async () => {
    const e = new TranslationEngine();
    const p = new FakeProvider("p", true, (t) => `VI(${t})`);
    e.register(p);
    await e.translate({ text: "你好", source: "zh", target: "vi" });
    const r2 = await e.translate({ text: " 你好 ", source: "zh", target: "vi" });
    expect(r2.fromCache).toBe(true);
    expect(p.calls).toHaveLength(1);
  });

  it("giới hạn số lần gọi mỗi ngày rồi chuyển dự phòng", async () => {
    const e = new TranslationEngine({ now: () => new Date(2026, 0, 1).getTime() });
    e.register(new FakeProvider("a", true, () => "A"), { priority: 1, dailyLimit: 1 });
    e.register(new FakeProvider("b", true, () => "B"), { priority: 2 });
    expect((await e.translate({ text: "一", source: "zh", target: "vi" })).provider).toBe("a");
    expect((await e.translate({ text: "二", source: "zh", target: "vi" })).provider).toBe("b");
    expect(await e.usageToday("a")).toBe(1);
  });

  it("chế độ riêng tư: chặn hoàn toàn dịch vụ bên ngoài", async () => {
    const e = new TranslationEngine({ allowExternal: false });
    const ext = new FakeProvider("ext", true, () => "x");
    const local = new FakeProvider("local", false, () => "local");
    e.register(ext, { priority: 1 });
    e.register(local, { priority: 2 });
    expect((await e.translate({ text: "你好", source: "zh", target: "vi" })).provider).toBe("local");
    expect(ext.calls).toHaveLength(0);
  });

  it("không gửi ngữ cảnh hội thoại ra ngoài khi chưa được phép (Phần 9.10)", async () => {
    const e = new TranslationEngine();
    const ext = new FakeProvider("ext", true, () => "x");
    e.register(ext);
    await e.translate({ text: "你好", source: "zh", target: "vi", context: ["bí mật"] });
    expect(ext.calls[0]!.opts.context).toBeUndefined();
    e.setOptions({ allowExternalContext: true });
    await e.translate({ text: "再见", source: "zh", target: "vi", context: ["ok"] });
    expect(ext.calls[1]!.opts.context).toEqual(["ok"]);
  });

  it("đoạn chat dài được chia nhỏ theo giới hạn provider và ghép lại theo dòng (13.4)", async () => {
    const e = new TranslationEngine();
    const p = new FakeProvider("p", true, (t) => `[${t.trim()}]`, 100);
    e.register(p);
    const r = await e.translate({ text: dataset.long_chat, source: "zh", target: "vi" });
    expect(p.calls.length).toBeGreaterThan(1);
    expect(r.text.split("\n").length).toBe(dataset.long_chat.split("\n").length);
  });

  it("cảnh báo khi dịch vụ làm sai số liệu", async () => {
    const e = new TranslationEngine();
    e.register(new FakeProvider("p", true, () => "Điện áp 110V"));
    const r = await e.translate({ text: "电压220V", source: "zh", target: "vi" });
    expect(r.warnings.length).toBe(1);
  });

  it("hủy yêu cầu không chuyển sang dự phòng", async () => {
    const e = new TranslationEngine();
    const ac = new AbortController();
    const b = vi.fn(() => "B");
    e.register(new FakeProvider("a", true, () => { ac.abort(); throw new Error("aborted"); }), { priority: 1 });
    e.register(new FakeProvider("b", true, b), { priority: 2 });
    await expect(e.translate({ text: "你好", source: "zh", target: "vi", signal: ac.signal })).rejects.toThrow();
    expect(b).not.toHaveBeenCalled();
  });
});

describe("Bộ nhớ câu có tham số", () => {
  const pm = new PhraseMemoryProvider([
    { vi: "Tôi muốn mua {qty} chiếc, nếu mua số lượng này bạn có thể giảm giá thêm không?", zh: "我想买{qty}个，如果购买这个数量，您可以再给我优惠一些吗？" },
    { vi: "Bạn có thể gửi cho tôi bảng thông số kỹ thuật chi tiết[ của {model}] không?", zh: "可以发一下[{model}的]详细技术参数吗？" },
  ]);
  it("khớp câu có số lượng và chép nguyên số", () => {
    expect(pm.lookup("Tôi muốn mua 120 chiếc, nếu mua số lượng này bạn có thể giảm giá thêm không?", "vi", "zh")).toBe(
      "我想买120个，如果购买这个数量，您可以再给我优惠一些吗？",
    );
    expect(pm.lookup("tôi muốn mua 50 chiếc nếu mua số lượng này bạn có thể giảm giá thêm không", "vi", "zh")).toBe(
      "我想买50个，如果购买这个数量，您可以再给我优惠一些吗？",
    );
  });
  it("giữ nguyên model, hỗ trợ phần tùy chọn", () => {
    expect(pm.lookup("Bạn có thể gửi cho tôi bảng thông số kỹ thuật chi tiết của DS-2CD1043G0-I không?", "vi", "zh")).toBe(
      "可以发一下DS-2CD1043G0-I的详细技术参数吗？",
    );
  });
  it("không khớp câu khác nghĩa", () => {
    expect(pm.lookup("Tôi muốn mua 50 chiếc", "vi", "zh")).toBeUndefined();
  });
});
