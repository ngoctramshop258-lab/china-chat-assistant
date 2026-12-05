const HAN = "\\u3400-\\u4dbf\\u4e00-\\u9fff\\uf900-\\ufaff";
const CJK_PUNCT = "\\u3000-\\u303f\\uff00-\\uffef";

/**
 * Tesseract thường chèn khoảng trắng giữa các chữ Hán ("这 款 产 品").
 * Bỏ khoảng trắng giữa chữ Hán / dấu câu CJK, giữ khoảng trắng giữa chữ Latin và số.
 * Không động vào chữ số, model hay đơn vị.
 */
export function cleanChineseOcr(text: string): string {
  const between = new RegExp(`([${HAN}${CJK_PUNCT}])[ \\t]+(?=[${HAN}${CJK_PUNCT}])`, "g");
  let out = text;
  // Lặp vì regex không chồng lấn.
  for (let i = 0; i < 3; i++) out = out.replace(between, "$1");
  // Khoảng trắng ngay sau / trước dấu câu toàn khổ (：，。) là thừa.
  out = out.replace(new RegExp(`([${CJK_PUNCT}])[ \\t]+`, "g"), "$1").replace(new RegExp(`[ \\t]+([${CJK_PUNCT}])`, "g"), "$1");
  return out
    .split("\n")
    .map((l) => l.trim())
    .filter((l, i, arr) => l || (i > 0 && arr[i - 1]))
    .join("\n")
    .trim();
}

export interface OcrLine {
  text: string;
  confidence: number;
  bbox: { x0: number; y0: number; x1: number; y1: number };
}

/** Bỏ dòng rác (độ tin cậy thấp và không chứa chữ Hán/số). */
export function filterLines(lines: OcrLine[], minConfidence = 30): OcrLine[] {
  return lines
    .map((l) => ({ ...l, text: cleanChineseOcr(l.text) }))
    .filter((l) => l.text && (l.confidence >= minConfidence || /[一-鿿]/.test(l.text)));
}
