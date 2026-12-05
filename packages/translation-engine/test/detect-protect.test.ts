import { describe, expect, it } from "vitest";
import dataset from "../../../tests/fixtures/dataset.json";
import { detectLanguage, extractProtected, splitText, utf8Bytes, verifyPreserved } from "../src";

describe("nhận diện ngôn ngữ (mục 13.5)", () => {
  for (const c of dataset.cases) {
    it(`${c.id}: ${c.text}`, () => {
      expect(detectLanguage(c.text).lang).toBe(c.lang);
    });
  }
  it("văn bản rỗng / chỉ số", () => {
    expect(detectLanguage("   ").lang).toBe("unknown");
    expect(detectLanguage("12345").lang).toBe("unknown");
  });
});

describe("bảo vệ số liệu và model", () => {
  it("trích xuất model, số, đơn vị", () => {
    const p = extractProtected("海康威视DS-2CD1043G0-I，额定电压220V，功率1500W，尺寸120×60cm，3.5kg");
    expect(p.models).toContain("DS-2CD1043G0-I");
    expect(p.numbers).toEqual(expect.arrayContaining(["220", "1500", "120", "60", "3.5"]));
  });
  it("không cảnh báo khi bản dịch giữ nguyên", () => {
    expect(verifyPreserved("额定电压220V，型号XR-500", "Điện áp định mức 220V, model XR-500")).toEqual([]);
  });
  it("cảnh báo khi số liệu bị đổi", () => {
    const w = verifyPreserved("额定电压220V，功率1500W", "Điện áp 110V, công suất 1500W");
    expect(w.join()).toContain("220");
  });
  it("cảnh báo khi model bị đổi", () => {
    const w = verifyPreserved("型号XR-500S", "Model XR-500");
    expect(w.join()).toContain("XR-500S");
  });
  for (const c of dataset.cases.filter((x) => "protected" in x && x.expected_vi)) {
    it(`bản dịch tham khảo ${c.id} giữ nguyên token cứng`, () => {
      expect(verifyPreserved(c.text, c.expected_vi!)).toEqual([]);
    });
  }
});

describe("chia đoạn chat dài (mục 13.4)", () => {
  it("không vượt giới hạn byte và không mất ký tự", () => {
    const parts = splitText(dataset.long_chat, 120);
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(utf8Bytes(p)).toBeLessThanOrEqual(120);
    expect(parts.join("")).toBe(dataset.long_chat);
  });
  it("cắt cứng câu quá dài", () => {
    const s = "长".repeat(400);
    const parts = splitText(s, 480);
    expect(parts.join("")).toBe(s);
    for (const p of parts) expect(utf8Bytes(p)).toBeLessThanOrEqual(480);
  });
});
