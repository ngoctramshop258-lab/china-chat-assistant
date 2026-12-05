import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { OcrEngine, cleanChineseOcr } from "../src";

const require = createRequire(import.meta.url);

describe("hậu xử lý OCR", () => {
  it("bỏ khoảng trắng giữa chữ Hán, giữ số và model", () => {
    expect(cleanChineseOcr("这 款 产 品 有 现 货")).toBe("这款产品有现货");
    expect(cleanChineseOcr("型 号 ： XR-500 220V")).toBe("型号：XR-500 220V");
  });
});

describe("OCR ảnh tiếng Trung chạy cục bộ (13.6)", () => {
  it("đọc ảnh thông số, giữ nguyên số liệu/model", async () => {
    const langPath = join(dirname(require.resolve("@tesseract.js-data/chi_sim/package.json")), "4.0.0_best_int");
    const ocr = new OcrEngine({ langPath, langs: "chi_sim" });
    try {
      const img = join(__dirname, "../../../tests/fixtures/ocr-spec.png");
      const r = await ocr.recognize(img);
      expect(r.text).toContain("220V");
      expect(r.text).toContain("1500W");
      expect(r.text).toMatch(/现货/);
      expect(r.text).toMatch(/额定电压/);
    } finally {
      await ocr.dispose();
    }
  }, 120_000);
});
